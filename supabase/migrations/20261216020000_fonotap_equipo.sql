-- Fonotap Equipo (16 dic 2026): cuota por número de tarjetas, aviso de tarjeta parada y resumen semanal.
-- Solo toca el esquema «fonotap» y las funciones public.fonotap_*, ejecutables únicamente por service_role.
-- Se puede aplicar antes de publicar la web: la versión anterior de la web sigue funcionando con ella.

-- ===== Cuota: hasta 5 o hasta 10 tarjetas =====
alter table fonotap.subscriptions drop constraint if exists subscriptions_plan_check;
alter table fonotap.subscriptions add constraint subscriptions_plan_check
  check (plan in ('pro_mensual', 'pro_anual', 'pro10_mensual', 'pro10_anual'));

-- ===== Emails =====
alter table fonotap.subscriptions
  add column if not exists mail_weekly boolean not null default true,
  add column if not exists mail_alerts boolean not null default true,
  -- Lunes de la última semana enviada (o descartada por no tener lecturas).
  add column if not exists weekly_sent date;
-- Cuándo se avisó de que la tarjeta está parada. Solo se vuelve a avisar si se ha usado después.
alter table fonotap.cards add column if not exists quiet_alerted_at timestamptz;

-- Tarjetas que cuentan para la cuota y las estadísticas: pagadas y con enlace editable.
create or replace function fonotap.card_count(p_email text) returns int
language sql stable set search_path = '' as $$
  select count(*)::int from fonotap.cards c join fonotap.orders o on o.id = c.order_id
   where lower(o.email) = lower(p_email) and o.status = 'paid' and c.editable;
$$;

create or replace function public.fonotap_pro_status(p_email text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'pro', fonotap.is_pro(p_email),
    'status', s.status, 'plan', s.plan, 'trial_ends_at', s.trial_ends_at,
    'current_period_end', s.current_period_end, 'cancel_at_period_end', coalesce(s.cancel_at_period_end, false),
    'has_customer', s.stripe_customer_id is not null,
    'cards', fonotap.card_count(p_email),
    'mail_weekly', coalesce(s.mail_weekly, true), 'mail_alerts', coalesce(s.mail_alerts, true),
    -- Primer mes gratis: una vez por email, para quien tiene alguna tarjeta de reseñas pagada.
    'trial_available', not coalesce(s.trial_used, false) and coalesce(s.status, '') not in ('active', 'past_due')
      and exists (select 1 from fonotap.cards c join fonotap.orders o on o.id = c.order_id
                   where lower(o.email) = lower(p_email) and o.status = 'paid' and c.use = 'resenas'))
  from (select 1) x left join fonotap.subscriptions s on s.email = lower(p_email);
$$;

-- La prueba pasa de 90 a 30 días. Las que ya estuvieran en marcha conservan su fecha.
create or replace function public.fonotap_pro_trial_start(p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not (public.fonotap_pro_status(p_email)->>'trial_available')::boolean then return null; end if;
  insert into fonotap.subscriptions (email, status, trial_ends_at, trial_used)
  values (lower(p_email), 'trial', now() + interval '30 days', true)
  on conflict (email) do update set status = 'trial', trial_ends_at = now() + interval '30 days',
                                    trial_used = true, updated_at = now();
  return public.fonotap_pro_status(p_email);
end $$;

-- Suscripción de Stripe en vigor, para cambiar de cuota. null si no hay.
create or replace function public.fonotap_pro_subscription(p_email text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('subscription', stripe_subscription_id, 'plan', plan)
    from fonotap.subscriptions
   where email = lower(p_email) and status = 'active' and stripe_subscription_id is not null;
$$;

create or replace function public.fonotap_mail_prefs(p_email text, p_weekly boolean, p_alerts boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update fonotap.subscriptions set mail_weekly = p_weekly, mail_alerts = p_alerts, updated_at = now()
   where email = lower(p_email);
  if not found then return null; end if;
  return public.fonotap_pro_status(p_email);
end $$;

-- Tarjetas de reseñas enviadas al cliente y activas, con la fecha desde la que se cuentan los días sin uso:
-- la última lectura o, si es posterior, 5 días después del envío (la lectura de prueba del taller no cuenta).
create or replace function fonotap.review_cards(p_email text)
returns table (id uuid, code text, staff text, idle_since timestamptz, alerted_at timestamptz)
language sql stable set search_path = '' as $$
  select c.id, c.code, nullif(c.data->>'staff', ''),
         greatest(c.last_scan_at, o.shipped_at + interval '5 days'), c.quiet_alerted_at
    from fonotap.cards c join fonotap.orders o on o.id = c.order_id
   where lower(o.email) = lower(p_email) and o.status = 'paid' and o.shipped_at is not null
     and c.use = 'resenas' and c.editable and c.active;
$$;

create or replace function fonotap.client_lang(p_email text) returns text
language sql stable set search_path = '' as $$
  select coalesce((select o.lang from fonotap.orders o
                    where lower(o.email) = lower(p_email) and o.status = 'paid'
                    order by o.created_at desc limit 1), 'es');
$$;

-- Reserva los avisos pendientes y los devuelve, uno por cliente, con todas sus tarjetas paradas:
-- [{email, lang, cards: [{code, staff, days}]}]. Quedan marcados como enviados; si el email falla,
-- la web los libera con fonotap_mail_release.
create or replace function public.fonotap_mail_claim_alerts(p_limit int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s record; list jsonb; ids uuid[]; res jsonb := '[]'::jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('fonotap_mail'));
  for s in select email from fonotap.subscriptions where mail_alerts and fonotap.is_pro(email) order by email loop
    exit when jsonb_array_length(res) >= p_limit;
    select jsonb_agg(jsonb_build_object('code', r.code, 'staff', r.staff,
                                        'days', floor(extract(epoch from now() - r.idle_since) / 86400)::int)
                     order by r.idle_since, r.code), array_agg(r.id)
      into list, ids
      from fonotap.review_cards(s.email) r
     where r.idle_since < now() - interval '7 days' and (r.alerted_at is null or r.alerted_at < r.idle_since);
    if list is null then continue; end if;
    update fonotap.cards set quiet_alerted_at = now() where id = any (ids);
    res := res || jsonb_build_object('email', s.email, 'lang', fonotap.client_lang(s.email), 'cards', list);
  end loop;
  return res;
end $$;

-- Reserva los resúmenes de la última semana completa (lunes a domingo, hora de Francia y España).
-- Se envían el lunes; el martes solo queda lo que falló. Sin lecturas en dos semanas no se envía nada.
-- Las tarjetas van en el orden del pedido, no por número de lecturas: el resumen no es un ranking (Google
-- prohíbe fijar cuotas de reseñas al personal). Las tarjetas paradas que salen en el resumen cuentan como avisadas: no se manda otro email por ellas.
create or replace function public.fonotap_mail_claim_weekly(p_limit int, p_now timestamptz default now())
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today date := (p_now at time zone 'Europe/Paris')::date;
  monday date := date_trunc('week', today)::date;
  s record; list jsonb; tot int; prev int; quiet text[]; res jsonb := '[]'::jsonb;
begin
  if extract(isodow from today) > 2 then return res; end if;
  perform pg_advisory_xact_lock(hashtext('fonotap_mail'));
  for s in select email from fonotap.subscriptions
            where mail_weekly and fonotap.is_pro(email) and weekly_sent is distinct from monday order by email loop
    exit when jsonb_array_length(res) >= p_limit;
    with mine as (
      select c.id, c.code, c.use, c.data, c.position, o.created_at, r.idle_since, r.alerted_at
        from fonotap.cards c join fonotap.orders o on o.id = c.order_id
        left join fonotap.review_cards(s.email) r on r.id = c.id
       where lower(o.email) = s.email and o.status = 'paid' and c.editable and c.active and o.shipped_at is not null
    ), n as (
      select m.id,
             count(e.id) filter (where (e.scanned_at at time zone 'Europe/Paris')::date >= monday - 7) as week,
             count(e.id) filter (where (e.scanned_at at time zone 'Europe/Paris')::date < monday - 7) as before
        from mine m left join fonotap.scan_events e
          on e.card_id = m.id and (e.scanned_at at time zone 'Europe/Paris')::date >= monday - 14
                              and (e.scanned_at at time zone 'Europe/Paris')::date < monday
       group by m.id
    )
    select jsonb_agg(jsonb_build_object(
             'code', m.code, 'use', m.use, 'staff', nullif(m.data->>'staff', ''),
             'label', coalesce(m.data->>'name', m.data->>'company', m.data->>'event'),
             'scans', n.week, 'previous', n.before,
             'quiet_days', case when m.idle_since < now() - interval '7 days'
                                then floor(extract(epoch from now() - m.idle_since) / 86400)::int end)
             order by m.created_at, m.position),
           sum(n.week)::int, sum(n.before)::int,
           array_agg(m.code) filter (where m.idle_since < now() - interval '7 days'
                                       and (m.alerted_at is null or m.alerted_at < m.idle_since))
      into list, tot, prev, quiet
      from mine m join n on n.id = m.id;
    update fonotap.subscriptions set weekly_sent = monday where email = s.email;
    if coalesce(tot, 0) = 0 and coalesce(prev, 0) = 0 then continue; end if;
    update fonotap.cards set quiet_alerted_at = now() where code = any (quiet);
    res := res || jsonb_build_object('email', s.email, 'lang', fonotap.client_lang(s.email),
                                     'from', monday - 7, 'to', monday - 1, 'total', tot, 'previous', prev,
                                     'cards', list, 'alerted', coalesce(to_jsonb(quiet), '[]'::jsonb));
  end loop;
  return res;
end $$;

-- El email no salió: se vuelve a intentar al día siguiente. p_kind: weekly | alerts.
create or replace function public.fonotap_mail_release(p_kind text, p_email text, p_codes text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_kind = 'weekly' then
    update fonotap.subscriptions set weekly_sent = null where email = lower(p_email);
  end if;
  update fonotap.cards c set quiet_alerted_at = null
    from fonotap.orders o
   where o.id = c.order_id and lower(o.email) = lower(p_email) and c.code = any (p_codes);
end $$;

-- Permisos: solo service_role.
do $$
declare f text;
begin
  foreach f in array array[
    'fonotap.card_count(text)', 'fonotap.review_cards(text)', 'fonotap.client_lang(text)',
    'public.fonotap_pro_status(text)', 'public.fonotap_pro_trial_start(text)', 'public.fonotap_pro_subscription(text)',
    'public.fonotap_mail_prefs(text, boolean, boolean)', 'public.fonotap_mail_claim_alerts(integer)',
    'public.fonotap_mail_claim_weekly(integer, timestamptz)', 'public.fonotap_mail_release(text, text, text[])']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
