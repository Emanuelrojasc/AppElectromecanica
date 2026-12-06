-- §4.9 · paso 18 · migración "storage" --------------------------------------------------------
insert into storage.buckets (id, name, public) values
  ('order-photos', 'order-photos', false), ('signatures', 'signatures', false),
  ('expense-receipts', 'expense-receipts', false), ('reports', 'reports', false),
  ('quotes', 'quotes', false), ('org-assets', 'org-assets', false), ('imports', 'imports', false)
on conflict (id) do nothing;
-- Regla común: el primer segmento de la ruta es el organization_id: (storage.foldername(name))[1]::uuid
create policy storage_org_assets_read on storage.objects for select to authenticated
  using (bucket_id = 'org-assets' and (storage.foldername(name))[1]::uuid in (select public.auth_org_ids()));
create policy storage_org_assets_write on storage.objects for insert to authenticated
  with check (bucket_id = 'org-assets' and (storage.foldername(name))[1]::uuid in (select public.auth_orgs_with('org.settings')));
create policy storage_imports_rw on storage.objects for all to authenticated
  using (bucket_id = 'imports' and (storage.foldername(name))[1]::uuid in (select public.auth_orgs_with('imports.run')))
  with check (bucket_id = 'imports' and (storage.foldername(name))[1]::uuid in (select public.auth_orgs_with('imports.run')));
-- 'reports' y 'quotes': ninguna política de escritura para authenticated (solo el servidor con service role escribe
--   PDFs inmutables). Lectura: personal con reports.view_all de la org; rutas {org}/{client_id}/… legibles por P3.
-- 'order-photos', 'signatures', 'expense-receipts': las políticas detalladas llegan en los pasos 45, 48 y 58
--   (técnico asignado escribe en {org}/{work_order_id}/…; lectura con orders.view_all, asignación o P3).
-- No hay UPDATE ni DELETE para authenticated en ningún bucket: los archivos son inmutables.
