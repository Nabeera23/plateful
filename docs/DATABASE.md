# Plateful database design

This explains what each table is for and which rules the database enforces. The SQL lives in `supabase/migrations`, run in filename order.

| File | What it adds |
| --- | --- |
| `…0001_core_schema.sql` | Roles, profiles, rider profiles, orders, deliveries, the rider workflow |
| `…0002_storage_and_realtime.sql` | Profile photo bucket, live updates |
| `…0003_lock_down_internal_functions.sql` | Hides internal functions from the API |
| `…0004_marketplace_foundation.sql` | Chefs, meals, plans, subscriptions, ordering, payments, reviews, NGOs, donations, chatbot |
| `…0005_meal_images_storage.sql` | Meal photo bucket |

## How the pieces connect

```
profiles (one per user, holds the role)
 ├── chef_profiles ── chef_pickup_locations (private)
 │     ├── meals
 │     └── subscription_plans ── plan_meals ── meals
 ├── rider_profiles
 └── addresses (customer's saved addresses)

subscriptions ── one order per delivery day in the cycle
orders ── order_items (meal + nutrition snapshot)
       ── deliveries (the brief's "delivery_assignments") ── delivery_events
       ── payments
       ── reviews (one per delivered order)

ngo_partners ── donations ── payments
chatbot_conversations ── chatbot_messages
```

## Tables

| Table | Purpose | Who can read | Who can write |
| --- | --- | --- | --- |
| profiles | Name, phone, photo, role, dietary preferences, allergens | Self, admin | Self (name, phone, photo, preferences only; never role) |
| chef_profiles | Public kitchen profile, cuisines, approval status, rating | Anyone if approved; the chef; admin | Chef edits profile fields; approval only via `admin_set_chef_approval` |
| chef_pickup_locations | Chef's home or kitchen address | Chef, admin | Chef |
| rider_profiles | Vehicle, city, online status | Rider, admin | Rider (vehicle fields); online via `rider_set_online` |
| addresses | Customer's saved delivery addresses | Owner | Owner |
| meals | Menu items with price, tags, allergens, estimated nutrition | Anyone (active, available, approved chef); the chef | Chef, own meals |
| subscription_plans, plan_meals | Weekly or monthly plans and the meals they rotate | Anyone (active, approved chef); the chef | Chef, own plans (deactivate, never delete) |
| subscriptions | A customer's agreed plan, copied at signup time | Customer, chef, admin | Functions only |
| orders, order_items | Every meal delivery, one off or from a subscription | Customer, chef, assigned rider, admin | Functions only |
| deliveries, delivery_events | Rider assignment and its history | Assigned rider, customer, chef, admin | Functions only |
| payments | Money owed or received (no provider yet) | Payer, chef, admin | Functions only |
| reviews | Rating and comment for a delivered order | Anyone (approved chefs) | Customer, once per delivered order; no edits |
| ngo_partners | Donation partners (demo ones are labelled) | Anyone | Admin (future) |
| donations | Meal donation pledges | Donor, admin | Functions only |
| chatbot_conversations, chatbot_messages | Chat history | Owner | Owner |

## Functions the app calls

| Function | Who | What it does |
| --- | --- | --- |
| `place_order(items, address_id, …)` | Customer | Prices the order from live meal data, adds the delivery fee, records cash on delivery |
| `create_subscription(plan, days, start, servings, address)` | Customer | Validates days, servings, start date and capacity; creates the subscription, its orders and a payment record |
| `customer_update_subscription(id, pause / resume / cancel)` | Customer | Skips or reschedules upcoming meals outside the 12 hour cutoff |
| `customer_cancel_order(id)` | Customer | Only while the chef has not accepted |
| `create_donation`, `cancel_donation` | Any signed in user | Server priced pledge |
| `chef_update_order_status(id, status, reason)` | Chef | pending → confirmed or rejected, confirmed → preparing, preparing → ready_for_pickup |
| `chef_confirm_subscription_payment(id)` | Chef | Marks a bank transfer or cash payment as received |
| `rider_accept_delivery`, `rider_decline_delivery`, `rider_update_delivery_status`, `rider_set_online` | Rider | Delivery workflow; pickup waits for ready_for_pickup |
| `admin_assign_delivery`, `admin_set_chef_approval` | Admin | Dispatch and chef approval |

## Order status, shared by every module

```
pending → confirmed → preparing → ready_for_pickup → picked_up → out_for_delivery → delivered
   └──────────┴── cancelled (customer while pending; chef with a reason before preparing)
```

Chefs control the first four steps. Riders control the last three. Nobody can skip a step.

## Rider assignment

When a chef accepts, starts or finishes an order, or a rider goes online, the database gives waiting deliveries due within 24 hours to the online rider with the fewest open deliveries. An admin can also assign manually. Orders further ahead are assigned once something triggers assignment closer to the date. A scheduled job will automate this later.

## What is not automated yet (honest list)

1. **Payments.** No payment provider is connected. One off orders are cash on delivery and are marked paid when the rider delivers. Subscriptions and donations are recorded as pending bank transfers; the chef confirms subscription payments manually. No money moves through Plateful.
2. **Subscription renewal.** Only the first cycle (7 or 28 days) is created. Renewal needs a payment provider and a scheduled backend job.
3. **Donation delivery.** Donations stay "pledged" or "scheduled". They are marked delivered only when an admin records the handover (Admin module).
4. **Nutrition.** Calories and macros are estimates entered by chefs. Unknown values stay empty; Plateful never fills them in.

## Approving a chef during development

New chef accounts start as **pending** and stay hidden from customers. Until the Admin module exists, approve one in the Supabase SQL Editor:

```sql
update chef_profiles
set approval_status = 'approved', approved_at = now()
where chef_id = (select id from auth.users where email = 'chef@example.com');
```
