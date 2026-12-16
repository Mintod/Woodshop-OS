import { PrismaClient } from "@prisma/client";
import { currentActor } from "./context";

/**
 * Prisma client with an audit extension: every create / update / upsert / delete on a
 * business table writes an AuditLog row with who, when, before and after (DAT-3).
 */
const NOT_AUDITED = new Set([
  "AuditLog",
  "ScanEvent",
  "ProcessedAction",
  "Notification",
  "TaskEvent",
  "Counter",
  "PushSubscription",
  "StockBalance", // derived from the ledger, which is itself append-only
  "InventoryTransaction", // the ledger is the audit trail for stock
]);

function clean(value: unknown): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (value instanceof Uint8Array) return `[${value.byteLength} bytes]`;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(clean);
  if (typeof value === "object") {
    const v = value as Record<string, unknown>;
    if (typeof (v as { toJSON?: unknown }).toJSON === "function" && !(v instanceof Date)) {
      return (v as { toJSON: () => unknown }).toJSON();
    }
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v)) {
      if (k === "passwordHash" || k === "pinHash" || k === "pinLookup") {
        out[k] = val ? "[set]" : null;
        continue;
      }
      out[k] = clean(val);
    }
    return out;
  }
  return value;
}

function lower(model: string) {
  return model.charAt(0).toLowerCase() + model.slice(1);
}

function makeClient() {
  const base = new PrismaClient();

  async function log(model: string, action: string, before: unknown, after: unknown) {
    const actor = currentActor();
    const rec = (after ?? before) as Record<string, unknown> | null;
    try {
      await base.auditLog.create({
        data: {
          tableName: model,
          recordId: rec && typeof rec.id === "string" ? rec.id : null,
          companyId:
            (rec && typeof rec.companyId === "string" ? rec.companyId : null) ?? actor.companyId ?? null,
          action,
          before: before ? (clean(before) as object) : undefined,
          after: after ? (clean(after) as object) : undefined,
          userId: actor.userId ?? null,
          deviceId: actor.deviceId ?? null,
        },
      });
    } catch (err) {
      console.error("audit log write failed", err);
    }
  }

  return base.$extends({
    name: "audit",
    query: {
      $allModels: {
        async create({ model, args, query }) {
          const result = await query(args);
          if (!NOT_AUDITED.has(model)) await log(model, "create", null, result);
          return result;
        },
        async update({ model, args, query }) {
          if (NOT_AUDITED.has(model)) return query(args);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const before = await (base as any)[lower(model)].findUnique({ where: args.where });
          const result = await query(args);
          const r = result as Record<string, unknown>;
          const action = r && "archivedAt" in r && r.archivedAt && !(before as Record<string, unknown>)?.archivedAt ? "archive" : "update";
          await log(model, action, before, result);
          return result;
        },
        async upsert({ model, args, query }) {
          if (NOT_AUDITED.has(model)) return query(args);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const before = await (base as any)[lower(model)].findUnique({ where: args.where });
          const result = await query(args);
          await log(model, before ? "update" : "create", before, result);
          return result;
        },
        async delete({ model, args, query }) {
          const result = await query(args);
          if (!NOT_AUDITED.has(model)) await log(model, "delete", result, null);
          return result;
        },
        async updateMany({ model, args, query }) {
          const result = await query(args);
          if (!NOT_AUDITED.has(model)) await log(model, "updateMany", { where: args.where }, { data: args.data, count: (result as { count: number }).count });
          return result;
        },
        async deleteMany({ model, args, query }) {
          const result = await query(args);
          if (!NOT_AUDITED.has(model)) await log(model, "deleteMany", { where: args.where }, { count: (result as { count: number }).count });
          return result;
        },
      },
    },
  });
}

type Client = ReturnType<typeof makeClient>;
const g = globalThis as unknown as { __shopOsDb?: Client };
export const db: Client = g.__shopOsDb ?? makeClient();
if (process.env.NODE_ENV !== "production") g.__shopOsDb = db;

/** Transaction client type for helpers that run inside db.$transaction. */
export type Tx = Parameters<Parameters<Client["$transaction"]>[0]>[0];
export type DbLike = Client | Tx;
