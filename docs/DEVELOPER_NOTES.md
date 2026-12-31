# DEVELOPER_NOTES.md

Central technical reference for RoomRental, a multi-tenant hotel booking SaaS.
Last updated: **31 December 2026**. Repository: `devwebsiteinfo/roomrental`, branch `main`.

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
│   ├── admin/                # Tenant admin pages (dashboard, properties, rooms, bookings, etc.)
│   ├── clerk/                # Clerk read-only pages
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
│   │   ├── tenant/           # Tenant admin APIs
│   │   ├── clerk/            # Clerk read-only APIs
│   │   ├── superadmin/       # Superadmin APIs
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

## 5. Current Implementation Status (v1.00)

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
- [x] Git repository with remote, initial commit pushed

### 5.2 Placeholders (Need Implementation in Later Phases)

- [ ] Authentication endpoints (login, logout, session validation)
- [ ] Database schema and migrations
- [ ] RLS policies
- [ ] Public hotel website templates (content-driven)
- [ ] Tenant admin dashboard functionality
- [ ] Clerk read-only dashboard
- [ ] Superadmin platform dashboard
- [ ] Booking/availability engine
- [ ] Pricing engine
- [ ] Image upload to Supabase Storage
- [ ] Automated tests

## 6. Technical Debt & Known Issues

| Issue | Impact | Planned Resolution |
|-------|--------|-------------------|
| No automated tests | Regression risk | Phase 8: Implement test suite |
| Single-page placeholders for dashboards | Not functional | Phase 3, 6, 7: Build real dashboards |
| No error boundaries in JS | Uncaught errors crash UI | Add try/catch + toast notifications |
| No CSP headers configured | Security hardening | Phase 2+: Add CSP via _headers |
| No rate limiting on auth endpoints | Brute force risk | Phase 2: Add Cloudflare rate limiting |

## 7. References

- [Supabase RLS Guide](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase Auth](https://supabase.com/docs/guides/auth)
- [Supabase Storage](https://supabase.com/docs/guides/storage)
- [Cloudflare Pages Functions](https://developers.cloudflare.com/pages/functions/)
- [Cloudflare Custom Hostnames](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/)
- [Eleventy Documentation](https://www.11ty.dev/docs/)
- [Bootstrap 5.2.3](https://getbootstrap.com/docs/5.2/)
- [Invoice Project Reference](file:///C:/Users/achab/Downloads/terminal-demo-project/claude-invoice) — Read-only reference