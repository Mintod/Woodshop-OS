"use server";
import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import type { Prisma, WorkCenterType } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ensureQr } from "@/lib/qr";
import { facilitySettings } from "@/lib/settings";
import { seedFacilityDefaults } from "@/lib/setup";

const done = () => revalidatePath("/settings");

export async function saveFacility(formData: FormData) {
  const user = await requireUser("settings.edit");
  const f = await db.facility.findUniqueOrThrow({ where: { id: user.facilityId } });
  const s = facilitySettings(f.settings);
  const n = (k: string, d: number) => {
    const v = Number(formData.get(k));
    return Number.isFinite(v) && v > 0 ? v : d;
  };
  const next = {
    ...s,
    andonAckMinutes: n("andonAckMinutes", s.andonAckMinutes),
    andonResolveMinutes: n("andonResolveMinutes", s.andonResolveMinutes),
    machineDownAckMinutes: n("machineDownAckMinutes", s.machineDownAckMinutes),
    machineIssueAckHours: n("machineIssueAckHours", s.machineIssueAckHours),
    bothBinsEmptyHours: n("bothBinsEmptyHours", s.bothBinsEmptyHours),
    kanbanGroup: String(formData.get("kanbanGroup") || s.kanbanGroup),
    maintenanceGroup: String(formData.get("maintenanceGroup") || s.maintenanceGroup),
    leadGroup: String(formData.get("leadGroup") || s.leadGroup),
    managerGroup: String(formData.get("managerGroup") || s.managerGroup),
    minMaxEnabled: formData.get("minMaxEnabled") === "on",
    andonGroups: {
      MATERIAL: String(formData.get("andon_MATERIAL") || s.andonGroups.MATERIAL),
      MACHINE: String(formData.get("andon_MACHINE") || s.andonGroups.MACHINE),
      QUALITY: String(formData.get("andon_QUALITY") || s.andonGroups.QUALITY),
      HELP: String(formData.get("andon_HELP") || s.andonGroups.HELP),
      SAFETY: String(formData.get("andon_SAFETY") || s.andonGroups.SAFETY),
    },
  };
  await db.facility.update({
    where: { id: f.id },
    data: { name: String(formData.get("name") || f.name), timeZone: String(formData.get("timeZone") || f.timeZone), settings: next as unknown as Prisma.InputJsonValue },
  });
  done();
}

export async function addFacility(formData: FormData) {
  const user = await requireUser("settings.edit");
  if (!user.roles.includes("ADMIN")) throw new Error("Only an Admin can add facilities");
  const name = String(formData.get("name")).trim();
  const code = String(formData.get("code")).trim().toUpperCase();
  await db.$transaction(async (tx) => {
    const f = await tx.facility.create({ data: { companyId: user.companyId, name, code, timeZone: String(formData.get("timeZone") || "America/New_York") } });
    await seedFacilityDefaults(tx, user.companyId, f.id);
  });
  done();
}

export async function saveDepartment(formData: FormData) {
  const user = await requireUser("settings.edit");
  const id = String(formData.get("id") || "");
  const data = { name: String(formData.get("name")).trim(), code: String(formData.get("code")).trim().toUpperCase(), wipLimit: formData.get("wipLimit") ? Number(formData.get("wipLimit")) : null };
  if (id) await db.department.update({ where: { id }, data });
  else await db.department.create({ data: { ...data, companyId: user.companyId, facilityId: user.facilityId } });
  done();
}

export async function saveWorkCenter(formData: FormData) {
  const user = await requireUser("settings.edit");
  const data = {
    name: String(formData.get("name")).trim(),
    code: String(formData.get("code")).trim().toUpperCase(),
    type: String(formData.get("type") || "BENCH") as WorkCenterType,
    departmentId: String(formData.get("departmentId") || "") || null,
    finishType: String(formData.get("finishType") || "") || null,
  };
  await db.$transaction(async (tx) => {
    const wc = await tx.workCenter.create({ data: { ...data, companyId: user.companyId, facilityId: user.facilityId } });
    await ensureQr(tx, user.companyId, "WC", wc.id, wc.code);
  });
  done();
}

export async function archiveRecord(formData: FormData) {
  await requireUser("settings.edit");
  const table = String(formData.get("table"));
  const id = String(formData.get("id"));
  if (table === "department") await db.department.update({ where: { id }, data: { archivedAt: new Date() } });
  if (table === "workCenter") await db.workCenter.update({ where: { id }, data: { archivedAt: new Date() } });
  done();
}

export async function addGroup(formData: FormData) {
  const user = await requireUser("settings.edit");
  await db.group.create({
    data: { companyId: user.companyId, facilityId: user.facilityId, name: String(formData.get("name")).trim(), code: String(formData.get("code")).trim().toUpperCase() },
  });
  done();
}

/** VIS-1: kiosk display tokens for shop TVs. */
export async function addDisplay(formData: FormData) {
  const user = await requireUser("settings.edit");
  await db.displayToken.create({
    data: {
      companyId: user.companyId,
      facilityId: user.facilityId,
      departmentId: String(formData.get("departmentId") || "") || null,
      name: String(formData.get("name") || "Shop TV"),
      token: crypto.randomBytes(18).toString("base64url"),
    },
  });
  done();
}

export async function revokeDisplay(formData: FormData) {
  await requireUser("settings.edit");
  await db.displayToken.update({ where: { id: String(formData.get("id")) }, data: { revokedAt: new Date() } });
  done();
}
