import { requireUser } from "@/lib/auth";
import { Shell, PageTitle } from "@/components/Shell";
import { ItemForm } from "../ItemForm";

export default async function NewItem() {
  const user = await requireUser("inventory.edit");
  return (
    <Shell user={user}>
      <PageTitle>New item</PageTitle>
      <ItemForm user={user} item={null} />
    </Shell>
  );
}
