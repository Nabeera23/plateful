-- =====================================================================
-- Plateful core schema
-- Roles, profiles, chefs, riders, orders and the delivery workflow.
--
-- Security model
--   1. Row Level Security (RLS) is enabled on every table.
--   2. Riders can only READ deliveries assigned to them.
--   3. Nobody writes to deliveries directly. All delivery changes go
--      through the SECURITY DEFINER functions at the bottom of this
--      file, which check the caller's role, ownership and the allowed
--      status transition before changing anything.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.user_role as enum ('customer', 'chef', 'rider', 'admin');

create type public.order_status as enum (
  'pending',
  'confirmed',
  'preparing',
  'ready_for_pickup',
  'picked_up',
  'out_for_delivery',
  'delivered',
  'cancelled'
);

-- 'pending' means "waiting for a rider" (no rider assigned yet).
-- The rider workflow is: assigned -> accepted -> picked_up -> out_for_delivery -> delivered
create type public.delivery_status as enum (
  'pending',
  'assigned',
  'accepted',
  'picked_up',
  'out_for_delivery',
  'delivered',
  'cancelled'
);

-- ---------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Profiles (one row per auth user, holds the role)
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        public.user_role not null default 'customer',
  full_name   text not null default '' check (char_length(full_name) <= 120),
  phone       text check (phone is null or char_length(phone) <= 30),
  avatar_url  text check (avatar_url is null or char_length(avatar_url) <= 500),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Role helpers. SECURITY DEFINER so they can be used inside RLS policies
-- without RLS recursion.
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select role = 'admin' from public.profiles where id = auth.uid()),
    false
  );
$$;

-- ---------------------------------------------------------------------
-- Role specific profiles
-- ---------------------------------------------------------------------
create table public.rider_profiles (
  rider_id        uuid primary key references public.profiles (id) on delete cascade,
  is_online       boolean not null default false,
  vehicle_type    text check (vehicle_type in ('bicycle', 'motorbike', 'scooter', 'car')),
  vehicle_number  text check (vehicle_number is null or char_length(vehicle_number) <= 20),
  city            text check (city is null or char_length(city) <= 80),
  last_online_at  timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger rider_profiles_updated_at
  before update on public.rider_profiles
  for each row execute function public.set_updated_at();

create table public.chef_profiles (
  chef_id         uuid primary key references public.profiles (id) on delete cascade,
  kitchen_name    text not null default '' check (char_length(kitchen_name) <= 120),
  pickup_address  text not null default '' check (char_length(pickup_address) <= 300),
  pickup_lat      double precision check (pickup_lat between -90 and 90),
  pickup_lng      double precision check (pickup_lng between -180 and 180),
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger chef_profiles_updated_at
  before update on public.chef_profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- New user signup: create the profile from the signup metadata.
-- Admin can never be chosen at signup; it is granted manually.
-- ---------------------------------------------------------------------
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
    insert into public.chef_profiles (chef_id) values (new.id);
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------
create sequence public.order_number_seq start 1001;

create table public.orders (
  id                     uuid primary key default gen_random_uuid(),
  order_number           text not null unique
                           default ('PF' || nextval('public.order_number_seq')::text),
  customer_id            uuid not null references public.profiles (id) on delete restrict,
  chef_id                uuid not null references public.profiles (id) on delete restrict,
  status                 public.order_status not null default 'pending',
  subtotal               numeric(10, 2) not null default 0 check (subtotal >= 0),
  delivery_fee           numeric(10, 2) not null default 0 check (delivery_fee >= 0),
  total                  numeric(10, 2) generated always as (subtotal + delivery_fee) stored,
  contact_name           text not null check (char_length(contact_name) <= 120),
  contact_phone          text check (contact_phone is null or char_length(contact_phone) <= 30),
  delivery_address       text not null check (char_length(delivery_address) <= 300),
  delivery_lat           double precision check (delivery_lat between -90 and 90),
  delivery_lng           double precision check (delivery_lng between -180 and 180),
  delivery_instructions  text check (delivery_instructions is null or char_length(delivery_instructions) <= 500),
  scheduled_for          timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create index orders_customer_idx on public.orders (customer_id, created_at desc);
create index orders_chef_idx on public.orders (chef_id, created_at desc);

create trigger orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

create table public.order_items (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders (id) on delete cascade,
  name        text not null check (char_length(name) <= 120),
  quantity    integer not null check (quantity > 0),
  unit_price  numeric(10, 2) not null check (unit_price >= 0),
  created_at  timestamptz not null default now()
);

create index order_items_order_idx on public.order_items (order_id);

-- Make sure customer_id and chef_id point to users with the right role.
create or replace function public.validate_order_parties()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = new.customer_id and role = 'customer') then
    raise exception 'customer_id must belong to a customer' using errcode = '23514';
  end if;
  if not exists (select 1 from public.profiles where id = new.chef_id and role = 'chef') then
    raise exception 'chef_id must belong to a chef' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger orders_validate_parties
  before insert or update of customer_id, chef_id on public.orders
  for each row execute function public.validate_order_parties();

-- ---------------------------------------------------------------------
-- Deliveries (one per order) and the delivery event log
-- Pickup and dropoff details are snapshotted when the delivery is
-- created, so history stays correct even if a chef moves kitchens.
-- ---------------------------------------------------------------------
create table public.deliveries (
  id                   uuid primary key default gen_random_uuid(),
  order_id             uuid not null unique references public.orders (id) on delete cascade,
  rider_id             uuid references public.profiles (id) on delete set null,
  status               public.delivery_status not null default 'pending',

  pickup_name          text not null,
  pickup_address       text not null,
  pickup_phone         text,
  pickup_lat           double precision,
  pickup_lng           double precision,

  dropoff_name         text not null,
  dropoff_address      text not null,
  dropoff_phone        text,
  dropoff_lat          double precision,
  dropoff_lng          double precision,

  instructions         text,

  assigned_at          timestamptz,
  accepted_at          timestamptz,
  picked_up_at         timestamptz,
  out_for_delivery_at  timestamptz,
  delivered_at         timestamptz,
  cancelled_at         timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),

  -- Every status except "waiting for a rider" and "cancelled" needs a rider.
  constraint deliveries_rider_required
    check (status in ('pending', 'cancelled') or rider_id is not null)
);

create index deliveries_rider_status_idx on public.deliveries (rider_id, status);
create index deliveries_status_idx on public.deliveries (status);
create index deliveries_order_idx on public.deliveries (order_id);

create trigger deliveries_updated_at
  before update on public.deliveries
  for each row execute function public.set_updated_at();

create table public.delivery_events (
  id           bigint generated always as identity primary key,
  delivery_id  uuid not null references public.deliveries (id) on delete cascade,
  rider_id     uuid references public.profiles (id) on delete set null,
  actor_id     uuid references public.profiles (id) on delete set null,
  event_type   text not null check (
                 event_type in ('created', 'assigned', 'accepted', 'declined', 'status_changed', 'cancelled')
               ),
  from_status  public.delivery_status,
  to_status    public.delivery_status,
  note         text check (note is null or char_length(note) <= 500),
  created_at   timestamptz not null default now()
);

create index delivery_events_delivery_idx on public.delivery_events (delivery_id, created_at);
create index delivery_events_rider_idx on public.delivery_events (rider_id, created_at desc);
create index delivery_events_actor_idx on public.delivery_events (actor_id);

-- Create the delivery automatically whenever an order is created.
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
    coalesce(nullif(cp.pickup_address, ''), 'Pickup address not set'),
    p.phone,
    cp.pickup_lat,
    cp.pickup_lng
  into v_pickup_name, v_pickup_address, v_pickup_phone, v_pickup_lat, v_pickup_lng
  from public.profiles p
  left join public.chef_profiles cp on cp.chef_id = p.id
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

create trigger orders_create_delivery
  after insert on public.orders
  for each row execute function public.create_delivery_for_order();

-- Keep the order status in step with the delivery, so the customer,
-- chef and admin screens always show the same progress as the rider.
create or replace function public.sync_order_status_from_delivery()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_status public.order_status;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  v_order_status := case new.status
    when 'picked_up'        then 'picked_up'::public.order_status
    when 'out_for_delivery' then 'out_for_delivery'::public.order_status
    when 'delivered'        then 'delivered'::public.order_status
    when 'cancelled'        then 'cancelled'::public.order_status
    else null
  end;

  if v_order_status is not null then
    update public.orders
       set status = v_order_status
     where id = new.order_id
       and status is distinct from v_order_status;
  end if;

  return new;
end;
$$;

create trigger deliveries_sync_order_status
  after update of status on public.deliveries
  for each row execute function public.sync_order_status_from_delivery();

-- Cancelling an order cancels its delivery (unless already delivered).
create or replace function public.cancel_delivery_for_cancelled_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_delivery public.deliveries;
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    update public.deliveries
       set status = 'cancelled', cancelled_at = now()
     where order_id = new.id
       and status not in ('delivered', 'cancelled')
    returning * into v_delivery;

    if v_delivery.id is not null then
      insert into public.delivery_events (delivery_id, rider_id, actor_id, event_type, to_status, note)
      values (v_delivery.id, v_delivery.rider_id, auth.uid(), 'cancelled', 'cancelled', 'Order was cancelled');
    end if;
  end if;
  return new;
end;
$$;

create trigger orders_cancel_delivery
  after update of status on public.orders
  for each row execute function public.cancel_delivery_for_cancelled_order();

-- Helpers used by RLS policies (SECURITY DEFINER avoids policy recursion
-- between orders and deliveries).
create or replace function public.is_order_customer_or_chef(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order_id
      and (o.customer_id = auth.uid() or o.chef_id = auth.uid())
  );
$$;

create or replace function public.is_order_rider(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.deliveries d
    where d.order_id = p_order_id
      and d.rider_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles         enable row level security;
alter table public.rider_profiles   enable row level security;
alter table public.chef_profiles    enable row level security;
alter table public.orders           enable row level security;
alter table public.order_items      enable row level security;
alter table public.deliveries       enable row level security;
alter table public.delivery_events  enable row level security;

-- profiles: see and edit yourself; admins see everyone.
create policy "profiles: read own or admin"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "profiles: update own"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Users may only edit these columns of their own profile (never role).
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, phone, avatar_url) on public.profiles to authenticated;

-- rider_profiles
create policy "rider_profiles: read own or admin"
  on public.rider_profiles for select to authenticated
  using (rider_id = (select auth.uid()) or (select public.is_admin()));

create policy "rider_profiles: update own"
  on public.rider_profiles for update to authenticated
  using (rider_id = (select auth.uid()))
  with check (rider_id = (select auth.uid()));

-- Online status goes through rider_set_online(); only vehicle details are editable.
revoke insert, update, delete on public.rider_profiles from anon, authenticated;
grant update (vehicle_type, vehicle_number, city) on public.rider_profiles to authenticated;

-- chef_profiles (the Chef module will add more policies later)
create policy "chef_profiles: read own or admin"
  on public.chef_profiles for select to authenticated
  using (chef_id = (select auth.uid()) or (select public.is_admin()));

create policy "chef_profiles: update own"
  on public.chef_profiles for update to authenticated
  using (chef_id = (select auth.uid()))
  with check (chef_id = (select auth.uid()));

revoke insert, update, delete on public.chef_profiles from anon, authenticated;
grant update (kitchen_name, pickup_address, pickup_lat, pickup_lng) on public.chef_profiles to authenticated;

-- orders: customer, chef, assigned rider, or admin can read.
-- (Insert and update policies arrive with the Customer and Chef modules.)
create policy "orders: read if involved"
  on public.orders for select to authenticated
  using (
    customer_id = (select auth.uid())
    or chef_id = (select auth.uid())
    or (select public.is_admin())
    or public.is_order_rider(id)
  );

create policy "order_items: read if order is visible"
  on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

-- deliveries: the assigned rider, the order's customer or chef, or admin.
create policy "deliveries: read if involved"
  on public.deliveries for select to authenticated
  using (
    rider_id = (select auth.uid())
    or (select public.is_admin())
    or public.is_order_customer_or_chef(order_id)
  );

revoke insert, update, delete on public.deliveries from anon, authenticated;

-- delivery_events: riders see only their own events; admins see all.
create policy "delivery_events: rider own or admin"
  on public.delivery_events for select to authenticated
  using (rider_id = (select auth.uid()) or (select public.is_admin()));

revoke insert, update, delete on public.delivery_events from anon, authenticated;

-- ---------------------------------------------------------------------
-- Rider workflow functions (called from the app with supabase.rpc)
-- ---------------------------------------------------------------------

-- Internal: raise unless the caller is a rider. Returns the rider id.
create or replace function public.assert_rider()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;
  if public.current_user_role() is distinct from 'rider' then
    raise exception 'Only riders can do this' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

-- Accept an assigned delivery.
create or replace function public.rider_accept_delivery(p_delivery_id uuid)
returns public.deliveries
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_rider();
  d public.deliveries;
begin
  select * into d from public.deliveries where id = p_delivery_id for update;

  if not found or d.rider_id is distinct from v_uid then
    raise exception 'Delivery not found' using errcode = 'P0002';
  end if;
  if d.status <> 'assigned' then
    raise exception 'This delivery can no longer be accepted' using errcode = '22023';
  end if;

  update public.deliveries
     set status = 'accepted', accepted_at = now()
   where id = d.id
  returning * into d;

  insert into public.delivery_events (delivery_id, rider_id, actor_id, event_type, from_status, to_status)
  values (d.id, v_uid, v_uid, 'accepted', 'assigned', 'accepted');

  return d;
end;
$$;

-- Decline an assigned delivery. It goes back to the "waiting for a rider" pool.
create or replace function public.rider_decline_delivery(p_delivery_id uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.assert_rider();
  d public.deliveries;
begin
  select * into d from public.deliveries where id = p_delivery_id for update;

  if not found or d.rider_id is distinct from v_uid then
    raise exception 'Delivery not found' using errcode = 'P0002';
  end if;
  if d.status <> 'assigned' then
    raise exception 'Only new assignments can be declined' using errcode = '22023';
  end if;

  update public.deliveries
     set status = 'pending', rider_id = null, assigned_at = null
   where id = d.id;

  insert into public.delivery_events (delivery_id, rider_id, actor_id, event_type, from_status, to_status, note)
  values (d.id, v_uid, v_uid, 'declined', 'assigned', 'pending', left(nullif(trim(p_reason), ''), 500));
end;
$$;

-- Move a delivery one step forward. Only the next step is allowed:
-- accepted -> picked_up -> out_for_delivery -> delivered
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

-- Go online or offline. A rider cannot go offline mid delivery.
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

  return r;
end;
$$;

-- ---------------------------------------------------------------------
-- Admin function: assign (or reassign) a delivery to a rider.
-- The Admin module will call this; the seed script uses it too.
-- ---------------------------------------------------------------------
create or replace function public.admin_assign_delivery(p_delivery_id uuid, p_rider_id uuid)
returns public.deliveries
language plpgsql
security definer
set search_path = ''
as $$
declare
  d      public.deliveries;
  v_from public.delivery_status;
begin
  if not public.is_admin() then
    raise exception 'Only admins can assign deliveries' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_rider_id and role = 'rider') then
    raise exception 'That user is not a rider' using errcode = '22023';
  end if;

  select * into d from public.deliveries where id = p_delivery_id for update;
  if not found then
    raise exception 'Delivery not found' using errcode = 'P0002';
  end if;
  if d.status not in ('pending', 'assigned') then
    raise exception 'Only deliveries that are not yet accepted can be assigned' using errcode = '22023';
  end if;

  v_from := d.status;

  update public.deliveries
     set rider_id = p_rider_id, status = 'assigned', assigned_at = now()
   where id = d.id
  returning * into d;

  insert into public.delivery_events (delivery_id, rider_id, actor_id, event_type, from_status, to_status)
  values (d.id, p_rider_id, auth.uid(), 'assigned', v_from, 'assigned');

  return d;
end;
$$;

-- ---------------------------------------------------------------------
-- Function permissions: only signed in users may call the RPCs.
-- ---------------------------------------------------------------------
revoke execute on function public.rider_accept_delivery(uuid) from public, anon;
revoke execute on function public.rider_decline_delivery(uuid, text) from public, anon;
revoke execute on function public.rider_update_delivery_status(uuid, public.delivery_status) from public, anon;
revoke execute on function public.rider_set_online(boolean) from public, anon;
revoke execute on function public.admin_assign_delivery(uuid, uuid) from public, anon;
revoke execute on function public.assert_rider() from public, anon;

grant execute on function public.rider_accept_delivery(uuid) to authenticated;
grant execute on function public.rider_decline_delivery(uuid, text) to authenticated;
grant execute on function public.rider_update_delivery_status(uuid, public.delivery_status) to authenticated;
grant execute on function public.rider_set_online(boolean) to authenticated;
grant execute on function public.admin_assign_delivery(uuid, uuid) to authenticated;
grant execute on function public.assert_rider() to authenticated;
