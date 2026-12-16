import { requireUser } from "@/lib/auth";
import { Shell, PageTitle } from "@/components/Shell";
import { CardForm } from "../CardForm";

export default async function NewCard({ searchParams }: { searchParams: Promise<{ item?: string; loc?: string }> }) {
  const user = await requireUser("kanban.edit");
  const sp = await searchParams;
  return (
    <Shell user={user}>
      <PageTitle sub="Each bin gets its own QR label. When one is empty, a builder scans it and keeps using the other.">New kanban card</PageTitle>
      <CardForm user={user} card={null} defaults={{ itemId: sp.item, locationId: sp.loc }} />
    </Shell>
  );
}
