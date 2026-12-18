# Shringar Book — Complete Project Reference

> **Purpose of this file:** This is the single source of truth for any AI agent, developer, or collaborator picking up this project. Read this before touching any code. It describes what exists, how it works, what is still missing, and how every piece connects.

---

## 1. Project Identity

| Field | Value |
|---|---|
| **Product name** | Shringar Book |
| **Tagline** | India's Makeup Artist Marketplace & CRM |
| **Type** | Multi-tenant SaaS web application |
| **Primary users** | Independent makeup artists (India) |
| **Secondary users** | Clients / visitors (no account required) |
| **Admin** | Super Admin (platform management) |
| **Business model** | One plan with every feature: 30-day free trial, then Monthly / 3 Months / Yearly, paid by UPI and approved by an admin |
| **Target market** | India (INR, Asia/Kolkata timezone) |
| **Domain** | https://shringarbook.com (www and the production *.vercel.app redirect here) |
| **Repo root** | `F:\BlueNova\Book My Artist` |

---

## 2. Technology Stack

| Layer | Technology | Notes |
|---|---|---|
| Framework | Next.js 16.5.1 (App Router) | Turbopack, `cacheComponents: true`, `partialPrefetching: true` |
| Language | TypeScript 5 | Strict mode |
| Styling | Tailwind CSS 4.3.3 | Via `@tailwindcss/turbopack` |
| UI Icons | lucide-react 1.89 | |
| Database | PostgreSQL (Neon serverless) | Connection string in `.env.local` |
| ORM | Prisma 7.10.1 | Schema at `prisma/schema.prisma` |
| Auth | Custom JWT (jose 6.3.1) | HttpOnly cookie `bma_session`, 7-day expiry |
| Password | bcryptjs 3.0 | |
| Validation | Zod 4.6.7 | Used in all API routes |
| Email | Brevo (Sendinblue) API | `src/lib/brevo.ts` |
| File upload | `/api/upload` route | Configured in `.env.local` |
| Deployment | Vercel-compatible (Next.js standard) | |

### Critical Next.js 16.5 notes
- **Do NOT use** `export const dynamic = "force-dynamic"` — incompatible with `cacheComponents: true`
- **Use** `export const instant = false` on server pages with DB calls (e.g. artist profile, booking form)
- **Use** `"use cache"` directive only for fetch-based data, not Prisma calls
- `--force-reset` was used on the DB once; all existing data was wiped at that point
- PowerShell `Add-Content` corrupts non-ASCII characters (₹, ·) — always use `[System.IO.File]::WriteAllText` with explicit UTF-8 encoding, or write files via `fs_write` tool
- PowerShell string interpolation does NOT expand `\u0000` Unicode escapes — use `[char]0xNNNN` or write actual Unicode characters directly
- HTML entities (`&middot;`, `&#8377;`, `&ldquo;`) are **invalid in JSX text nodes** — use actual Unicode chars or JSX string expressions like `{" · "}` instead

---

## 3. Project Structure

```
src/
├── app/
│   ├── page.tsx                    Public marketplace homepage
│   ├── layout.tsx                  Root layout
│   ├── globals.css                 Tailwind + design tokens + bg-shringar-pattern
│   ├── dashboard/
│   │   └── page.tsx                Artist CRM dashboard (single-page, tabbed)
│   ├── artist/[username]/
│   │   └── page.tsx                Public artist profile page (server component)
│   ├── book/[username]/
│   │   └── page.tsx                Public client booking enquiry form
│   ├── login/page.tsx
│   ├── register/page.tsx
│   ├── forgot-password/page.tsx
│   ├── reset-password/page.tsx
│   └── api/
│       ├── health/route.ts         GET — DB connectivity check
│       ├── auth/
│       │   ├── register/route.ts   POST
│       │   ├── login/route.ts      POST — email or phone login
│       │   ├── logout/route.ts     POST — clears cookie
│       │   ├── me/route.ts         GET — current session profile
│       │   ├── forgot-password/route.ts  POST — sends reset email
│       │   ├── reset-password/route.ts   POST — JWT token reset
│       │   └── change-password/route.ts  POST — authenticated change
│       ├── profile/route.ts        PATCH — update artist profile fields
│       ├── marketplace/route.ts    GET — public artist search/listing
│       ├── bookings/route.ts       GET / POST / PATCH
│       ├── enquiries/route.ts      POST — public client submission
│       ├── events/route.ts         GET / POST / DELETE
│       ├── clients/route.ts        GET / POST / PATCH
│       ├── services/route.ts       GET / POST / PATCH / DELETE
│       ├── quotations/route.ts     GET / POST (create + status update)
│       ├── service-records/route.ts GET / POST (submit + approve/reject) / DELETE
│       ├── collaborations/route.ts GET / POST (invite + respond)
│       ├── invoices/route.ts       GET / POST (create + finalize + payment + WhatsApp)
│       ├── availability/route.ts   GET / POST / DELETE
│       ├── notifications/route.ts  GET / PATCH
│       ├── booking-links/route.ts  GET / POST / PATCH
│       ├── upload/route.ts         POST — file upload
│       ├── artists/[username]/
│       │   └── services/route.ts   GET — public artist services
│       └── admin/
│           ├── artists/route.ts    GET / PATCH — admin artist management
├── lib/
│   ├── prisma.ts           Prisma client singleton
│   ├── auth.ts             JWT sign/verify, getSession(), SESSION_COOKIE_NAME
│   ├── brevo.ts            sendBrevoEmail() helper
│   ├── conflicts.ts        checkArtistConflict() — availability logic
│   ├── whatsapp.ts         formatWhatsAppBillMessage(), buildWhatsAppShareUrl()
│   ├── serviceGroups.ts    groupServices(), categoryOf() — artists' own service groups
│   ├── serviceCatalog.ts   OCCASION_OPTIONS
│   └── storage.ts          File storage helper
prisma/
└── schema.prisma           Full database schema
```

---

## 4. Database Schema

All IDs use `cuid()`. All tables have `createdAt`. Financial amounts stored as `Int` (paise — multiply by 100 is NOT done; actual rupee integers are stored directly, e.g. 15000 = ₹15,000).

### Core models

**User** — authentication record
- `id, email (unique), phone (unique), passwordHash, fullName, role (ARTIST|ADMIN), status (ACTIVE|SUSPENDED)`

**ArtistProfile** — one-to-one with User, is the "tenant" for all CRM data
- `id, userId, username (unique), displayName, bio, city, state, serviceAreas, experienceYears, profileImage, coverImage, isPublished, showPhonePublic`

**ServiceCategory** — no longer used (artists name their own groups in `ArtistService.category`; `ArtistProfile.serviceCategoryOrder` holds their group order). Kept so old rows aren't dropped.

**ArtistService** — services offered by an artist
- `id, artistId, categoryId?, name, description, price (Int), pricingUnit, durationMinutes, isCustom, isActive`

**PortfolioImage**
- `id, artistId, imageUrl, caption, category, isPublic (default true)`

**Client** — CRM client record, owned by one artist
- `id, artistId, name, phone, email, address, city, notes`
- Unique: `(artistId, phone)`

**BookingLink** — shareable booking form token
- `id, artistId, token (unique), label, isActive`

**Booking** — enquiry → confirmed booking lifecycle
- `id, artistId, clientId?, clientName, clientPhone, clientEmail, eventAddress, city, occasion, requirements (text), notes, status (enum)`
- Status enum: `NEW_ENQUIRY → UNDER_REVIEW → AVAILABILITY_APPROVED → QUOTATION_DRAFT → QUOTATION_SENT → NEGOTIATION → AWAITING_CONFIRMATION → CONFIRMED → COMPLETED | CANCELLED | REJECTED`

**Event** — individual event date within a booking
- `id, bookingId, mainArtistId, title, eventDate, startTime, endTime, venue, notes`

**AvailabilityBlock** — manually blocked dates/times
- `id, artistId, blockDate, startTime?, endTime?, reason`

**HelperInvitation** — collaboration between artists
- `id, eventId, helperId, assignedWork, agreedPay (Int), status (PENDING|ACCEPTED|REJECTED|CANCELLED|COMPLETED)`
- Unique: `(eventId, helperId)`

**ServiceExecutionRecord** — work logged during/after an event
- `id, eventId, artistId, serviceName, participant?, quantity, agreedAmount (Int), actualAmount (Int), execStatus, approvalStatus (PENDING|APPROVED|REJECTED), approvedBy?, approvedAt?`
- Main artist records are auto-approved; helper records need main artist approval

**Quotation** — versioned price quote for a booking
- `id, bookingId, artistId, version (Int), subtotal, discount, travelFee, advance, totalAmount, notes, status (DRAFT|SENT|ACCEPTED|REJECTED|EXPIRED|REVISED), clientNote`

**QuotationItem**
- `id, quotationId, serviceName, participant?, quantity, unitPrice, totalPrice`

**Invoice** — final bill
- `id, invoiceNumber (unique), bookingId, artistId, subtotal, discount, travelFee, grandTotal, amountPaid, balanceDue, status (DRAFT|FINALIZED|PARTIALLY_PAID|PAID|OVERDUE|CANCELLED), finalizedAt?`

**InvoiceItem**
- `id, invoiceId, serviceName, artistName, participant?, quantity, unitPrice, totalPrice`

**Payment**
- `id, invoiceId, amount (Int), method (CASH|UPI|BANK_TRANSFER|OTHER), reference?, notes?, paymentDate`

**Notification**
- `id, userId, title, message, isRead, link?`

---

## 5. Authentication Flow

1. User registers → `POST /api/auth/register` creates `User` + `ArtistProfile` + default `BookingLink` atomically
2. JWT session token signed with `JWT_SECRET`, stored as `bma_session` HttpOnly cookie (7 days)
3. Every protected API route calls `getSession()` from `src/lib/auth.ts` which reads and verifies the cookie
4. `GET /api/auth/me` returns `{ profile }` with nested `user` data; returns 401 + clears cookie if profile missing
5. Dashboard checks for 401, 404, missing profile — all redirect to `/login`
6. Password reset uses a 15-minute JWT token sent via Brevo email

### Session payload shape
```ts
{ userId: string; artistId: string; username: string; role: "ARTIST" | "ADMIN" }
```

---

## 6. Multi-Tenancy & Authorization

Every private record stores `artistId` (the owning ArtistProfile). All API queries include `where: { artistId: session.artistId }` — data never crosses tenant boundaries by accident.

**Helper access exception:** A helper can read an event's service records if they have an ACCEPTED `HelperInvitation` for that event. The check in `/api/service-records`:
```ts
OR: [
  { mainArtistId: session.artistId },
  { helperInvitations: { some: { helperId: session.artistId, status: "ACCEPTED" } } }
]
```

**Admin routes** (`/api/admin/*`) check `session.role === "ADMIN"` and return 401 otherwise.

---

## 7. Conflict Detection

`src/lib/conflicts.ts` — `checkArtistConflict(artistId, eventDate, startTime, endTime, excludeEventId?)`

Checks three things in order:
1. Manual `AvailabilityBlock` records for that date (full-day blocks, or time-range overlap)
2. Confirmed `Event` records where the artist is `mainArtistId` (booking status = CONFIRMED)
3. Accepted `HelperInvitation` records (artist as helper)

Overlap formula: `startA < endB AND startB < endA` (times compared as HH:MM strings converted to minutes).

Called by:
- `PATCH /api/bookings` when status → CONFIRMED
- `POST /api/events` when adding a new event date
- `POST /api/collaborations` when a helper accepts an invitation

---

## 8. Service Groups

Artists name their own groups; nothing is predefined.

- **`ArtistService.category`** — the group name the artist typed (null = "General").
- **`ArtistProfile.serviceCategoryOrder`** — the artist's order for their groups (up/down arrows on the Services screen).
- **`src/lib/serviceGroups.ts`** — `groupServices(services, order)` used by both the dashboard Services tab and the public profile, so they always match. Groups not in the saved order follow, oldest first.
- **`PATCH /api/services/categories`** — `{ rename: { from, to } }` (renaming into an existing name merges the groups) or `{ order: [...] }`.
- **`OCCASION_OPTIONS`** (in `serviceCatalog.ts`) — dropdown values for booking forms.
- **`scripts/backfill-service-categories.mjs`** — one-time: saves the old guessed group on services created before groups existed.

---

## 9. WhatsApp Integration

`src/lib/whatsapp.ts`:
- `formatWhatsAppBillMessage(data)` — returns a plain-text string with the full bill
- `buildWhatsAppShareUrl(phone, message)` — normalizes Indian phone numbers to `91XXXXXXXXXX` and returns `https://wa.me/...`

The `/api/invoices` route handles `action: "WHATSAPP"` — fetches the invoice with all items and payments, calls the formatter, returns `{ message, url }` to the frontend. The dashboard BillingTab opens a modal with the message preview and an "Open WhatsApp" button.

---

## 10. UI Design System

### Color palette
| Token | Hex | Use |
|---|---|---|
| Maroon primary | `#6b0f2b` | Buttons, headers, active states, price text |
| Maroon dark | `#4a081c` | Hover states |
| Gold accent | `#c8963e` | Borders, icons, secondary buttons |
| Background | `#fdf8f3` | Page background (warm off-white) |
| Text | `#2a181d` | Body text |

### Background pattern
`.bg-shringar-pattern` in `globals.css` — SVG mandala/jaali pattern at 5.5% opacity on the warm off-white background. Applied to every page wrapper.

### Reusable primitives (defined in `dashboard/page.tsx`, not a separate component file yet)
- `Card` — `rounded-2xl border border-[#c8963e]/20 bg-white/70 backdrop-blur-sm shadow-sm`
- `Btn` — 4 variants: `primary` (maroon), `gold`, `ghost` (white border), `danger` (red)
- `Input` — `rounded-xl border border-stone-200` with maroon focus ring
- `Select` — same as Input
- `Textarea` — same as Input, `resize-none`
- `Badge` — status pill with color map from `STATUS_META`
- `SectionTitle` — `text-lg font-bold text-stone-900 mb-4`

### Glassmorphism style
Cards use `bg-white/70 backdrop-blur-sm` layered over the mandala background, with a subtle gold border. This gives a premium, traditional-modern feel appropriate for the Indian wedding industry.

---

## 11. Dashboard Architecture

`src/app/dashboard/page.tsx` — single client component, ~1,480 lines. Wrapped in `<Suspense>` via an outer `ArtistDashboardPage` export, with the actual component named `ArtistDashboardInner`.

### Multi-account tab isolation
The dashboard supports multiple accounts open simultaneously in separate browser tabs via URL slot params (`?account=a`, `?account=b`, etc.):

- `useSearchParams()` reads the `account` param → stored in `slot` variable
- Every API call goes through `sf(slot, url, options)` — a helper that reads `localStorage["bma_token_<slot>"]` and injects `Authorization: Bearer <token>` header
- `loadAll()` and `loadCalendar()` use `withSlotAuth(slot)` from `src/lib/session.ts`
- All 19 tab-component fetch calls use `sf(slot, ...)` 
- On logout, `clearSlotToken(slot)` removes the localStorage entry
- An indigo banner at the top of the dashboard shows which slot is active
- Login page detects `?account=<slot>`, shows an indicator, stores the token after login

**How to test multiple accounts:** Open `/login` normally for account 1. Open `/login?account=b` in a new tab for account 2 → navigate to `/dashboard?account=b`. Both tabs are fully isolated.

### Fetch safety helpers (defined before the helper components)

```ts
// Inject slot auth header automatically
async function sf(slot, url, options): Promise<Response>

// Parse JSON safely — returns null on empty body or parse error  
async function safeJson<T>(res: Response): Promise<T | null>
```

**Rule:** Every `fetch()` inside a tab component must use `sf(slot, ...)`. Never call `res.json()` directly — always use `safeJson(res)` and null-check the result. This prevents crashes when the server returns an empty body (network error, unauthenticated request, etc.).

**8 tabs rendered by conditional JSX:**
| Tab | Key | Component function |
|---|---|---|
| Overview | `overview` | `OverviewTab` |
| Bookings | `bookings` | `BookingsTab` |
| Clients | `clients` | `ClientsTab` |
| Calendar | `calendar` | `CalendarTab` |
| Services | `services` | `ServicesTab` |
| Helpers | `collaborations` | `CollabTab` |
| Billing | `billing` | `BillingTab` |
| Profile | `profile` | `ProfileTab` |

**All 7 tab components** (`BookingsTab`, `CalendarTab`, `ClientsTab`, `ServicesTab`, `CollabTab`, `BillingTab`, `ProfileTab`) accept a `slot: string | null` prop and pass it to every `sf()` call internally.

**Data loading:** `loadAll()` fetches all 6 endpoints in parallel on mount. `loadCalendar(month)` fetches availability data only when the calendar tab is active or the month changes.

**State:** All data lives in `ArtistDashboardInner` and is passed as props to tab components. No global state manager — tabs receive `showToast`, `reload`, and `slot` callbacks/values.

**Character encoding rules for this file:**
- Currency: `{fmtMoney(n)}` renders `₹` via `"\u20B9"` stored as a literal Unicode char (not an escape sequence)
- Separators in JSX text: `{" · "}` (actual U+00B7 middot char in a string expression)  
- En-dash in time ranges: `{"–"}` (actual U+2013 char)
- Never use HTML entities (`&middot;`, `&#8377;`) in JSX text nodes — they render as literal text

---

## 12. Public Pages

### Homepage (`/`)
Client component. Fetches `GET /api/marketplace` on load. Shows hero search, artist card grid, how-it-works section. No auth required.

### Artist Profile (`/artist/[username]`)
Server component with `export const instant = false`. Fetches artist + services + portfolio from DB. Groups services by the artist's own groups (`groupServices()`), in their chosen order, matching the dashboard Services tab. Shows "Available" pill per service (no prices shown publicly — enquiry required). Portfolio images in a 4-col grid.

### Public site
`/` home (what it is, how it works, billing, FAQ), `/artists` marketplace search, `/help` step-by-step guides and all FAQs, `/privacy`, `/terms`, a site-wide 404. All share `_components/PublicChrome.tsx` (header, footer). FAQ text lives once in `_components/faq.ts` (home, help and FAQ data for search engines). Contact and legal name come from `NEXT_PUBLIC_SUPPORT_EMAIL` and `NEXT_PUBLIC_LEGAL_NAME` (`lib/site.ts`); `SITE.legalUpdated` must change whenever the privacy or terms text changes. `robots.ts` keeps `/dashboard`, `/admin`, `/api` out of search (artist photos under `/api/photos/` stay crawlable) and blocks everything on preview/dev copies.

### Search engines and AI answer engines (SEO / AEO / GEO)
- **One address:** `lib/site.ts` → `SITE.url` is `NEXT_PUBLIC_APP_URL`, or `https://shringarbook.com` in any production build, so canonical links, the sitemap, emails and share links never say localhost. `publicOrigin()` is what shared links (booking form, login details) use. `IS_INDEXABLE` is true only for the production deployment; previews get `noindex` and a block-all robots.txt.
- **Per-page metadata:** `lib/seo.ts` → `pageMeta({ title, description, path })` gives each public page its canonical link, Open Graph block (with the site image) and X card. Use it for every new public page.
- **Share image:** `app/opengraph-image.tsx` and `app/twitter-image.tsx` (drawn in `lib/ogImage.tsx`). Artist profiles use their own photo.
- **Structured data (schema.org):** `lib/structuredData.ts`. Home: Organization, WebSite, WebApplication (30-day trial offer), FAQPage. `/help`: FAQPage with every question + breadcrumbs. `/artists`: CollectionPage + breadcrumbs. `/artist/[username]`: LocalBusiness (city, state, areas served, services; never prices) + breadcrumbs. Only facts the page shows.
- **Sitemap:** `app/sitemap.ts` lists the public pages and every artist the marketplace shows (`publicArtistWhere`), with photo and last change; cached for an hour.
- **`/llms.txt`:** plain summary for AI assistants, built from `faq.ts`. The first two FAQs ("What is Shringar Book?", "How much does it cost?") are the answers engines quote most, so keep them accurate.
- **Not indexed:** `/book/[username]` (noindex, follow: the profile is the page to rank), dashboard, admin, welcome, forgot/reset password.
- **Wording rule:** the service is not "free". Say "30 days free" / "free trial"; never state a plan price publicly (prices are set in Admin → Settings).

### Addresses
No `#` in app addresses: `/dashboard/calendar`, `/dashboard/clients`, `/dashboard/helpers`, `/admin/artists`, `/admin/settings` … One optional catch-all route per app (`dashboard/[[...section]]`, `admin/[[...tab]]`) renders `DashboardApp.tsx` / `AdminApp.tsx`; screens change with `history.pushState`, no reload. Mapping in `lib/appPaths.ts`. Old `#section` links are rewritten to the path. The only `#` left is the support-view key (`/admin/support#token=…`), on purpose: a hash never reaches servers or logs.

### Security headers
`next.config.ts`: Content-Security-Policy (only this site's scripts, images, connections; no framing), HSTS, nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy, COOP; `poweredByHeader: false`. Scripts allow `'unsafe-inline'` because pages are prerendered (nonces would make every page dynamic). Google Analytics domains are added only when `NEXT_PUBLIC_GA_ID` is set.

### Cookie consent and analytics
The site sets no cookies of its own (login uses local storage). With `NEXT_PUBLIC_GA_ID` set, `_components/ConsentManager.tsx` shows a banner with equal **Reject** and **Accept** buttons; the choice is kept for a year in local storage (`lib/consent.ts`). GA loads only after Accept, never on private pages, with ads storage denied and IP anonymised. "Cookie settings" in the footer reopens the banner; rejecting later clears the `_ga` cookies. The privacy page's `#cookies` section changes with the setting.

### Spam protection
Rate limits on login, register, password reset, username check and enquiries (10 an hour per IP). The booking form and sign-up also carry a hidden honeypot field (`lib/honeypot.ts`, `_components/Honeypot.tsx`): if a bot fills it, the API answers as if it worked and saves nothing.

### Booking Form (`/book/[username]`)
Client component wrapped in `<Suspense>`. The form itself is `src/app/_components/BookingEnquiryForm.tsx`: client name/phone/email, city, venue, occasion, occasion dates, events (name + date), bride/sider counts, services needed, notes. The public page submits it to `POST /api/enquiries` (no auth). The dashboard's **New booking** / **New occasion** (`_components/NewBookingForm.tsx`) uses the same form: it saves the booking with `POST /api/bookings`, then each event with `POST /api/events`. Change the form in one place and both follow.

The link is called **"Your booking form link"** everywhere (Home, More, setup, tour). The link, the share message and the share/copy actions come from `bookingFormLink`, `bookingShareText`, `shareBookingForm` and `copyBookingLink` in `dashboard/_lib/ui.tsx`.

---

## 13. API Conventions

- All routes return `NextResponse.json()`
- Error shape: `{ error: "message" }`
- Success shape varies by route but always includes the main resource: `{ booking }`, `{ invoices }`, etc.
- Authentication: `getSession()` at the top of every protected handler
- Tenant isolation: every query includes `artistId: session.artistId`
- Financial operations: amounts are plain integers (rupees, not paise)

---

## 14. Environment Variables

Stored in `.env.local` (never committed). Required variables:

```
DATABASE_URL=          # Neon PostgreSQL connection string
JWT_SECRET=            # At least 32 chars, used for session + reset tokens
BREVO_API_KEY=         # For transactional email
NEXT_PUBLIC_APP_URL=   # https://shringarbook.com in Production (canonical links, sitemap, emails; turns on the *.vercel.app → domain redirect)
CRON_SECRET=           # Long random string; Vercel sends it to the daily /api/cron/subscriptions job
BREVO_SENDER_EMAIL=    # noreply@shringarbook.com (domain verified in Brevo)
BREVO_SENDER_NAME=     # Shringar Book
OWNER_EMAILS=          # Comma-separated owner admin emails
```

Optional: `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_LEGAL_NAME`, `NEXT_PUBLIC_SOCIAL_LINKS` (comma-separated https links), `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`, `NEXT_PUBLIC_BING_SITE_VERIFICATION`, `NEXT_PUBLIC_GA_ID` (GA4, loads only after cookie consent), `DATABASE_URL_UNPOOLED`. See `.env.example`.

---

## 15. What Is Complete

- [x] Artist registration, login, logout, password reset, change password
- [x] Artist profile (edit bio, city, experience, publish toggle, phone visibility)
- [x] Public marketplace homepage with search + city filter
- [x] Public artist profile page with category-grouped services + portfolio
- [x] Booking enquiry form (public, no account needed)
- [x] Dashboard — Overview tab with stats, booking link, upcoming events, alerts
- [x] Dashboard — Bookings tab: list, filter by status, expand details, status workflow, add events, create/send quotations, log work
- [x] Dashboard — Clients tab: list, search, add client
- [x] Dashboard — Calendar tab: monthly grid, colour-coded events/blocks, add/remove blocks
- [x] Dashboard — Services tab: category-grouped rows with ₹ price, visibility toggle, add from catalog or custom
- [x] Dashboard — Helpers tab: invite by username, accept/decline received invitations
- [x] Dashboard — Billing tab: create invoice, expand to see items/payments, record Cash/UPI payment, finalize, WhatsApp bill modal
- [x] Dashboard — Profile tab: edit profile info, change password, publish toggle
- [x] API: all 20+ routes listed in §3
- [x] Conflict detection for bookings and helper assignments
- [x] Quotation versioning (previous version marked REVISED when new one is created)
- [x] Notification model (in-app, stored in DB)
- [x] WhatsApp bill generation and share link

---

## 16. What Is NOT Yet Built

These are planned but not implemented. Build in this order:

### High priority (core workflow gaps)
1. **Booking enquiry → formal Booking conversion** — `POST /api/enquiries/:id/convert` does not exist; currently artists manually change status to CONFIRMED from the booking list
2. **Service record approval UI** — the API exists (`POST /api/service-records` with `action: "APPROVE"`) but there is no dashboard UI panel for the main artist to review and approve helper-submitted records
3. **Quotation client link** — `POST /api/quotations/:id/send` sends status update but no public client-facing URL exists for them to view/accept the quote
4. **Profile completion wizard** — after registration, artists land directly on the dashboard with no guided setup flow; the plan specifies a 6-step wizard at `/dashboard/profile/setup`
5. **Portfolio manager UI** — `PortfolioImage` model and upload route exist but there is no UI to upload, reorder, or delete images in the dashboard

### Medium priority
6. ~~**Super Admin panel**~~ Done: `/admin` has Overview, Artists (edit, password reset, devices, read-only "View as artist", delete), Clients (edit, delete, duplicates + merge), Activity log (`AdminAuditLog`) and App errors. Create the first admin with `node --env-file=.env.local scripts/create-admin.mjs <email> <phone> <password> "<name>"`.
7. **Booking detail page** — currently everything is inline in the bookings list; a dedicated `/dashboard/bookings/[id]` page would be cleaner for complex events
8. **Multiple events per booking UI** — the data model supports it, but the UI only shows/uses the first event for work logging and WhatsApp bill generation
9. **Helper service submission UI** — helpers can accept invitations but the dashboard has no UI for them to log their own completed work for a helper-assigned event
10. **Email notifications** — Brevo is configured for transactional email (registration, password reset) but booking/invitation notifications only write to the `Notification` DB table; no emails are sent for them

### Low priority / future
11. ~~Subscription plans~~ (built: trial, plans, admin approval, daily reminders)
12. Online payment gateway (Razorpay / Cashfree)
13. WhatsApp Business API (instead of wa.me link)
14. Client login + booking history portal
15. Artist ratings and reviews
16. Google Calendar sync
17. Automated travel distance calculation
18. Mobile app (React Native)

---

## 17. Known Issues & Tech Debt

| Issue | Location | Fix |
|---|---|---|
| Money stored as `Int` rupees | All models | Plan specified `NUMERIC(12,2)` — acceptable for now but note it |
| `requirements` field is plain text | `Booking` model | Plan specified structured `EnquiryParticipant` + `ParticipantServiceRequirement` tables — not built |
| No rate limiting | All API routes | Add middleware or edge config for `/api/auth/*` and `/api/enquiries` |
| No audit log | All state changes | `AuditLog` model not in schema; add before production |
| No booking status transition enforcement | `PATCH /api/bookings` | Any status jump is allowed; add a valid-transitions map |
| `BookingLink.token` stored plain | DB | Plan recommended hashing it |
| `serviceAreas` is a plain string | `ArtistProfile` | Plan specified a structured `ArtistServiceArea` table |
| Dashboard is one 1,400-line file | `dashboard/page.tsx` | Should be split into `src/app/dashboard/tabs/` components |
| No `EnquiryParticipant` structured data | `Booking.requirements` | Stored as a formatted text string; structured tables not built |
| `instant = false` needed on server pages | `artist/[username]/page.tsx`, `book/[username]/page.tsx` | Required by Next.js 16.5 `cacheComponents` config |

---

## 18. Business Rules Reference

| Rule | Implementation |
|---|---|
| BR-001: Unique username | Unique on `ArtistProfile.username`; registration and changes also refuse other artists' old names (`UsernameAlias`). Rules in `src/lib/username.ts` |
| BR-001a: Username can change | `POST /api/auth/username` (live check: `GET ?u=`). Max 2 changes per 14 days. Everything links by artist id, so the new name shows everywhere at once; `@old` in past notifications is rewritten. The last 5 old names stay as aliases: `/artist/old` and `/book/old` redirect, and enquiries/helper invites resolve them. Issued invoice lines keep the artist name they were made with |
| BR-002: Approval is optional | By default artists are live right after sign-up. With **Site settings → New artists need approval** on, new sign-ups get `ArtistProfile.approval = PENDING` and stay hidden (marketplace, profile page, booking form) until an admin approves them. Existing artists are APPROVED |
| BR-010: Admin controls | Admin panel (`src/app/admin`, one file per tab in `_components`). **Manage artist** (`ManageArtistSheet.tsx`, `GET /api/admin/artists/detail`) switches per artist: approval, marketplace, booking form (`acceptingEnquiries`), phone on profile, featured (listed first), can invite helpers, can work as helper; fixes display name / username (no limit, old links redirect) / city / bio; turns services on/off, sets prices, deletes; removes photos; marks setup finished or restarts it, replays the tour; changes booking status (same effects as the artist: confirm makes the bill, cancel releases helpers) and deletes spam enquiries without a bill; private admin note. Suspension can carry a reason shown at login. **Site settings** (`SiteSetting` table, `lib/siteSettings.ts`): sign-ups open, approval required, pause all enquiries, message to all artists. Who is public / bookable is decided only in `lib/artistAccess.ts`. Artists see why something is off in `AccountNotices`. **Admins**: only the owner (`OWNER_EMAILS`, else the first admin created) adds, suspends, resets or signs out admins; the owner can't be suspended; an artist's email can't be made an admin. Every admin change is in the activity log |
| BR-002a: First-run setup | After sign-up → `/welcome`: 5 skippable steps (name & username, logo & photos, about, services, go live), each saved on Next; resumes at `ArtistProfile.onboardingStep`. "Finish later" skips it for that tab; it reopens on the next login until `onboardedAt` is set. Username changes during setup don't count toward the limit. Marketplace visibility can only be turned on there once the artist has a photo and a service. API: `PATCH /api/onboarding` |
| BR-002b: Dashboard tour & checklist | Tour (`_components/Tour.tsx`) runs once when `tourDoneAt` is null; stops are picked by which `data-tour` targets are visible, so phones and desktops each get their own. "Take the tour" in the side menu / More replays it. Home shows a "Finish your profile" checklist until complete (can be hidden per device). Artists who existed before this were marked done by `scripts/backfill-onboarding.mjs` |
| BR-003: Helpers don't price | Helpers record only the person and the service, picked from the main artist's service names. Prices are hidden from helpers everywhere. When the main artist approves a helper's row, the main artist's price for that service name is applied (case-insensitive); if there is no match, the row shows "no price yet" for the main artist to set |
| BR-004: One bill per booking | The booking's **Bill** tab (`_components/BillSection.tsx`, `/api/invoices`) replaces the old Quote, Payments and Billing screens. The bill is built from approved, priced people rows, grouped by event date then event. While open it re-syncs from People (`SYNC`); travel, discount and a signed **adjustment** (amount agreed by conversation, with a reason) can change (`UPDATE`). Payments record mode and who received them. "Mark as final" sets `finalizedAt` and locks it; `REOPEN` unlocks. Quotations are no longer used (kept in the DB). There is no "done" step: confirming a booking creates its bill automatically, and adding, approving or removing people on a confirmed booking keeps an open bill current (`lib/invoices.ts` `ensureBill`) |
| BR-004a: What the client sees | Bills (print/PDF and WhatsApp, `lib/bill.ts`) show only the main artist's name, items by date and event, Total, "Paid so far" and the UPI/bank details from Profile → Payments. They never show a due or balance amount; "Remaining" appears only in the artist's own view. Reminder messages follow the same rule |
| BR-005: Same-day work | Never blocked. Before a helper accepts, every other commitment on that day (own bookings including unconfirmed ones, other helper jobs, blocked days, with the place) is highlighted above Accept/Decline. A cancelled invitation shows who cancelled it (`HelperInvitation.cancelledBy`: MAIN, HELPER, BOOKING). Accepted helpers can add and edit event names and dates; the main artist is notified |
| BR-003: Artist owns their clients | `Client.artistId` enforced on every query |
| BR-004: Helpers must be registered artists | Invitation looks up `ArtistProfile.username`; 404 if not found |
| BR-007: Helpers only see assigned events | Service records API checks `HelperInvitation.status = ACCEPTED` |
| BR-009: Main artist owns billing | Only `booking.artistId` can create/finalize invoices for that booking |
| BR-010: Helper submissions need approval | Helper records created with `approvalStatus: PENDING`; main artist must approve |
| BR-011: Only approved records in final bill | Invoice auto-build filters `approvalStatus: "APPROVED"` |
| BR-012: Multiple non-overlapping events allowed | Conflict detection uses time overlap, not date-only blocking |
| BR-015: Pending enquiries don't block dates | Conflict check only looks at `booking.status = CONFIRMED` events |
| BR-016: Quotation ≠ confirmed booking | Separate status steps; artist must explicitly confirm |
| BR-019: WhatsApp share ≠ delivery confirmation | UI opens wa.me link; invoice stays in DRAFT/FINALIZED state |
| BR-020: No cross-tenant data access | All queries scoped to `session.artistId` |
| BR-021: Financial changes must be auditable | NOT YET IMPLEMENTED — audit log table missing |
| BR-022: Cancelled bookings keep history | Booking is status-updated, not deleted |

---

## 19. Deployment Notes

- Runs on Vercel (standard Next.js deployment)
- Database: Neon PostgreSQL serverless (connection pooling via `?pgbouncer=true` recommended for production)
- After any schema change: run `npx prisma generate` then `npx prisma db push` (or migration in production)
- Never use `--force-reset` on production — it drops all data
- `NEXT_PUBLIC_APP_URL` must be `https://shringarbook.com` on Production (reset emails, canonical links, the vercel.app redirect)
- Redirects (`next.config.ts`): `www.shringarbook.com` → `shringarbook.com` always; the production `*.vercel.app` address → domain only once `NEXT_PUBLIC_APP_URL` is the domain. `/api/*` is never redirected (cron).

### Launch checklist (shringarbook.com)
1. Vercel → Project → Settings → Domains: add `shringarbook.com` and `www.shringarbook.com`; at the registrar set the DNS records Vercel shows (A `76.76.21.21` for the apex, CNAME `cname.vercel-dns.com` for www, or switch nameservers to Vercel). Wait for "Valid Configuration" and the certificate.
2. Vercel → Environment Variables (Production): `NEXT_PUBLIC_APP_URL=https://shringarbook.com`, `DATABASE_URL`, `JWT_SECRET`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`, `CRON_SECRET`, `OWNER_EMAILS`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_LEGAL_NAME`. Redeploy after changing them (`NEXT_PUBLIC_*` are baked in at build).
3. Brevo → Senders, Domains: add `shringarbook.com`, put its SPF/DKIM/DMARC records in DNS, verify, then send a test password reset.
4. Email for people: create `support@shringarbook.com` (Zoho Mail free plan, Google Workspace, or the registrar's forwarding) so the support address on the site works.
5. Google Search Console: add a Domain property for `shringarbook.com` (DNS TXT), submit `https://shringarbook.com/sitemap.xml`, inspect `/`, `/artists`, `/help`. Bing Webmaster Tools: import from Search Console.
6. Check: `https://shringarbook.com/robots.txt` allows crawling, `/sitemap.xml` lists artists, `/llms.txt` shows the domain, the Rich Results Test passes for `/` and one artist page, a shared link previews on WhatsApp.
7. Google Business Profile (optional): only if there is a real business address or service area to list.
- Daily job (`vercel.json` → `crons`): `/api/cron/subscriptions` runs at 03:30 UTC (9:00 AM IST). It sends the 5-day "plan ending" warning and the "plan ended" notice (in-app + email) and marks ended plans EXPIRED, even for artists who don't open the app. It refuses any call without `Authorization: Bearer <CRON_SECRET>`, so `CRON_SECRET` must be set in Vercel. Each notice is sent once per plan period (conditional updates), and the same check also runs when an artist opens the app.

---

## 20. Quick Reference for Continuing Development

### Add a new API route
1. Create `src/app/api/[name]/route.ts`
2. Import `getSession` from `@/lib/auth` and `prisma` from `@/lib/prisma`
3. Always check `if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })`
4. Always scope queries with `artistId: session.artistId`

### Quick reference for adding a new tab component

```tsx
// 1. Add the tab key to NavSection type
type NavSection = "overview" | ... | "newtab";

// 2. Add the function with REQUIRED slot prop
function NewTab({ data, slot, showToast, reload }: {
  data: SomeType[]; slot: string | null;
  showToast: (m: string) => void; reload: () => void;
}) {
  async function doSomething() {
    // Always use sf(slot, ...) — never bare fetch()
    const res = await sf(slot, "/api/something", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ... }),
    });
    // Always use safeJson — never res.json()
    const d = await safeJson<{ result: SomeType }>(res);
    if (!res.ok) { showToast(String(d?.error ?? "Failed")); return; }
    if (d) { /* use d.result */ }
    reload();
  }
  return <div>...</div>;
}

// 3. Add to nav arrays in header (desktop + mobile)
// 4. Add to main render: {nav === "newtab" && <NewTab data={data} slot={slot} showToast={showToast} reload={() => loadAll(true)} />}
// 5. Pass slot={slot} in the JSX invocation
```

---

*Last updated: December 2026 — reflects codebase state after multi-tab isolation and runtime error fix sprint.*

### Add a new DB model
1. Edit `prisma/schema.prisma`
2. Run `npx prisma generate` (updates types)
3. Run `npx prisma db push` (applies to DB without migration file)
4. In development: `db push` is fine. In production: use `prisma migrate deploy`

### Fix encoding issues in dashboard
If you edit `dashboard/page.tsx` and see `?` instead of `₹`:
- Use `\u20B9` in template strings: `` `\u20B9${amount}` ``
- Use `&#8377;` in JSX text: `<span>&#8377;{amount}</span>`
- Use `&middot;` for the middle dot separator
- Never use `Add-Content` in PowerShell for this file; use `[System.IO.File]::WriteAllText(path, text, UTF8)`

---

## 20. Session-Level Fixes Log

This section tracks recurring gotchas so future agents don't repeat them.

| Issue | Root cause | Fix |
|---|---|---|
| `₹` shows as `?` | PowerShell `Add-Content` uses Windows-1252 encoding | Use `[System.IO.File]::WriteAllText(path, text, UTF8NoBOM)` or `fs_write` tool |
| `·` shows as `◆` or `?` | Same encoding corruption | Replace U+FFFD chars via char-by-char loop; use `{" · "}` JSX string |
| HTML entities literal in browser | `&middot;` etc. are invalid in JSX text nodes | Use actual Unicode chars or `{" · "}` / `{"–"}` JSX string expressions |
| `\u0000` escape not expanded | PowerShell doesn't expand Unicode escapes in strings | Use `[char]0xNNNN` syntax or write actual chars |
| `slot is not defined` in tab | Tab function signature missing `slot` prop | Every tab must declare `slot: string \| null` in its props type |
| `Failed to execute json on Response` | `res.json()` called on empty/non-JSON body | Always use `safeJson(res)` helper and null-check result |
| `export const dynamic` build error | Incompatible with `cacheComponents: true` in next.config.ts | Use `export const instant = false` on server pages with DB calls |
| `useSearchParams` build error | Requires `<Suspense>` boundary | Rename main component, export a wrapper with `<Suspense>` |
| Stray `)}` after block insertion | Line surgery inserted block at wrong offset | Always verify line numbers before and after multi-line surgery |
| Missing `</div>` from surgery | Inserted block inside a wrapper `<div>` instead of after it | Count and verify div balance after any insertion |
| Duplicate `export default` | Append + rename both ran, leaving two exports | Search for all `export default` occurrences before adding a new one |
