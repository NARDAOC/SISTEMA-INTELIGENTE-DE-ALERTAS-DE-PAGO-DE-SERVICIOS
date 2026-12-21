-- Sistema Inteligente de Alertas de Pago de Servicios — esquema para Supabase.
-- Ejecutar en: Supabase > SQL Editor > New query > Run.
--
-- Cada orden y cada recibo se guarda como un documento JSON (columna data).
-- Los PDFs (recibos, órdenes, conformidades firmadas) van al bucket de Storage "sia-documentos".

create table if not exists public.sia_ordenes (
  id          text primary key,
  data        jsonb not null,
  updated_at  timestamptz not null default now()
);

create table if not exists public.sia_recibos (
  id          text primary key,
  data        jsonb not null,
  updated_at  timestamptz not null default now()
);

-- Índices útiles para consultas/reportes directos en SQL
create index if not exists sia_recibos_orden_idx  on public.sia_recibos ((data->>'ordenId'));
create index if not exists sia_recibos_etapa_idx  on public.sia_recibos ((data->>'etapa'));
create index if not exists sia_ordenes_sumin_idx  on public.sia_ordenes ((data->>'suministro'));

-- Vista de consulta: recibos con su orden
create or replace view public.sia_v_recibos as
select r.id,
       r.data->>'numero'            as recibo,
       o.data->>'numero'            as orden,
       o.data->>'proveedor'         as proveedor,
       r.data->>'periodo'           as periodo,
       (r.data->>'fechaEmision')::date     as fecha_emision,
       (r.data->>'fechaVencimiento')::date as fecha_vencimiento,
       (r.data->>'monto')::numeric  as monto,
       r.data->>'etapa'             as etapa
from public.sia_recibos r
left join public.sia_ordenes o on o.id = r.data->>'ordenId';

-- Bucket para los PDFs
insert into storage.buckets (id, name, public)
values ('sia-documentos', 'sia-documentos', false)
on conflict (id) do nothing;

-- ============================================================
-- SEGURIDAD — SOLO PARA DEMOSTRACIÓN
-- Estas políticas permiten leer/escribir con la clave "anon".
-- Para uso real: activar Supabase Auth (correo corporativo) y
-- cambiar "to anon, authenticated" por "to authenticated".
-- ============================================================
alter table public.sia_ordenes enable row level security;
alter table public.sia_recibos enable row level security;

drop policy if exists sia_ordenes_demo on public.sia_ordenes;
create policy sia_ordenes_demo on public.sia_ordenes for all to anon, authenticated using (true) with check (true);

drop policy if exists sia_recibos_demo on public.sia_recibos;
create policy sia_recibos_demo on public.sia_recibos for all to anon, authenticated using (true) with check (true);

drop policy if exists sia_docs_demo on storage.objects;
create policy sia_docs_demo on storage.objects for all to anon, authenticated
  using (bucket_id = 'sia-documentos') with check (bucket_id = 'sia-documentos');
