import type { SessionUser } from "@/lib/auth";
import { canExport, type ExportKind } from "@/lib/exports";

/** "Export to Excel" button; shows only to roles that may export this page. */
export function ExportLink({ user, kind, days }: { user: SessionUser; kind: ExportKind; days?: number }) {
  if (!canExport(user.perms, kind)) return null;
  // A plain link, not next/link: this is a file, and it must not be fetched ahead of time.
  return (
    <a href={`/api/export/${kind}${days ? `?days=${days}` : ""}`} download className="btn-secondary">
      Export to Excel
    </a>
  );
}
