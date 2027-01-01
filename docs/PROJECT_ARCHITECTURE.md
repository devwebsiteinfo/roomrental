# PROJECT_ARCHITECTURE.md — RoomRental

Permanent technical reference. Last updated **2 January 2027** (version line v1.07.33).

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
│   ├── admin/                    # Tenant admin pages (10 pages in .phase7-broken/ for v1.07+)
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
│   ├── clerk/                    # Clerk read-only pages
│   │   ├── index.liquid          # Dashboard (v1.06.1)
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
│   │   │   ├── bookings.js
│   │   │   └── pricing.js        # Enhanced with additional charges (v1.06)
│   │   ├── tenant/               # Tenant admin APIs
│   │   │   ├── properties.js
│   │   │   ├── rooms.js
│   │   │   ├── bookings.js
│   │   │   ├── amenities.js
│   │   │   ├── settings.js
│   │   │   ├── dashboard.js      # v1.06
│   │   │   ├── pricing.js        # v1.06.1 — pricing_rules & additional_charges CRUD
│   │   │   └── reports.js        # v1.06.1 — occupancy, revenue, bookings reports
│   │   ├── clerk/                # Clerk read-only APIs
│   │   │   ├── rooms.js
│   │   │   ├── bookings.js       # Enhanced with /rooms, /availability (v1.06)
│   │   │   ├── availability.js
│   │   │   └── dashboard.js      # v1.06.1 — clerk read-only dashboard stats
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

## 5. API Endpoints (Implemented: v1.06.1 marked ✅)

| Endpoint | Auth | Purpose | Status |
|----------|------|---------|--------|
| `POST /api/session` | email/password | Login, returns encrypted session cookie | ⏳ Planned |
| `DELETE /api/session` | cookie | Logout, clears cookie | ⏳ Planned |
| `GET /api/session` | cookie | Current user + tenant context | ⏳ Planned |
| `GET /api/public/properties` | subdomain | Public: tenant's properties | ⏳ Planned |
| `GET /api/public/rooms` | subdomain | Public: available room types | ⏳ Planned |
| `POST /api/public/availability` | subdomain | Public: search availability | ⏳ Planned |
| `POST /api/public/bookings` | subdomain | Public: create booking (hold → confirm) | ⏳ Planned |
| `POST /api/public/pricing` | subdomain | Public: calculate pricing with extras | ✅ v1.06 |
| `GET /api/tenant/dashboard` | owner/admin | Tenant admin dashboard data | ✅ v1.06 |
| `GET/POST/PATCH /api/tenant/properties` | owner/admin | Property CRUD | ⏳ Planned |
| `GET/POST/PATCH /api/tenant/rooms` | owner/admin | Room/room type CRUD | ⏳ Planned |
| `GET/PATCH /api/tenant/bookings` | owner/admin | Booking management | ⏳ Planned |
| `GET/POST/PATCH/DELETE /api/tenant/pricing-rules` | owner/admin | Pricing rules CRUD | ✅ v1.06.1 |
| `GET/POST/PATCH/DELETE /api/tenant/additional-charges` | owner/admin | Additional charges CRUD | ✅ v1.06.1 |
| `GET /api/tenant/reports/occupancy` | owner/admin | Occupancy report (feat_reporting) | ✅ v1.06.1 |
| `GET /api/tenant/reports/revenue` | owner/admin | Revenue report (feat_reporting) | ✅ v1.06.1 |
| `GET /api/tenant/reports/bookings` | owner/admin | Bookings report (feat_reporting) | ✅ v1.06.1 |
| `GET /api/clerk/rooms` | clerk | Read-only room list with status | ✅ v1.06 |
| `GET /api/clerk/bookings` | clerk | Read-only booking list | ✅ v1.06 |
| `GET /api/clerk/availability` | clerk | Read-only availability search | ✅ v1.06 |
| `GET /api/clerk/check-ins` | clerk | Today's check-ins | ✅ v1.06 |
| `GET /api/clerk/check-outs` | clerk | Today's check-outs | ✅ v1.06 |
| `GET /api/clerk/dashboard` | clerk | Clerk dashboard data | ✅ v1.06.1 |
| `GET/POST/PATCH /api/superadmin/tenants` | superadmin | Tenant management | ⏳ Planned |
| `GET/POST/PATCH /api/superadmin/plans` | superadmin | Plan management | ⏳ Planned |
| `GET/POST/PATCH /api/superadmin/features` | superadmin | Feature entitlements | ⏳ Planned |
| `GET/POST /api/data/<table>` | user token | Generic data gateway (allow-listed) | ⏳ Planned |
| `POST /api/data/rpc/<fn>` | user token | Generic RPC gateway (allow-listed) | ⏳ Planned |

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
- **Hold expiration**: Background cleanup (pg_cron or Cloudflare Pages Cron Trigger) every minute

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

## 14. Subscription & Plan Expiry Write Policy

**Decision (Phase 5 prerequisite):**

| Condition | Writes Allowed | Error Code |
|-----------|----------------|------------|
| `plan_status = 'active'` AND `plan_end_date >= current_date` | ✅ Yes | — |
| `plan_status = 'grace'` AND `now() <= grace_until` | ✅ Yes | — |
| `plan_status = 'expired'` OR (`plan_end_date < current_date` AND no active grace) | ❌ No (reads allowed) | `SUBSCRIPTION_EXPIRED` (402) |
| `tenant.status = 'suspended'` or `'deactivated'` | ❌ No (all writes blocked) | `TENANT_SUSPENDED` (403) |
| Superadmin | ✅ Bypasses all | — |

**Implementation:**
- Grace period: configurable per plan (default 7 days), stored in `subscription_plans.grace_days`
- `tenant.status = 'suspended'` blocks ALL writes including admin paths; superadmin bypasses
- `checkTenantCanWrite()` in `functions/lib/entitlements.js` enforces this policy
- Superadmin bypasses all subscription/tenant status checks
- Reads always allowed regardless of status

## 15. Timezone & Date Handling

**Decision:** All date-range logic uses `date` (not `timestamptz`) for `check_in_date`/`check_out_date`.

- Night calculation: `nights = check_out_date - check_in_date` (integer, no timezone shifts)
- Half-open ranges: `[check_in_date, check_out_date)` — room available for next guest on checkout date
- Holds only: `room_holds.hold_expires_at` uses `timestamptz` for precise expiry
- All date math uses `date` type; no timezone shifts in night calculations
- Availability queries ignore expired holds (`hold_expires_at <= now()`) even before cleanup runs
- Cron cleanup runs every 5 minutes via Cloudflare Pages Cron Trigger (configured in Pages Dashboard → Functions → Cron Triggers)

## 16. Capacity Rules (Booking)

**Per-room capacity check (Phase 5):**

- Each room_type defines: `max_adults`, `max_children`, `max_infants`, `max_occupancy`
- Booking validation: total guests (adults + children + infants) across all rooms ≤ `num_rooms × max_occupancy`
- Per-room: adults ≤ `max_adults`, children ≤ `max_children`, infants ≤ `max_infants`
- Children aged 12+ counted as adults (per `child_policy`)
- Infants: free with existing bedding per `infant_policy`; cot/extra bed charged only if requested and available
- Capacity check returns 400/409 with clear code when exceeded

## 17. Pricing Precedence (Booking)

**Deterministic pricing rule precedence:**

1. `date_specific` (highest specificity)
2. `special_date` 
3. `seasonal` (date range)
4. `weekend` (days_of_week)
5. Base price (lowest)

Rules of same specificity do NOT stack — highest priority wins. Adjustment types: `fixed` (add), `percentage` (of current), `multiplier` (× current). Document in `functions/lib/pricing.js`.

## 18. Rounding Rule (Booking)

**Monetary rounding:** Half-up at line level (per-night price, per-charge amount). Total = sum of rounded lines. Document in `functions/lib/pricing.js`.

## 19. Hold/Confirmation Workflow (Booking)

**Default "Pay at Hotel" flow:**

1. Public visitor submits booking form → server re-validates availability
2. Creates booking with `booking_status='pending'`, `payment_status='pay_at_hotel'`
3. Generates `booking_reference`, creates `room_holds` with short expiry (30 min)
4. Tenant admin confirms (`status='confirmed'`) or rejects (`status='cancelled'`)
5. On confirm: holds → `booking_rooms`, holds deleted
6. On expiry without confirmation: booking auto-cancels, holds release
7. Holds = single source of truth for temp blocks; `booking_rooms` = confirmed blocks

Tenant admin can also create directly (`status='confirmed'`). Auto-confirm on submit is NOT the default.

## 20. Booking Reference Format

**Format:** `{TENANT_SLUG}-{YYYYMMDD}-{6 random alphanum}` (e.g., `myhotel-20260115-A3F9K2`)

- Uniqueness enforced by unique index
- Collision retry (retry up to 3 times with new random suffix)

## 21. Booking Reference Generation (Masking Rule for Audit Logs)

**Masking Rule for Audit Logs:**

- Never log full PII in `audit_logs.new_data`/`old_data`
- Mask email: `us***@example.com`
- Mask phone: `+91-XXXXX-XXXXX` (last 4 digits visible)
- Mask guest_name: first letter + `***` (e.g., `J***`)
- Apply in `audit_logs` insert helpers

## 22. Hold/Booking Cleanup Cron

**Schedule:** Every 5 minutes via Cloudflare Pages Cron Trigger (configured in Pages Dashboard → Functions → Cron Triggers)

- Deletes expired `room_holds` (`hold_expires_at <= now()`)
- Auto-cancels bookings in `hold`/`pending` whose hold expired
- Availability queries ignore expired holds even before cleanup runs
- Schedule: `*/5 * * * *` (every 5 minutes) — configured in Pages Dashboard

## 23. Overlap Constraint (Booking)

**Chosen approach:** Unique index on `booking_rooms (room_id, check_in_date, check_out_date)` + application-level `FOR UPDATE SKIP LOCKED` in `create_booking()` RPC.

- `booking_rooms` unique index: `UNIQUE (room_id, check_in_date, check_out_date)` prevents double allocation
- `create_booking()` RPC uses `SELECT ... FOR UPDATE SKIP LOCKED` to lock candidate rooms atomically
- If fewer than `num_rooms` locked → exception `INSUFFICIENT_AVAILABILITY`
- EXCLUDE constraint with gist/daterange considered but not used (unique index sufficient, simpler)

## 24. Configuration & Deployment

## 24.1 References

- [Supabase RLS Guide](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase Auth](https://supabase.com/docs/guides/auth)
- [Cloudflare Pages Functions](https://developers.cloudflare.com/pages/functions/)
- [Eleventy Documentation](https://www.11ty.dev/docs/)
- [Bootstrap 5.2.3](https://getbootstrap.com/docs/5.2/)