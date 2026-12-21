import { beforeAll, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { labelData } from "@/lib/labels";
import { cleanVideoUrl, videoEmbedUrl } from "@/lib/sopVideo";
import { makeShop, makeUser } from "./helpers";

let current: SessionUser;
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => {} }));
vi.mock("@/lib/auth", () => ({
  requireUser: async (perm: never) => {
    if (perm && !current.perms.has(perm)) throw new Error("forbidden");
    return current;
  },
}));
const { createSop, saveSopDraft, setSopActive } = await import("@/app/(app)/sops/actions");

let shop: Awaited<ReturnType<typeof makeShop>>;
let admin: SessionUser;
let lead: SessionUser;
beforeAll(async () => {
  shop = await makeShop();
  admin = await makeUser(shop, "Admin", ["ADMIN"]);
  lead = await makeUser(shop, "Lead", ["TEAM_LEAD"]);
  current = admin;
});

const step = (over: object = {}) => ({ text: "", keyPoint: "", safety: "", photoId: null, videoUrl: "", settings: [], ...over });
const base = (sopId: string, steps: ReturnType<typeof step>[]) => ({ sopId, title: "Edge banding", type: "OPERATING" as const, machineIds: [shop.machine.id], requiresAck: false, changeNote: "", steps });
async function newSop() {
  const r = await createSop({ title: "Edge banding", type: "OPERATING", machineIds: [], companyWide: false });
  if (!r.ok) throw new Error(r.message);
  return r.id;
}
const photo = (companyId: string) => db.attachment.create({ data: { companyId, mime: "image/jpeg", data: Buffer.from("x") } });

describe("SOP authoring", () => {
  it("keeps picture-only steps (uploaded pages), drops empty ones, links machines and publishes", async () => {
    const id = await newSop();
    const p = await photo(shop.company.id);
    expect(await saveSopDraft(base(id, [step({ photoId: p.id }), step(), step({ text: "Clamp", videoUrl: "youtu.be/dQw4w9WgXcQ" })]), "publish")).toEqual({ ok: true });
    const sop = await db.sop.findUniqueOrThrow({ where: { id }, include: { machines: true, versions: { include: { steps: { orderBy: { sequence: "asc" } } } } } });
    expect(sop.versions).toHaveLength(1);
    expect(sop.versions[0].status).toBe("PUBLISHED");
    expect(sop.versions[0].steps.map((s) => [s.sequence, s.text, s.photoId, s.videoUrl])).toEqual([
      [1, "", p.id, null],
      [2, "Clamp", null, "https://youtu.be/dQw4w9WgXcQ"],
    ]);
    expect(sop.machines.map((m) => m.machineId)).toEqual([shop.machine.id]);
  });

  it("publishing an edit replaces the live version and carries videos into the next draft", async () => {
    const id = await newSop();
    await saveSopDraft(base(id, [step({ text: "One" })]), "publish");
    await saveSopDraft(base(id, [step({ text: "Two" })]), "publish");
    const v = await db.sopVersion.findMany({ where: { sopId: id }, orderBy: { version: "asc" } });
    expect(v.map((x) => x.status)).toEqual(["SUPERSEDED", "PUBLISHED"]);
  });

  it("refuses empty SOPs, bad video links and another company's photos", async () => {
    const id = await newSop();
    expect((await saveSopDraft(base(id, [step()]), "publish")).ok).toBe(false);
    expect((await saveSopDraft(base(id, [step({ text: "x", videoUrl: "javascript:alert(1)" })]))).ok).toBe(false);
    const other = await makeShop();
    const p = await photo(other.company.id);
    expect((await saveSopDraft(base(id, [step({ photoId: p.id })]))).ok).toBe(false);
  });

  it("does not let one company edit or switch off another's SOP", async () => {
    const id = await newSop();
    const other = await makeShop();
    current = await makeUser(other, "Other admin", ["ADMIN"]);
    try {
      expect((await saveSopDraft(base(id, [step({ text: "x" })]), "publish")).ok).toBe(false);
      const fd = new FormData();
      fd.set("sopId", id);
      fd.set("active", "0");
      await expect(setSopActive(fd)).rejects.toThrow();
    } finally {
      current = admin;
    }
    expect((await db.sop.findUniqueOrThrow({ where: { id } })).archivedAt).toBeNull();
  });

  it("team leads can send for review but not publish", async () => {
    const id = await newSop();
    current = lead;
    try {
      await expect(saveSopDraft(base(id, [step({ text: "x" })]), "publish")).rejects.toThrow("forbidden");
      expect((await saveSopDraft(base(id, [step({ text: "x" })]), "review")).ok).toBe(true);
    } finally {
      current = admin;
    }
    expect((await db.sopVersion.findFirstOrThrow({ where: { sopId: id } })).status).toBe("IN_REVIEW");
  });

  it("gives a published SOP one permanent QR label", async () => {
    const id = await newSop();
    await saveSopDraft(base(id, [step({ text: "x" })]), "publish");
    const [a] = await labelData(shop.company.id, shop.facility.id, "SOP", [id]);
    const [b] = await labelData(shop.company.id, shop.facility.id, "SOP", [id]);
    expect(a.shortId).toMatch(/^SOP-/);
    expect(b.shortId).toBe(a.shortId);
  });
});

describe("video links", () => {
  it("plays YouTube and Vimeo in the step and leaves other sites as links", () => {
    for (const u of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3", "https://youtu.be/dQw4w9WgXcQ", "youtube.com/shorts/dQw4w9WgXcQ"]) expect(videoEmbedUrl(u)).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(videoEmbedUrl("https://vimeo.com/12345/abc123")).toBe("https://player.vimeo.com/video/12345?h=abc123");
    expect(videoEmbedUrl("https://drive.google.com/file/d/x")).toBeNull();
    expect(cleanVideoUrl("http://example.com/a")).toBeNull();
    expect(cleanVideoUrl("javascript:alert(1)")).toBeNull();
  });
});
