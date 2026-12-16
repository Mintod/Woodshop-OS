-- DAT-1 / DAT-3: the audit log and the inventory ledger are append-only.
-- Any UPDATE or DELETE is rejected by the database itself, whatever the app does.
CREATE OR REPLACE FUNCTION shop_os_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_log_append_only ON "AuditLog";
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION shop_os_append_only();

DROP TRIGGER IF EXISTS inventory_ledger_append_only ON "InventoryTransaction";
CREATE TRIGGER inventory_ledger_append_only BEFORE UPDATE OR DELETE ON "InventoryTransaction"
  FOR EACH ROW EXECUTE FUNCTION shop_os_append_only();
