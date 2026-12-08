/**
 * Plateful demo data.  Run with:  npm run seed
 *
 * Creates four demo accounts (admin, chef, customer, rider), five orders,
 * and walks some of them through the real delivery workflow by signing in
 * as the admin and the rider and calling the same database functions the
 * app uses. If this script succeeds, your database, auth and workflow are
 * all wired up correctly.
 *
 * Needs SUPABASE_SECRET_KEY in .env.local (never commit it).
 */
import { config } from "dotenv";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database";

config({ path: ".env.local" });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !publishableKey || !secretKey) {
  console.error(
    "Missing settings. .env.local needs NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY.",
  );
  process.exit(1);
}

const PASSWORD = "Plateful123!";

const DEMO_USERS = {
  admin: { email: "admin@plateful.test", full_name: "Ayesha Admin", role: "customer", phone: "+92 300 0000001" },
  chef: { email: "chef@plateful.test", full_name: "Hina Malik", role: "chef", phone: "+92 300 0000002" },
  customer: { email: "customer@plateful.test", full_name: "Sara Ahmed", role: "customer", phone: "+92 300 0000003" },
  rider: { email: "rider@plateful.test", full_name: "Bilal Khan", role: "rider", phone: "+92 300 0000004" },
} as const;

// Service client: bypasses RLS. Only used for setup that the app itself
// will do through future modules (creating users, chef details, orders).
const admin = createClient<Database>(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

function step(message: string) {
  console.log(`\n▸ ${message}`);
}

function fail(context: string, error: { message: string } | null): never {
  console.error(`✗ ${context}: ${error?.message ?? "unknown error"}`);
  process.exit(1);
}

async function ensureUser(key: keyof typeof DEMO_USERS) {
  const u = DEMO_USERS[key];
  const { data, error } = await admin.auth.admin.createUser({
    email: u.email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: u.full_name, role: u.role, phone: u.phone },
  });
  if (data.user) {
    console.log(`  created ${u.email}`);
    return data.user.id;
  }
  if (error && !/already/i.test(error.message)) fail(`create ${u.email}`, error);

  // Already exists: find it.
  for (let page = 1; page < 50; page++) {
    const { data: list, error: listError } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (listError) fail("list users", listError);
    const found = list.users.find((x) => x.email === u.email);
    if (found) {
      console.log(`  found ${u.email}`);
      return found.id;
    }
    if (list.users.length < 200) break;
  }
  fail(`find ${u.email}`, null);
}

/** A client signed in as a demo user: RLS applies exactly as in the app. */
async function signedIn(email: string): Promise<SupabaseClient<Database>> {
  const client = createClient<Database>(url!, publishableKey!, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) fail(`sign in as ${email}`, error);
  return client;
}

async function main() {
  step("Creating demo accounts");
  const ids = {
    admin: await ensureUser("admin"),
    chef: await ensureUser("chef"),
    customer: await ensureUser("customer"),
    rider: await ensureUser("rider"),
  };

  step("Granting the admin role (signup can never choose admin)");
  {
    const { error } = await admin.from("profiles").update({ role: "admin" }).eq("id", ids.admin);
    if (error) fail("promote admin", error);
  }

  step("Approving the demo chef and setting up the rider's vehicle");
  {
    // Development shortcut: approve the demo chef directly. Real chefs are
    // approved by an admin (admin_set_chef_approval) once the Admin module exists.
    const { error } = await admin
      .from("chef_profiles")
      .update({
        kitchen_name: "Hina's Home Kitchen",
        bio: "Lahori home cooking: slow cooked karahi, daal and fresh rotis.",
        cuisines: ["Pakistani", "Mughlai"],
        service_area: "Gulberg, DHA, Johar Town",
        approval_status: "approved",
        approved_at: new Date().toISOString(),
      })
      .eq("chef_id", ids.chef);
    if (error) fail("chef profile", error);

    const { error: pickupError } = await admin
      .from("chef_pickup_locations")
      .update({ address: "House 12, Block D, Gulberg III, Lahore", lat: 31.5126, lng: 74.3456 })
      .eq("chef_id", ids.chef);
    if (pickupError) fail("chef pickup location", pickupError);

    const { error: riderError } = await admin
      .from("rider_profiles")
      .update({ vehicle_type: "motorbike", vehicle_number: "LEA 4521", city: "Lahore" })
      .eq("rider_id", ids.rider);
    if (riderError) fail("rider profile", riderError);
  }

  step("Placing 5 demo orders");
  const menu = [
    { items: [{ name: "Chicken Karahi", quantity: 1, unit_price: 950 }, { name: "Tandoori Roti", quantity: 4, unit_price: 40 }], address: "Plot 45, Phase 5, DHA, Lahore", lat: 31.4697, lng: 74.4085, note: "Ring the bell twice. Gate is on the side street." },
    { items: [{ name: "Daal Chawal", quantity: 2, unit_price: 450 }, { name: "Raita", quantity: 1, unit_price: 120 }], address: "Flat 3B, Askari 11, Lahore", lat: 31.4566, lng: 74.3987, note: null },
    { items: [{ name: "Aloo Gosht", quantity: 1, unit_price: 850 }], address: "22 Main Boulevard, Johar Town, Lahore", lat: 31.4697, lng: 74.2728, note: "Leave with the guard if I don't answer." },
    { items: [{ name: "Chicken Pulao", quantity: 2, unit_price: 650 }], address: "7 Canal View, Lahore", lat: 31.4914, lng: 74.2952, note: null },
    { items: [{ name: "Weekly Lunch Box", quantity: 1, unit_price: 3200 }], address: "Office 401, MM Alam Road, Gulberg, Lahore", lat: 31.5155, lng: 74.3517, note: "Ask for Sara at reception." },
  ];

  const orderIds: string[] = [];
  for (const entry of menu) {
    const subtotal = entry.items.reduce((sum, i) => sum + i.quantity * i.unit_price, 0);
    const { data: order, error } = await admin
      .from("orders")
      .insert({
        customer_id: ids.customer,
        chef_id: ids.chef,
        status: "ready_for_pickup",
        subtotal,
        delivery_fee: 150,
        contact_name: DEMO_USERS.customer.full_name,
        contact_phone: DEMO_USERS.customer.phone,
        delivery_address: entry.address,
        delivery_lat: entry.lat,
        delivery_lng: entry.lng,
        delivery_instructions: entry.note,
      })
      .select("id, order_number")
      .single();
    if (error || !order) fail("create order", error);

    const { error: itemsError } = await admin
      .from("order_items")
      .insert(entry.items.map((item) => ({ ...item, order_id: order.id })));
    if (itemsError) fail("order items", itemsError);

    orderIds.push(order.id);
    console.log(`  order #${order.order_number}`);
  }

  const { data: deliveries, error: deliveriesError } = await admin
    .from("deliveries")
    .select("id, order_id")
    .in("order_id", orderIds);
  if (deliveriesError || !deliveries) fail("load deliveries", deliveriesError);
  const deliveryFor = (orderId: string) => deliveries.find((d) => d.order_id === orderId)!.id;

  step("Signing in as the admin and assigning 4 orders to the rider");
  const adminClient = await signedIn(DEMO_USERS.admin.email);
  for (const orderId of orderIds.slice(0, 4)) {
    const { error } = await adminClient.rpc("admin_assign_delivery", {
      p_delivery_id: deliveryFor(orderId),
      p_rider_id: ids.rider,
    });
    if (error) fail("assign delivery", error);
  }
  console.log("  4 assigned, 1 left waiting for a rider");

  step("Signing in as the rider and running the delivery workflow");
  const rider = await signedIn(DEMO_USERS.rider.email);
  const call = async (fn: () => PromiseLike<{ error: { message: string } | null }>, label: string) => {
    const { error } = await fn();
    if (error) fail(label, error);
    console.log(`  ✓ ${label}`);
  };

  await call(() => rider.rpc("rider_set_online", { p_online: true }), "rider went online");

  // Order 1: full journey to delivered
  const d1 = deliveryFor(orderIds[0]);
  await call(() => rider.rpc("rider_accept_delivery", { p_delivery_id: d1 }), "accepted order 1");
  await call(() => rider.rpc("rider_update_delivery_status", { p_delivery_id: d1, p_status: "picked_up" }), "picked up order 1");
  await call(() => rider.rpc("rider_update_delivery_status", { p_delivery_id: d1, p_status: "out_for_delivery" }), "out for delivery order 1");
  await call(() => rider.rpc("rider_update_delivery_status", { p_delivery_id: d1, p_status: "delivered" }), "delivered order 1");

  // Order 2: accepted and picked up (this becomes the active delivery)
  const d2 = deliveryFor(orderIds[1]);
  await call(() => rider.rpc("rider_accept_delivery", { p_delivery_id: d2 }), "accepted order 2");
  await call(() => rider.rpc("rider_update_delivery_status", { p_delivery_id: d2, p_status: "picked_up" }), "picked up order 2");

  // Orders 3 and 4 stay as new requests for you to accept or decline in the app.

  step("Checking the rules hold");
  {
    const { error } = await rider.rpc("rider_update_delivery_status", { p_delivery_id: d1, p_status: "picked_up" });
    if (!error) fail("invalid transition was allowed", null);
    console.log(`  ✓ invalid status change rejected (${error.message})`);

    const [{ data: visible }, { count: allDeliveries }] = await Promise.all([
      rider.from("deliveries").select("id, rider_id"),
      admin.from("deliveries").select("id", { count: "exact", head: true }),
    ]);
    if (!visible || visible.some((d) => d.rider_id !== ids.rider)) fail("rider can see another rider's delivery", null);
    console.log(`  ✓ rider sees only their own deliveries (${visible.length} of ${allDeliveries} in total)`);

    const { data: order1 } = await admin.from("orders").select("status").eq("id", orderIds[0]).single();
    if (order1?.status !== "delivered") fail("order status did not sync", null);
    console.log("  ✓ customer order status synced to delivered");
  }

  console.log(`
Done! Start the app with "npm run dev" and sign in at http://localhost:3000/login

  Rider     rider@plateful.test      ${PASSWORD}
  Admin     admin@plateful.test      ${PASSWORD}
  Customer  customer@plateful.test   ${PASSWORD}
  Chef      chef@plateful.test       ${PASSWORD}

Running the seed again adds another batch of orders for the same accounts.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
