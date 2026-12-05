-- Espacio cliente de Fonotap: tarjetas con enlace editable, acceso por enlace enviado por email.
-- Todo en el esquema «fonotap»; la web solo usa las funciones public.fonotap_*, ejecutables
-- únicamente por service_role. Los tokens y las sesiones se guardan solo como hash SHA-256.

-- ===== Tarjetas =====
-- Cada tarjeta configurada en un pedido pagado tiene un código corto. El chip y el QR llevan
-- https://fonotap.com/t/<código>; la web redirige al destino actual, que el cliente puede cambiar.
-- Excepciones (no editables desde la web): Wi‑Fi y visita «contacto en el chip», cuyos datos van
-- grabados en el chip y en el QR.

create table fonotap.cards (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z2-9]{8}$'),
  order_id uuid not null references fonotap.orders (id) on delete cascade,
  position int not null,
  use text not null,
  data jsonb not null default '{}'::jsonb,
  editable boolean not null default true,
  active boolean not null default true,
  scans int not null default 0,
  last_scan_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, position)
);
comment on table fonotap.cards is 'Tarjetas vendidas. code va grabado en el chip y en el QR (fonotap.com/t/<code>). data = destino editable por el cliente.';
create index cards_order_idx on fonotap.cards (order_id);

create table fonotap.login_tokens (
  token_hash text primary key,
  email text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
create index login_tokens_email_idx on fonotap.login_tokens (email, created_at desc);

create table fonotap.sessions (
  token_hash text primary key,
  email text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_seen_at timestamptz not null default now()
);

alter table fonotap.cards enable row level security;
alter table fonotap.login_tokens enable row level security;
alter table fonotap.sessions enable row level security;
revoke all on fonotap.cards, fonotap.login_tokens, fonotap.sessions from public, anon, authenticated;

-- Código de 8 caracteres sin letras ni cifras que se confundan (sin 0, 1, i, l, o).
create or replace function fonotap.new_card_code() returns text
language plpgsql set search_path = '' as $$
declare
  alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
  b bytea; c text; i int;
begin
  loop
    b := extensions.gen_random_bytes(8);
    c := '';
    for i in 0..7 loop
      c := c || substr(alphabet, (get_byte(b, i) % length(alphabet)) + 1, 1);
    end loop;
    exit when not exists (select 1 from fonotap.cards where code = c);
  end loop;
  return c;
end $$;

-- Crea las tarjetas de un pedido (idempotente). Wi‑Fi: solo el nombre de la red, nunca la clave.
create or replace function fonotap.create_cards(p_order uuid) returns int
language plpgsql set search_path = '' as $$
declare n int;
begin
  insert into fonotap.cards (code, order_id, position, use, data, editable)
  select fonotap.new_card_code(), o.id, (c.ord - 1)::int, c.card->>'use',
         case when c.card->>'use' = 'wifi' then jsonb_strip_nulls(jsonb_build_object('ssid', c.card->'data'->>'ssid'))
              when c.card->>'use' = 'visita' and c.card->'data'->>'variant' = 'chip' then '{}'::jsonb
              else coalesce(c.card->'data', '{}'::jsonb) - 'notes' end,
         not (c.card->>'use' = 'wifi' or (c.card->>'use' = 'visita' and c.card->'data'->>'variant' = 'chip'))
    from fonotap.orders o
    cross join lateral jsonb_array_elements(o.cards) with ordinality as c(card, ord)
   where o.id = p_order and o.status = 'paid'
  on conflict (order_id, position) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function fonotap.orders_create_cards() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    perform fonotap.create_cards(new.id);
  end if;
  return null;
end $$;
create trigger orders_create_cards after update on fonotap.orders
for each row execute function fonotap.orders_create_cards();

-- Pedidos ya pagados antes de esta migración.
select fonotap.create_cards(id) from fonotap.orders where status = 'paid';

-- ===== API para la web (solo service_role) =====

-- Pide un enlace de acceso. Devuelve 'ok' si hay que enviar el email, 'unknown' si el email no
-- tiene pedidos pagados y 'limited' si se pidieron demasiados enlaces. La web responde igual en
-- los tres casos, para no revelar qué emails son clientes.
create or replace function public.fonotap_login_request(p_email text, p_token_hash text)
returns text language plpgsql security definer set search_path = '' as $$
declare e text := lower(trim(p_email));
begin
  if not exists (select 1 from fonotap.orders where lower(email) = e and status in ('paid', 'refunded')) then
    return 'unknown';
  end if;
  if (select count(*) from fonotap.login_tokens where email = e and created_at > now() - interval '1 hour') >= 5 then
    return 'limited';
  end if;
  insert into fonotap.login_tokens (token_hash, email, expires_at) values (p_token_hash, e, now() + interval '20 minutes');
  return 'ok';
end $$;

-- Canjea el enlace (una sola vez) y abre una sesión de 30 días. Devuelve el email o null.
create or replace function public.fonotap_login_verify(p_token_hash text, p_session_hash text)
returns text language plpgsql security definer set search_path = '' as $$
declare e text;
begin
  update fonotap.login_tokens set used_at = now()
   where token_hash = p_token_hash and used_at is null and expires_at > now()
  returning email into e;
  if e is null then return null; end if;
  insert into fonotap.sessions (token_hash, email, expires_at) values (p_session_hash, e, now() + interval '30 days');
  return e;
end $$;

create or replace function public.fonotap_session_email(p_session_hash text)
returns text language sql security definer set search_path = '' as $$
  update fonotap.sessions set last_seen_at = now()
   where token_hash = p_session_hash and expires_at > now()
  returning email;
$$;

create or replace function public.fonotap_logout(p_session_hash text)
returns void language sql security definer set search_path = '' as $$
  delete from fonotap.sessions where token_hash = p_session_hash;
$$;

-- Pedidos y tarjetas del cliente.
create or replace function public.fonotap_account(p_email text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'email', lower(p_email),
    'orders', coalesce((select jsonb_agg(jsonb_build_object(
        'number', o.number, 'created_at', o.created_at, 'status', o.status,
        'fulfillment_status', o.fulfillment_status, 'product_name', o.product_name,
        'quantity', o.quantity, 'amount_total', o.amount_total, 'currency', o.currency,
        'tracking_number', o.tracking_number) order by o.created_at desc)
      from fonotap.orders o where lower(o.email) = lower(p_email) and o.status in ('paid', 'refunded')), '[]'::jsonb),
    'cards', coalesce((select jsonb_agg(jsonb_build_object(
        'code', c.code, 'use', c.use, 'data', c.data, 'editable', c.editable, 'active', c.active,
        'scans', c.scans, 'last_scan_at', c.last_scan_at, 'updated_at', c.updated_at,
        'order_number', o.number, 'product_name', o.product_name, 'quantity', o.quantity,
        'fulfillment_status', o.fulfillment_status) order by o.created_at desc, c.position)
      from fonotap.cards c join fonotap.orders o on o.id = c.order_id
      where lower(o.email) = lower(p_email) and o.status = 'paid'), '[]'::jsonb));
$$;

-- Cambia el destino de una tarjeta del cliente. Devuelve la tarjeta o null si no es suya o no es editable.
-- p_data ya viene validado por la web (lib/catalog.js).
create or replace function public.fonotap_card_update(p_email text, p_code text, p_use text, p_data jsonb)
returns jsonb language sql security definer set search_path = '' as $$
  -- La foto (solo tarjetas de visita personalizadas) la pone el equipo y se conserva.
  update fonotap.cards c set data = p_data || jsonb_strip_nulls(jsonb_build_object('photo', c.data->'photo')), updated_at = now()
    from fonotap.orders o
   where c.code = p_code and c.use = p_use and o.id = c.order_id and lower(o.email) = lower(p_email)
     and o.status = 'paid' and c.editable
  returning jsonb_build_object('code', c.code, 'use', c.use, 'data', c.data, 'updated_at', c.updated_at);
$$;

-- Lo que necesita /t/<código> para redirigir o mostrar la ficha. Cuenta la lectura.
create or replace function public.fonotap_card_public(p_code text)
returns jsonb language sql security definer set search_path = '' as $$
  update fonotap.cards c set scans = scans + 1, last_scan_at = now()
    from fonotap.orders o
   where c.code = p_code and o.id = c.order_id and o.status = 'paid'
  returning jsonb_build_object('use', c.use, 'data', c.data, 'active', c.active, 'lang', o.lang);
$$;

-- Limpieza diaria de enlaces y sesiones caducados.
create or replace function fonotap.purge_auth() returns void
language sql set search_path = '' as $$
  delete from fonotap.login_tokens where expires_at < now() - interval '1 day';
  delete from fonotap.sessions where expires_at < now();
$$;
select cron.schedule('fonotap-purge-auth', '20 4 * * *', 'select fonotap.purge_auth()');

do $$
declare f text;
begin
  foreach f in array array[
    'public.fonotap_login_request(text, text)', 'public.fonotap_login_verify(text, text)',
    'public.fonotap_session_email(text)', 'public.fonotap_logout(text)', 'public.fonotap_account(text)',
    'public.fonotap_card_update(text, text, text, jsonb)', 'public.fonotap_card_public(text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
