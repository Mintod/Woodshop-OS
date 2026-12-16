"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { requireUser, hashPassword, pinLookup } from "@/lib/auth";
import { db } from "@/lib/db";
import { ensureQr } from "@/lib/qr";
import { ROLE_LABELS } from "@/lib/permissions";

/** Screen 20: users, PINs, badges, roles, facilities and responder groups. */
export async function saveUser(formData: FormData) {
  const me = await requireUser("people.edit");
  const id = String(formData.get("id") || "");
  const name = String(formData.get("name")).trim();
  const email = String(formData.get("email") || "").trim().toLowerCase() || null;
  const password = String(formData.get("password") || "");
  const pin = String(formData.get("pin") || "").trim();
  const active = !id || formData.get("active") === "on";
  const roles = formData.getAll("roles").map(String).filter((r) => r in ROLE_LABELS) as Role[];
  const groupIds = formData.getAll("groups").map(String);
  const facilityIds = formData.getAll("facilities").map(String).filter((f) => me.facilities.some((x) => x.id === f));
  if (!name) throw new Error("Name is required");
  if (pin && !/^\d{4,6}$/.test(pin)) redirect(`/people/${id || "new"}?err=${encodeURIComponent("PIN must be 4 to 6 digits")}`);
  // Only admins can grant Admin / Executive
  const isAdmin = me.roles.includes("ADMIN");
  const safeRoles = roles.filter((r) => isAdmin || (r !== "ADMIN" && r !== "EXECUTIVE"));
  if (pin) {
    const clash = await db.user.findFirst({ where: { companyId: me.companyId, pinLookup: pinLookup(pin), NOT: id ? { id } : undefined } });
    if (clash) redirect(`/people/${id || "new"}?err=${encodeURIComponent("That PIN is already used by someone else. Pick another.")}`);
  }
  const userId = await db.$transaction(async (tx) => {
    const data = {
      name,
      email,
      active,
      ...(password ? { passwordHash: await hashPassword(password) } : {}),
      ...(pin ? { pinLookup: pinLookup(pin), pinHash: await hashPassword(pin) } : {}),
    };
    const u = id ? await tx.user.update({ where: { id }, data }) : await tx.user.create({ data: { ...data, companyId: me.companyId } });
    await ensureQr(tx, me.companyId, "EMP", u.id);
    // facility memberships (only ones the manager can see)
    const fids = facilityIds.length ? facilityIds : [me.facilityId];
    await tx.facilityMembership.deleteMany({ where: { userId: u.id, facilityId: { in: me.facilities.map((f) => f.id), notIn: fids } } });
    for (const [i, fid] of fids.entries())
      await tx.facilityMembership.upsert({ where: { userId_facilityId: { userId: u.id, facilityId: fid } }, create: { userId: u.id, facilityId: fid, isDefault: i === 0 }, update: {} });
    // roles at this facility (company-wide Admin/Executive)
    await tx.roleAssignment.deleteMany({ where: { userId: u.id, OR: [{ facilityId: me.facilityId }, ...(isAdmin ? [{ facilityId: null }] : [])] } });
    for (const r of safeRoles) {
      const companyWide = r === "ADMIN" || r === "EXECUTIVE";
      await tx.roleAssignment.create({ data: { userId: u.id, role: r, facilityId: companyWide ? null : me.facilityId } });
    }
    // responder groups at this facility
    const facilityGroups = await tx.group.findMany({ where: { facilityId: me.facilityId } });
    await tx.groupMember.deleteMany({ where: { userId: u.id, groupId: { in: facilityGroups.map((g) => g.id) } } });
    for (const g of groupIds.filter((g) => facilityGroups.some((x) => x.id === g))) await tx.groupMember.create({ data: { groupId: g, userId: u.id } });
    return u.id;
  });
  revalidatePath("/people");
  redirect(`/people/${userId}?saved=1`);
}
