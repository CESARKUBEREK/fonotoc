-- Fonotap Pro, fase 1 (7 dic 2026): suscripción, lecturas detalladas, destino programado y mini-página.
-- Todo en el esquema «fonotap» y atado al email del cliente, como el espacio cliente.
-- La web solo llama a las funciones public.fonotap_*, ejecutables únicamente por service_role.

-- ===== Suscripciones =====
-- Una fila por email. status: trial (prueba gratis, sin Stripe) · active · past_due · canceled.
create table if not exists fonotap.subscriptions (
  email text primary key check (email = lower(email)),
  plan text check (plan in ('pro_mensual', 'pro_anual')),
  status text not null check (status in ('trial', 'active', 'past_due', 'canceled')),
  trial_ends_at timestamptz,
  trial_used boolean not null default false,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  stripe_customer_id text,
  stripe_subscription_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table fonotap.subscriptions enable row level security;
revoke all on fonotap.subscriptions from public, anon, authenticated;

-- ¿Tiene Pro ahora? Prueba vigente, o suscripción activa / con un pago pendiente.
create or replace function fonotap.is_pro(p_email text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from fonotap.subscriptions s
                  where s.email = lower(p_email)
                    and ((s.status = 'trial' and s.trial_ends_at > now())
                         or s.status in ('active', 'past_due')));
$$;

-- ===== Lecturas =====
-- Una fila por lectura: sin IP ni cookies. channel: nfc (chip grabado con ?n=1), qr (?q=1) o desconocido.
create table if not exists fonotap.scan_events (
  id bigint generated always as identity primary key,
  card_id uuid not null references fonotap.cards(id) on delete cascade,
  scanned_at timestamptz not null default now(),
  channel text not null check (channel in ('nfc', 'qr', 'desconocido')),
  device text not null check (device in ('android', 'ios', 'otro')),
  country text check (country ~ '^[A-Z]{2}$')
);
create index if not exists scan_events_card_idx on fonotap.scan_events (card_id, scanned_at desc);
alter table fonotap.scan_events enable row level security;
revoke all on fonotap.scan_events from public, anon, authenticated;

-- Resumen diario (hora de Francia y España). Las lecturas sueltas se resumen y se borran a los 90 días;
-- el resumen se guarda 24 meses.
create table if not exists fonotap.scan_daily (
  card_id uuid not null references fonotap.cards(id) on delete cascade,
  day date not null,
  channel text not null,
  device text not null,
  count int not null,
  primary key (card_id, day, channel, device)
);
alter table fonotap.scan_daily enable row level security;
revoke all on fonotap.scan_daily from public, anon, authenticated;

create or replace function fonotap.rollup_scans() returns int
language plpgsql set search_path = '' as $$
declare n int;
begin
  with old as (
    delete from fonotap.scan_events where scanned_at < now() - interval '90 days'
    returning card_id, (scanned_at at time zone 'Europe/Paris')::date as day, channel, device
  )
  insert into fonotap.scan_daily (card_id, day, channel, device, count)
  select card_id, day, channel, device, count(*) from old group by 1, 2, 3, 4
  on conflict (card_id, day, channel, device) do update set count = fonotap.scan_daily.count + excluded.count;
  get diagnostics n = row_count;
  delete from fonotap.scan_daily where day < (now() - interval '24 months')::date;
  return n;
end $$;

-- ===== Destino programado =====
-- La tarjeta abre otro destino en una franja (hora de Francia y España). weekdays: 1 = lunes … 7 = domingo.
-- Si la franja cruza la medianoche (22:00–02:00), end_time < start_time.
create table if not exists fonotap.card_schedules (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references fonotap.cards(id) on delete cascade,
  weekdays int[] not null check (weekdays <@ array[1,2,3,4,5,6,7] and cardinality(weekdays) between 1 and 7),
  start_time time not null,
  end_time time not null check (end_time <> start_time),
  url text not null check (url ~ '^https?://' and length(url) <= 600),
  review_status text not null default 'approved' check (review_status in ('approved', 'pending', 'blocked')),
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists card_schedules_card_idx on fonotap.card_schedules (card_id, position);
alter table fonotap.card_schedules enable row level security;
revoke all on fonotap.card_schedules from public, anon, authenticated;

-- Franja que aplica ahora a una tarjeta (la primera por posición), o null.
create or replace function fonotap.schedule_now(p_card uuid) returns fonotap.card_schedules
language sql stable set search_path = '' as $$
  with t as (select (now() at time zone 'Europe/Paris') as local)
  select s.* from fonotap.card_schedules s, t
   where s.card_id = p_card
     and case when s.start_time < s.end_time
              then extract(isodow from t.local)::int = any (s.weekdays)
                   and t.local::time >= s.start_time and t.local::time < s.end_time
              -- cruza la medianoche: el día de la franja es el día en que empieza
              else (extract(isodow from t.local)::int = any (s.weekdays) and t.local::time >= s.start_time)
                or (extract(isodow from t.local - interval '1 day')::int = any (s.weekdays) and t.local::time < s.end_time)
         end
   order by s.position limit 1;
$$;

-- ===== Mini-página del negocio (fonotap.com/n/<slug>) =====
create table if not exists fonotap.business_pages (
  email text primary key check (email = lower(email)),
  slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$'),
  content jsonb not null default '{}'::jsonb,
  published boolean not null default false,
  views int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table fonotap.business_pages enable row level security;
revoke all on fonotap.business_pages from public, anon, authenticated;

-- ===== Funciones para la web =====

-- /t/<código> con lectura detallada y destino programado (solo con Pro).
create or replace function public.fonotap_card_public(p_code text, p_channel text, p_device text, p_country text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c record; s fonotap.card_schedules; owner text;
begin
  update fonotap.cards cc set scans = scans + 1, last_scan_at = now()
    from fonotap.orders o
   where cc.code = p_code and o.id = cc.order_id and o.status = 'paid'
  returning cc.id, cc.use, cc.data, cc.active, cc.review_status, o.lang, lower(o.email) as email into c;
  if not found then return null; end if;
  insert into fonotap.scan_events (card_id, channel, device, country)
  values (c.id,
          case when p_channel in ('nfc', 'qr') then p_channel else 'desconocido' end,
          case when p_device in ('android', 'ios') then p_device else 'otro' end,
          case when p_country ~ '^[A-Z]{2}$' then p_country end);
  if fonotap.is_pro(c.email) then s := fonotap.schedule_now(c.id); end if;
  return jsonb_build_object('use', c.use, 'data', c.data, 'active', c.active, 'lang', c.lang,
                            'review_status', c.review_status,
                            'scheduled', case when s.id is null then null
                                              else jsonb_build_object('url', s.url, 'review_status', s.review_status) end);
end $$;

-- Estado de Pro para el espacio cliente.
create or replace function public.fonotap_pro_status(p_email text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'pro', fonotap.is_pro(p_email),
    'status', s.status, 'plan', s.plan, 'trial_ends_at', s.trial_ends_at,
    'current_period_end', s.current_period_end, 'cancel_at_period_end', coalesce(s.cancel_at_period_end, false),
    'has_customer', s.stripe_customer_id is not null,
    -- Prueba de 3 meses: una vez por email, para quien tiene alguna tarjeta de reseñas pagada.
    'trial_available', not coalesce(s.trial_used, false) and coalesce(s.status, '') not in ('active', 'past_due')
      and exists (select 1 from fonotap.cards c join fonotap.orders o on o.id = c.order_id
                   where lower(o.email) = lower(p_email) and o.status = 'paid' and c.use = 'resenas'))
  from (select 1) x left join fonotap.subscriptions s on s.email = lower(p_email);
$$;

create or replace function public.fonotap_pro_trial_start(p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not (public.fonotap_pro_status(p_email)->>'trial_available')::boolean then return null; end if;
  insert into fonotap.subscriptions (email, status, trial_ends_at, trial_used)
  values (lower(p_email), 'trial', now() + interval '90 days', true)
  on conflict (email) do update set status = 'trial', trial_ends_at = now() + interval '90 days',
                                    trial_used = true, updated_at = now();
  return public.fonotap_pro_status(p_email);
end $$;

-- Customer de Stripe guardado (para el portal de facturación y para no duplicar clientes).
create or replace function public.fonotap_pro_customer(p_email text)
returns text language sql stable security definer set search_path = '' as $$
  select stripe_customer_id from fonotap.subscriptions where email = lower(p_email);
$$;

-- Webhook de Stripe. p: {email, plan, status, customer, subscription, current_period_end, cancel_at_period_end}.
-- status ya traducido por la web: active | past_due | canceled. Un evento de una suscripción vieja
-- no pisa otra más reciente del mismo email.
create or replace function public.fonotap_pro_apply(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare e text := lower(nullif(p->>'email', ''));
begin
  if e is null and p->>'subscription' is not null then
    select email into e from fonotap.subscriptions where stripe_subscription_id = p->>'subscription';
  end if;
  if e is null or p->>'status' not in ('active', 'past_due', 'canceled') then return null; end if;
  insert into fonotap.subscriptions (email, plan, status, current_period_end, cancel_at_period_end,
                                     stripe_customer_id, stripe_subscription_id)
  values (e, nullif(p->>'plan', ''), p->>'status', (p->>'current_period_end')::timestamptz,
          coalesce((p->>'cancel_at_period_end')::boolean, false), p->>'customer', p->>'subscription')
  on conflict (email) do update set
    plan = coalesce(excluded.plan, fonotap.subscriptions.plan),
    status = excluded.status,
    current_period_end = coalesce(excluded.current_period_end, fonotap.subscriptions.current_period_end),
    cancel_at_period_end = excluded.cancel_at_period_end,
    stripe_customer_id = coalesce(excluded.stripe_customer_id, fonotap.subscriptions.stripe_customer_id),
    stripe_subscription_id = coalesce(excluded.stripe_subscription_id, fonotap.subscriptions.stripe_subscription_id),
    updated_at = now()
  where fonotap.subscriptions.stripe_subscription_id is null
     or excluded.stripe_subscription_id is null
     or fonotap.subscriptions.stripe_subscription_id = excluded.stripe_subscription_id
     or excluded.status <> 'canceled';
  return public.fonotap_pro_status(e);
end $$;

-- Estadísticas de las tarjetas del cliente en los últimos p_days días (hora de Francia y España).
create or replace function public.fonotap_stats(p_email text, p_days int)
returns jsonb language sql stable security definer set search_path = '' as $$
  with mine as (
    select c.id, c.code, c.use, c.data from fonotap.cards c join fonotap.orders o on o.id = c.order_id
     where lower(o.email) = lower(p_email) and o.status = 'paid' and c.editable
  ), since as (select ((now() at time zone 'Europe/Paris')::date - greatest(1, least(p_days, 730)) + 1) as d),
  ev as (
    select e.card_id, (e.scanned_at at time zone 'Europe/Paris') as local, e.channel, e.device, 1 as n
      from fonotap.scan_events e join mine m on m.id = e.card_id, since
     where (e.scanned_at at time zone 'Europe/Paris')::date >= since.d
    union all
    select d.card_id, d.day::timestamp, d.channel, d.device, d.count
      from fonotap.scan_daily d join mine m on m.id = d.card_id, since
     where d.day >= since.d
  )
  select jsonb_build_object(
    'days', greatest(1, least(p_days, 730)),
    'total', coalesce((select sum(n) from ev), 0),
    'by_channel', coalesce((select jsonb_object_agg(channel, n) from (select channel, sum(n) n from ev group by 1) x), '{}'::jsonb),
    'by_device', coalesce((select jsonb_object_agg(device, n) from (select device, sum(n) n from ev group by 1) x), '{}'::jsonb),
    'by_day', coalesce((select jsonb_agg(jsonb_build_array(day, n) order by day) from
                         (select local::date as day, sum(n) n from ev group by 1) x), '[]'::jsonb),
    -- Por hora solo con lecturas sueltas (el resumen diario no guarda la hora).
    'by_hour', coalesce((select jsonb_agg(jsonb_build_array(h, n) order by h) from
                          (select extract(hour from e.scanned_at at time zone 'Europe/Paris')::int h, count(*) n
                             from fonotap.scan_events e join mine m on m.id = e.card_id, since
                            where (e.scanned_at at time zone 'Europe/Paris')::date >= since.d group by 1) x), '[]'::jsonb),
    'by_card', coalesce((select jsonb_agg(jsonb_build_object('code', m.code, 'use', m.use, 'staff', m.data->>'staff',
                                                             'label', coalesce(m.data->>'name', m.data->>'company', m.data->>'event'),
                                                             'scans', coalesce(x.n, 0)) order by coalesce(x.n, 0) desc, m.code)
                          from mine m left join (select card_id, sum(n) n from ev group by 1) x on x.card_id = m.id), '[]'::jsonb));
$$;

-- Destino programado: leer y sustituir todas las franjas de una tarjeta del cliente.
-- Solo tarjetas que redirigen (no tarjeta de visita con página, ni Wi‑Fi ni «contacto en el chip»).
create or replace function public.fonotap_schedules_get(p_email text, p_code text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('weekdays', s.weekdays, 'start', to_char(s.start_time, 'HH24:MI'),
                                               'end', to_char(s.end_time, 'HH24:MI'), 'url', s.url,
                                               'review_status', s.review_status) order by s.position), '[]'::jsonb)
    from fonotap.card_schedules s join fonotap.cards c on c.id = s.card_id join fonotap.orders o on o.id = c.order_id
   where c.code = p_code and lower(o.email) = lower(p_email) and o.status = 'paid';
$$;

-- p_items ya viene validado por la web: [{weekdays, start, end, url, review_status}], 6 como máximo.
create or replace function public.fonotap_schedules_set(p_email text, p_code text, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c_id uuid;
begin
  if not fonotap.is_pro(p_email) then raise exception 'not_pro'; end if;
  select c.id into c_id from fonotap.cards c join fonotap.orders o on o.id = c.order_id
   where c.code = p_code and lower(o.email) = lower(p_email) and o.status = 'paid' and c.editable
     and c.use not in ('visita', 'wifi');
  if c_id is null then return null; end if;
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 6 then raise exception 'too_many'; end if;
  delete from fonotap.card_schedules where card_id = c_id;
  insert into fonotap.card_schedules (card_id, weekdays, start_time, end_time, url, review_status, position)
  select c_id, array(select jsonb_array_elements_text(i->'weekdays')::int), (i->>'start')::time, (i->>'end')::time,
         i->>'url', case when i->>'review_status' = 'pending' then 'pending' else 'approved' end, (ord - 1)::int
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as x(i, ord);
  return public.fonotap_schedules_get(p_email, p_code);
end $$;

-- Mini-página: la del cliente (para editarla) y la pública (solo publicada y con Pro vigente).
create or replace function public.fonotap_page_get(p_email text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('slug', slug, 'content', content, 'published', published, 'views', views, 'updated_at', updated_at)
    from fonotap.business_pages where email = lower(p_email);
$$;

-- Devuelve la página guardada, o {"error":"slug_taken"} si la dirección es de otro cliente.
create or replace function public.fonotap_page_set(p_email text, p_slug text, p_content jsonb, p_published boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not fonotap.is_pro(p_email) then raise exception 'not_pro'; end if;
  if exists (select 1 from fonotap.business_pages where slug = lower(p_slug) and email <> lower(p_email)) then
    return jsonb_build_object('error', 'slug_taken');
  end if;
  insert into fonotap.business_pages (email, slug, content, published)
  values (lower(p_email), lower(p_slug), coalesce(p_content, '{}'::jsonb), coalesce(p_published, false))
  on conflict (email) do update set slug = excluded.slug, content = excluded.content,
                                    published = excluded.published, updated_at = now();
  return public.fonotap_page_get(p_email);
end $$;

create or replace function public.fonotap_page_public(p_slug text)
returns jsonb language sql security definer set search_path = '' as $$
  update fonotap.business_pages p set views = views + 1
   where p.slug = lower(p_slug) and p.published and fonotap.is_pro(p.email)
  returning jsonb_build_object('slug', p.slug, 'content', p.content);
$$;

-- Permisos: solo service_role.
do $$
declare f text;
begin
  foreach f in array array[
    'fonotap.is_pro(text)', 'fonotap.rollup_scans()', 'fonotap.schedule_now(uuid)',
    'public.fonotap_card_public(text, text, text, text)', 'public.fonotap_pro_status(text)',
    'public.fonotap_pro_trial_start(text)', 'public.fonotap_pro_customer(text)', 'public.fonotap_pro_apply(jsonb)',
    'public.fonotap_stats(text, integer)', 'public.fonotap_schedules_get(text, text)',
    'public.fonotap_schedules_set(text, text, jsonb)', 'public.fonotap_page_get(text)',
    'public.fonotap_page_set(text, text, jsonb, boolean)', 'public.fonotap_page_public(text)']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- Resumen de lecturas cada noche a las 04:40 UTC.
select cron.unschedule('fonotap-rollup-scans') where exists (select 1 from cron.job where jobname = 'fonotap-rollup-scans');
select cron.schedule('fonotap-rollup-scans', '40 4 * * *', 'select fonotap.rollup_scans()');
