# PROJECT_ARCHITECTURE.md — RoomRental

Permanent technical reference. Last updated **31 December 2026** (version line v1.00).

## 1. Purpose and Stack

A multi-tenant SaaS platform where independent hotel/residency owners subscribe to manage their properties, rooms, bookings, and public hotel websites.

| Layer | Technology |
|-------|------------|
| Frontend | Eleventy (11ty), Liquid templates, HTML5, CSS3, Bootstrap 5.2.3, Bootstrap Icons, Vanilla JavaScript |
| Server | Cloudflare Pages Functions |
| Database & Auth | Supabase (PostgreSQL 17, Auth), project `ljzkfhsoszueqvldsynn`, `ap-south-1` |
| Storage | Supabase Storage (bucket: `hotel-images`) |
| Hosting | Cloudflare Pages, deployed from GitHub `devwebsiteinfo/roomrental`, branch `main` |

## 2. Architecture Overview

```
Browser (Eleventy-generated HTML + API client)
  └─ only /api/* (Cloudflare Pages Functions)
        ├─ /api/session       login, logout, session (encrypted HttpOnly cookie)
        ├─ /api/public/*      public hotel website APIs (tenant detected via subdomain)
        ├─ /api/tenant/*      tenant admin APIs (authenticated, role: owner/admin)
        ├─ /api/clerk/*       clerk read-only APIs (authenticated, role: clerk)
        ├─ /api/superadmin/*  platform admin APIs (authenticated, role: superadmin)
        ├─ /api/data/[[path]] generic data gateway (anon key + user token, RLS enforced)
        └─ Supabase (PostgreSQL + Auth + Storage)
```

**Key Principle:** The browser holds no database address, service-role key, or privileged credentials. All database access goes through Cloudflare Pages Functions.

## 3. Folder Structure

```
roomrental/
├── .claude/                      # Claude Code config
├── .git/                         # Git repository
├── supabase/                     # Supabase project
│   ├── migrations/               # SQL migrations (timestamped)
│   └── rollback/                 # Rollback SQL files
├── src/                          # Eleventy source
│   ├── _includes/                # Liquid partials/components
│   │   ├── layout/               # Base layouts
│   │   │   ├── base.liquid       # Public site base layout
│   │   │   ├── admin.liquid      # Admin dashboard base
│   │   │   └── superadmin.liquid # Superadmin dashboard base
│   │   ├── components/           # Reusable UI components
│   │   │   ├── navbar.liquid
│   │   │   ├── sidebar.liquid
│   │   │   ├── card.liquid
│   │   │   ├── table.liquid
│   │   │   ├── modal.liquid
│   │   │   ├── toast.liquid
│   │   │   └── form.liquid
│   │   └── partials/             # Small reusable snippets
│   ├── admin/                    # Tenant admin pages
│   │   ├── index.liquid          # Dashboard
│   │   ├── properties.liquid
│   │   ├── rooms.liquid
│   │   ├── bookings.liquid
│   │   ├── amenities.liquid
│   │   ├── settings.liquid
│   │   └── users.liquid
│   ├── clerk/                    # Clerk read-only pages
│   │   ├── index.liquid
│   │   ├── rooms.liquid
│   │   ├── bookings.liquid
│   │   └── availability.liquid
│   ├── superadmin/               # Superadmin pages
│   │   ├── index.liquid          # Platform dashboard
│   │   ├── tenants.liquid
│   │   ├── plans.liquid
│   │   ├── features.liquid
│   │   └── settings.liquid
│   ├── public/                   # Public hotel website (per-tenant)
│   │   ├── index.liquid          # Homepage
│   │   ├── rooms.liquid
│   │   ├── room-detail.liquid
│   │   ├── availability.liquid
│   │   ├── booking.liquid
│   │   ├── booking-confirmation.liquid
│   │   ├── about.liquid
│   │   ├── amenities.liquid
│   │   ├── dining.liquid
│   │   ├── policies.liquid
│   │   ├── faqs.liquid
│   │   ├── contact.liquid
│   │   └── location.liquid
│   ├── assets/                   # Static assets
│   │   ├── css/
│   │   │   ├── main.css
│   │   │   ├── admin.css
│   │   │   └── public.css
│   │   ├── js/
│   │   │   ├── api-client.js     # Unified API client
│   │   │   ├── auth.js           # Auth helpers
│   │   │   ├── booking.js        # Booking logic
│   │   │   ├── availability.js   # Availability search
│   │   │   └── utils.js
│   │   └── images/
│   └── data/                     # Global data files
├── functions/                    # Cloudflare Pages Functions
│   ├── api/
│   │   ├── _middleware.js        # Auth, CORS, session validation
│   │   ├── session.js            # Login/logout/session endpoints
│   │   ├── auth/                 # Auth endpoints
│   │   ├── public/               # Public hotel website APIs
│   │   │   ├── properties.js
│   │   │   ├── rooms.js
│   │   │   ├── availability.js
│   │   │   └── bookings.js
│   │   ├── tenant/               # Tenant admin APIs
│   │   │   ├── properties.js
│   │   │   ├── rooms.js
│   │   │   ├── bookings.js
│   │   │   ├── amenities.js
│   │   │   └── settings.js
│   │   ├── clerk/                # Clerk read-only APIs
│   │   │   ├── rooms.js
│   │   │   ├── bookings.js
│   │   │   └── availability.js
│   │   ├── superadmin/           # Superadmin APIs
│   │   │   ├── tenants.js
│   │   │   ├── plans.js
│   │   │   ├── features.js
│   │   │   └── platform.js
│   │   └── data/                 # Generic data gateway (allow-listed tables/RPCs)
│   │       └── [[path]].js
│   └── lib/
│       ├── session.js            # Session handling (AES-GCM cookie)
│       ├── supabase.js           # Supabase client helpers
│       ├── validation.js         # Input validation
│       ├── rbac.js               # Role/permission checks
│       └── pricing.js            # Pricing calculations
├── public/                       # Eleventy output (Cloudflare Pages build dir)
├── docs/                         # Documentation
│   ├── CHANGELOG.md
│   ├── DEVELOPER_NOTES.md
│   ├── DEVELOPMENT_RULES.md
│   ├── HOWTOUSEIT.md
│   ├── PROJECT_ARCHITECTURE.md
│   └── PROJECT_STATUS.md
├── .eleventy.js                  # Eleventy config
├── package.json                  # npm scripts
├── .gitignore
├── .env.example                  # Environment template
├── wrangler.toml                 # Cloudflare Pages config
└── README.md
```

## 4. Database Design (Planned for Phase 2)

### 4.1 Core Tables

| Table | Purpose | Tenant Isolation |
|-------|---------|------------------|
| `tenants` | SaaS customers (hotel owners) | PK |
| `subscription_plans` | Plan definitions (Basic, Premium) | Global |
| `properties` | Hotels/residencies under a tenant | `tenant_id` FK, cascade |
| `room_types` | Room templates (Deluxe, Suite, etc.) | `property_id` FK, cascade |
| `rooms` | Actual room inventory | `property_id` FK, cascade |
| `amenity_categories` | Amenity groupings (Internet, Dining, etc.) | Global |
| `amenities` | Individual amenities | Global |
| `property_amenities` | M:N property ↔ amenities | `property_id` FK |
| `room_type_amenities` | M:N room_type ↔ amenities | `room_type_id` FK |
| `profiles` | User profiles (extends auth.users) | PK = auth.users.id |
| `super_admins` | Platform superadmins | `user_id` FK |
| `tenant_members` | Tenant-user-role mapping | `tenant_id` FK, cascade |
| `bookings` | Guest reservations | `tenant_id` FK, cascade |
| `booking_rooms` | Room allocations per booking | `booking_id` FK, cascade |
| `room_holds` | Temporary holds during booking flow | `tenant_id` FK, cascade |
| `pricing_rules` | Dynamic pricing (seasonal, weekend, etc.) | `property_id` FK |
| `additional_charges` | Configurable extra charges | `property_id` FK |
| `features` | Feature catalog | Global |
| `plan_features` | Plan ↔ feature entitlements | `plan_id` FK |
| `tenant_feature_overrides` | Per-tenant feature overrides | `tenant_id` FK |
| `content_blocks` | CMS content (about, FAQs, policies) | `tenant_id` FK |
| `branding` | Tenant/property branding | `tenant_id` FK |
| `audit_logs` | Security audit trail | `tenant_id` FK (nullable) |

### 4.2 Multi-Tenancy & Isolation

- **Single schema**, all tenant data separated by `tenant_id`
- **Row Level Security (RLS)** on every table
- **Composite foreign keys** prevent cross-tenant references (e.g., `booking_rooms.room_id` → `rooms.id` with `rooms.tenant_id` implied via `property_id`)
- **PostgreSQL functions** (`SECURITY DEFINER`) for business logic: booking creation, pricing, availability checks
- **Cloudflare Functions** validate session, role, tenant membership, tenant status before any operation

### 4.3 RBAC Model

| Role | Scope | Capabilities |
|------|-------|--------------|
| **Superadmin** | Platform | All tenant CRUD, plan management, feature entitlements, platform settings, audit logs, revenue reports |
| **Tenant Owner** | Own Tenant | All properties, rooms, bookings, amenities, pricing, content, branding, staff management, reports |
| **Tenant Admin** | Own Tenant | Same as Owner but cannot manage subscription/plan, cannot delete tenant |
| **Clerk** | Own Tenant | **Read-only**: view rooms, availability, bookings, guest details, check-in/out info. No create/edit/delete. |

**Enforcement Layers:**
1. Database RLS policies
2. PostgreSQL functions with caller validation
3. Cloudflare Functions middleware (session + role + tenant status)
4. Frontend UI (hides unauthorized actions — never trusted for security)

## 5. API Endpoints (Planned)

| Endpoint | Auth | Purpose |
|----------|------|---------|
| `POST /api/session` | email/password | Login, returns encrypted session cookie |
| `DELETE /api/session` | cookie | Logout, clears cookie |
| `GET /api/session` | cookie | Current user + tenant context |
| `GET /api/public/properties` | subdomain | Public: tenant's properties |
| `GET /api/public/rooms` | subdomain | Public: available room types |
| `POST /api/public/availability` | subdomain | Public: search availability |
| `POST /api/public/bookings` | subdomain | Public: create booking (hold → confirm) |
| `GET /api/tenant/dashboard` | owner/admin | Tenant admin dashboard data |
| `GET/POST/PATCH /api/tenant/properties` | owner/admin | Property CRUD |
| `GET/POST/PATCH /api/tenant/rooms` | owner/admin | Room/room type CRUD |
| `GET/PATCH /api/tenant/bookings` | owner/admin | Booking management |
| `GET /api/clerk/rooms` | clerk | Read-only room list |
| `GET /api/clerk/bookings` | clerk | Read-only booking list |
| `GET /api/clerk/availability` | clerk | Read-only availability |
| `GET/POST/PATCH /api/superadmin/tenants` | superadmin | Tenant management |
| `GET/POST/PATCH /api/superadmin/plans` | superadmin | Plan management |
| `GET/POST/PATCH /api/superadmin/features` | superadmin | Feature entitlements |
| `GET/POST /api/data/<table>` | user token | Generic data gateway (allow-listed) |
| `POST /api/data/rpc/<fn>` | user token | Generic RPC gateway (allow-listed) |

## 6. Authentication & Session

- **Supabase Auth**: Email/password authentication
- **Session**: AES-GCM encrypted HttpOnly cookie (`roomrental_session`)
  - Path: `/api`, Secure, SameSite=Strict, Max-Age: 30 days
  - Contains: access_token, refresh_token (encrypted)
  - Auto-refresh via Supabase refresh token
- **Service-role key**: Only in Cloudflare secrets, never in frontend
- **Anon key**: Used in `/api/data/*` gateway with user's access token (RLS applies)

## 7. Tenant Identification

**Primary:** Subdomain-based (`{slug}.roomrental.com`)
- Detected in `_middleware.js` from `request.headers.get('Host')`
- Lookup tenant by `slug` in `tenants` table
- Attach tenant context to request

**Fallback:** Path-based for local development (`localhost:8080/{slug}`)

**Future:** Custom domains via Cloudflare Custom Hostnames

## 8. Booking & Availability Logic

- **Half-open date ranges**: `[check_in_date, check_out_date)` — room available next guest on checkout date
- **Room states**: available, held, booked, checked_in, checked_out, maintenance, unavailable, blocked
- **Booking states**: inquiry → hold (10 min default) → pending → confirmed → checked_in → checked_out
- **Concurrency-safe booking**: `SELECT ... FOR UPDATE SKIP LOCKED` in PostgreSQL function
- **Hold expiration**: Background cleanup (pg_cron or Cloudflare Cron) every minute

## 9. Pricing Engine (Planned)

- Base nightly price per room type
- Pricing rules: seasonal, date-specific, weekend, special dates
- Additional charges: extra bed, breakfast, early check-in, late checkout, cot, taxes
- Price snapshots stored at booking time (immutable)
- Multi-currency support in schema (INR only for v1.00)

## 10. Image Storage (Deferred for v1.00)

- **Decision**: Image storage is DEFERRED for v1.00. No Supabase Storage buckets, no upload endpoints, no `storage.objects` RLS policies.
- **Current Implementation**: All image fields store absolute external URLs as `text` or `text[]` columns (e.g., `https://placehold.co/600x400?text=Hello+World`).
- **Future Migration Path**: When image storage is implemented, add a `storage_provider` column per tenant/property to track provider (Cloudflare R2, Cloudinary, DigitalOcean Spaces, Supabase Storage, etc.). Upload endpoints will write to the configured provider. Existing URL columns remain unchanged — full absolute URLs are stored, not bucket-relative paths, enabling seamless provider switching.

## 11. Configuration & Deployment

| Setting | Value |
|---------|-------|
| Build command | `npm run build` |
| Output directory | `public` |
| Functions directory | `functions` (repository root) |
| Node compatibility | Enabled |
| Environment variables | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SESSION_SECRET` |
| Secrets | `SUPABASE_SERVICE_ROLE_KEY` |

## 12. Development Workflow

1. **Local development**: `npm run dev` (Eleventy dev server)
2. **Database changes**: `supabase migration new <name>` → edit SQL → `supabase db push` → verify → commit migration files
3. **Code changes**: Edit `src/`, `functions/` → `npm run build` → test locally → commit
4. **Deploy**: Push to `main` → Cloudflare Pages auto-deploys
5. **Documentation**: Update all 6 docs files with every significant change

## 13. Security Requirements

- All permissions validated server-side (Cloudflare Functions + PostgreSQL RLS)
- Never trust frontend-provided `tenant_id`, `user_id`, roles, or feature flags
- Input validation on all API endpoints
- Output encoding (HTML escaping) on all dynamic content
- Rate limiting on auth endpoints
- Secure file uploads (type validation, size limits, path isolation)
- Audit logging for all sensitive operations
- No secrets in frontend, templates, or Git history

## 14. References

- [Supabase RLS Guide](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase Auth](https://supabase.com/docs/guides/auth)
- [Cloudflare Pages Functions](https://developers.cloudflare.com/pages/functions/)
- [Eleventy Documentation](https://www.11ty.dev/docs/)
- [Bootstrap 5.2.3](https://getbootstrap.com/docs/5.2/)