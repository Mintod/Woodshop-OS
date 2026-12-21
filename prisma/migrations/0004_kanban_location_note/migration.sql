-- Free-text "where it is" on a kanban card, so cards work before shelf locations are set up.
ALTER TABLE "KanbanCard" ADD COLUMN "locationNote" TEXT;
