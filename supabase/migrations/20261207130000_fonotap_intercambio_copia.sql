-- Intercambio de contacto, mejoras (7/12/2026):
-- 1. fonotap_exchange_create devuelve también los datos de la tarjeta ('data'), para enviar al
--    visitante que lo pida una copia del contacto del dueño (.vcf).
-- 2. Contactos recibidos en el espacio cliente: listar y borrar los de las tarjetas del cliente.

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
    'company', c.data->>'company', 'data', c.data);
end $$;

-- Contactos recibidos por las tarjetas del cliente, del más reciente al más antiguo (máx. 1000).
create or replace function public.fonotap_exchanges_list(p_email text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]'::jsonb) from (
    select jsonb_build_object('id', e.id, 'code', c.code, 'card', coalesce(c.data->>'name', c.data->>'company', c.code),
             'first_name', e.first_name, 'last_name', e.last_name, 'email', e.email, 'phone', e.phone,
             'company', e.company, 'role', e.role, 'message', e.message, 'created_at', e.created_at) as x
      from fonotap.contact_exchanges e
      join fonotap.cards c on c.id = e.card_id
      join fonotap.orders o on o.id = c.order_id
     where lower(o.email) = lower(p_email) and o.status = 'paid'
     order by e.created_at desc
     limit 1000) s;
$$;

-- Borra un contacto recibido (solo si es de una tarjeta del cliente). true si lo borró.
create or replace function public.fonotap_exchange_delete(p_email text, p_id uuid)
returns boolean language sql security definer set search_path = '' as $$
  with d as (
    delete from fonotap.contact_exchanges e
     using fonotap.cards c, fonotap.orders o
     where e.id = p_id and c.id = e.card_id and o.id = c.order_id and lower(o.email) = lower(p_email)
    returning e.id)
  select exists (select 1 from d);
$$;

do $$
declare f text;
begin
  foreach f in array array['public.fonotap_exchange_create(text, jsonb, text)', 'public.fonotap_exchanges_list(text)',
                           'public.fonotap_exchange_delete(text, uuid)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
