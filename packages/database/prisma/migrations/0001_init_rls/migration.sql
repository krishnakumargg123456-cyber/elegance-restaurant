-- SANJU Multi-Tenant PostgreSQL Row-Level Security Migration (Blueprint v2.0 Section 5.6)
-- Application database role must NOT be superuser and must NOT have BYPASSRLS.
-- Every API handler sets transaction-local context via:
--   SELECT set_config('app.restaurant_id', $1, true);

DO $$
DECLARE
  tenant_table text;
  tenant_tables text[] := ARRAY[
    'restaurant_legal_details',
    'restaurant_settings',
    'restaurant_members',
    'branches',
    'floors',
    'tables',
    'qr_codes',
    'menu_categories',
    'menu_items',
    'orders',
    'bills',
    'payments',
    'restaurant_payment_accounts',
    'subscriptions',
    'invoice_sequences'
  ];
BEGIN
  FOREACH tenant_table IN ARRAY tenant_tables
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tenant_table);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY;', tenant_table);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I;', tenant_table);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_policy ON %I USING (restaurant_id = current_setting(''app.restaurant_id'', true)) WITH CHECK (restaurant_id = current_setting(''app.restaurant_id'', true));',
      tenant_table
    );
  END LOOP;
END $$;
