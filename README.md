# THE GOKU DRIP (TGD) — Full-Stack E-Commerce Platform

Production-ready, anime-inspired streetwear e-commerce storefront, interactive digital wardrobe, backend order/inventory engine, Razorpay-ready payment architecture, and full admin dashboard built with Next.js App Router, TypeScript, Tailwind CSS, Prisma ORM v6, and MongoDB Atlas.

## Tech Stack

- **Framework:** Next.js App Router + React 19 + TypeScript
- **Styling & Motion:** Tailwind CSS v4, Motion (`motion/react`), GSAP (`ScrollTrigger`), Lucide React
- **Database & ODM:** MongoDB Atlas + Prisma ORM `6.19.3` (MongoDB-compatible stable release) + native `mongodb` driver for atomic multi-document stock transactions
- **Validation & Forms:** Zod + React Hook Form
- **Media Storage:** Cloudinary signed server-side uploads (`/api/admin/upload`)
- **Payments:** Razorpay server-side `PaymentProvider` adapter (`test` & `live` modes)

## Quick Start

### 1. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your credentials:

```bash
cp .env.example .env
```

Required variables:
- `DATABASE_URL` — MongoDB Atlas replica-set connection string
- `AUTH_SECRET` — Random 32+ char secret for customer JWT cookies
- `ADMIN_AUTH_SECRET` — Random 32+ char secret for admin JWT cookies
- `NEXT_PUBLIC_SITE_URL` — e.g. `https://www.thegokudrip.com`

Optional / Feature-specific variables:
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` — For drag-and-drop admin product image uploads
- `RAZORPAY_ENABLED`, `RAZORPAY_MODE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` — See [docs/RAZORPAY_INTEGRATION.md](docs/RAZORPAY_INTEGRATION.md)
- `ADMIN_SEED_NAME`, `ADMIN_SEED_EMAIL`, `ADMIN_SEED_PASSWORD` — Optional initial Super Admin bootstrap during `npm run db:seed`

### 2. Push Schema & Seed Database

```bash
npm install
npm run db:generate
npm run db:push
npm run db:seed
```

### 3. Create an Admin Account

```bash
npm run admin:create "Your Name" "admin@thegokudrip.com" "YourStrongPassword" SUPER_ADMIN
```

### 4. Run Locally

```bash
npm run dev
```

Visit `http://localhost:3000` for the storefront and `http://localhost:3000/admin` for the admin panel.

## Verification Commands

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Deployment (Vercel + MongoDB Atlas + Cloudinary)

1. Push the repository to GitHub (`.env` is gitignored; `.env.example` is included).
2. Import the project in Vercel and add all environment variables from `.env.example`.
3. Whitelist Vercel / Atlas IP access (`0.0.0.0/0` or Atlas Network Access) and ensure MongoDB Atlas replica set is active for transactions.
4. Run `npm run db:push` and `npm run db:seed` against your production `DATABASE_URL`.
5. Complete all items in `/admin` → **Overview & Checklist** before submitting for Razorpay merchant review.
