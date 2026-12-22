-- Optional SOP for a kanban card (how to order, refill or use the item).
ALTER TABLE "KanbanCard" ADD COLUMN "sopId" TEXT;
ALTER TABLE "KanbanCard" ADD CONSTRAINT "KanbanCard_sopId_fkey" FOREIGN KEY ("sopId") REFERENCES "Sop"("id") ON DELETE SET NULL ON UPDATE CASCADE;
