import { requireUser } from "@/lib/auth";
import { PrintSheet } from "./PrintSheet";

/** Print sheet for labels typed into the label maker. Export = the browser's Save as PDF. */
export default async function PrintCustomLabels() {
  await requireUser("labels.print");
  return <PrintSheet />;
}
