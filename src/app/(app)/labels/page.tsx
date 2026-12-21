import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { normalizeCode } from "@/lib/qr";
import { Shell, PageTitle } from "@/components/Shell";
import { replaceLabel } from "./actions";
import { LabelMaker } from "./LabelMaker";

const TYPES = [
  { key: "BIN", label: "Kanban bins" },
  { key: "LOC", label: "Locations" },
  { key: "MCH", label: "Machines" },
  { key: "SOP", label: "SOPs" },
  { key: "ITM", label: "Items" },
  { key: "WC", label: "Work centers / benches / booths" },
  { key: "EMP", label: "Employee badges" },
];

/** Screen 19: make free-text labels, or batch print QR labels for records by type and location. */
export default async function LabelsPage({ searchParams }: { searchParams: Promise<{ tab?: string; type?: string; code?: string; err?: string }> }) {
  const user = await requireUser("labels.print");
  const sp = await searchParams;
  const qrTab = sp.tab === "qr" || !!(sp.type || sp.code || sp.err); // links from other pages land on the QR tab
  const tabs = (
    <div className="mb-4 flex gap-2">
      {[
        { href: "/labels", name: "Make a label", on: !qrTab },
        { href: "/labels?tab=qr", name: "QR labels", on: qrTab },
      ].map((t) => (
        <Link key={t.href} href={t.href} aria-current={t.on ? "page" : undefined} className={`flex min-h-[44px] items-center rounded-lg px-4 font-semibold ${t.on ? "bg-slate-900 text-white" : "border border-slate-300 bg-white text-slate-800"}`}>
          {t.name}
        </Link>
      ))}
    </div>
  );
  if (!qrTab)
    return (
      <Shell user={user}>
        <PageTitle sub="Type what you want it to say and print it, for shelves, racks, drawers and tool spots.">Labels</PageTitle>
        {tabs}
        <LabelMaker />
      </Shell>
    );
  const zones = await db.location.findMany({ where: { facilityId: user.facilityId, archivedAt: null }, orderBy: { code: "asc" } });
  const lookup = sp.code ? await db.qrCode.findUnique({ where: { shortId: normalizeCode(sp.code) } }) : null;
  return (
    <Shell user={user}>
      <PageTitle sub="Prints from any computer. QR codes hold only a permanent ID, so moving a bin or changing its min/max never needs a new label.">Labels</PageTitle>
      {tabs}
      <form action="/labels/print" target="_blank" className="card mb-6 grid max-w-2xl gap-3 sm:grid-cols-2">
        <div>
          <label className="label">What</label>
          <select name="type" className="input" defaultValue={sp.type ?? "BIN"}>
            {TYPES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Label stock</label>
          <select name="format" className="input" defaultValue="5163">
            <option value="5163">Avery 5163 (2 × 4 in, 10 per sheet)</option>
            <option value="5161">Avery 5161 (1 × 4 in, 20 per sheet)</option>
            <option value="4x6">4 × 6 in thermal</option>
          </select>
        </div>
        <div>
          <label className="label">Only locations starting with (bins and locations)</label>
          <select name="prefix" className="input">
            <option value="">All</option>
            {zones.map((z) => (
              <option key={z.id} value={z.code}>
                {z.code}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Skip label spots already used on the sheet</label>
          <input name="skip" type="number" min="0" max="19" defaultValue="0" className="input" />
        </div>
        <div className="sm:col-span-2">
          <button className="btn">Open print sheet</button>
        </div>
      </form>

      <form action={replaceLabel} className="card max-w-2xl space-y-3">
        <h2 className="text-xl font-bold">Replace a lost or damaged label</h2>
        <p className="text-slate-600">The old code stops working and shows a &quot;label replaced&quot; notice pointing to the new one.</p>
        {sp.err && <p className="text-hold">That code wasn&apos;t found or is already retired.</p>}
        {lookup && (
          <p>
            {lookup.shortId} is a {lookup.type} label ({lookup.status}).{" "}
            <Link className="text-raw underline" href={`/s/${lookup.shortId}`}>
              Open it
            </Link>
          </p>
        )}
        <div className="flex gap-2">
          <input name="code" className="input uppercase" placeholder="e.g. BIN-7KQ2M" defaultValue={sp.code ?? ""} required />
          <button className="btn-danger">Replace and print</button>
        </div>
      </form>
    </Shell>
  );
}
