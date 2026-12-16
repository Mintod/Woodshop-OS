import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/auth";
import type { Item } from "@prisma/client";
import { saveItem } from "./actions";
import { CATEGORIES } from "@/lib/constants";

const UOMS = ["each", "box", "case", "board ft", "sheet", "gallon", "quart", "roll", "pair", "set", "lb", "ft"];

export async function ItemForm({ user, item }: { user: SessionUser; item: Item | null }) {
  const suppliers = await db.supplier.findMany({ where: { companyId: user.companyId }, orderBy: { name: "asc" } });
  return (
    <form action={saveItem} className="card grid max-w-3xl gap-4 sm:grid-cols-2">
      {item && <input type="hidden" name="id" value={item.id} />}
      <div>
        <label className="label">Item code</label>
        <input name="code" className="input uppercase" required defaultValue={item?.code ?? ""} placeholder="HW-SCR-125" />
      </div>
      <div>
        <label className="label">Name</label>
        <input name="name" className="input" required defaultValue={item?.name ?? ""} placeholder={'#8 x 1-1/4" pocket screw'} />
      </div>
      <div>
        <label className="label">Category</label>
        <select name="category" className="input" defaultValue={item?.category ?? "Hardware"}>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Unit</label>
        <select name="uom" className="input" defaultValue={item?.uom ?? "each"}>
          {UOMS.map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Stocking type</label>
        <select name="stockingType" className="input" defaultValue={item?.stockingType ?? "MIN_MAX"}>
          <option value="KANBAN">Kanban two-bin</option>
          <option value="MIN_MAX">Min / max</option>
          <option value="LUMBER">Lumber (Phase 2+)</option>
          <option value="SHEET">Sheet goods</option>
          <option value="MAKE_TO_JOB">Make to job</option>
          <option value="NON_STOCK">Non-stock</option>
        </select>
      </div>
      <div>
        <label className="label">Default supplier</label>
        <select name="defaultSupplierId" className="input" defaultValue={item?.defaultSupplierId ?? ""}>
          <option value="">None</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">Supplier SKU</label>
        <input name="supplierSku" className="input" defaultValue={item?.supplierSku ?? ""} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label">Unit cost ($)</label>
          <input name="unitCost" type="number" step="any" className="input" defaultValue={item?.unitCost?.toString() ?? ""} />
        </div>
        <div>
          <label className="label">Lead time (days)</label>
          <input name="leadTimeDays" type="number" className="input" defaultValue={item?.leadTimeDays ?? ""} />
        </div>
      </div>
      <label className="flex items-center gap-2">
        <input type="checkbox" name="hazardous" defaultChecked={item?.hazardous} /> Hazardous (finishes, solvents)
      </label>
      <div className="sm:col-span-2">
        <label className="label">Notes</label>
        <input name="notes" className="input" defaultValue={item?.notes ?? ""} />
      </div>
      <div className="sm:col-span-2">
        <button className="btn">{item ? "Save item" : "Create item"}</button>
      </div>
    </form>
  );
}
