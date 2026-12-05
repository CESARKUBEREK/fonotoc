-- Pedidos de Fonotap dentro del proyecto Supabase DOrkesta.
-- Todo vive en el esquema «fonotap», separado de las tablas de Orkesta.
-- La web solo usa las funciones public.fonotap_*, ejecutables únicamente por service_role.

create schema if not exists fonotap;
revoke all on schema fonotap from public, anon, authenticated;

create sequence if not exists fonotap.order_number_seq start 1001;

create table fonotap.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('FT-' || nextval('fonotap.order_number_seq')::text),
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
comment on table fonotap.orders is 'Pedidos de la tienda Fonotap. cards guarda la configuración de cada tarjeta (puede incluir la clave Wi‑Fi: se borra 30 días después del envío, CGV art. 7).';
create index orders_status_idx on fonotap.orders (status, fulfillment_status, created_at desc);

create table fonotap.payment_events (
  id bigint generated always as identity primary key,
  provider text not null,
  event_id text not null,
  type text not null,
  order_id uuid references fonotap.orders (id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now(),
  unique (provider, event_id)
);
comment on table fonotap.payment_events is 'Avisos del proveedor de pagos. (provider, event_id) único: un mismo webhook no se procesa dos veces.';

alter table fonotap.orders enable row level security;
alter table fonotap.payment_events enable row level security;
revoke all on all tables in schema fonotap from public, anon, authenticated;
revoke all on all sequences in schema fonotap from public, anon, authenticated;

-- Al pagarse, el pedido pasa a fabricación (o a esperar la prueba del diseño).
create or replace function fonotap.orders_on_paid() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    new.fulfillment_status := case
      when new.product in ('perso1', 'perso3', 'eventos10', 'eventos25', 'eventos50') then 'awaiting_design'
      else 'in_production' end;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger orders_on_paid before update on fonotap.orders
for each row execute function fonotap.orders_on_paid();

-- ===== API para la web (solo service_role) =====

create or replace function public.fonotap_create_order(p jsonb)
returns table (id uuid, number text)
language sql security definer set search_path = '' as $$
  insert into fonotap.orders (lang, product, product_name, quantity, unit_amount, amount_total, currency, cards, email, business)
  values (p->>'lang', p->>'product', p->>'product_name', (p->>'quantity')::int, (p->>'unit_amount')::int,
          (p->>'amount_total')::int, coalesce(p->>'currency', 'eur'), p->'cards', p->>'email', p->>'business')
  returning orders.id, orders.number;
$$;

create or replace function public.fonotap_set_session(p_order uuid, p_session text)
returns void language sql security definer set search_path = '' as $$
  update fonotap.orders set provider_session_id = p_session where id = p_order;
$$;

-- Devuelve true si el evento es nuevo (y por tanto hay que aplicarlo).
create or replace function public.fonotap_record_event(p_provider text, p_event_id text, p_type text, p_order uuid, p_payload jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  insert into fonotap.payment_events (provider, event_id, type, order_id, payload)
  values (p_provider, p_event_id, p_type,
          (select o.id from fonotap.orders o where o.id = p_order), coalesce(p_payload, '{}'::jsonb))
  on conflict (provider, event_id) do nothing;
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- p_kind: paid | failed | expired. Un pedido pagado nunca vuelve atrás.
create or replace function public.fonotap_apply_payment(p_order uuid, p_kind text, p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_kind = 'paid' then
    update fonotap.orders set status = 'paid', paid_at = now(),
           email = coalesce(p->>'email', email), customer_name = p->>'name', phone = p->>'phone',
           shipping = p->'shipping', provider_payment_id = p->>'payment_id'
     where id = p_order and status in ('pending', 'failed', 'expired');
  elsif p_kind in ('failed', 'expired') then
    update fonotap.orders set status = p_kind where id = p_order and status = 'pending';
  end if;
end $$;

-- Datos que puede ver el cliente en la página de confirmación (sin datos de las tarjetas).
create or replace function public.fonotap_order_by_session(p_session text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('number', o.number, 'status', o.status, 'lang', o.lang, 'product', o.product,
           'product_name', o.product_name, 'quantity', o.quantity, 'amount_total', o.amount_total,
           'currency', o.currency, 'email', o.email,
           'cards', (select coalesce(jsonb_agg(jsonb_build_object('use', c->>'use')), '[]'::jsonb) from jsonb_array_elements(o.cards) c))
    from fonotap.orders o where o.provider_session_id = p_session;
$$;

-- Borrado de datos del chip (clave Wi‑Fi y contacto) 30 días después del envío (CGV art. 7).
create or replace function fonotap.purge_chip_data() returns int
language plpgsql set search_path = '' as $$
declare n int;
begin
  update fonotap.orders o
     set cards = (select jsonb_agg(case when c->>'use' = 'wifi' or (c->>'use' = 'visita' and c->'data'->>'variant' = 'chip')
                                        then jsonb_build_object('use', c->>'use', 'data', '{}'::jsonb, 'purged', true)
                                        else c end)
                    from jsonb_array_elements(o.cards) c)
   where o.shipped_at < now() - interval '30 days'
     and exists (select 1 from jsonb_array_elements(o.cards) c
                  where (c->>'use' = 'wifi' or (c->>'use' = 'visita' and c->'data'->>'variant' = 'chip'))
                    and not coalesce((c->>'purged')::boolean, false));
  get diagnostics n = row_count;
  return n;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.fonotap_create_order(jsonb)', 'public.fonotap_set_session(uuid, text)',
    'public.fonotap_record_event(text, text, text, uuid, jsonb)', 'public.fonotap_apply_payment(uuid, text, jsonb)',
    'public.fonotap_order_by_session(text)', 'fonotap.purge_chip_data()', 'fonotap.orders_on_paid()']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'public.fonotap_create_order(jsonb)', 'public.fonotap_set_session(uuid, text)',
    'public.fonotap_record_event(text, text, text, uuid, jsonb)', 'public.fonotap_apply_payment(uuid, text, jsonb)',
    'public.fonotap_order_by_session(text)']
  loop
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- Tarea diaria de borrado (04:10 UTC).
select cron.schedule('fonotap-purge-chip-data', '10 4 * * *', 'select fonotap.purge_chip_data()');
