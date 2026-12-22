import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser, type SessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { normalizeCode, qrFor } from "@/lib/qr";
import { PUBLISHED, liveSop } from "@/lib/sop";
import { locationText } from "@/lib/cardDesign";
import { fmtQty, num } from "@/lib/numbers";
import { Shell } from "@/components/Shell";
import { ActionButton } from "@/components/ActionButton";
import { AndonButton } from "@/components/AndonButton";
import { LinkButton, MachineStatusPill, Pill, Photo, ago, Empty } from "@/components/ui";

/**
 * Screen 3: record action page. A QR holds only a permanent short ID; this page looks up
 * the record and shows 2-5 big actions that fit it, the user's role and its state (4.2).
 */
export default async function ScanResult({ params }: { params: Promise<{ code: string }> }) {
  const user = await requireUser("scan");
  const { code: raw } = await params;
  const code = normalizeCode(decodeURIComponent(raw));
  const qr = await db.qrCode.findUnique({ where: { shortId: code } });
  await db.scanEvent.create({ data: { companyId: user.companyId, qrCodeId: qr?.id ?? null, rawCode: code, userId: user.id, deviceId: user.deviceId ?? null } });

  if (!qr || qr.companyId !== user.companyId) {
    return (
      <Shell user={user}>
        <div className="mx-auto max-w-xl space-y-4">
          <h1 className="text-3xl font-bold">Unknown code</h1>
          <p className="text-lg">
            <b>{code}</b> isn&apos;t a Shop OS label. Check the code, or report the label so it can be reprinted (QR-9).
          </p>
          <ActionButton type="label.bad" payload={{ code }} label="Report bad label" tone="warn" then="/scan" />
          <LinkButton href="/scan">Scan again</LinkButton>
        </div>
      </Shell>
    );
  }
  if (qr.status === "retired") {
    const fresh = qr.replacedById ? await db.qrCode.findUnique({ where: { id: qr.replacedById } }) : null;
    return (
      <Shell user={user}>
        <div className="mx-auto max-w-xl space-y-4">
          <h1 className="text-3xl font-bold">Label replaced</h1>
          <p className="text-lg">This label ({code}) was replaced{fresh ? ` by ${fresh.shortId}` : ""}. Please swap in the new label.</p>
          {fresh && <LinkButton href={`/s/${fresh.shortId}`} tone="primary">Open {fresh.shortId}</LinkButton>}
          <ActionButton type="label.bad" payload={{ code, note: "Old label still in use" }} label="Report old label still up" tone="warn" then="/scan" />
        </div>
      </Shell>
    );
  }

  switch (qr.type) {
    case "BIN":
      return <BinPage user={user} binId={qr.recordId} code={code} />;
    case "MCH":
      return <MachinePage user={user} machineId={qr.recordId} />;
    case "LOC":
    case "RCK":
      return <LocationPage user={user} locationId={qr.recordId} />;
    case "ITM":
      return <ItemPage user={user} itemId={qr.recordId} />;
    case "WC":
      return <WorkCenterPage user={user} wcId={qr.recordId} />;
    case "SOP":
      redirect(`/sops/${qr.recordId}`);
    case "EMP":
      return <EmployeePage user={user} userId={qr.recordId} />;
    default:
      return (
        <Shell user={user}>
          <h1 className="text-3xl font-bold">{code}</h1>
          <Empty>{qr.type} labels are part of a later phase of Shop OS.</Empty>
        </Shell>
      );
  }
}

function Header({ title, sub, right, photo, band }: { title: string; sub?: React.ReactNode; right?: React.ReactNode; photo?: string | null; band?: string }) {
  return (
    <div className="mb-4 overflow-hidden rounded-2xl bg-white shadow-sm">
      {band && <div className="bg-raw px-4 py-1 text-sm font-bold uppercase tracking-wide text-white">{band}</div>}
      <div className="flex items-start gap-4 p-4">
        <Photo id={photo} />
        <div className="flex-1">
          <h1 className="text-3xl font-bold leading-tight">{title}</h1>
          {sub && <div className="mt-1 text-lg text-slate-600">{sub}</div>}
        </div>
        {right}
      </div>
    </div>
  );
}

async function BinPage({ user, binId, code }: { user: SessionUser; binId: string; code: string }) {
  const bin = await db.kanbanBin.findUniqueOrThrow({
    where: { id: binId },
    include: { card: { include: { item: true, location: true, bins: { orderBy: { label: "asc" } }, sop: { include: PUBLISHED } } } },
  });
  const card = bin.card;
  const sop = liveSop(card.sop);
  if (card.facilityId !== user.facilityId) return <OtherFacility user={user} />;
  const [balance, open] = await Promise.all([
    db.stockBalance.findUnique({ where: { itemId_locationId: { itemId: card.itemId, locationId: card.locationId } } }),
    db.replenishmentRequest.findFirst({ where: { kanbanBinId: bin.id, status: { in: ["SIGNALED", "PICKING", "ORDERED", "RECEIVED"] } }, orderBy: { createdAt: "desc" } }),
  ]);
  const signaledBy = open?.requestedById ? await db.user.findUnique({ where: { id: open.requestedById } }) : null;
  const signaled = bin.status === "SIGNALED";
  return (
    <Shell user={user} crumb={`${card.item.name}, bin ${bin.label}`} andonContext={{ locationText: `${card.location.code} · ${card.item.name}` }}>
      <Header
        band="Kanban bin"
        title={card.item.name}
        photo={card.item.photo}
        sub={
          <>
            {card.item.code} · {locationText(card.location.code, card.locationNote)} · Bin <b>{bin.label}</b> of {card.bins.length} · {fmtQty(card.binQty)} {card.item.uom} per bin
          </>
        }
        right={signaled ? <Pill cls="bg-hold text-white">SIGNALED</Pill> : <Pill cls="bg-green-100 text-green-800">In use</Pill>}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {card.bins.map((b) => (
          <span key={b.id} className={`pill text-base ${b.status === "SIGNALED" ? "bg-red-100 text-hold" : "bg-green-100 text-green-800"}`}>
            Bin {b.label}: {b.status === "SIGNALED" ? "empty, refill requested" : "in use"}
          </span>
        ))}
        <span className="pill bg-slate-100 text-base text-slate-700">On hand: {fmtQty(balance?.onHand)} {card.item.uom}</span>
      </div>
      <div className="grid gap-3">
        {signaled ? (
          <div className="rounded-2xl bg-red-50 p-4 text-lg text-hold">
            Refill already requested{signaledBy ? ` by ${signaledBy.name}` : ""} {ago(open?.createdAt)}. Status: <b>{open?.status.toLowerCase() ?? "signaled"}</b>. No need to scan again.
          </div>
        ) : (
          <ActionButton type="bin.signal" payload={{ binId: bin.id }} label="Bin empty: reorder" sub={`Requests ${fmtQty(card.binQty)} ${card.item.uom}. Keep using the other bin.`} tone="danger" />
        )}
        {user.perms.has("kanban.restock") && (signaled || open) && <ActionButton type="bin.restock" payload={{ binId: bin.id }} label="Restocked" sub={`Adds ${fmtQty(card.binQty)} ${card.item.uom} to on-hand`} tone="success" />}
        {sop && (
          <LinkButton href={`/sops/${sop.id}`} sub="How to do it, step by step">
            📘 {sop.title}
          </LinkButton>
        )}
        <LinkButton href={`/stock/take?item=${card.itemId}&loc=${card.locationId}`}>Take quantity</LinkButton>
        {user.perms.has("inventory.adjust") && <LinkButton href={`/stock/count?item=${card.itemId}&loc=${card.locationId}`}>Count</LinkButton>}
        {user.perms.has("kanban.edit") && <LinkButton href={`/kanban/${card.id}`}>Edit card</LinkButton>}
        <AndonButton context={{ locationText: `${card.location.code} · ${card.item.name}` }} />
      </div>
      <p className="mt-4 text-center text-sm text-slate-400">{code}</p>
    </Shell>
  );
}

async function MachinePage({ user, machineId }: { user: SessionUser; machineId: string }) {
  const m = await db.machine.findUniqueOrThrow({
    where: { id: machineId },
    include: { department: true, sops: { include: { sop: { include: { versions: { where: { status: "PUBLISHED" } } } } } }, qualifications: true },
  });
  if (m.facilityId !== user.facilityId) return <OtherFacility user={user} />;
  const openTickets = await db.maintenanceTicket.findMany({ where: { machineId: m.id, status: { in: ["REPORTED", "ASSIGNED", "IN_PROGRESS", "WAITING_PARTS"] } }, orderBy: { createdAt: "desc" } });
  const q = m.qualifications.find((x) => x.userId === user.id);
  const sops = m.sops.map((s) => s.sop).filter((s) => !s.archivedAt && s.versions.length);
  return (
    <Shell user={user} crumb={m.name} andonContext={{ machineId: m.id }}>
      <Header
        band="Machine"
        title={m.name}
        photo={m.photo}
        sub={[m.make, m.model, m.department?.name].filter(Boolean).join(" · ")}
        right={<MachineStatusPill status={m.status} />}
      />
      {m.qualificationRequired && !q && (
        <div className="mb-4 rounded-2xl bg-amber-100 p-4 text-lg font-semibold text-amber-900">
          ⚠️ You are not marked qualified on this machine. Check with your team lead before running it (2.3).
        </div>
      )}
      {q && <p className="mb-3 text-green-800">✓ You are {q.level === "IN_TRAINING" ? "in training" : q.level.toLowerCase()} on this machine.</p>}
      {openTickets.length > 0 && (
        <div className="mb-4 rounded-2xl bg-amber-50 p-4">
          <h2 className="mb-1 font-bold">Open issues</h2>
          <ul>
            {openTickets.map((t) => (
              <li key={t.id}>
                <Link href={`/maintenance/${t.id}`} className="underline">
                  #{t.number} {t.issue}
                </Link>{" "}
                <span className="text-slate-500">({t.status.replace("_", " ").toLowerCase()}, {ago(t.createdAt)})</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid gap-3">
        <h2 className="text-xl font-bold">SOPs and setups</h2>
        {sops.length ? (
          sops.map((s) => (
            <LinkButton key={s.id} href={`/sops/${s.id}`} tone="primary" sub={s.type.toLowerCase().replace("_", " ")}>
              📘 {s.title}
            </LinkButton>
          ))
        ) : (
          <Empty>No SOPs linked yet.</Empty>
        )}
        <LinkButton href={`/machines/${m.id}/report`} tone="warn">
          Report issue
        </LinkButton>
        <AndonButton context={{ machineId: m.id }} />
        {user.perms.has("machines.edit") && <LinkButton href={`/machines/${m.id}`}>Machine record and history</LinkButton>}
      </div>
    </Shell>
  );
}

async function LocationPage({ user, locationId }: { user: SessionUser; locationId: string }) {
  const loc = await db.location.findUniqueOrThrow({ where: { id: locationId }, include: { parent: true } });
  if (loc.facilityId !== user.facilityId) return <OtherFacility user={user} />;
  const [stocked, balances] = await Promise.all([
    db.itemLocation.findMany({ where: { locationId }, include: { item: true } }),
    db.stockBalance.findMany({ where: { locationId }, include: { item: true } }),
  ]);
  const byItem = new Map<string, { item: (typeof balances)[number]["item"]; onHand: number; min: number | null }>();
  for (const s of stocked) byItem.set(s.itemId, { item: s.item, onHand: 0, min: s.minQty === null ? null : num(s.minQty) });
  for (const b of balances) byItem.set(b.itemId, { item: b.item, onHand: num(b.onHand), min: byItem.get(b.itemId)?.min ?? null });
  return (
    <Shell user={user} crumb={loc.code} andonContext={{ locationText: loc.code }}>
      <Header band="Location" title={`${loc.code}`} sub={`${loc.name}${loc.parent ? ` · in ${loc.parent.code}` : ""}`} />
      <div className="grid gap-3">
        {byItem.size === 0 && <Empty>Nothing is stocked here yet.</Empty>}
        {[...byItem.values()].map(({ item, onHand, min }) => (
          <div key={item.id} className="card flex flex-wrap items-center gap-3">
            <div className="flex-1">
              <div className="text-xl font-bold">{item.name}</div>
              <div className="text-slate-600">
                On hand <b>{fmtQty(onHand)}</b> {item.uom}
                {min !== null && ` · min ${fmtQty(min)}`}
                {min !== null && onHand <= min && <span className="ml-2 pill bg-red-100 text-hold">Low</span>}
              </div>
            </div>
            <Link href={`/stock/take?item=${item.id}&loc=${loc.id}`} className="btn min-h-[64px] px-6 text-lg">
              Take
            </Link>
            {user.perms.has("inventory.adjust") && (
              <Link href={`/stock/count?item=${item.id}&loc=${loc.id}`} className="btn-secondary min-h-[64px] px-6 text-lg">
                Count
              </Link>
            )}
          </div>
        ))}
        {user.perms.has("inventory.adjust") && <LinkButton href={`/stock/receive?loc=${loc.id}`}>Receive stock into here</LinkButton>}
        <AndonButton context={{ locationText: loc.code }} />
      </div>
    </Shell>
  );
}

async function ItemPage({ user, itemId }: { user: SessionUser; itemId: string }) {
  const item = await db.item.findUniqueOrThrow({ where: { id: itemId } });
  const balances = await db.stockBalance.findMany({ where: { itemId, facilityId: user.facilityId }, include: { location: true } });
  const locs = await db.itemLocation.findMany({ where: { itemId, facilityId: user.facilityId }, include: { location: true } });
  const cards = await db.kanbanCard.findMany({ where: { itemId, facilityId: user.facilityId, archivedAt: null }, include: { location: true, bins: { orderBy: { label: "asc" } } } });
  const binCodes = await qrFor(db, "KanbanBin", cards.flatMap((c) => c.bins.map((b) => b.id)));
  const all = new Map<string, { code: string; id: string; onHand: number }>();
  for (const l of locs) all.set(l.locationId, { id: l.locationId, code: l.location.code, onHand: 0 });
  for (const b of balances) all.set(b.locationId, { id: b.locationId, code: b.location.code, onHand: num(b.onHand) });
  return (
    <Shell user={user} crumb={item.name} andonContext={{ locationText: item.name }}>
      <Header band="Item" title={item.name} photo={item.photo} sub={`${item.code} · ${item.category} · ${item.uom}`} />
      <div className="grid gap-3">
        {[...all.values()].map((l) => (
          <div key={l.id} className="card flex items-center gap-3">
            <div className="flex-1 text-lg">
              <b>{l.code}</b>: {fmtQty(l.onHand)} {item.uom}
            </div>
            <Link href={`/stock/take?item=${item.id}&loc=${l.id}`} className="btn min-h-[64px] px-6 text-lg">
              Take
            </Link>
          </div>
        ))}
        {all.size === 0 && <Empty>Not stocked in this facility.</Empty>}
        {cards.flatMap((c) =>
          c.bins
            .filter((b) => binCodes.get(b.id))
            .map((b) => (
              <LinkButton key={b.id} href={`/s/${binCodes.get(b.id)}`} tone={b.status === "SIGNALED" ? undefined : "primary"} sub={b.status === "SIGNALED" ? "Refill already requested" : "Open the bin to mark it empty and reorder"}>
                Reorder: {c.location.code} bin {b.label}
              </LinkButton>
            )),
        )}
        <AndonButton context={{ locationText: `Need: ${item.name}` }} />
        {user.perms.has("inventory.edit") && <LinkButton href={`/inventory/${item.id}`}>Item record</LinkButton>}
      </div>
    </Shell>
  );
}

async function WorkCenterPage({ user, wcId }: { user: SessionUser; wcId: string }) {
  const wc = await db.workCenter.findUniqueOrThrow({ where: { id: wcId }, include: { department: true, machines: true } });
  if (wc.facilityId !== user.facilityId) return <OtherFacility user={user} />;
  return (
    <Shell user={user} crumb={wc.name} andonContext={{ workCenterId: wc.id }}>
      <Header band="Work center" title={wc.name} sub={[wc.department?.name, wc.type.toLowerCase()].filter(Boolean).join(" · ")} />
      <div className="grid gap-3">
        <AndonButton context={{ workCenterId: wc.id }} />
        {wc.machines.map((m) => (
          <LinkButton key={m.id} href={`/machines/${m.id}`}>
            ⚙️ {m.name}
          </LinkButton>
        ))}
        <Empty>Job queues for this work center arrive in Phase 2 (production).</Empty>
      </div>
    </Shell>
  );
}

async function EmployeePage({ user, userId }: { user: SessionUser; userId: string }) {
  const emp = await db.user.findUniqueOrThrow({ where: { id: userId } });
  return (
    <Shell user={user} crumb={emp.name}>
      <Header band="Employee badge" title={emp.name} photo={emp.photo} />
      <div className="grid gap-3">
        {emp.id !== user.id ? (
          <LinkButton href="/login" tone="primary" sub={`Signs ${user.name} out`}>
            Sign in as {emp.name}
          </LinkButton>
        ) : (
          <p className="text-lg">That&apos;s you.</p>
        )}
        {user.perms.has("people.edit") && <LinkButton href={`/people/${emp.id}`}>View profile</LinkButton>}
      </div>
    </Shell>
  );
}

function OtherFacility({ user }: { user: SessionUser }) {
  return (
    <Shell user={user}>
      <Empty>This label belongs to another facility. Switch facility at the top of the screen to open it.</Empty>
    </Shell>
  );
}
