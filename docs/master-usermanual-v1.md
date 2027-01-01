# RoomRental Master User Manual v1.0

## Overview

This manual is for **technical maintainers** of the RoomRental platform. It covers architecture, local development, deployment, database schema, RBAC/RLS, API endpoints, and troubleshooting.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Directory Structure](#directory-structure)
3. [Local Development](#local-development)
4. [Cloudflare Pages Deployment](#cloudflare-pages-deployment)
5. [Environment Variables](#environment-variables)
6. [Supabase Project & Migrations](#supabase-project--migrations)
11. [Database Schema Overview](#database-schema-overview)
12. [RBAC & RLS Overview](#rbac--rls-overview)
13. [API Endpoint Reference](#api-endpoint-reference)
14. [Troubleshooting](#troubleshooting)

---

## Architecture Overview

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Browser (ES Modules)                     │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                  Cloudflare Pages (Static + Functions)          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐  │
│  │ Static Files │  │ API Routes   │  │ Middleware (_middleware)│
│  │ (public/)    │  │ (functions/) │  │ (auth, tenant, CORS)   │
│  └──────────────┘  └──────────────┘  └──────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
                              │
                    ┌─────────┴─────────┐
                    ▼                   ▼
            ┌───────────────┐    ┌───────────────┐
            │  Supabase     │    │  Supabase     │
            │  PostgreSQL   │    │  Auth         │
            │  (RLS + RPC)  │    │  (Email/Pass) │
            └───────────────┘    └───────────────┘
```

### Technology Stack

| Layer | Technology |
|-------|------------|
| **Static Site Generator** | Eleventy (11ty) with Liquid templates |
| **Hosting** | Cloudflare Pages |
| **Serverless Functions** | Cloudflare Pages Functions (V8 isolates) |
| **Database** | Supabase (PostgreSQL 17) |
| **Authentication** | Supabase Auth (Email/Password) |
| **Session** | AES-GCM encrypted HttpOnly cookie |
| **CSS Framework** | Bootstrap 5.2.3 + Bootstrap Icons |
| **Client JS** | ES Modules (no bundler) |

---

## Directory Structure

```
roomrental/
├── .github/                    # GitHub Actions workflows
├── .wrangler/                  # Wrangler local dev cache
├── docs/                       # Documentation
│   ├── superadmin-usermanual-v1.md
│   ├── admin-usermanual-v1.md
│   ├── clerk-usermanual-v1.md
│   └── master-usermanual-v1.md  (this file)
├── functions/                  # Cloudflare Pages Functions
│   ├── _middleware.js          # Auth, tenant detection, CORS
│   ├── _scheduled.js           # Cron jobs (hold cleanup)
│   ├── api/
│   │   ├── auth/               # Login, logout, session
│   │   ├── clerk/              # Clerk read-only endpoints
│   │   ├── public/             # Public hotel website APIs
│   │   ├── superadmin/         # Platform admin APIs
│   │   ├── tenant/             # Tenant admin APIs
│   │   └── data/               # Generic data gateway
│   └── lib/                    # Shared libraries
│       ├── session.js          # AES-GCM session cookie
│       ├── supabase.js         # Supabase client helpers
│       ├── rbac.js             # Role-based access control
│       ├── validation.js       # Input validation
│       ├── entitlements.js     # Feature/plan entitlements
│       ├── sanitize.js         # HTML sanitizer
│       └── pricing.js          # Pricing calculations
├── public/                     # Eleventy output (deployed to CF Pages)
├── src/                        # Eleventy source
│   ├── _includes/
│   │   ├── components/         # Reusable Liquid components
│   │   └── layouts/            # Base layouts (public, admin, superadmin)
│   ├── admin/                  # Tenant admin pages
│   ├── clerk/                  # Clerk pages
│   ├── superadmin/             # Superadmin pages
│   ├── public/                 # Public hotel website pages
│   ├── assets/
│   │   ├── css/                # CSS (main, admin, public)
│   │   └── js/                 # Client-side ES modules
│   │       ├── api-client.js   # Unified API client
│   │       ├── auth.js         # Auth state management
│   │       ├── utils.js        # Formatters, helpers
│   │       ├── availability.js # Availability search
│   │       ├── booking.js      # Booking flow
│   │       └── pricing.js      # Pricing display
│   └── data/                   # Global data files
├── supabase/
│   ├── migrations/             # SQL migrations
│   └── seed/                   # Seed data
├── .eleventy.js                # Eleventy config
├── package.json
├── package-lock.json
├── wrangler.toml               # Wrangler config (minimal)
├── .gitignore
├── .env.example                # Env var template
└── README.md
```

---

## Local Development

### Prerequisites

- Node.js 18+
- npm 9+
- Wrangler CLI (`npm install -g wrangler`)
- Supabase CLI (`npm install -g supabase`)

### Setup

```bash
# Clone repository
git clone https://github.com/devwebsiteinfo/roomrental.git
cd roomrental

# Install dependencies
npm install

# Copy environment template
cp .env.example .env
# Edit .env with your local Supabase credentials

# Start Eleventy dev server
npm run dev

# In another terminal, start Wrangler Pages dev
npx wrangler pages dev public --binding SUPABASE_URL=... --binding SUPABASE_ANON_KEY=... --binding SUPABASE_SERVICE_ROLE_KEY=... --binding SESSION_SECRET=...
```

### Environment Variables (Local)

```bash
# .env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SESSION_SECRET=your-32-char-secret-key-here
```

### Available Scripts

```bash
npm run dev          # Eleventy dev server (port 8080)
npm run build        # Clean + Eleventy build
npm run clean        # Remove public/ directory
npm run rebuild      # Clean + build
```

---

## Cloudflare Pages Deployment

### Automatic Deployment

1. Connect GitHub repository to Cloudflare Pages
2. Configure build settings:
   - **Build command**: `npm run build`
   - **Output directory**: `public`
   - **Root directory**: `/`
3. Add environment variables in Cloudflare Pages dashboard:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (secret)
   - `SESSION_SECRET` (secret)
4. Deploy!

### Build Configuration

No `wrangler.toml` needed for Pages - Cloudflare auto-detects:
- Functions directory: `functions/`
- Static assets: `public/`
- Build command: `npm run build`

### Custom Domains

1. Add custom domain in Cloudflare Pages dashboard
2. Configure DNS (CNAME to `*.pages.dev`)
4. Enable wildcard subdomain for tenant subdomains (`*.yourdomain.com`)

### Pages Functions

- **Runtime**: V8 isolates (not Node.js)
- **Timeout**: 30s (CPU), 15s (wall clock)
- **Memory**: 128 MB
- **Bindings**: `env.SUPABASE_URL`, `env.SUPABASE_ANON_KEY`, `env.SUPABASE_SERVICE_ROLE_KEY`, `env.SESSION_SECRET`

---

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `SUPABASE_URL` | Yes | Supabase project URL (e.g., `https://xyz.supabase.co`) |
| `SUPABASE_ANON_KEY` | Yes | Supabase anon public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes (secret) | Supabase service role key (bypasses RLS) |
| `SESSION_SECRET` | Yes (secret) | 32+ char secret for AES-GCM session encryption |

> **Security**: Never commit secrets to git. Use Cloudflare Pages secret environment variables.

---

## Supabase Project & Migrations

### Project Setup

1. Create Supabase project at `supabase.com`
2. Note project URL and keys
3. Run migrations:
   ```bash
   supabase db push
   ```
4. Or apply migrations manually:
   ```bash
   supabase migration up
   ```

### Migration Files

| File | Description |
|------|-------------|
| `20261231150228_initial_schema.sql` | Core schema (17 tables, RLS, functions) |
| `20261231154930_phase5_availability_booking_engine.sql` | Phase 5 additions |

### Key Tables

| Table | Purpose |
|-------|---------|
| `tenants` | SaaS customers (hotel owners) |
| `subscription_plans` | Plan definitions (Basic, Premium) |
| `properties` | Hotels/residencies under a tenant |
| `room_types` | Room templates (Deluxe, Suite, etc.) |
| `rooms` | Actual room inventory |
| `bookings` | Guest reservations |
| `booking_rooms` | Room allocations per booking |
| `room_holds` | Temporary holds during booking |
| `pricing_rules` | Dynamic pricing (seasonal, weekend, etc.) |
| `additional_charges` | Extra charges (extra bed, breakfast, etc.) |
| `amenities` / `amenity_categories` | Amenities catalog |
| `content_blocks` | CMS content (about, policies, etc.) |
| `branding` | Tenant/property branding |
| `tenant_members` | User-tenant-role mapping |
| `audit_logs` | Security audit trail |
| `usage_daily` | Quota tracking |

### Rollback

Each migration has a corresponding rollback file in `supabase/rollback/`.

---

## Database Schema Overview

### Core Relationships

```
tenants (1) ─────< properties (1) ─────< room_types
    │                                    │
    │                                    └──< rooms
    │                                    │
    ├────< tenant_members >──── auth.users
    │
    ├────< bookings >────< booking_rooms >── rooms
    │           │
    │           └──< room_holds
    │
    ├────< room_holds
    ├────< pricing_rules
    ├────< additional_charges
    ├────< amenities (via property_amenities)
    ├────< room_type_amenities
    ├────< content_blocks
    ├────< branding
    ├────< audit_logs
    └────< usage_daily
```

### Key Design Decisions

1. **Single Schema, Multi-Tenant** - All tenant data in same tables, isolated by `tenant_id`
2. **RLS Everywhere** - Row Level Security on every table
3. **Composite Foreign Keys** - Prevent cross-tenant references (e.g., `booking_rooms` references `rooms` + `bookings` with same `tenant_id`)
4. **JSONB for Flexibility** - `content_blocks.content`, `branding.contact_info`, `booking.additional_charges`
5. **Generated Columns** - `bookings.nights` computed from dates
6. **Audit Trail** - Every write logs to `audit_logs`

---

## RBAC & RLS Overview

### Roles

| Role | Scope | Capabilities |
|------|-------|--------------|
| **Superadmin** | Platform | All tenants, plans, features, platform settings, audit logs |
| **Owner** | Own Tenant | All properties, rooms, bookings, staff, settings |
| **Admin** | Own Tenant | Same as owner, cannot manage owners |
| **Clerk** | Own Tenant | Read-only: bookings, rooms, availability |

### RLS Helper Functions

```sql
is_super_admin(user_id)           -- Check superadmin role
is_member(tenant_id, user_id)     -- Active tenant member
is_owner(tenant_id, user_id)      -- Owner role
has_tenant_role(tenant_id, uid, role) -- Role check
is_tenant_active(tenant_id)       -- Tenant status = 'active'
```

### RLS Policy Pattern

```sql
-- SELECT: USING (is_member OR is_super_admin)
-- INSERT: WITH CHECK (is_owner AND role != 'owner')
-- UPDATE: USING (is_owner) WITH CHECK (is_owner)
-- DELETE: USING (is_owner)
```

### Client-Side RBAC

`src/assets/js/auth.js` manages auth state:
- `initAuth()` - Initialize from `/api/session`
- `hasRole(...roles)` - Check current user role
- `requireAuth()` - Redirect to login if not authenticated
- `requireRole(...roles)` - Redirect if insufficient role

---

## API Endpoint Reference

### Auth (`/api/auth/`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | Email/password login |
| GET | `/api/auth/session` | Get current session |
| DELETE | `/api/auth/logout` | Logout, clear cookie |

### Session (`/api/session`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/session` | Login (alias for `/api/auth/login`) |
| GET | `/api/session` | Get session |
| DELETE | `/api/session` | Logout |

### Public APIs (`/api/public/`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/public/properties` | List tenant properties |
| GET | `/api/public/properties/:slug` | Property details + room types |
| GET | `/api/public/properties/:id/room-types` | Room types for property |
| POST | `/api/public/availability` | Search availability |
| POST | `/api/public/pricing` | Calculate pricing |
| POST | `/api/public/bookings/holds` | Create room hold |
| POST | `/api/public/bookings` | Create booking |
| GET | `/api/public/bookings/:ref` | Get booking by reference |
| GET | `/api/public/site` | Site profile (tenant + branding) |
| GET | `/api/public/site/properties` | List properties for site |

### Tenant Admin (`/api/tenant/`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET/POST | `/api/tenant/properties` | List/create properties |
| GET/PATCH/DELETE | `/api/tenant/properties/:id` | Property CRUD |
| GET/POST | `/api/tenant/properties/:id/room-types` | Room types |
| GET/PATCH/DELETE | `/api/tenant/room-types/:id` | Room type CRUD |
| GET/POST | `/api/tenant/properties/:id/rooms` | Room inventory |
| GET/PATCH/DELETE | `/api/tenant/rooms/:id` | Room CRUD |
| GET/PATCH | `/api/tenant/bookings` | List/update bookings |
| GET/PATCH/POST/DELETE | `/api/tenant/bookings/:id/*` | Booking actions |
| GET/POST | `/api/tenant/amenities` | Amenity categories/amenities |
| GET/POST | `/api/tenant/properties/:id/amenities` | Property amenities |
| POST/DELETE | `/api/tenant/room-types/:id/amenities` | Room type amenities |
| GET/POST | `/api/tenant/content` | Content blocks |
| GET/PATCH/DELETE | `/api/tenant/content/:key` | Content block CRUD |
| GET/PUT | `/api/tenant/branding` | Tenant branding |
| GET/PUT | `/api/tenant/properties/:id/branding` | Property branding |
| GET/POST | `/api/tenant/pricing-rules` | Pricing rules CRUD |
| GET/POST | `/api/tenant/additional-charges` | Additional charges CRUD |
| GET | `/api/tenant/reports/occupancy` | Occupancy report |
| GET | `/api/tenant/reports/revenue` | Revenue report |
| GET | `/api/tenant/reports/bookings` | Bookings report |
| GET/POST | `/api/tenant/staff` | Staff management |
| GET/PATCH/DELETE | `/api/tenant/staff/:id` | Staff CRUD |

### Superadmin (`/api/superadmin/`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET/POST | `/api/superadmin/tenants` | Tenant management |
| GET/PATCH/DELETE | `/api/superadmin/tenants/:id` | Tenant CRUD |
| GET/POST | `/api/superadmin/plans` | Plan management |
| GET/POST | `/api/superadmin/features` | Feature management |
| GET/PATCH | `/api/superadmin/platform/settings` | Platform settings |
| GET/POST | `/api/superadmin/platform/announcements` | Announcements |
| GET | `/api/superadmin/platform/stats` | Platform stats |
| GET | `/api/superadmin/platform/expiry-report` | Expiry report |
| GET | `/api/superadmin/platform/audit-logs` | Audit logs |

### Data Gateway (`/api/data/`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET/POST | `/api/data/<table>` | Generic table access (allow-listed) |
| POST | `/api/data/rpc/<fn>` | RPC calls (allow-listed) |

---

## Troubleshooting

### Common Issues

| Issue | Cause | Solution |
|-------|-------|----------|
| **Build fails** | Eleventy error | Check `.eleventy.js`, template syntax, missing data files |
| **Functions deploy fail** | ES module syntax, missing imports | Check `node --check` on modified files |
| **1101 Error** | Worker script error | Check Cloudflare Pages Functions logs |
| **Auth fails** | Session cookie not set | Check `SESSION_SECRET`, cookie domain, Secure flag |
| **RLS blocks query** | Wrong tenant context | Verify `tenant_id` in session, check RLS policies |
| **401 on API** | Invalid/expired session | Re-login, check cookie expiration |
| **403 Forbidden** | Insufficient role | Check user role, `hasRole()` in client |
| **402 Payment Required** | Plan limit exceeded | Upgrade plan or increase limits |
| **404 Not Found** | Route mismatch | Check permalink in `.liquid` front matter |
| **500 Server Error** | Unhandled exception | Check function logs, add try/catch |

### Debugging Tips

1. **Check Function Logs**: Cloudflare Pages > Functions > Logs
2. **Local Debug**: `npx wrangler pages dev public --binding ...`
3. **Test API**: `curl -X POST https://roomrental.pages.dev/api/auth/login -H "Content-Type: application/json" -d '{"email":"...","password":"..."}'`
4. **Check RLS**: `SELECT * FROM tenants WHERE id = '...';` with `SET ROLE authenticated;`
5. **Session Debug**: Check `roomrental_session` cookie in DevTools

### Performance

| Concern | Mitigation |
|---------|------------|
| Cold starts | Minimize function size, avoid heavy imports |
| DB queries | Use `select()` with specific columns, avoid `select('*')` |
| Pagination | Always use `.range()` with limit |
| Caching | Use `Cache-Control` headers, CDN for static assets |
| Bundle size | ES modules only, no bundler, tree-shaking via dead code elimination |

---

## Quick Reference

### Key Commands

```bash
# Local dev
npm run dev                    # Eleventy dev server
npx wrangler pages dev public  # Pages Functions dev

# Build & Deploy
npm run build                  # Production build
git push origin main           # Auto-deploy via Cloudflare Pages

# Supabase
supabase db push               # Push migrations
supabase migration new name    # Create new migration
supabase db reset              # Reset local DB

# Cloudflare
wrangler pages deployment list # List deployments
wrangler pages deployment tail # Tail logs
```

### Key Files

| File | Purpose |
|------|---------|
| `.eleventy.js` | Eleventy configuration |
| `functions/_middleware.js` | Auth, tenant detection, CORS |
| `functions/lib/session.js` | Session cookie (AES-GCM) |
| `functions/lib/rbac.js` | Role-based access control |
| `functions/lib/supabase.js` | Supabase client helpers |
| `src/assets/js/auth.js` | Client auth state |
| `src/assets/js/api-client.js` | Unified API client |
| `src/_includes/layouts/*.liquid` | Page layouts |
| `supabase/migrations/*.sql` | Database schema |

---

## Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0.0 | 2027-01-01 | Initial release |
| 1.07.22 | 2027-01-01 | Phase 7B complete, settings page, bug fixes |

---

*Version 1.0 - January 2027*
*RoomRental Platform - Master Technical Manual*