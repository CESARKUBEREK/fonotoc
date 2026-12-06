-- Intercambio de contacto en la tarjeta de visita (/t/<código>).
-- Quien abre la ficha puede enviar sus propios datos (su teléfono los rellena solo) al dueño de
-- la tarjeta. Se guardan aquí para poder entregarlos por email y se borran a los 12 meses.
-- Solo para tarjetas de visita con página, activas, no bloqueadas y con el intercambio activado
-- (data.exchange distinto de 'no'). Máximo 30 al día por tarjeta.

create table if not exists fonotap.contact_exchanges (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references fonotap.cards (id) on delete cascade,
  first_name text,
  last_name text,
  email text,
  phone text,
  company text,
  role text,
  message text,
  lang text not null check (lang in ('es', 'fr')),
  ip_hash text,
  emailed boolean not null default false,
  created_at timestamptz not null default now(),
  check (coalesce(email, phone) is not null)
);
comment on table fonotap.contact_exchanges is 'Datos que deja quien abre una tarjeta de visita para el dueño de la tarjeta. Se envían por email al dueño y se borran a los 12 meses.';
create index if not exists contact_exchanges_card_idx on fonotap.contact_exchanges (card_id, created_at desc);
alter table fonotap.contact_exchanges enable row level security;
revoke all on fonotap.contact_exchanges from public, anon, authenticated;

-- Guarda el contacto y devuelve a quién y en qué idioma avisar.
-- null: la tarjeta no existe, no es de visita, está desactivada o bloqueada, o el dueño lo desactivó.
-- {"error":"limit"}: más de 30 hoy para esta tarjeta.
create or replace function public.fonotap_exchange_create(p_code text, p jsonb, p_ip_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c record; new_id uuid;
begin
  select cc.id, cc.data, o.lang, lower(o.email) as account_email into c
    from fonotap.cards cc join fonotap.orders o on o.id = cc.order_id
   where cc.code = p_code and o.status = 'paid' and cc.active and cc.use = 'visita'
     and coalesce(cc.review_status, 'approved') <> 'blocked'
     and coalesce(cc.data->>'exchange', '') <> 'no';
  if not found then return null; end if;
  if (select count(*) from fonotap.contact_exchanges
       where card_id = c.id and created_at > now() - interval '1 day') >= 30 then
    return jsonb_build_object('error', 'limit');
  end if;
  insert into fonotap.contact_exchanges (card_id, first_name, last_name, email, phone, company, role, message, lang, ip_hash)
  values (c.id, nullif(p->>'first_name', ''), nullif(p->>'last_name', ''), nullif(p->>'email', ''),
          nullif(p->>'phone', ''), nullif(p->>'company', ''), nullif(p->>'role', ''), nullif(p->>'message', ''),
          case when p->>'lang' = 'fr' then 'fr' else 'es' end, p_ip_hash)
  returning id into new_id;
  return jsonb_build_object('id', new_id, 'lang', c.lang, 'account_email', c.account_email,
    'card_email', c.data->>'email', 'first_name', c.data->>'first_name', 'name', c.data->>'name',
    'company', c.data->>'company');
end $$;

create or replace function public.fonotap_exchange_emailed(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  update fonotap.contact_exchanges set emailed = true where id = p_id;
$$;

-- Limpieza diaria a los 12 meses.
create or replace function fonotap.purge_exchanges() returns void
language sql set search_path = '' as $$
  delete from fonotap.contact_exchanges where created_at < now() - interval '12 months';
$$;
select cron.unschedule('fonotap-purge-exchanges') where exists (select 1 from cron.job where jobname = 'fonotap-purge-exchanges');
select cron.schedule('fonotap-purge-exchanges', '50 4 * * *', 'select fonotap.purge_exchanges()');

do $$
declare f text;
begin
  foreach f in array array['public.fonotap_exchange_create(text, jsonb, text)', 'public.fonotap_exchange_emailed(uuid)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
