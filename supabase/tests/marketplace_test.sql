\set ON_ERROR_STOP on
\set QUIET on

-- Scratch table to pass ids between role switches.
create table public.t_ids (k text primary key, v uuid);
grant all on public.t_ids to authenticated, anon;
create function public.t_id(p_k text) returns uuid language sql stable as $$ select v from public.t_ids where k = p_k $$;
grant execute on function public.t_id(text) to authenticated, anon;

\set CHEF2 '00000000-0000-0000-0000-0000000000c3'
\set CUST  '00000000-0000-0000-0000-0000000000c1'
\set CUST2 '00000000-0000-0000-0000-0000000000c2'
\set CHEF  '00000000-0000-0000-0000-00000000000c'
\set R1    '00000000-0000-0000-0000-0000000000d1'
\set ADMIN '00000000-0000-0000-0000-00000000000a'

-- A second chef signs up (pending by default)
insert into auth.users (id, email, raw_user_meta_data) values
  (:'CHEF2', 'chef2@test', '{"full_name":"Chef Two","role":"chef"}');
select t_ok((select approval_status from chef_profiles where chef_id = :'CHEF2') = 'pending', 'new chef starts pending');
select t_ok(exists (select 1 from chef_pickup_locations where chef_id = :'CHEF2'), 'pickup row created on signup');

-- Rider from earlier test is offline; make sure first chef is approved by the admin
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', true);
select admin_set_chef_approval('00000000-0000-0000-0000-00000000000c', 'approved');
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
select expect_error($$select admin_set_chef_approval('00000000-0000-0000-0000-0000000000c3', 'approved')$$, 'Only admins');
commit;

-- ======================= CHEF ONE builds a menu =======================
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);

update chef_profiles set bio = 'Home style Lahori food', cuisines = '{Pakistani}', service_area = 'Gulberg, DHA'
 where chef_id = auth.uid();
select expect_error($$update chef_profiles set approval_status = 'approved' where chef_id = auth.uid()$$, 'permission denied');
select expect_error($$update chef_profiles set rating_avg = 5 where chef_id = auth.uid()$$, 'permission denied');

insert into meals (id, chef_id, name, price, category, cuisine, dietary_tags, allergens, calories, protein_g, carbs_g, fat_g)
values ('20000000-0000-0000-0000-000000000001', auth.uid(), 'Chicken Karahi', 950, 'dinner', 'Pakistani', '{halal,high_protein}', '{dairy}', 720, 48, 22, 46),
       ('20000000-0000-0000-0000-000000000002', auth.uid(), 'Daal Chawal', 450, 'lunch', 'Pakistani', '{vegetarian}', '{}', null, null, null, null);
select expect_error($$insert into meals (chef_id, name, price, category) values (auth.uid(), 'Bad', -5, 'lunch')$$, 'check constraint');
select expect_error($$insert into meals (chef_id, name, price, category, calories) values (auth.uid(), 'Bad', 100, 'lunch', 99999)$$, 'check constraint');
select expect_error($$insert into meals (chef_id, name, price, category, allergens) values (auth.uid(), 'Bad', 100, 'lunch', '{plutonium}')$$, 'check constraint');
select expect_error($$insert into meals (chef_id, name, price, category) values ('00000000-0000-0000-0000-0000000000c3', 'Spoof', 100, 'lunch')$$, 'row-level security');

insert into subscription_plans (id, chef_id, name, duration, price, deliveries_per_week, meals_per_delivery, available_days, max_servings, max_subscribers)
values ('30000000-0000-0000-0000-000000000001', auth.uid(), 'Weekday Lunch', 'weekly', 3000, 3, 1, '{1,2,3,4,5}', 3, 1);
insert into plan_meals (plan_id, meal_id) values ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001'),
                                                 ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002');
select expect_error($$insert into subscription_plans (chef_id, name, duration, price, deliveries_per_week, available_days) values (auth.uid(), 'Bad', 'weekly', 100, 5, '{1,2}')$$, 'check constraint');
select expect_error($$delete from subscription_plans where id = '30000000-0000-0000-0000-000000000001'$$, 'permission denied');
commit;

-- Chef two (pending) adds a meal; nobody else should see it
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3"}', true);
insert into meals (id, chef_id, name, price, category) values ('20000000-0000-0000-0000-000000000009', auth.uid(), 'Hidden Biryani', 600, 'lunch');
select expect_error($$insert into plan_meals (plan_id, meal_id) values ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000009')$$, 'row-level security|own meals');
select t_ok((select count(*) from meals where chef_id = auth.uid()) = 1, 'pending chef sees own meal');
commit;

-- ======================= ANON browsing =======================
begin;
set local role anon;
select set_config('request.jwt.claims', '', true);
select t_ok((select count(*) from chef_profiles) = 1, 'anon sees only the approved chef');
select t_ok((select count(*) from meals) = 2, 'anon sees only approved chef meals');
select t_ok((select count(*) from subscription_plans) = 1, 'anon sees active plans');
select t_ok((select count(*) from ngo_partners where is_demo) = 3, 'demo NGOs visible and labelled');
select expect_error($$select * from chef_pickup_locations$$, 'permission denied|row-level');
commit;

-- ======================= CUSTOMER orders =======================
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
select t_ok((select count(*) from chef_pickup_locations) = 0, 'customer cannot read chef pickup address');
insert into addresses (id, customer_id, label, line1, area, city, is_default)
values ('40000000-0000-0000-0000-000000000001', auth.uid(), 'Home', '45 Phase 5', 'DHA', 'Lahore', true);
select expect_error($$insert into addresses (customer_id, line1, city) values ('00000000-0000-0000-0000-0000000000c2', 'Spoof street', 'Lahore')$$, 'row-level security');
update profiles set dietary_preferences = '{halal}', allergens = '{peanuts}' where id = auth.uid();
select expect_error($$update profiles set allergens = '{nonsense}' where id = auth.uid()$$, 'check constraint');

-- Invalid orders
select expect_error($$select place_order('[]'::jsonb, '40000000-0000-0000-0000-000000000001')$$, 'at least one');
select expect_error($$select place_order('[{"meal_id":"20000000-0000-0000-0000-000000000001","quantity":0}]', '40000000-0000-0000-0000-000000000001')$$, 'unavailable or the quantity');
select expect_error($$select place_order('[{"meal_id":"20000000-0000-0000-0000-000000000009","quantity":1}]', '40000000-0000-0000-0000-000000000001')$$, 'unavailable|not taking orders');
select expect_error($$select place_order('[{"meal_id":"20000000-0000-0000-0000-000000000001","quantity":1}]', gen_random_uuid())$$, 'saved addresses');
select expect_error($$insert into orders (customer_id, chef_id, contact_name, delivery_address) values (auth.uid(), '00000000-0000-0000-0000-00000000000c', 'x', 'y')$$, 'permission denied');

-- Valid order: 2 karahi + 1 daal = 2350 + 150 fee, priced by the server
insert into t_ids select 'order1', (place_order('[{"meal_id":"20000000-0000-0000-0000-000000000001","quantity":2},{"meal_id":"20000000-0000-0000-0000-000000000002","quantity":1}]', '40000000-0000-0000-0000-000000000001', 'Ring bell')).id;
select t_ok((select total from orders where id = t_id('order1')) = 2500, 'order total computed on server (2500)');
select t_ok((select sum(calories * quantity) from order_items where order_id = t_id('order1')) = 1440, 'nutrition snapshot stored (unknown stays null)');
select t_ok((select status from payments where order_id = t_id('order1')) = 'pending', 'cash on delivery payment pending');
commit;

-- Other customer cannot see it
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2"}', true);
select t_ok((select count(*) from orders where id = t_id('order1')) = 0, 'other customer cannot see order');
select t_ok((select count(*) from addresses) = 0, 'other customer cannot see addresses');
select expect_error($$select customer_cancel_order(t_id('order1'))$$, 'not found');
commit;

-- Chef two cannot touch chef one's order
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3"}', true);
select t_ok((select count(*) from orders where id = t_id('order1')) = 0, 'other chef cannot see order');
select expect_error($$select chef_update_order_status(t_id('order1'), 'confirmed')$$, 'not found');
commit;

-- Rider goes online first so auto assignment has someone
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);
select rider_set_online(true);
commit;

-- ======================= CHEF ONE runs the kitchen =======================
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);
select t_ok((select count(*) from chef_pickup_locations) = 1, 'chef reads own pickup location');
select expect_error($$select chef_update_order_status(t_id('order1'), 'preparing')$$, 'Cannot change order from pending to preparing');
select expect_error($$select chef_update_order_status(t_id('order1'), 'cancelled')$$, 'reason');
select chef_update_order_status(t_id('order1'), 'confirmed');
select chef_update_order_status(t_id('order1'), 'preparing');
select expect_error($$select chef_update_order_status(t_id('order1'), 'delivered')$$, 'Cannot change order');
select expect_error($$select chef_update_order_status(t_id('order1'), 'picked_up')$$, 'Cannot change order');
commit;

select t_ok((select rider_id from deliveries where order_id = t_id('order1')) = :'R1', 'delivery auto assigned to the online rider');

-- Customer can no longer cancel; sees the rider
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
select expect_error($$select customer_cancel_order(t_id('order1'))$$, 'no longer be cancelled');
select t_ok((select rider_name from order_rider_contact(t_id('order1'))) = 'Rider Uno', 'customer sees assigned rider');
commit;

-- Rider cannot pick up before the kitchen is ready
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);
select rider_accept_delivery((select id from deliveries where order_id = t_id('order1')));
select expect_error($$select rider_update_delivery_status((select id from deliveries where order_id = t_id('order1')), 'picked_up')$$, 'not marked this order ready');
select t_ok((select count(*) from chef_pickup_locations) = 0, 'rider cannot read chef pickup table');
update meals set price = 1 where id = '20000000-0000-0000-0000-000000000001';
commit;
select t_ok((select price from meals where id = '20000000-0000-0000-0000-000000000001') = 950, 'rider cannot change meal prices');

begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);
select chef_update_order_status(t_id('order1'), 'ready_for_pickup');
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);
select rider_update_delivery_status((select id from deliveries where order_id = t_id('order1')), 'picked_up');
select rider_update_delivery_status((select id from deliveries where order_id = t_id('order1')), 'out_for_delivery');
commit;

-- Review before delivery is refused
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
select expect_error($$insert into reviews (order_id, customer_id, rating) values (t_id('order1'), auth.uid(), 5)$$, 'after it has been delivered');
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);
select rider_update_delivery_status((select id from deliveries where order_id = t_id('order1')), 'delivered');
commit;

select t_ok((select status from orders where id = t_id('order1')) = 'delivered', 'order delivered');
select t_ok((select status from payments where order_id = t_id('order1')) = 'paid', 'cash on delivery marked paid on delivery');

-- ======================= REVIEWS =======================
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
select expect_error($$insert into reviews (order_id, customer_id, rating) values (t_id('order1'), auth.uid(), 6)$$, 'check constraint');
select expect_error($$insert into reviews (order_id, customer_id, rating, meal_id) values (t_id('order1'), auth.uid(), 5, '20000000-0000-0000-0000-000000000009')$$, 'not part of this order');
insert into reviews (order_id, customer_id, rating, comment, meal_id) values (t_id('order1'), auth.uid(), 5, 'Lovely karahi', '20000000-0000-0000-0000-000000000001');
select expect_error($$insert into reviews (order_id, customer_id, rating) values (t_id('order1'), auth.uid(), 4)$$, 'duplicate key');
select expect_error($$insert into reviews (order_id, customer_id, rating, chef_id) values (t_id('order1'), auth.uid(), 4, '00000000-0000-0000-0000-0000000000c3')$$, 'permission denied');
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2"}', true);
select expect_error($$insert into reviews (order_id, customer_id, rating) values (t_id('order1'), auth.uid(), 1)$$, 'own orders');
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);
select expect_error($$update reviews set rating = 5$$, 'permission denied');
select expect_error($$delete from reviews$$, 'permission denied');
select t_ok((select rating_avg = 5 and rating_count = 1 from chef_profiles where chef_id = auth.uid()), 'chef rating updated');
commit;

-- ======================= SUBSCRIPTIONS =======================
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
select expect_error($$select create_subscription('30000000-0000-0000-0000-000000000001', '{1,2}', current_date + 3, 1, '40000000-0000-0000-0000-000000000001')$$, 'Choose 3 delivery');
select expect_error($$select create_subscription('30000000-0000-0000-0000-000000000001', '{1,3,6}', current_date + 3, 1, '40000000-0000-0000-0000-000000000001')$$, 'Choose 3 delivery');
select expect_error($$select create_subscription('30000000-0000-0000-0000-000000000001', '{1,3,5}', current_date + 3, 4, '40000000-0000-0000-0000-000000000001')$$, 'servings');
select expect_error($$select create_subscription('30000000-0000-0000-0000-000000000001', '{1,3,5}', current_date, 1, '40000000-0000-0000-0000-000000000001')$$, 'Start date');
insert into t_ids select 'sub1', (create_subscription('30000000-0000-0000-0000-000000000001', '{1,3,5}', current_date + 3, 2, '40000000-0000-0000-0000-000000000001', 'Gate code 12')).id;
select t_ok((select total_price from subscriptions where id = t_id('sub1')) = 6000, 'subscription priced on server (3000 x 2 servings)');
select t_ok((select count(*) from orders where subscription_id = t_id('sub1')) = 3, 'one order per chosen day in the weekly cycle');
select t_ok((select bool_and(extract(isodow from scheduled_for at time zone 'Asia/Karachi') in (1,3,5)) from orders where subscription_id = t_id('sub1')), 'orders fall on chosen days');
select t_ok((select sum(quantity) from order_items oi join orders o on o.id = oi.order_id where o.subscription_id = t_id('sub1')) = 6, 'servings applied to meals');
select t_ok((select status from payments where subscription_id = t_id('sub1')) = 'pending', 'subscription payment pending (no provider)');
commit;

-- Plan is full (max 1 subscriber) for the second customer; chef edits do not change the agreed price
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2"}', true);
insert into addresses (id, customer_id, line1, city) values ('40000000-0000-0000-0000-000000000002', auth.uid(), '1 Mall Road', 'Lahore');
select expect_error($$select create_subscription('30000000-0000-0000-0000-000000000001', '{1,3,5}', current_date + 3, 1, '40000000-0000-0000-0000-000000000002')$$, 'full');
select t_ok((select count(*) from subscriptions) = 0, 'customer two sees no subscriptions');
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c"}', true);
update subscription_plans set price = 9999 where id = '30000000-0000-0000-0000-000000000001';
select t_ok((select count(*) from subscriptions where chef_id = auth.uid()) = 1, 'chef sees own subscriber');
commit;
select t_ok((select total_price from subscriptions where id = t_id('sub1')) = 6000, 'plan edit does not change existing subscription');

begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3"}', true);
select t_ok((select count(*) from subscriptions) = 0, 'other chef cannot see subscriptions');
select expect_error($$select chef_confirm_subscription_payment((select id from payments limit 1))$$, 'not found');
commit;

-- Pause, resume, cancel
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
select customer_update_subscription(t_id('sub1'), 'pause');
select t_ok((select count(*) from orders where subscription_id = t_id('sub1') and status <> 'cancelled') = 0, 'pause skips upcoming meals');
select expect_error($$select customer_update_subscription(t_id('sub1'), 'pause')$$, 'Only active');
select customer_update_subscription(t_id('sub1'), 'resume');
select t_ok((select count(*) from orders where subscription_id = t_id('sub1') and status = 'pending') = 3, 'resume re-schedules remaining meals');
select customer_update_subscription(t_id('sub1'), 'cancel');
select t_ok((select status from subscriptions where id = t_id('sub1')) = 'cancelled', 'subscription cancelled');
select expect_error($$select customer_update_subscription(t_id('sub1'), 'resume')$$, 'Only paused');
commit;

-- ======================= DONATIONS =======================
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
select expect_error($$select create_donation((select id from ngo_partners limit 1), 0)$$, 'between 1 and 500');
insert into t_ids select 'don1', (create_donation((select id from ngo_partners where meal_price = 250), 10, 'one_time')).id;
select t_ok((select amount from donations where id = t_id('don1')) = 2500, 'donation amount computed on server');
select t_ok((select status from donations where id = t_id('don1')) = 'pledged', 'donation recorded as pledged, not delivered');
select expect_error($$update donations set status = 'delivered'$$, 'permission denied');
select cancel_donation(t_id('don1'));
select expect_error($$select cancel_donation(t_id('don1'))$$, 'no longer be cancelled');
commit;

-- ======================= CHATBOT =======================
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1"}', true);
insert into chatbot_conversations (id, user_id, title) values ('50000000-0000-0000-0000-000000000001', auth.uid(), 'Plans');
insert into chatbot_messages (conversation_id, role, content) values ('50000000-0000-0000-0000-000000000001', 'user', 'Hi');
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2"}', true);
select t_ok((select count(*) from chatbot_messages) = 0, 'other user cannot read chat history');
select expect_error($$insert into chatbot_messages (conversation_id, role, content) values ('50000000-0000-0000-0000-000000000001', 'user', 'x')$$, 'row-level security');
commit;

\echo ALL MARKETPLACE TESTS PASSED
