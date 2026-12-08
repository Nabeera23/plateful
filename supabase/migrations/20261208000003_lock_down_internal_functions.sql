-- Hide trigger and helper functions from the public API (Supabase security advisor).

-- Trigger functions: never callable through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.create_delivery_for_order() from public, anon, authenticated;
revoke execute on function public.sync_order_status_from_delivery() from public, anon, authenticated;
revoke execute on function public.cancel_delivery_for_cancelled_order() from public, anon, authenticated;
revoke execute on function public.validate_order_parties() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- Internal helper used only inside the rider functions.
revoke execute on function public.assert_rider() from public, anon, authenticated;

-- RLS helpers: signed in users need them (policies call them), visitors do not.
revoke execute on function public.current_user_role() from public, anon;
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.is_order_customer_or_chef(uuid) from public, anon;
revoke execute on function public.is_order_rider(uuid) from public, anon;
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_order_customer_or_chef(uuid) to authenticated;
grant execute on function public.is_order_rider(uuid) to authenticated;
