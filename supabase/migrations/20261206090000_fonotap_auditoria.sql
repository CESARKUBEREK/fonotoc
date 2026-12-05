-- Mejoras tras la auditoría del 5/12/2026:
--   1. Pedidos pagados con envío fuera de zona (Canarias, Ceuta, Melilla, DROM-COM): reembolsados y anulados.
--   2. Límite de peticiones por IP (pago, contacto, denuncias). Solo se guarda un hash de la IP.
--   3. Mensajes del formulario de contacto.
--   4. Control de los destinos de /t/: dominios bloqueados, revisión de destinos nuevos y denuncias.
-- Todo en el esquema «fonotap»; la web solo usa funciones public.fonotap_*, ejecutables por service_role.

-- ===== 1. Reembolso por zona de envío =====
-- p_kind: paid | failed | expired | refunded. Un pedido pagado nunca vuelve atrás.
-- 'refunded': la web ya devolvió el dinero (envío fuera de zona); el pedido no pasa a fabricación
-- ni crea tarjetas, porque nunca llega a 'paid'.
create or replace function public.fonotap_apply_payment(p_order uuid, p_kind text, p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_kind = 'paid' then
    update fonotap.orders set status = 'paid', paid_at = now(),
           email = coalesce(p->>'email', email), customer_name = p->>'name', phone = p->>'phone',
           shipping = p->'shipping', provider_payment_id = p->>'payment_id'
     where id = p_order and status in ('pending', 'failed', 'expired');
  elsif p_kind = 'refunded' then
    update fonotap.orders set status = 'refunded', fulfillment_status = 'canceled',
           email = coalesce(p->>'email', email), customer_name = p->>'name', phone = p->>'phone',
           shipping = p->'shipping', provider_payment_id = p->>'payment_id',
           notes = concat_ws(' · ', notes, p->>'reason')
     where id = p_order and status in ('pending', 'failed', 'expired');
  elsif p_kind in ('failed', 'expired') then
    update fonotap.orders set status = p_kind where id = p_order and status = 'pending';
  end if;
end $$;

-- ===== 2. Límite de peticiones =====
create table if not exists fonotap.rate_hits (
  bucket text not null,          -- p. ej. 'checkout:<hash de la IP>'
  hit_at timestamptz not null default now()
);
create index if not exists rate_hits_bucket_idx on fonotap.rate_hits (bucket, hit_at desc);
alter table fonotap.rate_hits enable row level security;
revoke all on fonotap.rate_hits from public, anon, authenticated;

-- Apunta una petición y devuelve true si sigue dentro del límite (p_max en p_window_s segundos).
create or replace function public.fonotap_rate_hit(p_bucket text, p_window_s int, p_max int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  select count(*) into n from fonotap.rate_hits
   where bucket = p_bucket and hit_at > now() - make_interval(secs => p_window_s);
  if n >= p_max then return false; end if;
  insert into fonotap.rate_hits (bucket) values (p_bucket);
  return true;
end $$;

-- ===== 3. Mensajes de contacto =====
create table if not exists fonotap.contact_messages (
  id uuid primary key default gen_random_uuid(),
  lang text not null check (lang in ('es', 'fr')),
  name text not null,
  email text not null,
  business text,
  phone text,
  topic text,
  message text not null,
  emailed boolean not null default false,
  created_at timestamptz not null default now()
);
comment on table fonotap.contact_messages is 'Formulario de contacto de fonotap.com. Copia de lo que se envía por email a contact@fonotap.com. Se borra a los 2 años.';
alter table fonotap.contact_messages enable row level security;
revoke all on fonotap.contact_messages from public, anon, authenticated;

create or replace function public.fonotap_contact_create(p jsonb)
returns uuid language sql security definer set search_path = '' as $$
  insert into fonotap.contact_messages (lang, name, email, business, phone, topic, message, emailed)
  values (p->>'lang', p->>'name', p->>'email', p->>'business', p->>'phone', p->>'topic', p->>'message',
          coalesce((p->>'emailed')::boolean, false))
  returning id;
$$;

-- ===== 4. Control de destinos de /t/ =====
-- Dominios bloqueados que añade el equipo (además de la lista fija de lib/destinos-control.js).
-- Un dominio bloquea también sus subdominios.
create table if not exists fonotap.blocked_domains (
  domain text primary key check (domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  reason text,
  created_at timestamptz not null default now()
);
alter table fonotap.blocked_domains enable row level security;
revoke all on fonotap.blocked_domains from public, anon, authenticated;

-- Revisión del destino: 'approved' redirige directamente; 'pending' muestra antes una página
-- intermedia con el dominio de destino y el botón «Denunciar»; 'blocked' no redirige.
alter table fonotap.cards add column if not exists review_status text not null default 'approved'
  check (review_status in ('approved', 'pending', 'blocked'));
alter table fonotap.cards add column if not exists reviewed_at timestamptz;
create index if not exists cards_review_idx on fonotap.cards (review_status) where review_status <> 'approved';

create table if not exists fonotap.card_reports (
  id bigint generated always as identity primary key,
  card_id uuid not null references fonotap.cards (id) on delete cascade,
  reason text not null check (reason in ('fraude', 'contenido', 'no_funciona', 'otro')),
  message text,
  email text,
  ip_hash text,
  created_at timestamptz not null default now()
);
create index if not exists card_reports_card_idx on fonotap.card_reports (card_id, created_at desc);
alter table fonotap.card_reports enable row level security;
revoke all on fonotap.card_reports from public, anon, authenticated;

-- Lista de dominios bloqueados por el equipo.
create or replace function public.fonotap_blocked_domains()
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(domain), '{}') from fonotap.blocked_domains;
$$;

-- /t/<código>: ahora devuelve también el estado de revisión.
create or replace function public.fonotap_card_public(p_code text)
returns jsonb language sql security definer set search_path = '' as $$
  update fonotap.cards c set scans = scans + 1, last_scan_at = now()
    from fonotap.orders o
   where c.code = p_code and o.id = c.order_id and o.status = 'paid'
  returning jsonb_build_object('use', c.use, 'data', c.data, 'active', c.active, 'lang', o.lang,
                               'review_status', c.review_status);
$$;

-- Cambio de destino desde el espacio cliente. p_review lo decide la web (lib/destinos-control.js):
-- 'approved' si el dominio es de confianza, 'pending' si es nuevo. Un destino bloqueado por el
-- equipo ('blocked') no lo puede desbloquear el cliente.
drop function if exists public.fonotap_card_update(text, text, text, jsonb);
create or replace function public.fonotap_card_update(p_email text, p_code text, p_use text, p_data jsonb, p_review text default 'approved')
returns jsonb language sql security definer set search_path = '' as $$
  -- La foto (solo tarjetas de visita personalizadas) la pone el equipo y se conserva.
  update fonotap.cards c set data = p_data || jsonb_strip_nulls(jsonb_build_object('photo', c.data->'photo')),
         updated_at = now(),
         review_status = case when c.review_status = 'blocked' then 'blocked'
                              when p_review in ('approved', 'pending') then p_review else 'pending' end,
         reviewed_at = case when p_review = 'approved' and c.review_status <> 'blocked' then now() else c.reviewed_at end
    from fonotap.orders o
   where c.code = p_code and c.use = p_use and o.id = c.order_id and lower(o.email) = lower(p_email)
     and o.status = 'paid' and c.editable
  returning jsonb_build_object('code', c.code, 'use', c.use, 'data', c.data, 'updated_at', c.updated_at,
                               'review_status', c.review_status);
$$;

-- Denuncia de una tarjeta. Con 3 denuncias de IP distintas en 7 días, la tarjeta pasa a revisión
-- (página intermedia) hasta que el equipo la apruebe o la bloquee.
create or replace function public.fonotap_card_report(p_code text, p_reason text, p_message text, p_email text, p_ip_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c_id uuid; n int; flagged boolean := false;
begin
  select id into c_id from fonotap.cards where code = p_code;
  if c_id is null then return null; end if;
  insert into fonotap.card_reports (card_id, reason, message, email, ip_hash)
  values (c_id, p_reason, left(p_message, 2000), left(p_email, 200), p_ip_hash);
  select count(distinct ip_hash) into n from fonotap.card_reports
   where card_id = c_id and created_at > now() - interval '7 days';
  if n >= 3 then
    update fonotap.cards set review_status = 'pending' where id = c_id and review_status = 'approved';
    flagged := found;
  end if;
  return jsonb_build_object('reports', n, 'flagged', flagged);
end $$;

-- Para el equipo (SQL editor de Supabase):
--   select * from fonotap.cards_to_review;                         -- destinos pendientes y denuncias
--   select fonotap.review_card('abcd2345', 'approved');            -- o 'blocked'
--   insert into fonotap.blocked_domains (domain, reason) values ('ejemplo.com', 'phishing');
create or replace view fonotap.cards_to_review as
  select c.code, c.use, c.review_status, c.data, c.updated_at, o.number as order_number, o.email,
         (select count(*) from fonotap.card_reports r where r.card_id = c.id) as reports,
         (select max(r.created_at) from fonotap.card_reports r where r.card_id = c.id) as last_report_at
    from fonotap.cards c join fonotap.orders o on o.id = c.order_id
   where c.review_status <> 'approved'
      or exists (select 1 from fonotap.card_reports r where r.card_id = c.id and r.created_at > coalesce(c.reviewed_at, '-infinity'))
   order by c.updated_at desc;
revoke all on fonotap.cards_to_review from public, anon, authenticated;

create or replace function fonotap.review_card(p_code text, p_status text)
returns void language sql set search_path = '' as $$
  update fonotap.cards set review_status = p_status, reviewed_at = now()
   where code = p_code and p_status in ('approved', 'pending', 'blocked');
$$;

-- Limpieza diaria: límites de más de 1 día y mensajes de contacto de más de 2 años.
create or replace function fonotap.purge_misc() returns void
language sql set search_path = '' as $$
  delete from fonotap.rate_hits where hit_at < now() - interval '1 day';
  delete from fonotap.contact_messages where created_at < now() - interval '2 years';
$$;
select cron.schedule('fonotap-purge-misc', '30 4 * * *', 'select fonotap.purge_misc()');

do $$
declare f text;
begin
  foreach f in array array[
    'public.fonotap_apply_payment(uuid, text, jsonb)', 'public.fonotap_rate_hit(text, int, int)',
    'public.fonotap_contact_create(jsonb)', 'public.fonotap_blocked_domains()',
    'public.fonotap_card_public(text)', 'public.fonotap_card_update(text, text, text, jsonb, text)',
    'public.fonotap_card_report(text, text, text, text, text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
  foreach f in array array['fonotap.review_card(text, text)', 'fonotap.purge_misc()'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
