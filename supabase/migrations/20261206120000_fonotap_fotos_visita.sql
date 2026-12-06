-- Ficha de la tarjeta de visita (6/12/2026): el cliente rellena sus datos y sube su foto en el pedido.
-- Los datos se copian a la tarjeta cuando el pedido pasa a pagado (fonotap.create_cards, sin cambios).
--
-- 1. Bucket público para las fotos. Solo el servidor sube (clave service_role, que salta las políticas);
--    sin políticas sobre storage.objects nadie más puede subir ni listar. Las fotos se leen por su URL,
--    que lleva un nombre aleatorio.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fonotap-fotos', 'fonotap-fotos', true, 409600, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 409600, allowed_mime_types = array['image/jpeg'];

-- 2. El cliente puede cambiar o quitar la foto desde su espacio cliente.
--    p_data sin «photo»: se conserva la actual. «photo»: null la quita. «photo»: URL la cambia
--    (la URL la pone siempre el servidor después de subir la foto; el navegador no la elige).
create or replace function public.fonotap_card_update(p_email text, p_code text, p_use text, p_data jsonb, p_review text default 'approved')
returns jsonb language sql security definer set search_path = '' as $$
  update fonotap.cards c
     set data = jsonb_strip_nulls(case when p_data ? 'photo' then p_data
                                       else p_data || jsonb_build_object('photo', c.data->'photo') end),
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

revoke all on function public.fonotap_card_update(text, text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.fonotap_card_update(text, text, text, jsonb, text) to service_role;
