# DEVELOPER_NOTES.md

Central technical reference for RoomRental, a multi-tenant hotel booking SaaS.
Last updated: **1 January 2027**. Repository: `devwebsiteinfo/roomrental`, branch `main`.

## 0. Evidence and Limits

| Tag | Meaning |
|-----|---------|
| **[CODE]** | Read in the repository files |
| **[DB]** | Confirmed in the live Supabase project |
| **[DOC]** | Stated in documentation only |
| **[INFERRED]** | Deduced, not proven |
| **[UNKNOWN]** | Needs verification |

- Nothing was executed against the live database in Phase 1.
- Commit SHA: `d0b2dcf` (initial Hello World), new commit for v1.00 pending.

## 1. Purpose

RoomRental is a multi-tenant SaaS platform where independent hotel/residency owners subscribe to manage their properties, rooms, bookings, and public hotel websites. A platform Superadmin controls tenant status, subscription plans, and feature entitlements.

## 2. Repository Structure [CODE]

```
roomrental/
├── .claude/
├── .git/
├── supabase/
│   ├── migrations/           # SQL migrations (Phase 2+)
│   └── rollback/             # Rollback SQL files
├── src/
│   ├── _includes/
│   │   ├── layout/           # base.liquid, admin.liquid, superadmin.liquid
│   │   ├── components/       # navbar, sidebar, card, table, modal, toast, form
│   │   └── partials/
│   ├── admin/                # Tenant admin pages (10 pages in .phase7-broken/ for v1.07+)
│   │   ├── index.liquid          # Dashboard (v1.06.1)
│   │   ├── properties.liquid     # Deferred
│   │   ├── rooms.liquid          # Deferred
│   │   ├── bookings.liquid       # Deferred
│   │   ├── amenities.liquid      # Deferred
│   │   ├── pricing.liquid        # Deferred
│   │   ├── content.liquid        # Deferred
│   │   ├── branding.liquid       # Deferred
│   │   ├── staff.liquid          # Deferred
│   │   ├── settings.liquid       # Deferred
│   │   ├── reports.liquid        # Deferred
│   │   └── users.liquid          # Deferred
│   ├── clerk/                # Clerk read-only pages
│   │   ├── index.liquid          # Dashboard (v1.06.1)
│   │   ├── rooms.liquid
│   │   ├── bookings.liquid
│   │   └── availability.liquid
│   ├── superadmin/           # Superadmin pages (platform dashboard, tenants, plans, features)
│   ├── public/               # Public hotel website pages
│   ├── assets/
│   │   ├── css/              # main.css, admin.css, public.css
│   │   ├── js/               # api-client.js, auth.js, booking.js, availability.js, utils.js
│   │   └── images/
│   └── data/                 # Global data files
├── functions/
│   ├── api/
│   │   ├── _middleware.js    # Auth, CORS, session validation
│   │   ├── session.js        # Login/logout/session
│   │   ├── auth/
│   │   ├── public/           # Public hotel website APIs
│   │   │   ├── properties.js
│   │   │   ├── rooms.js
│   │   │   ├── availability.js
│   │   │   ├── bookings.js
│   │   │   └── pricing.js    # Enhanced with additional charges (v1.06)
│   │   ├── tenant/           # Tenant admin APIs
│   │   │   ├── properties.js
│   │   │   ├── rooms.js
│   │   │   ├── bookings.js
│   │   │   ├── amenities.js
│   │   │   ├── settings.js
│   │   │   ├── dashboard.js  # v1.06
│   │   │   ├── pricing.js    # v1.06.1 — pricing_rules & additional_charges CRUD
│   │   │   └── reports.js    # v1.06.1 — occupancy, revenue, bookings reports
│   │   ├── clerk/            # Clerk read-only APIs
│   │   │   ├── rooms.js
│   │   │   ├── bookings.js   # Enhanced with /rooms, /availability (v1.06)
│   │   │   ├── availability.js
│   │   │   └── dashboard.js  # v1.06.1 — clerk read-only dashboard stats
│   │   ├── superadmin/       # Superadmin APIs
│   │   │   ├── tenants.js
│   │   │   ├── plans.js
│   │   │   ├── features.js
│   │   │   └── platform.js
│   │   └── data/             # Generic data gateway ([[path]].js)
│   └── lib/
│       ├── session.js        # Session handling (AES-GCM cookie)
│       ├── supabase.js       # Supabase client helpers
│       ├── validation.js     # Input validation
│       ├── rbac.js           # Role/permission checks
│       └── pricing.js        # Pricing calculations
├── public/                   # Eleventy output (Cloudflare Pages build dir)
├── docs/                     # Documentation (6 mandatory files)
├── .eleventy.js              # Eleventy config
├── package.json
├── .gitignore
├── .env.example
├── wrangler.toml
└── README.md
```

## 3. Key Architectural Decisions

### 3.1 Eleventy + Liquid over Single HTML

**Decision:** Use Eleventy with Liquid templates instead of a single HTML file like the invoice project.

**Reason:** 
- Multi-page public hotel websites need template inheritance, partials, and data-driven content
- Admin dashboards benefit from reusable components and layouts
- Build-time rendering produces fast, SEO-friendly static pages
- Clear separation of public, admin, and superadmin templates

### 3.2 Subdomain-Based Tenant Identification

**Decision:** Primary tenant detection via subdomain (`{slug}.roomrental.com`).

**Reason:**
- Professional appearance for hotel websites
- Clean SEO separation per tenant
- Natural isolation boundary
- Cloudflare Custom Hostnames support for future custom domains

**Implementation:** `_middleware.js` extracts hostname, looks up tenant by `slug`, attaches to request context.

### 3.3 Session Handling (Adapted from Invoice Project)

**Decision:** AES-GCM encrypted HttpOnly cookie (`roomrental_session`), 30-day expiry, auto-refresh.

**Pattern from invoice project:** `functions/lib/session.js` — encryption, decryption, refresh token handling, cookie management.

**Adaptations for RoomRental:**
- Cookie name: `roomrental_session` (not `app_session`)
- Path: `/api` (same)
- Includes tenant context in session after login
- Session validation returns `{ access, uid, tenant_id, role, tenant_slug }`

### 3.4 Generic Data Gateway (Adapted from Invoice Project)

**Decision:** `/api/data/[[path]].js` allow-lists tables and RPCs, uses anon key + user token.

**Pattern from invoice project:** `functions/api/data/[[path]].js` — TABLES allow-list, RPC allow-list, RLS enforced.

**Adaptations for RoomRental:**
- Separate allow-lists per role scope (public, tenant, clerk, superadmin)
- Tenant-scoped tables always require `tenant_id` filter
- RPC allow-list includes future booking/availability functions

### 3.5 Database-Driven Plans & Features

**Decision:** Subscription plans and feature entitlements stored in database, not hardcoded.

**Tables:** `subscription_plans`, `features`, `plan_features`, `tenant_feature_overrides`.

**Reason:** Superadmin can create/modify plans and features without code changes. Supports future plan tiers.

### 3.6 Image Storage: External URLs Only (Deferred for v1.00)

**Decision:** Image storage is DEFERRED for v1.00. Images are stored as plain external URL text fields (e.g., `https://placehold.co/600x400?text=Hello+World`). No Supabase Storage buckets, no upload endpoints, no `storage.objects` RLS policies, no upload UI in v1.00.

**Reason:** 
- Simplifies v1.00 scope significantly
- Allows future migration to Cloudflare R2 / Cloudinary / DigitalOcean Spaces / Supabase Storage as drop-in replacement
- Store full absolute URLs (not bucket-relative paths) to enable seamless provider switch
- All image fields are `text` or `text[]` columns in the database

**Future Migration Path:** When image storage is needed, add a new `storage_provider` column to track provider per tenant/property, and implement upload endpoints that write to the configured provider. The existing URL columns remain unchanged.

### 3.7 Half-Open Date Ranges for Availability

**Decision:** `[check_in_date, check_out_date)` — room available for next guest on checkout date.

**Reason:** Industry standard, prevents gaps, matches hotel operations.

### 3.8 Concurrency-Safe Booking via PostgreSQL Functions

**Decision:** Booking creation in `SECURITY DEFINER` function with `SELECT ... FOR UPDATE SKIP LOCKED`.

**Reason:** Prevents double-booking at database level, not just application level. Survives race conditions.

## 4. Configuration & Deployment [CODE]

### 4.1 Environment Variables

| Variable | Location | Purpose |
|----------|----------|---------|
| `SUPABASE_URL` | Cloudflare vars | Supabase project URL |
| `SUPABASE_ANON_KEY` | Cloudflare vars | Supabase anonymous key |
| `SESSION_SECRET` | Cloudflare vars | 32+ char random for AES-GCM |
| `SUPABASE_SERVICE_ROLE_KEY` | Cloudflare secrets | Service-role key (server-only) |
| `APP_BASE_URL` | Cloudflare vars | Base URL for redirects/emails |

### 4.2 Cloudflare Pages Settings

- Build command: `npm run build`
- Output directory: `public`
- Root directory: repository root
- Functions directory: `functions` (at root)
- Node.js compatibility: Enabled

### 4.3 Local Development

```bash
# Install dependencies
npm install

# Start dev server (Eleventy)
npm run dev
# Serves at http://localhost:8080

# Production build
npm run build
# Outputs to public/

# Preview production build
npx serve public
```

## 5. Current Implementation Status (v1.07)

### 5.1 Completed

- [x] Project structure and configuration
- [x] Eleventy + Liquid + Bootstrap 5.2.3 setup
- [x] Base layouts (public, admin, superadmin)
- [x] Reusable UI components (navbar, sidebar, card, table, modal, toast, form)
- [x] Asset structure (CSS, JS placeholders)
- [x] Cloudflare Functions structure (_middleware.js, session.js, API routes)
- [x] Session handling (AES-GCM cookie pattern from invoice project)
- [x] Generic data gateway pattern (allow-listed tables/RPCs)
- [x] All 6 mandatory documentation files
- [x] Git repository with remote, commits pushed (v1.00, v1.01, v1.06, v1.06.1, v1.07)
- [x] Database schema (Phase 2) — 17 tables with RLS, 5 helper functions, 2 default plans
- [x] Tenant dashboard API (`functions/api/tenant/dashboard.js`) — v1.06
- [x] Clerk bookings API enhanced (`/rooms`, `/availability`) — v1.06
- [x] Public pricing API enhanced (additional charges) — v1.06
- [x] Eleventy dryrun fix (removed hanging liquid files) — v1.06
- [x] Tenant admin dashboard UI (`src/admin/index.liquid`) — v1.06.1
- [x] Clerk read-only dashboard UI (`src/clerk/index.liquid`) — v1.06.1
- [x] Tenant pricing API (`functions/api/tenant/pricing.js`) — v1.06.1
- [x] Tenant reports API (`functions/api/tenant/reports.js`) — v1.06.1
- [x] Clerk dashboard API (`functions/api/clerk/dashboard.js`) — v1.06.1
- [x] Error handling fix (restored `dbError` in 3 API files) — v1.06.1
- [x] **Authentication endpoints** (`functions/api/auth/{login,logout,session}.js`) — v1.02
- [x] **Superadmin platform dashboard + APIs** (4 pages, 4 APIs) — v1.02
- [x] **Public hotel website templates** (13 pages) — v1.05-1.06
- [x] **Booking/availability engine** (`functions/api/public/{bookings,availability,pricing}.js`) — v1.05-1.06
- [x] **Pricing engine** (backend logic in public/tenant pricing APIs) — v1.06.1
- [x] **Phase 4 APIs** (property/room/room-type/amenity) — v1.02-1.06
- [x] **Sanitizer** (`functions/lib/sanitize.js`) — v1.07 raw test passed
- [x] **Sanitizer raw test** — 13/13 XSS vectors blocked (v1.07)

### 5.2 Placeholders (Need Implementation in Later Phases)

- [ ] Image upload to Supabase Storage
- [ ] Automated tests

## 6. Technical Debt & Known Issues

| Issue | Impact | Planned Resolution |
|-------|--------|-------------------|
| No automated tests | Regression risk | Phase 8: Implement test suite |
| 10 Admin UI pages missing | No UI for property/room/booking management | Post-launch: rewrite from `.phase7-broken/` |
| No error boundaries in JS | Uncaught errors crash UI | Add try/catch + toast notifications |
| No CSP headers configured | Security hardening | Phase 2+: Add CSP via _headers |
| No rate limiting on `/api/public/holds` & `/api/public/bookings` | Brute force risk | Post-launch: Cloudflare KV rate limiter (requires KV namespace creation in dashboard) |
| Report grouping (week/month) uses simple aggregation | Not database-level | Future: Use Postgres date_trunc for grouping |
| Additional charges in pricing are simplified (hardcoded amounts) | Not configurable per property | Future: Load from additional_charges table |
| Tax calculation not implemented (returns 0) | Incomplete pricing | Future: Implement tax rules engine |
| .phase6-wip/, .phase7-broken/, compute_hashes.ps1 remain untracked | Clutter | Clean up in future |

## 6.1 Post-Launch Backlog

| Item | Description | Priority |
|------|-------------|----------|
| 10 Admin UI Pages | `src/admin/` pages in `.phase7-broken/`: properties, room-types, rooms, amenities, pricing, content, branding, staff, settings, reports (APIs exist, UI missing) | High |
| Rate Limiting | Per-IP rate limiter on `/api/public/holds` and `/api/public/bookings` using Cloudflare KV (requires KV namespace creation in dashboard) | High |
| Phase 6 DB Tests | Tenant isolation, suspended tenant, RLS spot-check, E2E booking flow — run against deployed Cloudflare URL with production secrets | High |
| Email Notifications | Booking confirmation, hold expiry, check-in/out reminders via Resend/SendGrid | Medium |
| Payment Gateway | Integration with Razorpay/Stripe for online payments | Medium |
| Custom Domains | Cloudflare Custom Hostnames setup for tenant custom domains | Medium |
| SEO Optimization | Meta tags, sitemap.xml, robots.txt, structured data | Low |
| Performance | Image optimization (when storage added), CDN caching, bundle analysis | Low |

## 7. References

- [Supabase RLS Guide](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase Auth](https://supabase.com/docs/guides/auth)
- [Supabase Storage](https://supabase.com/docs/guides/storage)
- [Cloudflare Pages Functions](https://developers.cloudflare.com/pages/functions/)
- [Cloudflare Custom Hostnames](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/)
- [Eleventy Documentation](https://www.11ty.dev/docs/)
- [Bootstrap 5.2.3](https://getbootstrap.com/docs/5.2/)
- [Invoice Project Reference](file:///C:/Users/achab/Downloads/terminal-demo-project/claude-invoice) — Read-only reference