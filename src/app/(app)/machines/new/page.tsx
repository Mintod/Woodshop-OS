import { requireUser } from "@/lib/auth";
import { Shell, PageTitle } from "@/components/Shell";
import { MachineForm } from "../MachineForm";

export default async function NewMachine() {
  const user = await requireUser("machines.edit");
  return (
    <Shell user={user}>
      <PageTitle>New machine</PageTitle>
      <MachineForm user={user} machine={null} />
    </Shell>
  );
}
