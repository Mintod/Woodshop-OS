import type { DbLike } from "./db";
import { ALONE, coverage } from "./trainingLevels";

export const STARTER_SKILLS = ["Read drawings and cut lists", "Rough milling", "Joinery", "Drawer boxes", "Case assembly and glue-up", "Sanding", "Spray paint", "Spray clear lacquer", "Final inspection", "Packing and shipping"];

const FROM_QUAL: Record<string, number> = { IN_TRAINING: 1, QUALIFIED: ALONE, TRAINER: 4 };
const toQual = (level: number) => (level >= 4 ? "TRAINER" : level >= ALONE ? "QUALIFIED" : "IN_TRAINING");

export async function trainingData(db: DbLike, facilityId: string) {
  const [skills, people] = await Promise.all([
    db.skill.findMany({ where: { facilityId, archivedAt: null }, include: { levels: true, sop: { select: { id: true, title: true, archivedAt: true, versions: { where: { status: "PUBLISHED" }, select: { id: true } } } } }, orderBy: { name: "asc" } }),
    db.user.findMany({ where: { active: true, memberships: { some: { facilityId } } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const active = new Set(people.map((p) => p.id));
  return {
    people,
    skills: skills.map((s) => {
      const levels = s.levels.filter((l) => active.has(l.userId)); // people who left don't count as cover
      const able = levels.filter((l) => l.level >= ALONE).map((l) => l.userId);
      return {
        id: s.id,
        name: s.name,
        machineId: s.machineId,
        requiredPeople: s.requiredPeople,
        sop: s.sop && !s.sop.archivedAt && s.sop.versions.length ? { id: s.sop.id, title: s.sop.title } : null,
        levels: new Map(levels.map((l) => [l.userId, { level: l.level, wantsToLearn: l.wantsToLearn }])),
        able,
        coverage: coverage(able.length, s.requiredPeople),
      };
    }),
  };
}
export type TrainingSkill = Awaited<ReturnType<typeof trainingData>>["skills"][number];

async function check(db: DbLike, facilityId: string, skillId: string, userId: string) {
  const skill = await db.skill.findFirst({ where: { id: skillId, facilityId, archivedAt: null } });
  const person = await db.user.findFirst({ where: { id: userId, memberships: { some: { facilityId } } } });
  if (!skill || !person) throw new Error("That skill or person isn't at this facility");
  return skill;
}

/** Set a person's level. For a machine skill the machine's qualified list follows. */
export async function setLevel(db: DbLike, by: { id: string; facilityId: string }, skillId: string, userId: string, level: number) {
  if (!Number.isInteger(level) || level < 0 || level > 4) throw new Error("Level must be 0 to 4");
  const skill = await check(db, by.facilityId, skillId, userId);
  const reached = level >= ALONE ? { wantsToLearn: false } : {};
  await db.skillLevel.upsert({
    where: { skillId_userId: { skillId, userId } },
    create: { skillId, userId, level, updatedById: by.id },
    update: { level, updatedById: by.id, ...reached },
  });
  if (!skill.machineId) return;
  const where = { machineId_userId: { machineId: skill.machineId, userId } };
  if (level === 0) await db.machineQualification.deleteMany({ where: { machineId: skill.machineId, userId } });
  else await db.machineQualification.upsert({ where, create: { machineId: skill.machineId, userId, level: toQual(level) }, update: { level: toQual(level) } });
}

/** The machine page changed who is qualified: bring the matrix along. */
export async function levelFromMachine(db: DbLike, byId: string, machineId: string, userId: string, qual: string) {
  const skill = await db.skill.findUnique({ where: { machineId } });
  if (!skill) return;
  const level = FROM_QUAL[qual] ?? 0;
  const now = await db.skillLevel.findUnique({ where: { skillId_userId: { skillId: skill.id, userId } } });
  if (now && now.level > 0 && level > 0 && toQual(now.level) === qual) return; // "with help" is already "in training"
  await db.skillLevel.upsert({
    where: { skillId_userId: { skillId: skill.id, userId } },
    create: { skillId: skill.id, userId, level, updatedById: byId },
    update: { level, updatedById: byId, ...(level >= ALONE ? { wantsToLearn: false } : {}) },
  });
}

export async function setWantsToLearn(db: DbLike, user: { id: string; facilityId: string }, skillId: string, wants: boolean) {
  await check(db, user.facilityId, skillId, user.id);
  await db.skillLevel.upsert({ where: { skillId_userId: { skillId, userId: user.id } }, create: { skillId, userId: user.id, wantsToLearn: wants }, update: { wantsToLearn: wants } });
}

/** Create or link the column for a machine, bringing in who is already qualified on it. */
async function linkMachine(db: DbLike, skillId: string, machineId: string) {
  const quals = await db.machineQualification.findMany({ where: { machineId } });
  for (const q of quals) {
    await db.skillLevel.upsert({ where: { skillId_userId: { skillId, userId: q.userId } }, create: { skillId, userId: q.userId, level: FROM_QUAL[q.level] ?? 0 }, update: {} });
  }
}

/** Starter columns: common shop skills plus one per machine that has none yet. */
export async function addStarterSkills(db: DbLike, user: { companyId: string; facilityId: string }) {
  const own = { companyId: user.companyId, facilityId: user.facilityId };
  await db.skill.createMany({ data: STARTER_SKILLS.map((name) => ({ ...own, name })), skipDuplicates: true });
  const machines = await db.machine.findMany({ where: { facilityId: user.facilityId, archivedAt: null, skill: null }, include: { sops: true } });
  for (const m of machines) {
    const taken = await db.skill.findUnique({ where: { facilityId_name: { facilityId: user.facilityId, name: m.name } } });
    const s = await db.skill.create({ data: { ...own, name: taken ? `${m.name} (${m.code})` : m.name, machineId: m.id, sopId: m.sops[0]?.sopId ?? null } });
    await linkMachine(db, s.id, m.id);
  }
}
