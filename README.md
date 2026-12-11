# Shringar Book

**India's Makeup Artist Marketplace & CRM Platform**

A multi-tenant SaaS web application for independent makeup artists to manage clients, bookings, events, collaborations, quotations, invoices, and billing — all in one place.

---

## Features

- 🎨 Public artist marketplace with search and profiles
- 📅 Booking enquiry system (clients fill a form, no account needed)
- 🗓️ Calendar with confirmed event highlights and date blocking
- 👥 Helper artist collaboration with per-day acceptance
- 💰 Quotations, invoices, Cash/UPI payment recording
- 📱 WhatsApp bill sharing
- 🔐 Multi-account tab isolation (open different accounts in different browser tabs)
- 🔄 Real-time auto-refresh (30s polling + focus refresh)

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16.5 (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS 4 |
| Database | PostgreSQL (Neon serverless) |
| ORM | Prisma 7 |
| Auth | Custom JWT (jose) |
| Email | Brevo |

---

## Local Development

### Prerequisites
- Node.js 18+
- A [Neon](https://neon.tech) PostgreSQL database (free tier works)
- A [Brevo](https://brevo.com) account for emails (free tier works)

### Setup

```bash
# 1. Clone the repo
git clone https://github.com/YOUR_USERNAME/shringar-book.git
cd shringar-book

# 2. Install dependencies
npm install

# 3. Set up environment variables
cp .env.example .env.local
# Edit .env.local with your actual values

# 4. Push database schema
npx prisma db push

# 5. Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Deployment (Vercel — Recommended)

1. Push this repo to GitHub
2. Go to [vercel.com](https://vercel.com) → **Add New Project** → Import repo
3. Add environment variables from `.env.example` in the Vercel dashboard
4. Click **Deploy**

Every `git push` to `main` triggers an automatic redeploy.

> **After first deploy:** Run `npx prisma db push` once from your local machine pointing to the production `DATABASE_URL` to create the tables. Or use Vercel's build command: set **Build Command** to `npx prisma generate && next build`.

---

## Environment Variables

| Variable | Description |
|---|---|
| `DATABASE_URL` | Neon PostgreSQL connection string |
| `JWT_SECRET` | Random string ≥ 32 chars for session tokens |
| `BREVO_API_KEY` | Brevo API key for transactional email |
| `NEXT_PUBLIC_APP_URL` | Your deployed URL (used in password reset emails) |

---

## Project Structure

```
src/
├── app/
│   ├── page.tsx              Public marketplace
│   ├── dashboard/page.tsx    Artist CRM (all tabs)
│   ├── artist/[username]/    Public artist profile
│   ├── book/[username]/      Client booking form
│   └── api/                  REST API routes
├── lib/
│   ├── auth.ts               JWT session management
│   ├── prisma.ts             Database client
│   ├── session.ts            Multi-tab isolation
│   ├── whatsapp.ts           Bill message generator
│   └── serviceCatalog.ts     Indian wedding service catalog
prisma/
└── schema.prisma             Database schema
```

For full architecture details see [PROJECT.md](./PROJECT.md).

---

## License

Private — BlueNova. All rights reserved.
