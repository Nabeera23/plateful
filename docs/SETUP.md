# Plateful: setup guide

This guide takes you from an empty computer to Plateful running on your machine and then live on Vercel. Follow the steps in order. Each step says **what** to do and **why**.

Total time: about 30 minutes.

---

## Part 1. Understand what you have

Plateful is **one** Next.js application that serves all four roles. Each role gets its own area of the site:

| Role     | URL         | Status in this version                                  |
| -------- | ----------- | ------------------------------------------------------- |
| Rider    | `/rider`    | Complete module                                         |
| Admin    | `/admin`    | Starter page: assign deliveries to riders               |
| Customer | `/customer` | Starter page: see live order status                     |
| Chef     | `/chef`     | Starter page: see kitchen orders                        |

Three services work together:

1. **Next.js** draws the pages and runs the server code (Server Components and Server Actions).
2. **Supabase** stores the data (PostgreSQL) and handles sign in (Supabase Auth).
3. **Vercel** hosts the finished app on the internet.

### Folder map

```
plateful/
├── supabase/migrations/      Database tables, security rules and workflow functions (SQL)
├── scripts/seed.ts           Creates demo accounts and orders, and tests the workflow
├── src/
│   ├── proxy.ts              Runs before every request: keeps users signed in, guards private pages
│   ├── app/                  Pages. The folder name is the URL.
│   │   ├── (auth)/login      /login
│   │   ├── (auth)/signup     /signup
│   │   ├── dashboard         /dashboard sends each user to their own area
│   │   ├── rider/            /rider, /rider/deliveries, /rider/history, /rider/profile
│   │   ├── admin/ customer/ chef/
│   │   └── globals.css       Plateful colours, fonts and shadows (the design tokens)
│   ├── components/ui/        Shared design system: Button, Card, Badge, inputs, dialog, toast
│   ├── features/             One folder per module, holding its logic and components
│   │   ├── auth/             Sign in, sign up, sign out
│   │   ├── rider/            queries.ts (read), actions.ts (write), components/
│   │   └── admin/
│   ├── lib/
│   │   ├── supabase/         Supabase clients for server, browser and proxy
│   │   ├── auth/             Who is signed in and what role they have
│   │   ├── delivery/         Delivery status names, colours and the step order
│   │   └── maps.ts           Google Maps navigation links (no API key needed)
│   └── types/database.ts     TypeScript description of the database
└── .env.example              Template for your secret settings
```

---

## Part 2. Install the tools (once)

1. **Node.js 20 or newer.** Download the LTS version from https://nodejs.org and install it. Check it worked: open a terminal and run `node -v`. You should see `v20` or higher.
2. **Git.** From https://git-scm.com. Needed to put the code on GitHub for Vercel.
3. **A code editor.** VS Code (https://code.visualstudio.com) is a good choice. Install the "Tailwind CSS IntelliSense" extension for colour hints.
4. **Accounts:** sign up for free at https://supabase.com, https://github.com and https://vercel.com.

---

## Part 3. Open the project

1. Unzip `plateful.zip` somewhere easy, for example your Documents folder.
2. Open a terminal **inside** the `plateful` folder (in VS Code: File, Open Folder, then Terminal, New Terminal).
3. Install the libraries the project needs:

   ```bash
   npm install
   ```

   **Why:** `package.json` lists the libraries (Next.js, Supabase, Tailwind and others). This command downloads them into `node_modules`.

---

## Part 4. Create the Supabase project

1. Go to https://supabase.com/dashboard and click **New project**.
2. Name it `plateful`, choose a strong database password (save it somewhere safe), and pick the region closest to your users. For Pakistan, a Mumbai or Singapore region keeps things fast.
3. Wait about two minutes for the project to start.

### 4.1 Create the database tables

**Why:** the app expects specific tables, security rules and functions. They are written as SQL files in `supabase/migrations`.

1. In Supabase, open **SQL Editor** in the left menu and click **New query**.
2. Open the first file in `supabase/migrations` in your editor, copy **all** of it, paste it into the SQL editor and click **Run**. You should see "Success. No rows returned".
3. Repeat for each file, **in filename order** (0001, 0002, 0003, 0004, 0005), one new query each.

Running a file twice gives "already exists" errors, which are harmless but mean it was already done. What each file does is explained in `docs/DATABASE.md`.

> Later, when you are comfortable, you can use the Supabase CLI instead (`npx supabase link` then `npx supabase db push`). It runs these same files.

### 4.2 Copy your keys into the app

1. In Supabase open **Project Settings**, then **API Keys**.
2. In your editor, copy `.env.example` to a new file named `.env.local` (same folder).
3. Fill it in:

   | Setting in `.env.local`                 | Where to find it                                                    |
   | --------------------------------------- | ------------------------------------------------------------------- |
   | `NEXT_PUBLIC_SUPABASE_URL`              | Project Settings, Data API, Project URL                             |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`  | API Keys, Publishable key (starts with `sb_publishable_`)           |
   | `SUPABASE_SECRET_KEY`                   | API Keys, Secret key (starts with `sb_secret_`)                     |
   | `NEXT_PUBLIC_SITE_URL`                  | Leave as `http://localhost:3000` for now                            |

   If your project shows the older "anon" and "service_role" keys instead, those work too: put the anon key in `NEXT_PUBLIC_SUPABASE_ANON_KEY` and the service role key in `SUPABASE_SERVICE_ROLE_KEY`.

**Why two kinds of key?** The publishable key is public. It can only do what the database security rules allow, so it is safe in the browser. The secret key bypasses all rules. It is only used by the seed script on your computer. **Never** share it, commit it, or put it in Vercel. `.env.local` is already excluded from Git.

### 4.3 Auth settings

1. Open **Authentication**, then **URL Configuration**.
2. Set **Site URL** to `http://localhost:3000`.
3. Under **Redirect URLs** add `http://localhost:3000/**`.

**Optional while developing:** under **Authentication, Sign In / Providers, Email**, you can turn off **Confirm email** so new test accounts can sign in immediately. Turn it back on before real users arrive.

---

## Part 5. Add demo data and run the app

1. Create demo accounts and orders:

   ```bash
   npm run seed
   ```

   **Why:** this creates an admin, a chef, a customer and a rider, places five orders, and runs part of the real delivery workflow through the same database functions the app uses. It finishes with a few security checks. **If it ends with "Done!", your database and auth are wired up correctly.** If it stops with a ✗ line, see Troubleshooting below.

2. Start the development server:

   ```bash
   npm run dev
   ```

3. Open http://localhost:3000 and sign in. All demo accounts use the password `Plateful123!`:

   | Role     | Email                    |
   | -------- | ------------------------ |
   | Rider    | `rider@plateful.test`    |
   | Admin    | `admin@plateful.test`    |
   | Customer | `customer@plateful.test` |
   | Chef     | `chef@plateful.test`     |

To view the app on your phone while developing, make sure the phone is on the same WiFi, then open `http://<your computer's IP address>:3000`. The terminal prints this as the "Network" address.

---

## Part 6. Test the whole delivery workflow

Use two browser windows: a normal one for the rider and a private or incognito one for the admin, so both can be signed in at once.

1. **Rider window:** sign in as the rider. The dashboard shows the stats, an active delivery (picked up) and two new requests.
2. **Decline one request.** Tap Decline, type a reason, confirm. It disappears from the rider's list.
3. **Admin window:** sign in as the admin. On the Dispatch board the declined order shows "Awaiting rider". Choose Bilal Khan and press Assign.
4. **Rider window:** the request reappears by itself within a second or two (live updates). Tap **Accept**.
5. Open the delivery. Try **Navigate**: Google Maps opens with directions. Then tap **Confirm pickup**, **Start delivery** and **Mark as delivered**, confirming each time.
6. **Customer:** sign out of the admin window and sign in as the customer. The order shows **Delivered**. Customer, admin and rider all read the same data.
7. **Rider:** check **History** and **Profile**. On the profile, upload a photo, edit your vehicle, and toggle online and offline. Going offline is blocked while you have a delivery in progress.

Things that are intentionally impossible:

1. Skipping a step (for example Accepted straight to Delivered). The database rejects it.
2. Seeing or changing another rider's delivery. Opening its address shows "Delivery not found".
3. Choosing "admin" at signup. Admin is only granted from the database (see below).

---

## Part 7. Deploy to Vercel

1. **Put the code on GitHub.** Create an empty private repository named `plateful` on GitHub, then in the terminal:

   ```bash
   git remote add origin https://github.com/<your-username>/plateful.git
   git push -u origin main
   ```

   (The project already has its first commit.)

2. **Import into Vercel.** On https://vercel.com/new choose the `plateful` repository. Vercel detects Next.js automatically.
3. **Add environment variables** before clicking Deploy:

   1. `NEXT_PUBLIC_SUPABASE_URL`
   2. `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   3. `NEXT_PUBLIC_SITE_URL` set to your Vercel address, for example `https://plateful.vercel.app`

   Do **not** add `SUPABASE_SECRET_KEY`. The app does not need it.

4. Click **Deploy**.
5. **Tell Supabase about the new address:** Authentication, URL Configuration. Set Site URL to your Vercel address and add `https://plateful.vercel.app/**` (your address) to Redirect URLs.

Every `git push` to `main` now redeploys automatically.

---

## Part 8. How it works

### Signing in and roles

1. A user signs up and picks Customer, Chef or Rider. A database trigger (`handle_new_user`) creates their row in `profiles` with that role.
2. `src/proxy.ts` runs on every request. It refreshes the session cookie and sends signed out visitors on private pages to `/login`.
3. Each private page calls `requireRole("rider")` (in `src/lib/auth/dal.ts`). A customer who visits `/rider` is sent to `/customer`.
4. To make someone an admin, run this in the Supabase SQL Editor:

   ```sql
   update profiles set role = 'admin'
   where id = (select id from auth.users where email = 'person@example.com');
   ```

### Security: three layers

1. **The page** checks the role (`requireRole`).
2. **The Server Action** checks again (`getUserWithRole`), because anyone can send a request directly.
3. **The database** has the final say. Row Level Security means a rider's queries only ever return their own deliveries. Riders cannot write to the `deliveries` table at all; they can only call functions such as `rider_update_delivery_status`, which check ownership and the allowed next step.

Even if a page had a bug, layer 3 would still protect the data.

### The delivery workflow

```
Awaiting rider ──admin assigns──▶ Assigned ──rider accepts──▶ Accepted
      ▲                               │
      └──────── rider declines ───────┘
Accepted ──▶ Picked up ──▶ Out for delivery ──▶ Delivered
```

1. Placing an order automatically creates its delivery (trigger `create_delivery_for_order`). Pickup and dropoff details are copied in, so history stays correct if a chef later moves.
2. When the rider moves the delivery forward, a trigger updates the order's status too, which is what customers and admins see.
3. Every action is recorded in `delivery_events` with a timestamp. This powers Recent activity.
4. Cancelling an order cancels its delivery.

### Pages that load instantly

This project uses Next.js 16 with **Cache Components**. Each page has a static outline (header, navigation, titles) that appears immediately, and the parts that depend on the signed in user sit inside `<Suspense>`. They stream in a moment later and show a skeleton placeholder meanwhile. That is why every page file has a small default export plus an `async` component wrapped in `<Suspense>`. Follow the same pattern for new pages, otherwise `npm run build` reports an error explaining what to wrap.

### Live updates

`RiderRealtime` subscribes to changes on the rider's deliveries using Supabase Realtime. When dispatch assigns something, the page refreshes its data by itself.

---

## Part 9. Building the next modules

Copy the Rider module's shape for each new module:

1. **Database:** add a new file in `supabase/migrations` (for example `20261215000001_customer_ordering.sql`) with new tables, RLS policies, and functions for writes. Never edit an old migration that has already been run; add a new one. Then update `src/types/database.ts`, or regenerate it with `npx supabase gen types typescript --project-id <id> > src/types/database.ts`.
2. **Reads:** `src/features/<module>/queries.ts`, always starting with `import "server-only"`.
3. **Writes:** `src/features/<module>/actions.ts` with `"use server"`. Check the role, validate with zod, call the database, then `refresh()`.
4. **Components:** `src/features/<module>/components/`, built from `src/components/ui`.
5. **Pages:** `src/app/<role>/...`, using `requireRole(...)` inside a `<Suspense>` boundary.
6. **Shared vocabulary:** reuse `src/lib/delivery/status.ts` so statuses look identical across modules.

The Customer module, for example, will need an insert policy on `orders` (customers insert their own orders) and a checkout action. The delivery is then created automatically by the existing trigger, and the Rider module picks it up with no changes.

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| "Missing Supabase settings" | `.env.local` is missing or misnamed. It must sit next to `package.json`. Restart `npm run dev` after editing it. |
| Seed says `relation "public.profiles" does not exist` | The first migration did not run. Repeat Part 4.1. |
| Seed says `Invalid API key` | Check you copied the full keys with no spaces. |
| Seed fails at "sign in" with "Email not confirmed" | The seed confirms its own users, so this means the users existed before. Delete them under Authentication, Users and rerun. |
| Sign up shows "Check your email" but no email arrives | Supabase's built in email service is rate limited. For development, turn off Confirm email (Part 4.3). For production, add your own SMTP under Authentication, Emails. |
| Profile photo upload fails | The storage migration (0002) did not run. Repeat Part 4.1. |
| A chef's meals do not show for customers | New chefs start as pending. Approve them (see `docs/DATABASE.md`, last section). |
| New assignments do not appear live | The second migration also enables Realtime. Otherwise refresh the page; the data is still correct. |
| `npm run build` complains about `<Suspense>` | A component reads cookies, params or the URL outside a Suspense boundary. Wrap it like the existing pages do. |

Useful commands:

```bash
npm run dev        # start the app at http://localhost:3000
npm run build      # production build (run before pushing to catch errors)
npm run lint       # check code style
npm run typecheck  # check TypeScript types
npm run seed       # add demo accounts and orders
```
