# Plateful

Homemade meal subscriptions connecting customers with home chefs, delivered by Plateful riders.

One Next.js app serves four roles: **customer**, **chef**, **rider** and **admin**.

**Start here: [docs/SETUP.md](docs/SETUP.md)**, a step by step guide from install to Vercel.

## Stack

Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · Supabase (PostgreSQL, Auth, Storage, Realtime) · Vercel

## What is built

1. **Foundation:** role based auth, route protection, shared design system, database with Row Level Security.
2. **Rider module (complete):** dashboard with online toggle and stats, delivery requests (accept or decline), delivery details with Google Maps navigation and call buttons, a five step status workflow enforced by the database, delivery history, profile with photo upload, and live updates.
3. **Starter pages** for Admin (dispatch board), Customer (order tracking) and Chef (kitchen orders), ready to grow into full modules.

## Quick start

```bash
npm install
cp .env.example .env.local   # then fill in your Supabase keys
# run the two SQL files in supabase/migrations in the Supabase SQL editor
npm run seed
npm run dev
```

Demo password for all seeded accounts: `Plateful123!` (rider@plateful.test, admin@plateful.test, customer@plateful.test, chef@plateful.test).
