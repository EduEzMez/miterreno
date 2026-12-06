-- =========================================================
-- Mi Terreno — esquema para Supabase (Postgres)
-- Mismo modelo que usa la app hoy en localStorage.
-- Cada usuario ve sólo lo suyo (Row Level Security).
-- =========================================================

create table if not exists public.terrenos (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre        text not null,
  operacion     text,
  desarrollador text,
  ubicacion     text,
  anticipo      numeric(12,2) not null default 0,
  cuota_monto   numeric(12,2) not null check (cuota_monto > 0),
  cuotas_total  int not null check (cuotas_total > 0),
  primer_venc   date not null,
  tramos        jsonb not null default '[]'::jsonb,   -- cambios de valor: [{"desde":30,"monto":180}]
  created_at    timestamptz not null default now()
);

create table if not exists public.pagos (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  terreno_id  uuid not null references public.terrenos(id) on delete cascade,
  nro         int not null check (nro > 0),
  fecha       date not null,
  monto_usd   numeric(12,2) not null check (monto_usd > 0),
  recargo_usd numeric(12,2) not null default 0,   -- interés/recargo por atraso
  tc          numeric(12,2),             -- pesos pagados por cada dólar
  entidad     text,                      -- icbc, brubank, bna, mercadopago...
  recibo      text,
  nota        text,
  historico   boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists pagos_terreno_idx on public.pagos (terreno_id, nro);

create table if not exists public.preferencias (
  user_id       uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  settings      jsonb not null default '{}'::jsonb,
  quote_history jsonb not null default '[]'::jsonb,
  updated_at    timestamptz not null default now()
);

-- Historial de cotizaciones compartido (lo puede llenar un cron/Worker una vez por día)
create table if not exists public.cotizaciones (
  fecha     date not null,
  entidad   text not null,
  venta     numeric(12,2) not null,
  compra    numeric(12,2),
  fuente    text,
  primary key (fecha, entidad)
);

alter table public.terrenos     enable row level security;
alter table public.pagos        enable row level security;
alter table public.preferencias enable row level security;
alter table public.cotizaciones enable row level security;

create policy "terrenos propios" on public.terrenos     for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "pagos propios"    on public.pagos        for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "prefs propias"    on public.preferencias for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "cotizaciones lectura" on public.cotizaciones for select using (true);

-- Vista de resumen por terreno (útil para un dashboard o reportes)
create or replace view public.resumen_terrenos with (security_invoker = on) as
select t.id, t.nombre, t.cuotas_total, t.cuota_monto,
       t.anticipo + t.cuotas_total * t.cuota_monto                       as total_usd_sin_tramos,
       t.anticipo + coalesce(sum(p.monto_usd), 0)                         as pagado_usd,
       coalesce(sum(p.recargo_usd), 0)                                    as recargos_usd,
       count(distinct p.nro)                                              as cuotas_pagadas,
       (t.primer_venc + make_interval(months => t.cuotas_total - 1))::date as ultima_cuota
from public.terrenos t
left join public.pagos p on p.terreno_id = t.id
group by t.id;
