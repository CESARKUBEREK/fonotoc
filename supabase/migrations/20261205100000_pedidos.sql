-- Pedidos y eventos de pago de Fonotap.
-- Solo el servidor (clave de servicio) lee y escribe: RLS activado y sin políticas.

create sequence if not exists public.order_number_seq start 1001;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('FT-' || nextval('public.order_number_seq')::text),
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'failed', 'expired', 'canceled', 'refunded')),
  fulfillment_status text not null default 'new'
    check (fulfillment_status in ('new', 'awaiting_design', 'in_production', 'shipped', 'delivered', 'canceled')),
  lang text not null check (lang in ('es', 'fr')),
  product text not null,
  product_name text not null,
  quantity int not null check (quantity between 1 and 10),
  unit_amount int not null check (unit_amount > 0),
  amount_total int not null check (amount_total > 0),
  currency text not null default 'eur',
  cards jsonb not null,
  email text,
  customer_name text,
  business text,
  phone text,
  shipping jsonb,
  tracking_number text,
  provider text not null default 'stripe',
  provider_session_id text unique,
  provider_payment_id text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz,
  shipped_at timestamptz
);

comment on table public.orders is 'Pedidos de la tienda. cards guarda la configuración de cada tarjeta (puede incluir la clave Wi‑Fi: se borra 30 días después del envío, CGV art. 7).';

create index orders_status_idx on public.orders (status, fulfillment_status, created_at desc);

create table public.payment_events (
  id bigint generated always as identity primary key,
  provider text not null,
  event_id text not null,
  type text not null,
  order_id uuid references public.orders (id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now(),
  unique (provider, event_id)
);

comment on table public.payment_events is 'Eventos recibidos del proveedor de pagos. La unicidad (provider, event_id) evita procesar dos veces el mismo webhook.';

alter table public.orders enable row level security;
alter table public.payment_events enable row level security;
revoke all on public.orders, public.payment_events from anon, authenticated;
revoke all on sequence public.order_number_seq from anon, authenticated;

-- Los pedidos pagados de tarjetas personalizadas o de eventos esperan la prueba del diseño.
create or replace function public.orders_on_paid() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    new.fulfillment_status := case
      when new.product in ('perso1', 'perso3', 'eventos10', 'eventos25', 'eventos50') then 'awaiting_design'
      else 'in_production' end;
  end if;
  return new;
end $$;

create trigger orders_on_paid before update on public.orders
for each row execute function public.orders_on_paid();

-- Borrado de datos del chip (clave Wi‑Fi y contacto) 30 días después del envío (CGV art. 7).
create or replace function public.purge_chip_data() returns int
language plpgsql set search_path = '' as $$
declare n int;
begin
  update public.orders o
     set cards = (
       select jsonb_agg(case when c->>'use' in ('wifi') or (c->>'use' = 'visita' and c->'data'->>'variant' = 'chip')
                             then jsonb_build_object('use', c->>'use', 'data', '{}'::jsonb, 'purged', true)
                             else c end)
       from jsonb_array_elements(o.cards) c),
         updated_at = now()
   where o.shipped_at < now() - interval '30 days'
     and exists (select 1 from jsonb_array_elements(o.cards) c
                  where (c->>'use' = 'wifi' or (c->>'use' = 'visita' and c->'data'->>'variant' = 'chip'))
                    and not coalesce((c->>'purged')::boolean, false));
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.purge_chip_data() from public, anon, authenticated;
