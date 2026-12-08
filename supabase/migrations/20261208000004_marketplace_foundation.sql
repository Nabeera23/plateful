-- =====================================================================
-- Plateful Phase 1: marketplace foundation
--
-- Adds everything the Customer and Chef modules need:
--   chef approval + public chef profile, private pickup location,
--   saved addresses, meals, subscription plans, subscriptions,
--   server side order placement, chef order workflow, automatic rider
--   assignment, payments, reviews, NGO partners, donations, chatbot,
--   and a storage bucket for meal photos.
--
-- Rules enforced here (not just in the app):
--   * Prices and totals are always calculated in the database.
--   * Customers, chefs and riders only reach their own rows (RLS).
--   * Only approved chefs and active, available meals are public.
--   * Chefs move orders pending > confirmed > preparing > ready_for_pickup.
--     Only riders can move them further (see rider_update_delivery_status).
--   * Reviews only for the customer's own delivered order, one per order.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.chef_approval_status as enum ('pending', 'approved', 'rejected');
create type public.plan_duration as enum ('weekly', 'monthly');
create type public.subscription_status as enum ('active', 'paused', 'cancelled', 'completed');
create type public.payment_status as enum ('pending', 'paid', 'refunded', 'failed');
create type public.donation_frequency as enum ('one_time', 'weekly', 'monthly');
create type public.donation_status as enum ('pledged', 'scheduled', 'delivered', 'cancelled');

-- Platform settings used by the pricing functions (one place to change them).
create or replace function public.platform_delivery_fee()
returns numeric
language sql
immutable
set search_path = ''
as $$ select 150::numeric $$;

-- Orders and subscription changes must be made this long before delivery.
create or replace function public.platform_change_cutoff()
returns interval
language sql
immutable
set search_path = ''
as $$ select interval '12 hours' $$;

-- ---------------------------------------------------------------------
-- Allowed tag vocabularies (kept in SQL so the database validates them)
-- ---------------------------------------------------------------------
create or replace function public.allowed_dietary_tags()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['vegetarian', 'vegan', 'halal', 'gluten_free', 'dairy_free', 'high_protein', 'low_carb', 'keto', 'diabetic_friendly', 'spicy']
$$;

create or replace function public.allowed_allergens()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['gluten', 'dairy', 'eggs', 'peanuts', 'tree_nuts', 'soy', 'fish', 'shellfish', 'sesame', 'mustard']
$$;

-- ---------------------------------------------------------------------
-- Customer preferences on the profile
-- ---------------------------------------------------------------------
alter table public.profiles
  add column dietary_preferences text[] not null default '{}',
  add column allergens text[] not null default '{}',
  add constraint profiles_dietary_valid check (dietary_preferences <@ public.allowed_dietary_tags()),
  add constraint profiles_allergens_valid check (allergens <@ public.allowed_allergens());

grant update (dietary_preferences, allergens) on public.profiles to authenticated;

-- ---------------------------------------------------------------------
-- Chefs: public profile + private pickup location + approval
-- The pickup address is a home address, so it moves to its own table
-- that only the chef (and admins) can read. Riders get it from the
-- delivery snapshot only when assigned.
-- ---------------------------------------------------------------------
create table public.chef_pickup_locations (
  chef_id     uuid primary key references public.chef_profiles (chef_id) on delete cascade,
  address     text not null default '' check (char_length(address) <= 300),
  lat         double precision check (lat between -90 and 90),
  lng         double precision check (lng between -180 and 180),
  updated_at  timestamptz not null default now()
);

insert into public.chef_pickup_locations (chef_id, address, lat, lng)
select chef_id, pickup_address, pickup_lat, pickup_lng from public.chef_profiles;

create trigger chef_pickup_locations_updated_at
  before update on public.chef_pickup_locations
  for each row execute function public.set_updated_at();

alter table public.chef_profiles
  drop column pickup_address,
  drop column pickup_lat,
  drop column pickup_lng,
  add column bio text not null default '' check (char_length(bio) <= 600),
  add column cuisines text[] not null default '{}' check (cardinality(cuisines) <= 8),
  add column service_area text not null default '' check (char_length(service_area) <= 160),
  add column photo_url text check (photo_url is null or char_length(photo_url) <= 500),
  add column is_accepting_orders boolean not null default true,
  add column approval_status public.chef_approval_status not null default 'pending',
  add column approval_note text check (approval_note is null or char_length(approval_note) <= 300),
  add column approved_at timestamptz,
  add column rating_avg numeric(3, 2) not null default 0,
  add column rating_count integer not null default 0;

create index chef_profiles_approved_idx on public.chef_profiles (approval_status) where approval_status = 'approved';

-- Column grants: chefs edit their public profile, never their approval or rating.
revoke update on public.chef_profiles from authenticated;
grant update (kitchen_name, bio, cuisines, service_area, photo_url, is_accepting_orders)
  on public.chef_profiles to authenticated;

create policy "chef_profiles: public read approved"
  on public.chef_profiles for select to anon, authenticated
  using (approval_status = 'approved');

alter table public.chef_pickup_locations enable row level security;

create policy "chef_pickup_locations: chef own or admin read"
  on public.chef_pickup_locations for select to authenticated
  using (chef_id = (select auth.uid()) or (select public.is_admin()));

create policy "chef_pickup_locations: chef update own"
  on public.chef_pickup_locations for update to authenticated
  using (chef_id = (select auth.uid()))
  with check (chef_id = (select auth.uid()));

revoke all on public.chef_pickup_locations from anon;
revoke insert, update, delete on public.chef_pickup_locations from authenticated;
grant update (address, lat, lng) on public.chef_pickup_locations to authenticated;

-- New chefs also get an (empty) pickup location row.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.user_role;
begin
  v_role := case new.raw_user_meta_data ->> 'role'
    when 'chef'  then 'chef'::public.user_role
    when 'rider' then 'rider'::public.user_role
    else 'customer'::public.user_role
  end;

  insert into public.profiles (id, role, full_name, phone)
  values (
    new.id,
    v_role,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120),
    left(nullif(new.raw_user_meta_data ->> 'phone', ''), 30)
  );

  if v_role = 'rider' then
    insert into public.rider_profiles (rider_id) values (new.id);
  elsif v_role = 'chef' then
    insert into public.chef_profiles (chef_id, kitchen_name)
    values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120));
    insert into public.chef_pickup_locations (chef_id) values (new.id);
  end if;

  return new;
end;
$$;

-- Delivery snapshot now reads the private pickup location.
create or replace function public.create_delivery_for_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pickup_name    text;
  v_pickup_address text;
  v_pickup_phone   text;
  v_pickup_lat     double precision;
  v_pickup_lng     double precision;
  v_delivery_id    uuid;
begin
  select
    coalesce(nullif(cp.kitchen_name, ''), nullif(p.full_name, ''), 'Plateful kitchen'),
    coalesce(nullif(pl.address, ''), 'Pickup address not set'),
    p.phone,
    pl.lat,
    pl.lng
  into v_pickup_name, v_pickup_address, v_pickup_phone, v_pickup_lat, v_pickup_lng
  from public.profiles p
  left join public.chef_profiles cp on cp.chef_id = p.id
  left join public.chef_pickup_locations pl on pl.chef_id = p.id
  where p.id = new.chef_id;

  insert into public.deliveries (
    order_id,
    pickup_name, pickup_address, pickup_phone, pickup_lat, pickup_lng,
    dropoff_name, dropoff_address, dropoff_phone, dropoff_lat, dropoff_lng,
    instructions
  ) values (
    new.id,
    v_pickup_name, v_pickup_address, v_pickup_phone, v_pickup_lat, v_pickup_lng,
    new.contact_name, new.delivery_address, new.contact_phone, new.delivery_lat, new.delivery_lng,
    new.delivery_instructions
  )
  returning id into v_delivery_id;

  insert into public.delivery_events (delivery_id, actor_id, event_type, to_status)
  values (v_delivery_id, auth.uid(), 'created', 'pending');

  return new;
end;
$$;

-- Is this chef approved and open for business?
create or replace function public.is_chef_open(p_chef_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.chef_profiles
    where chef_id = p_chef_id and approval_status = 'approved' and is_accepting_orders
  );
$$;

create or replace function public.is_chef_approved(p_chef_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.chef_profiles where chef_id = p_chef_id and approval_status = 'approved');
$$;

-- Admin (and the SQL editor during development) approves or rejects chefs.
create or replace function public.admin_set_chef_approval(
  p_chef_id uuid,
  p_status public.chef_approval_status,
  p_note text default null
)
returns public.chef_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.chef_profiles;
begin
  if not public.is_admin() then
    raise exception 'Only admins can approve chefs' using errcode = '42501';
  end if;

  update public.chef_profiles
     set approval_status = p_status,
         approval_note = left(nullif(trim(p_note), ''), 300),
         approved_at = case when p_status = 'approved' then now() else null end
   where chef_id = p_chef_id
  returning * into c;

  if c.chef_id is null then
    raise exception 'Chef not found' using errcode = 'P0002';
  end if;
  return c;
end;
$$;

-- ---------------------------------------------------------------------
-- Saved delivery addresses
-- ---------------------------------------------------------------------
create table public.addresses (
  id            uuid primary key default gen_random_uuid(),
  customer_id   uuid not null references public.profiles (id) on delete cascade,
  label         text not null default 'Home' check (char_length(label) between 1 and 40),
  line1         text not null check (char_length(line1) between 3 and 200),
  area          text not null default '' check (char_length(area) <= 100),
  city          text not null check (char_length(city) between 2 and 80),
  lat           double precision check (lat between -90 and 90),
  lng           double precision check (lng between -180 and 180),
  instructions  text check (instructions is null or char_length(instructions) <= 300),
  is_default    boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index addresses_customer_idx on public.addresses (customer_id);
create unique index addresses_one_default on public.addresses (customer_id) where is_default;

create trigger addresses_updated_at
  before update on public.addresses
  for each row execute function public.set_updated_at();

alter table public.addresses enable row level security;

create policy "addresses: own"
  on public.addresses for all to authenticated
  using (customer_id = (select auth.uid()))
  with check (customer_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Meals
-- ---------------------------------------------------------------------
create table public.meals (
  id                 uuid primary key default gen_random_uuid(),
  chef_id            uuid not null references public.chef_profiles (chef_id) on delete cascade,
  name               text not null check (char_length(name) between 2 and 120),
  description        text not null default '' check (char_length(description) <= 1000),
  price              numeric(10, 2) not null check (price > 0 and price <= 100000),
  category           text not null check (category in ('breakfast', 'lunch', 'dinner', 'snack', 'dessert', 'beverage')),
  cuisine            text not null default '' check (char_length(cuisine) <= 60),
  dietary_tags       text[] not null default '{}' check (dietary_tags <@ public.allowed_dietary_tags()),
  ingredients        text not null default '' check (char_length(ingredients) <= 1000),
  allergens          text[] not null default '{}' check (allergens <@ public.allowed_allergens()),
  -- Nutrition is optional and always an estimate provided by the chef.
  calories           integer check (calories is null or calories between 0 and 5000),
  protein_g          numeric(6, 1) check (protein_g is null or protein_g between 0 and 500),
  carbs_g            numeric(6, 1) check (carbs_g is null or carbs_g between 0 and 500),
  fat_g              numeric(6, 1) check (fat_g is null or fat_g between 0 and 500),
  prep_time_minutes  integer not null default 30 check (prep_time_minutes between 1 and 600),
  image_url          text check (image_url is null or char_length(image_url) <= 500),
  is_active          boolean not null default true,   -- false = deleted/archived by chef
  is_available       boolean not null default true,   -- false = temporarily sold out
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index meals_chef_idx on public.meals (chef_id);
create index meals_browse_idx on public.meals (category) where is_active and is_available;

create trigger meals_updated_at
  before update on public.meals
  for each row execute function public.set_updated_at();

alter table public.meals enable row level security;

create policy "meals: public read active from approved chefs"
  on public.meals for select to anon, authenticated
  using (is_active and is_available and public.is_chef_approved(chef_id));

create policy "meals: chef read own"
  on public.meals for select to authenticated
  using (chef_id = (select auth.uid()));

create policy "meals: chef insert own"
  on public.meals for insert to authenticated
  with check (chef_id = (select auth.uid()) and (select public.current_user_role()) = 'chef');

create policy "meals: chef update own"
  on public.meals for update to authenticated
  using (chef_id = (select auth.uid()))
  with check (chef_id = (select auth.uid()));

create policy "meals: chef delete own"
  on public.meals for delete to authenticated
  using (chef_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Subscription plans (and the meals they rotate through)
-- Days use ISO numbering: 1 = Monday ... 7 = Sunday.
-- ---------------------------------------------------------------------
create table public.subscription_plans (
  id                  uuid primary key default gen_random_uuid(),
  chef_id             uuid not null references public.chef_profiles (chef_id) on delete cascade,
  name                text not null check (char_length(name) between 2 and 120),
  description         text not null default '' check (char_length(description) <= 1000),
  duration            public.plan_duration not null,
  price               numeric(10, 2) not null check (price > 0 and price <= 1000000),  -- per cycle, per serving
  deliveries_per_week integer not null check (deliveries_per_week between 1 and 7),
  meals_per_delivery  integer not null default 1 check (meals_per_delivery between 1 and 5),
  available_days      smallint[] not null check (
                        available_days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
                        and cardinality(available_days) between 1 and 7
                      ),
  max_servings        integer not null default 1 check (max_servings between 1 and 10),
  max_subscribers     integer check (max_subscribers is null or max_subscribers between 1 and 10000),
  is_active           boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint plans_days_cover_deliveries check (cardinality(available_days) >= deliveries_per_week)
);

create index subscription_plans_chef_idx on public.subscription_plans (chef_id);

create trigger subscription_plans_updated_at
  before update on public.subscription_plans
  for each row execute function public.set_updated_at();

create table public.plan_meals (
  plan_id   uuid not null references public.subscription_plans (id) on delete cascade,
  meal_id   uuid not null references public.meals (id) on delete cascade,
  position  integer not null default 0,
  primary key (plan_id, meal_id)
);

create index plan_meals_meal_idx on public.plan_meals (meal_id);

-- A plan may only include the same chef's meals.
create or replace function public.validate_plan_meal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.subscription_plans p
    join public.meals m on m.chef_id = p.chef_id
    where p.id = new.plan_id and m.id = new.meal_id
  ) then
    raise exception 'A plan can only include your own meals' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger plan_meals_validate
  before insert or update on public.plan_meals
  for each row execute function public.validate_plan_meal();

alter table public.subscription_plans enable row level security;
alter table public.plan_meals enable row level security;

create policy "plans: public read active from approved chefs"
  on public.subscription_plans for select to anon, authenticated
  using (is_active and public.is_chef_approved(chef_id));

create policy "plans: chef read own"
  on public.subscription_plans for select to authenticated
  using (chef_id = (select auth.uid()));

create policy "plans: chef insert own"
  on public.subscription_plans for insert to authenticated
  with check (chef_id = (select auth.uid()) and (select public.current_user_role()) = 'chef');

create policy "plans: chef update own"
  on public.subscription_plans for update to authenticated
  using (chef_id = (select auth.uid()))
  with check (chef_id = (select auth.uid()));

-- Plans are deactivated, not deleted, so subscriptions keep their history.
revoke delete on public.subscription_plans from anon, authenticated;

create policy "plan_meals: read if plan visible"
  on public.plan_meals for select to anon, authenticated
  using (exists (select 1 from public.subscription_plans p where p.id = plan_id));

create policy "plan_meals: chef manage own"
  on public.plan_meals for all to authenticated
  using (exists (select 1 from public.subscription_plans p where p.id = plan_id and p.chef_id = (select auth.uid())))
  with check (exists (select 1 from public.subscription_plans p where p.id = plan_id and p.chef_id = (select auth.uid())));

-- ---------------------------------------------------------------------
-- Subscriptions. Plan details are copied in when the customer
-- subscribes, so later plan edits never change an agreed subscription.
-- ---------------------------------------------------------------------
create table public.subscriptions (
  id                     uuid primary key default gen_random_uuid(),
  customer_id            uuid not null references public.profiles (id) on delete restrict,
  chef_id                uuid not null references public.chef_profiles (chef_id) on delete restrict,
  plan_id                uuid not null references public.subscription_plans (id) on delete restrict,
  status                 public.subscription_status not null default 'active',
  plan_name              text not null,
  duration               public.plan_duration not null,
  unit_price             numeric(10, 2) not null check (unit_price > 0),
  servings               integer not null check (servings between 1 and 10),
  total_price            numeric(12, 2) not null check (total_price > 0),
  deliveries_per_week    integer not null,
  meals_per_delivery     integer not null,
  delivery_days          smallint[] not null,
  start_date             date not null,
  end_date               date not null,
  contact_name           text not null check (char_length(contact_name) <= 120),
  contact_phone          text check (contact_phone is null or char_length(contact_phone) <= 30),
  delivery_address       text not null check (char_length(delivery_address) <= 300),
  delivery_lat           double precision,
  delivery_lng           double precision,
  delivery_instructions  text check (delivery_instructions is null or char_length(delivery_instructions) <= 500),
  paused_at              timestamptz,
  cancelled_at           timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint subscriptions_dates check (end_date >= start_date)
);

create index subscriptions_customer_idx on public.subscriptions (customer_id, created_at desc);
create index subscriptions_chef_idx on public.subscriptions (chef_id, status);
create index subscriptions_plan_idx on public.subscriptions (plan_id);

create trigger subscriptions_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

alter table public.subscriptions enable row level security;

create policy "subscriptions: customer, chef or admin read"
  on public.subscriptions for select to authenticated
  using (
    customer_id = (select auth.uid())
    or chef_id = (select auth.uid())
    or (select public.is_admin())
  );

revoke insert, update, delete on public.subscriptions from anon, authenticated;

-- ---------------------------------------------------------------------
-- Orders: link to subscriptions, cancellation reason, chef timestamps.
-- Order items keep a snapshot of the meal's nutrition.
-- ---------------------------------------------------------------------
alter table public.orders
  add column subscription_id uuid references public.subscriptions (id) on delete set null,
  add column cancel_reason text check (cancel_reason is null or char_length(cancel_reason) <= 300),
  add column cancelled_by uuid references public.profiles (id) on delete set null,
  add column confirmed_at timestamptz,
  add column ready_at timestamptz;

create index orders_subscription_idx on public.orders (subscription_id);
create index orders_scheduled_idx on public.orders (scheduled_for);
create index orders_cancelled_by_idx on public.orders (cancelled_by);

alter table public.order_items
  add column meal_id uuid references public.meals (id) on delete set null,
  add column calories integer,
  add column protein_g numeric(6, 1),
  add column carbs_g numeric(6, 1),
  add column fat_g numeric(6, 1);

create index order_items_meal_idx on public.order_items (meal_id);

-- Orders are only created and changed through the functions below.
revoke insert, update, delete on public.orders from anon, authenticated;
revoke insert, update, delete on public.order_items from anon, authenticated;

-- ---------------------------------------------------------------------
-- Payments. No payment provider is connected yet: orders are cash on
-- delivery and subscriptions are paid by bank transfer or cash, then
-- confirmed by the chef. Nothing here moves real money.
-- ---------------------------------------------------------------------
create table public.payments (
  id                  uuid primary key default gen_random_uuid(),
  payer_id            uuid not null references public.profiles (id) on delete restrict,
  chef_id             uuid references public.chef_profiles (chef_id) on delete set null,
  order_id            uuid references public.orders (id) on delete cascade,
  subscription_id     uuid references public.subscriptions (id) on delete cascade,
  donation_id         uuid,  -- foreign key added after the donations table
  amount              numeric(12, 2) not null check (amount >= 0),
  method              text not null check (method in ('cash_on_delivery', 'bank_transfer', 'manual')),
  status              public.payment_status not null default 'pending',
  provider_reference  text check (provider_reference is null or char_length(provider_reference) <= 120),
  paid_at             timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint payments_one_target check (num_nonnulls(order_id, subscription_id, donation_id) = 1)
);

create index payments_payer_idx on public.payments (payer_id);
create index payments_chef_idx on public.payments (chef_id, status);
create index payments_order_idx on public.payments (order_id);
create index payments_subscription_idx on public.payments (subscription_id);
create index payments_donation_idx on public.payments (donation_id);

create trigger payments_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

alter table public.payments enable row level security;

create policy "payments: payer, chef or admin read"
  on public.payments for select to authenticated
  using (
    payer_id = (select auth.uid())
    or chef_id = (select auth.uid())
    or (select public.is_admin())
  );

revoke insert, update, delete on public.payments from anon, authenticated;

-- Cash on delivery is collected when the rider completes the delivery.
create or replace function public.mark_cod_paid_on_delivery()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'delivered' and old.status is distinct from 'delivered' then
    update public.payments
       set status = 'paid', paid_at = now()
     where order_id = new.id
       and method = 'cash_on_delivery'
       and status = 'pending';
  elsif new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    update public.payments
       set status = 'failed'
     where order_id = new.id
       and method = 'cash_on_delivery'
       and status = 'pending';
  end if;
  return new;
end;
$$;

create trigger orders_cod_payment
  after update of status on public.orders
  for each row execute function public.mark_cod_paid_on_delivery();

-- ---------------------------------------------------------------------
-- Placing a one off order. Everything is priced here, on the server.
-- p_items: [{"meal_id": "...", "quantity": 2}, ...]
-- ---------------------------------------------------------------------
create or replace function public.place_order(
  p_items jsonb,
  p_address_id uuid,
  p_instructions text default null,
  p_scheduled_for timestamptz default null
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v_profile   public.profiles;
  v_address   public.addresses;
  v_chef_id   uuid;
  v_subtotal  numeric(12, 2) := 0;
  v_order     public.orders;
  v_item      record;
  v_count     integer;
begin
  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.id is null or v_profile.role <> 'customer' then
    raise exception 'Only customers can place orders' using errcode = '42501';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one meal' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) > 20 then
    raise exception 'Too many items in one order' using errcode = '22023';
  end if;

  select * into v_address from public.addresses where id = p_address_id and customer_id = v_uid;
  if v_address.id is null then
    raise exception 'Choose one of your saved addresses' using errcode = '22023';
  end if;

  if p_scheduled_for is not null and (p_scheduled_for < now() or p_scheduled_for > now() + interval '30 days') then
    raise exception 'Choose a delivery time within the next 30 days' using errcode = '22023';
  end if;

  -- Validate every line against live meal data.
  select count(*), min(m.chef_id::text)::uuid
    into v_count, v_chef_id
  from jsonb_to_recordset(p_items) as i(meal_id uuid, quantity integer)
  join public.meals m on m.id = i.meal_id and m.is_active and m.is_available
  where i.quantity between 1 and 20;

  if v_count <> jsonb_array_length(p_items) then
    raise exception 'One of the meals is unavailable or the quantity is invalid' using errcode = '22023';
  end if;
  if (select count(distinct m.chef_id)
        from jsonb_to_recordset(p_items) as i(meal_id uuid, quantity integer)
        join public.meals m on m.id = i.meal_id) <> 1 then
    raise exception 'An order can only contain meals from one chef' using errcode = '22023';
  end if;
  if not public.is_chef_open(v_chef_id) then
    raise exception 'This chef is not taking orders right now' using errcode = '22023';
  end if;

  select coalesce(sum(m.price * i.quantity), 0) into v_subtotal
  from jsonb_to_recordset(p_items) as i(meal_id uuid, quantity integer)
  join public.meals m on m.id = i.meal_id;

  insert into public.orders (
    customer_id, chef_id, status, subtotal, delivery_fee,
    contact_name, contact_phone, delivery_address, delivery_lat, delivery_lng,
    delivery_instructions, scheduled_for
  ) values (
    v_uid, v_chef_id, 'pending', v_subtotal, public.platform_delivery_fee(),
    coalesce(nullif(v_profile.full_name, ''), 'Customer'), v_profile.phone,
    concat_ws(', ', v_address.line1, nullif(v_address.area, ''), v_address.city),
    v_address.lat, v_address.lng,
    left(nullif(trim(concat_ws(' ', v_address.instructions, p_instructions)), ''), 500),
    p_scheduled_for
  )
  returning * into v_order;

  insert into public.order_items (order_id, meal_id, name, quantity, unit_price, calories, protein_g, carbs_g, fat_g)
  select v_order.id, m.id, m.name, i.quantity, m.price, m.calories, m.protein_g, m.carbs_g, m.fat_g
  from jsonb_to_recordset(p_items) as i(meal_id uuid, quantity integer)
  join public.meals m on m.id = i.meal_id;

  insert into public.payments (payer_id, chef_id, order_id, amount, method)
  values (v_uid, v_chef_id, v_order.id, v_order.total, 'cash_on_delivery');

  return v_order;
end;
$$;

-- ---------------------------------------------------------------------
-- Subscribing. Creates the subscription, one order per delivery day in
-- the first cycle (weekly = 7 days, monthly = 28 days), and a pending
-- payment record. Renewal needs a payment provider and a scheduled job;
-- it is not automated yet.
-- ---------------------------------------------------------------------
create or replace function public.create_subscription(
  p_plan_id uuid,
  p_delivery_days smallint[],
  p_start_date date,
  p_servings integer,
  p_address_id uuid,
  p_instructions text default null
)
returns public.subscriptions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid        uuid := auth.uid();
  v_profile    public.profiles;
  v_plan       public.subscription_plans;
  v_address    public.addresses;
  v_sub        public.subscriptions;
  v_days       smallint[];
  v_end        date;
  v_today      date := (now() at time zone 'Asia/Karachi')::date;
  v_taken      integer;
begin
  select * into v_profile from public.profiles where id = v_uid;
  if v_profile.id is null or v_profile.role <> 'customer' then
    raise exception 'Only customers can subscribe' using errcode = '42501';
  end if;

  select * into v_plan from public.subscription_plans where id = p_plan_id for share;
  if v_plan.id is null or not v_plan.is_active then
    raise exception 'This plan is not available' using errcode = '22023';
  end if;
  if not public.is_chef_open(v_plan.chef_id) then
    raise exception 'This chef is not taking new subscriptions right now' using errcode = '22023';
  end if;

  select array_agg(distinct d order by d) into v_days from unnest(p_delivery_days) as d;
  if v_days is null
     or cardinality(v_days) <> v_plan.deliveries_per_week
     or not (v_days <@ v_plan.available_days) then
    raise exception 'Choose % delivery day(s) from the days this plan offers', v_plan.deliveries_per_week
      using errcode = '22023';
  end if;

  if p_servings is null or p_servings < 1 or p_servings > v_plan.max_servings then
    raise exception 'Choose between 1 and % servings', v_plan.max_servings using errcode = '22023';
  end if;

  if p_start_date is null or p_start_date <= v_today or p_start_date > v_today + 30 then
    raise exception 'Start date must be between tomorrow and 30 days from now' using errcode = '22023';
  end if;

  select * into v_address from public.addresses where id = p_address_id and customer_id = v_uid;
  if v_address.id is null then
    raise exception 'Choose one of your saved addresses' using errcode = '22023';
  end if;

  if v_plan.max_subscribers is not null then
    select count(*) into v_taken from public.subscriptions
    where plan_id = v_plan.id and status in ('active', 'paused');
    if v_taken >= v_plan.max_subscribers then
      raise exception 'This plan is full right now' using errcode = '22023';
    end if;
  end if;

  v_end := p_start_date + case v_plan.duration when 'weekly' then 6 else 27 end;

  insert into public.subscriptions (
    customer_id, chef_id, plan_id, status, plan_name, duration, unit_price, servings, total_price,
    deliveries_per_week, meals_per_delivery, delivery_days, start_date, end_date,
    contact_name, contact_phone, delivery_address, delivery_lat, delivery_lng, delivery_instructions
  ) values (
    v_uid, v_plan.chef_id, v_plan.id, 'active', v_plan.name, v_plan.duration, v_plan.price, p_servings,
    v_plan.price * p_servings,
    v_plan.deliveries_per_week, v_plan.meals_per_delivery, v_days, p_start_date, v_end,
    coalesce(nullif(v_profile.full_name, ''), 'Customer'), v_profile.phone,
    concat_ws(', ', v_address.line1, nullif(v_address.area, ''), v_address.city),
    v_address.lat, v_address.lng,
    left(nullif(trim(concat_ws(' ', v_address.instructions, p_instructions)), ''), 500)
  )
  returning * into v_sub;

  perform public.generate_subscription_orders(v_sub.id, p_start_date);

  insert into public.payments (payer_id, chef_id, subscription_id, amount, method)
  values (v_uid, v_sub.chef_id, v_sub.id, v_sub.total_price, 'bank_transfer');

  return v_sub;
end;
$$;

-- Internal: create the delivery orders for a subscription from p_from to
-- its end date. Each order carries its share of the subscription price
-- (for earnings), but it is paid through the subscription payment.
create or replace function public.generate_subscription_orders(p_subscription_id uuid, p_from date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  s          public.subscriptions;
  v_dates    date[];
  v_total    integer;
  v_share    numeric(12, 2);
  v_meals    uuid[];
  v_order_id uuid;
  v_meal     public.meals;
  v_idx      integer := 0;
  v_date     date;
  v_made     integer := 0;
begin
  select * into s from public.subscriptions where id = p_subscription_id;

  -- All delivery dates in the full cycle (used for the per delivery share).
  select array_agg(d::date order by d) into v_dates
  from generate_series(s.start_date, s.end_date, interval '1 day') as d
  where extract(isodow from d)::smallint = any (s.delivery_days);

  v_total := coalesce(cardinality(v_dates), 0);
  if v_total = 0 then
    return 0;
  end if;
  v_share := round(s.total_price / v_total, 2);

  select array_agg(pm.meal_id order by pm.position, pm.meal_id) into v_meals
  from public.plan_meals pm
  join public.meals m on m.id = pm.meal_id and m.is_active
  where pm.plan_id = s.plan_id;

  foreach v_date in array v_dates loop
    v_idx := v_idx + 1;
    continue when v_date < greatest(p_from, s.start_date);

    insert into public.orders (
      customer_id, chef_id, subscription_id, status, subtotal, delivery_fee,
      contact_name, contact_phone, delivery_address, delivery_lat, delivery_lng,
      delivery_instructions, scheduled_for
    ) values (
      s.customer_id, s.chef_id, s.id, 'pending', v_share, 0,
      s.contact_name, s.contact_phone, s.delivery_address, s.delivery_lat, s.delivery_lng,
      s.delivery_instructions,
      (v_date + time '13:00') at time zone 'Asia/Karachi'
    )
    returning id into v_order_id;

    if v_meals is not null and cardinality(v_meals) > 0 then
      select * into v_meal from public.meals where id = v_meals[((v_idx - 1) % cardinality(v_meals)) + 1];
      insert into public.order_items (order_id, meal_id, name, quantity, unit_price, calories, protein_g, carbs_g, fat_g)
      values (v_order_id, v_meal.id, v_meal.name, s.meals_per_delivery * s.servings, 0,
              v_meal.calories, v_meal.protein_g, v_meal.carbs_g, v_meal.fat_g);
    else
      insert into public.order_items (order_id, name, quantity, unit_price)
      values (v_order_id, s.plan_name || ' (chef''s choice)', s.meals_per_delivery * s.servings, 0);
    end if;

    v_made := v_made + 1;
  end loop;

  return v_made;
end;
$$;

-- Internal: cancel a subscription's upcoming orders the chef has not
-- started, outside the change cutoff.
create or replace function public.cancel_upcoming_subscription_orders(p_subscription_id uuid, p_reason text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.orders
     set status = 'cancelled', cancel_reason = p_reason, cancelled_by = auth.uid()
   where subscription_id = p_subscription_id
     and status in ('pending', 'confirmed')
     and scheduled_for > now() + public.platform_change_cutoff();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Customer actions on a subscription.
create or replace function public.customer_update_subscription(p_subscription_id uuid, p_action text)
returns public.subscriptions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  s      public.subscriptions;
  v_from date;
begin
  select * into s from public.subscriptions where id = p_subscription_id for update;
  if s.id is null or s.customer_id is distinct from v_uid then
    raise exception 'Subscription not found' using errcode = 'P0002';
  end if;

  if p_action = 'pause' then
    if s.status <> 'active' then
      raise exception 'Only active subscriptions can be paused' using errcode = '22023';
    end if;
    perform public.cancel_upcoming_subscription_orders(s.id, 'Subscription paused');
    update public.subscriptions set status = 'paused', paused_at = now() where id = s.id returning * into s;

  elsif p_action = 'resume' then
    if s.status <> 'paused' then
      raise exception 'Only paused subscriptions can be resumed' using errcode = '22023';
    end if;
    -- Re-create the remaining deliveries in the current cycle that are
    -- still outside the cutoff and were skipped while paused.
    v_from := ((now() + public.platform_change_cutoff()) at time zone 'Asia/Karachi')::date + 1;
    if v_from <= s.end_date then
      perform public.generate_subscription_orders(s.id, v_from);
      -- Remove duplicates: keep only one non cancelled order per date.
      delete from public.orders o
      using public.orders o2
      where o.subscription_id = s.id and o2.subscription_id = s.id
        and o.id <> o2.id
        and o.status = 'pending' and o2.status <> 'cancelled'
        and (o.scheduled_for at time zone 'Asia/Karachi')::date = (o2.scheduled_for at time zone 'Asia/Karachi')::date
        and o.created_at > o2.created_at;
    end if;
    update public.subscriptions set status = 'active', paused_at = null where id = s.id returning * into s;

  elsif p_action = 'cancel' then
    if s.status not in ('active', 'paused') then
      raise exception 'This subscription is already closed' using errcode = '22023';
    end if;
    perform public.cancel_upcoming_subscription_orders(s.id, 'Subscription cancelled');
    update public.subscriptions set status = 'cancelled', cancelled_at = now() where id = s.id returning * into s;

  else
    raise exception 'Unknown action' using errcode = '22023';
  end if;

  return s;
end;
$$;

-- ---------------------------------------------------------------------
-- Order workflow for customers and chefs
-- ---------------------------------------------------------------------

-- Customers may cancel while the chef has not accepted yet.
create or replace function public.customer_cancel_order(p_order_id uuid, p_reason text default null)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
begin
  select * into o from public.orders where id = p_order_id for update;
  if o.id is null or o.customer_id is distinct from auth.uid() then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;
  if o.status <> 'pending' then
    raise exception 'This order can no longer be cancelled. The chef has already accepted it.' using errcode = '22023';
  end if;

  update public.orders
     set status = 'cancelled',
         cancel_reason = coalesce(left(nullif(trim(p_reason), ''), 300), 'Cancelled by customer'),
         cancelled_by = auth.uid()
   where id = o.id
  returning * into o;
  return o;
end;
$$;

-- Internal: give waiting deliveries for soon to be ready orders to the
-- online rider with the fewest open deliveries. Orders scheduled more
-- than 24 hours ahead wait until they get closer.
create or replace function public.auto_assign_deliveries()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  d        record;
  v_rider  uuid;
  v_count  integer := 0;
begin
  for d in
    select dl.id
    from public.deliveries dl
    join public.orders o on o.id = dl.order_id
    where dl.status = 'pending'
      and o.status in ('confirmed', 'preparing', 'ready_for_pickup')
      and (o.scheduled_for is null or o.scheduled_for <= now() + interval '24 hours')
    order by coalesce(o.scheduled_for, o.created_at)
    for update of dl skip locked
  loop
    select rp.rider_id into v_rider
    from public.rider_profiles rp
    join public.profiles p on p.id = rp.rider_id and p.role = 'rider'
    where rp.is_online
    order by (
      select count(*) from public.deliveries x
      where x.rider_id = rp.rider_id and x.status in ('assigned', 'accepted', 'picked_up', 'out_for_delivery')
    ), rp.last_online_at nulls last
    limit 1;

    exit when v_rider is null;

    update public.deliveries
       set rider_id = v_rider, status = 'assigned', assigned_at = now()
     where id = d.id;

    insert into public.delivery_events (delivery_id, rider_id, actor_id, event_type, from_status, to_status, note)
    values (d.id, v_rider, auth.uid(), 'assigned', 'pending', 'assigned', 'Assigned automatically');

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- Chef moves an order through the kitchen steps. Delivery steps belong to riders.
create or replace function public.chef_update_order_status(
  p_order_id uuid,
  p_status public.order_status,
  p_reason text default null
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  o       public.orders;
  v_ok    boolean;
begin
  if public.current_user_role() is distinct from 'chef' then
    raise exception 'Only chefs can do this' using errcode = '42501';
  end if;

  select * into o from public.orders where id = p_order_id for update;
  if o.id is null or o.chef_id is distinct from auth.uid() then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  v_ok := (o.status = 'pending'   and p_status in ('confirmed', 'cancelled'))
       or (o.status = 'confirmed' and p_status in ('preparing', 'cancelled'))
       or (o.status = 'preparing' and p_status = 'ready_for_pickup');

  if not v_ok then
    raise exception 'Cannot change order from % to %', o.status, p_status using errcode = '22023';
  end if;

  if p_status = 'cancelled' and nullif(trim(p_reason), '') is null then
    raise exception 'Give the customer a reason for rejecting the order' using errcode = '22023';
  end if;

  update public.orders
     set status = p_status,
         confirmed_at = case when p_status = 'confirmed' then now() else confirmed_at end,
         ready_at = case when p_status = 'ready_for_pickup' then now() else ready_at end,
         cancel_reason = case when p_status = 'cancelled' then left(trim(p_reason), 300) else cancel_reason end,
         cancelled_by = case when p_status = 'cancelled' then auth.uid() else cancelled_by end
   where id = o.id
  returning * into o;

  if p_status in ('confirmed', 'preparing', 'ready_for_pickup') then
    perform public.auto_assign_deliveries();
  end if;

  return o;
end;
$$;

-- Chef confirms a subscription payment was received (bank transfer or cash).
create or replace function public.chef_confirm_subscription_payment(p_payment_id uuid)
returns public.payments
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.payments;
begin
  select * into p from public.payments where id = p_payment_id for update;
  if p.id is null or p.chef_id is distinct from auth.uid() or p.subscription_id is null then
    raise exception 'Payment not found' using errcode = 'P0002';
  end if;
  if p.status <> 'pending' then
    raise exception 'This payment is already %', p.status using errcode = '22023';
  end if;
  update public.payments set status = 'paid', paid_at = now() where id = p.id returning * into p;
  return p;
end;
$$;

-- Riders: going online picks up waiting deliveries; pickup needs the kitchen to be ready.
create or replace function public.rider_set_online(p_online boolean)
returns public.rider_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_rider();
  r public.rider_profiles;
begin
  if not p_online and exists (
    select 1 from public.deliveries
    where rider_id = v_uid
      and status in ('accepted', 'picked_up', 'out_for_delivery')
  ) then
    raise exception 'Finish your active delivery before going offline' using errcode = '22023';
  end if;

  insert into public.rider_profiles (rider_id, is_online, last_online_at)
  values (v_uid, p_online, case when p_online then now() end)
  on conflict (rider_id) do update
    set is_online = excluded.is_online,
        last_online_at = coalesce(excluded.last_online_at, public.rider_profiles.last_online_at)
  returning * into r;

  if p_online then
    perform public.auto_assign_deliveries();
  end if;

  return r;
end;
$$;

create or replace function public.rider_update_delivery_status(
  p_delivery_id uuid,
  p_status public.delivery_status
)
returns public.deliveries
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := public.assert_rider();
  d      public.deliveries;
  v_from public.delivery_status;
  v_next public.delivery_status;
begin
  select * into d from public.deliveries where id = p_delivery_id for update;

  if not found or d.rider_id is distinct from v_uid then
    raise exception 'Delivery not found' using errcode = 'P0002';
  end if;

  v_from := d.status;
  v_next := case v_from
    when 'accepted'         then 'picked_up'::public.delivery_status
    when 'picked_up'        then 'out_for_delivery'::public.delivery_status
    when 'out_for_delivery' then 'delivered'::public.delivery_status
    else null
  end;

  if v_next is null or p_status is distinct from v_next then
    raise exception 'Cannot change status from % to %', v_from, p_status using errcode = '22023';
  end if;

  if v_next = 'picked_up' and not exists (
    select 1 from public.orders where id = d.order_id and status = 'ready_for_pickup'
  ) then
    raise exception 'The kitchen has not marked this order ready yet' using errcode = '22023';
  end if;

  update public.deliveries
     set status              = v_next,
         picked_up_at        = case when v_next = 'picked_up'        then now() else picked_up_at end,
         out_for_delivery_at = case when v_next = 'out_for_delivery' then now() else out_for_delivery_at end,
         delivered_at        = case when v_next = 'delivered'        then now() else delivered_at end
   where id = d.id
  returning * into d;

  insert into public.delivery_events (delivery_id, rider_id, actor_id, event_type, from_status, to_status)
  values (d.id, v_uid, v_uid, 'status_changed', v_from, v_next);

  return d;
end;
$$;

-- Customers can see who is delivering their order (name and phone only).
create or replace function public.order_rider_contact(p_order_id uuid)
returns table (rider_name text, rider_phone text, rider_photo text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.full_name, p.phone, p.avatar_url
  from public.orders o
  join public.deliveries d on d.order_id = o.id
  join public.profiles p on p.id = d.rider_id
  where o.id = p_order_id
    and o.customer_id = auth.uid()
    and d.status in ('assigned', 'accepted', 'picked_up', 'out_for_delivery');
$$;

-- ---------------------------------------------------------------------
-- Reviews: one per delivered order, by that order's customer.
-- ---------------------------------------------------------------------
create table public.reviews (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null unique references public.orders (id) on delete cascade,
  customer_id    uuid not null references public.profiles (id) on delete cascade,
  chef_id        uuid not null references public.chef_profiles (chef_id) on delete cascade,
  meal_id        uuid references public.meals (id) on delete set null,
  rating         smallint not null check (rating between 1 and 5),
  comment        text not null default '' check (char_length(comment) <= 1000),
  reviewer_name  text not null default '',
  created_at     timestamptz not null default now()
);

create index reviews_chef_idx on public.reviews (chef_id, created_at desc);
create index reviews_meal_idx on public.reviews (meal_id);
create index reviews_customer_idx on public.reviews (customer_id);

-- Fill in chef and reviewer name, and check eligibility.
create or replace function public.prepare_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
begin
  select * into o from public.orders where id = new.order_id;
  if o.id is null or o.customer_id is distinct from new.customer_id then
    raise exception 'You can only review your own orders' using errcode = '42501';
  end if;
  if o.status <> 'delivered' then
    raise exception 'You can review an order after it has been delivered' using errcode = '22023';
  end if;
  if new.meal_id is not null and not exists (
    select 1 from public.order_items where order_id = o.id and meal_id = new.meal_id
  ) then
    raise exception 'That meal was not part of this order' using errcode = '22023';
  end if;

  new.chef_id := o.chef_id;
  new.reviewer_name := coalesce(
    nullif(split_part((select full_name from public.profiles where id = new.customer_id), ' ', 1), ''),
    'Customer'
  );
  return new;
end;
$$;

create trigger reviews_prepare
  before insert on public.reviews
  for each row execute function public.prepare_review();

create or replace function public.refresh_chef_rating()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_chef uuid := coalesce(new.chef_id, old.chef_id);
begin
  update public.chef_profiles c
     set rating_avg = coalesce((select round(avg(rating)::numeric, 2) from public.reviews where chef_id = v_chef), 0),
         rating_count = (select count(*) from public.reviews where chef_id = v_chef)
   where c.chef_id = v_chef;
  return null;
end;
$$;

create trigger reviews_refresh_rating
  after insert or delete on public.reviews
  for each row execute function public.refresh_chef_rating();

alter table public.reviews enable row level security;

create policy "reviews: public read for approved chefs"
  on public.reviews for select to anon, authenticated
  using (public.is_chef_approved(chef_id) or customer_id = (select auth.uid()) or chef_id = (select auth.uid()));

create policy "reviews: customer insert own"
  on public.reviews for insert to authenticated
  with check (customer_id = (select auth.uid()));

-- Nobody edits reviews through the API (chefs cannot alter feedback).
revoke update, delete on public.reviews from anon, authenticated;
revoke insert on public.reviews from anon;
-- Clients send only these columns; the trigger fills the rest.
revoke insert on public.reviews from authenticated;
grant insert (order_id, customer_id, meal_id, rating, comment) on public.reviews to authenticated;

-- ---------------------------------------------------------------------
-- NGO partners and donations
-- ---------------------------------------------------------------------
create table public.ngo_partners (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 2 and 160),
  description  text not null default '' check (char_length(description) <= 1000),
  city         text not null default '' check (char_length(city) <= 80),
  logo_url     text check (logo_url is null or char_length(logo_url) <= 500),
  website      text check (website is null or char_length(website) <= 300),
  meal_price   numeric(10, 2) not null check (meal_price > 0 and meal_price <= 10000),
  is_demo      boolean not null default true,   -- true until a real partner agreement exists
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create trigger ngo_partners_updated_at
  before update on public.ngo_partners
  for each row execute function public.set_updated_at();

alter table public.ngo_partners enable row level security;

create policy "ngo_partners: public read active"
  on public.ngo_partners for select to anon, authenticated
  using (is_active);

create policy "ngo_partners: admin read all"
  on public.ngo_partners for select to authenticated
  using ((select public.is_admin()));

revoke insert, update, delete on public.ngo_partners from anon, authenticated;

create table public.donations (
  id            uuid primary key default gen_random_uuid(),
  donor_id      uuid not null references public.profiles (id) on delete restrict,
  ngo_id        uuid not null references public.ngo_partners (id) on delete restrict,
  meals_count   integer not null check (meals_count between 1 and 500),
  unit_price    numeric(10, 2) not null check (unit_price > 0),
  amount        numeric(12, 2) not null check (amount > 0),
  frequency     public.donation_frequency not null default 'one_time',
  status        public.donation_status not null default 'pledged',
  note          text check (note is null or char_length(note) <= 300),
  delivered_at  timestamptz,
  cancelled_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index donations_donor_idx on public.donations (donor_id, created_at desc);
create index donations_ngo_idx on public.donations (ngo_id);

create trigger donations_updated_at
  before update on public.donations
  for each row execute function public.set_updated_at();

alter table public.payments
  add constraint payments_donation_id_fkey foreign key (donation_id) references public.donations (id) on delete cascade;

alter table public.donations enable row level security;

create policy "donations: donor or admin read"
  on public.donations for select to authenticated
  using (donor_id = (select auth.uid()) or (select public.is_admin()));

revoke insert, update, delete on public.donations from anon, authenticated;

create or replace function public.create_donation(
  p_ngo_id uuid,
  p_meals_count integer,
  p_frequency public.donation_frequency default 'one_time',
  p_note text default null
)
returns public.donations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  n      public.ngo_partners;
  d      public.donations;
begin
  if v_uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;
  select * into n from public.ngo_partners where id = p_ngo_id and is_active;
  if n.id is null then
    raise exception 'Choose an active partner' using errcode = '22023';
  end if;
  if p_meals_count is null or p_meals_count < 1 or p_meals_count > 500 then
    raise exception 'Donate between 1 and 500 meals' using errcode = '22023';
  end if;

  insert into public.donations (donor_id, ngo_id, meals_count, unit_price, amount, frequency, status, note)
  values (
    v_uid, n.id, p_meals_count, n.meal_price, n.meal_price * p_meals_count, p_frequency,
    case when p_frequency = 'one_time' then 'pledged'::public.donation_status else 'scheduled'::public.donation_status end,
    left(nullif(trim(p_note), ''), 300)
  )
  returning * into d;

  insert into public.payments (payer_id, donation_id, amount, method)
  values (v_uid, d.id, d.amount, 'bank_transfer');

  return d;
end;
$$;

create or replace function public.cancel_donation(p_donation_id uuid)
returns public.donations
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.donations;
begin
  select * into d from public.donations where id = p_donation_id for update;
  if d.id is null or d.donor_id is distinct from auth.uid() then
    raise exception 'Donation not found' using errcode = 'P0002';
  end if;
  if d.status not in ('pledged', 'scheduled') then
    raise exception 'This donation can no longer be cancelled' using errcode = '22023';
  end if;
  update public.donations set status = 'cancelled', cancelled_at = now() where id = d.id returning * into d;
  update public.payments set status = 'failed' where donation_id = d.id and status = 'pending';
  return d;
end;
$$;

-- Clearly labelled demo partners until real organisations sign up.
insert into public.ngo_partners (name, description, city, meal_price, is_demo) values
  ('Demo: Lahore Community Kitchen',
   'Demo partner for testing. Serves hot meals to daily wage workers. Replace with a real organisation before launch.',
   'Lahore', 250, true),
  ('Demo: Children''s Shelter Meals',
   'Demo partner for testing. Provides lunch for children in shelter homes. Replace with a real organisation before launch.',
   'Lahore', 300, true),
  ('Demo: Hospital Attendant Food Drive',
   'Demo partner for testing. Feeds families waiting outside public hospitals. Replace with a real organisation before launch.',
   'Lahore', 200, true);

-- ---------------------------------------------------------------------
-- Chatbot history
-- ---------------------------------------------------------------------
create table public.chatbot_conversations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  title       text not null default 'New conversation' check (char_length(title) <= 120),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index chatbot_conversations_user_idx on public.chatbot_conversations (user_id, updated_at desc);

create trigger chatbot_conversations_updated_at
  before update on public.chatbot_conversations
  for each row execute function public.set_updated_at();

create table public.chatbot_messages (
  id               bigint generated always as identity primary key,
  conversation_id  uuid not null references public.chatbot_conversations (id) on delete cascade,
  role             text not null check (role in ('user', 'assistant')),
  content          text not null check (char_length(content) between 1 and 4000),
  is_demo          boolean not null default false,  -- true when answered by the FAQ fallback, not an AI model
  created_at       timestamptz not null default now()
);

create index chatbot_messages_conversation_idx on public.chatbot_messages (conversation_id, id);

alter table public.chatbot_conversations enable row level security;
alter table public.chatbot_messages enable row level security;

create policy "chatbot_conversations: own"
  on public.chatbot_conversations for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "chatbot_messages: own conversation"
  on public.chatbot_messages for all to authenticated
  using (exists (select 1 from public.chatbot_conversations c where c.id = conversation_id and c.user_id = (select auth.uid())))
  with check (exists (select 1 from public.chatbot_conversations c where c.id = conversation_id and c.user_id = (select auth.uid())));

revoke update on public.chatbot_messages from authenticated;

-- ---------------------------------------------------------------------
-- Function permissions
-- ---------------------------------------------------------------------
-- Internal helpers and triggers: never callable through the API.
revoke execute on function public.validate_plan_meal() from public, anon, authenticated;
revoke execute on function public.mark_cod_paid_on_delivery() from public, anon, authenticated;
revoke execute on function public.prepare_review() from public, anon, authenticated;
revoke execute on function public.refresh_chef_rating() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.create_delivery_for_order() from public, anon, authenticated;
revoke execute on function public.generate_subscription_orders(uuid, date) from public, anon, authenticated;
revoke execute on function public.cancel_upcoming_subscription_orders(uuid, text) from public, anon, authenticated;
revoke execute on function public.auto_assign_deliveries() from public, anon, authenticated;

-- Used inside RLS policies, so visitors and signed in users need them.
grant execute on function public.is_chef_approved(uuid) to anon, authenticated;
revoke execute on function public.is_chef_open(uuid) from public, anon;
grant execute on function public.is_chef_open(uuid) to authenticated;

-- App actions: signed in users only (each one checks the caller's role).
revoke execute on function public.place_order(jsonb, uuid, text, timestamptz) from public, anon;
revoke execute on function public.create_subscription(uuid, smallint[], date, integer, uuid, text) from public, anon;
revoke execute on function public.customer_update_subscription(uuid, text) from public, anon;
revoke execute on function public.customer_cancel_order(uuid, text) from public, anon;
revoke execute on function public.chef_update_order_status(uuid, public.order_status, text) from public, anon;
revoke execute on function public.chef_confirm_subscription_payment(uuid) from public, anon;
revoke execute on function public.order_rider_contact(uuid) from public, anon;
revoke execute on function public.create_donation(uuid, integer, public.donation_frequency, text) from public, anon;
revoke execute on function public.cancel_donation(uuid) from public, anon;
revoke execute on function public.admin_set_chef_approval(uuid, public.chef_approval_status, text) from public, anon;

grant execute on function public.place_order(jsonb, uuid, text, timestamptz) to authenticated;
grant execute on function public.create_subscription(uuid, smallint[], date, integer, uuid, text) to authenticated;
grant execute on function public.customer_update_subscription(uuid, text) to authenticated;
grant execute on function public.customer_cancel_order(uuid, text) to authenticated;
grant execute on function public.chef_update_order_status(uuid, public.order_status, text) to authenticated;
grant execute on function public.chef_confirm_subscription_payment(uuid) to authenticated;
grant execute on function public.order_rider_contact(uuid) to authenticated;
grant execute on function public.create_donation(uuid, integer, public.donation_frequency, text) to authenticated;
grant execute on function public.cancel_donation(uuid) to authenticated;
grant execute on function public.admin_set_chef_approval(uuid, public.chef_approval_status, text) to authenticated;
