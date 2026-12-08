\set ON_ERROR_STOP on
\set QUIET on

-- ---------- test helpers (invoker rights, so they run as the current role)
create function public.expect_error(p_sql text, p_pattern text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm !~* p_pattern then
      raise exception 'Expected error like "%" but got "%"', p_pattern, sqlerrm;
    end if;
    raise notice 'OK (expected error): %', sqlerrm;
    return;
  end;
  raise exception 'Expected error like "%" but statement succeeded: %', p_pattern, p_sql;
end $$;
create function public.t_ok(p_ok boolean, p_label text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAILED: %', p_label; end if;
  raise notice 'OK: %', p_label;
end $$;
grant execute on function public.expect_error(text, text), public.t_ok(boolean, text) to authenticated, anon;

\set ADMIN '00000000-0000-0000-0000-00000000000a'
\set CHEF  '00000000-0000-0000-0000-00000000000c'
\set CUST  '00000000-0000-0000-0000-0000000000c1'
\set CUST2 '00000000-0000-0000-0000-0000000000c2'
\set R1    '00000000-0000-0000-0000-0000000000d1'
\set R2    '00000000-0000-0000-0000-0000000000d2'

-- ---------- users (signup trigger creates profiles)
insert into auth.users (id, email, raw_user_meta_data) values
  (:'ADMIN', 'admin@test', '{"full_name":"Ada Admin","role":"admin"}'),
  (:'CHEF',  'chef@test',  '{"full_name":"Chef Hina","role":"chef","phone":"0300"}'),
  (:'CUST',  'cust@test',  '{"full_name":"Cara Customer","role":"customer"}'),
  (:'CUST2', 'cust2@test', '{"full_name":"Other Customer"}'),
  (:'R1',    'r1@test',    '{"full_name":"Rider One","role":"rider"}'),
  (:'R2',    'r2@test',    '{"full_name":"Rider Two","role":"rider"}');

select t_ok((select role from profiles where id = :'ADMIN') = 'customer', 'signup cannot self-assign admin');
select t_ok((select count(*) from rider_profiles) = 2, 'rider_profiles created for riders');
select t_ok((select count(*) from chef_profiles) = 1, 'chef_profiles created for chef');

-- Promote admin the way the guide says (SQL editor, as postgres)
update profiles set role = 'admin' where id = :'ADMIN';
update chef_profiles set kitchen_name = 'Hina''s Kitchen' where chef_id = :'CHEF';
update chef_pickup_locations set address = 'Gulberg III, Lahore', lat = 31.5204, lng = 74.3587 where chef_id = :'CHEF';

-- Orders (inserted as postgres; the Customer module will do this later)
insert into orders (id, customer_id, chef_id, subtotal, delivery_fee, contact_name, contact_phone,
                    delivery_address, delivery_instructions)
values
  ('10000000-0000-0000-0000-000000000001', :'CUST', :'CHEF', 1200, 150, 'Cara', '0311', 'DHA Phase 5, Lahore', 'Ring the bell'),
  ('10000000-0000-0000-0000-000000000002', :'CUST', :'CHEF',  800, 150, 'Cara', '0311', 'DHA Phase 5, Lahore', null),
  ('10000000-0000-0000-0000-000000000003', :'CUST2', :'CHEF', 500, 150, 'Other', '0322', 'Johar Town, Lahore', null);

select t_ok((select count(*) from deliveries where status = 'pending') = 3, 'deliveries auto created as pending');
select t_ok((select pickup_name from deliveries limit 1) = 'Hina''s Kitchen', 'pickup snapshot from chef profile');
select t_ok((select total from orders where id = '10000000-0000-0000-0000-000000000001') = 1350, 'order total generated');

select expect_error($$insert into orders (customer_id, chef_id, contact_name, delivery_address)
  values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000c', 'x', 'y')$$,
  'customer_id must belong to a customer');

-- ---------- act as ADMIN: assign deliveries
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select admin_assign_delivery((select id from deliveries where order_id = '10000000-0000-0000-0000-000000000001'), :'R1');
select admin_assign_delivery((select id from deliveries where order_id = '10000000-0000-0000-0000-000000000002'), :'R1');
select admin_assign_delivery((select id from deliveries where order_id = '10000000-0000-0000-0000-000000000003'), :'R2');
select expect_error($$select admin_assign_delivery((select id from deliveries limit 1), '00000000-0000-0000-0000-0000000000c1')$$, 'not a rider');
select t_ok((select count(*) from deliveries) = 3, 'admin sees all deliveries');
commit;

-- Kitchen marks order 1 ready (pickup now requires it)
update orders set status = 'ready_for_pickup' where id = '10000000-0000-0000-0000-000000000001';

-- ---------- act as RIDER ONE
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);

select t_ok((select count(*) from deliveries) = 2, 'rider 1 sees only own 2 deliveries');
select t_ok((select count(*) from orders) = 2, 'rider 1 sees only orders of own deliveries');
select t_ok((select count(*) from order_items) = 0, 'order_items visible query runs');
select t_ok((select count(*) from profiles) = 1, 'rider sees only own profile');
select t_ok((select count(*) from delivery_events where rider_id <> auth.uid()) = 0, 'rider sees only own events');

-- Direct writes are blocked
select expect_error($$update deliveries set status = 'delivered'$$, 'permission denied');
select expect_error($$update profiles set role = 'admin' where id = auth.uid()$$, 'permission denied');
select expect_error($$update rider_profiles set is_online = true$$, 'permission denied');
select expect_error($$insert into delivery_events (delivery_id, event_type) values ((select id from deliveries limit 1), 'accepted')$$, 'permission denied');

-- Allowed column edits
update profiles set full_name = 'Rider Uno', phone = '0333' where id = auth.uid();
update rider_profiles set vehicle_type = 'motorbike', vehicle_number = 'LEA 1234', city = 'Lahore';
select t_ok((select full_name from profiles where id = auth.uid()) = 'Rider Uno', 'rider can edit own name');

-- Cannot act on another rider's delivery
select expect_error($$select rider_accept_delivery((select id from deliveries where order_id = '10000000-0000-0000-0000-000000000003'))$$, 'not found');

-- Online toggle
select rider_set_online(true);
select t_ok((select is_online from rider_profiles where rider_id = auth.uid()), 'rider is online');

-- Workflow on delivery 1
select expect_error($$select rider_update_delivery_status((select id from deliveries where order_id = '10000000-0000-0000-0000-000000000001'), 'picked_up')$$, 'Cannot change status from assigned');
select rider_accept_delivery((select id from deliveries where order_id = '10000000-0000-0000-0000-000000000001'));
select expect_error($$select rider_accept_delivery((select id from deliveries where order_id = '10000000-0000-0000-0000-000000000001'))$$, 'no longer be accepted');
select expect_error($$select rider_decline_delivery((select id from deliveries where order_id = '10000000-0000-0000-0000-000000000001'), 'x')$$, 'Only new assignments');
select expect_error($$select rider_update_delivery_status((select id from deliveries where order_id = '10000000-0000-0000-0000-000000000001'), 'delivered')$$, 'Cannot change status from accepted to delivered');
select expect_error($$select rider_set_online(false)$$, 'Finish your active delivery');

select rider_update_delivery_status((select id from deliveries where order_id = '10000000-0000-0000-0000-000000000001'), 'picked_up');
select t_ok((select status from orders where id = '10000000-0000-0000-0000-000000000001') = 'picked_up', 'order status synced: picked_up');
select rider_update_delivery_status((select id from deliveries where order_id = '10000000-0000-0000-0000-000000000001'), 'out_for_delivery');
select t_ok((select status from orders where id = '10000000-0000-0000-0000-000000000001') = 'out_for_delivery', 'order status synced: out_for_delivery');
select rider_update_delivery_status((select id from deliveries where order_id = '10000000-0000-0000-0000-000000000001'), 'delivered');
select t_ok((select status from orders where id = '10000000-0000-0000-0000-000000000001') = 'delivered', 'order status synced: delivered');
select t_ok((select delivered_at is not null and picked_up_at is not null and accepted_at is not null
              from deliveries where order_id = '10000000-0000-0000-0000-000000000001'), 'timestamps recorded');
select expect_error($$select rider_update_delivery_status((select id from deliveries where order_id = '10000000-0000-0000-0000-000000000001'), 'delivered')$$, 'Cannot change status from delivered');
select t_ok((select count(*) from delivery_events where event_type in ('accepted','status_changed')) = 4, 'events logged for rider');

-- Decline delivery 2
select rider_decline_delivery((select id from deliveries where order_id = '10000000-0000-0000-0000-000000000002'), 'Too far');
select t_ok((select count(*) from deliveries) = 1, 'declined delivery disappears from rider view');
select rider_set_online(false);
select t_ok(not (select is_online from rider_profiles where rider_id = auth.uid()), 'rider can go offline when idle');
commit;

-- ---------- act as CUSTOMER
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
select t_ok((select count(*) from orders) = 2, 'customer sees own orders only');
select t_ok((select count(*) from deliveries) = 2, 'customer sees deliveries of own orders');
select t_ok((select count(*) from delivery_events) = 0, 'customer cannot read event log');
select expect_error($$select rider_set_online(true)$$, 'Only riders');
select expect_error($$select admin_assign_delivery((select id from deliveries limit 1), '00000000-0000-0000-0000-0000000000d1')$$, 'Only admins');
commit;

-- ---------- act as ANON
begin;
set local role anon;
select set_config('request.jwt.claims', '', true);
select expect_error($$select rider_set_online(true)$$, 'permission denied');
select t_ok((select count(*) from deliveries) = 0, 'anon sees nothing');
commit;

-- ---------- state checks as postgres
select t_ok((select status from deliveries where order_id = '10000000-0000-0000-0000-000000000002') = 'pending'
         and (select rider_id from deliveries where order_id = '10000000-0000-0000-0000-000000000002') is null, 'declined delivery back in pool');
select t_ok((select note from delivery_events where event_type = 'declined') = 'Too far', 'decline reason stored');

-- Cancelling order 3 cancels the assigned delivery
update orders set status = 'cancelled' where id = '10000000-0000-0000-0000-000000000003';
select t_ok((select status from deliveries where order_id = '10000000-0000-0000-0000-000000000003') = 'cancelled', 'order cancel cascades to delivery');

\echo RIDER TESTS PASSED
