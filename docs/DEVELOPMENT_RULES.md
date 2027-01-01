# DEVELOPMENT_RULES.md

Permanent rules for Claude and developers working on RoomRental.

## 1. Start of Every Session

1. Read `PROJECT_STATUS.md`, then the relevant part of `DEVELOPER_NOTES.md`.
2. Check the current git status: `git status`, `git branch --show-current`, `git remote -v`, `git log -5 --oneline`.
3. Inspect the database read-only for database work. It wins over old documents and SQL files.
4. Never read, use, or modify backup files or unrelated directories.
5. If something essential is missing, ask.

## 2. Change Discipline

- Understand existing code before changing it. Make only the requested change.
- Do not rewrite working code or remove features without approval.
- Keep the current architecture: Eleventy + Liquid + Bootstrap + Cloudflare Pages Functions + Supabase. No new framework or build step without approval.
- Reuse existing helpers and follow existing naming conventions.
- No duplicate components, tables, columns, or functions.
- Keep old functionality working (backward compatibility).
- List affected files and impact first.

## 3. Approval Required

The following require explicit approval before implementation:
- Database schema changes (migrations)
- Authentication/authorization logic
- RBAC and tenant isolation changes
- Pricing/booking/availability calculations
- RLS policies and grants
- Triggers and PostgreSQL functions
- Security-related changes
- Destructive operations (data deletion, column removal)

## 4. Project-Specific Rules

### 4.1 Browser and Server Boundary

- The browser calls only `/api/*`. Never add a database library, address, or key to `src/` or `public/`.
- A new table or RPC used by a screen must be added to the allow-lists in `functions/api/data/[[path]].js`, and new query methods to `src/assets/js/api-client.js`.
- The generic data gateway (`/api/data/*`) must never use the service-role key.

### 4.2 Multi-Tenancy

- Every tenant-scoped table must have `tenant_id` with foreign key to `tenants(id)` and `ON DELETE CASCADE`.
- Every query must filter by the authenticated user's tenant (via session, never request body).
- RLS policies must enforce tenant isolation at the database level.
- Composite foreign keys where needed to prevent cross-tenant references.

### 4.3 Security

- Never expose keys, passwords, or service-role credentials. Service-role key is server-only (Cloudflare secrets).
- Every endpoint using service-role key must verify: token, role, membership, tenant status.
- Never trust `tenant_id`, totals, roles, or feature flags from the browser.
- Do not authorize from `user_metadata` — use `tenant_members` table and RLS.
- Escape all data placed in HTML (use `esc` helper or Liquid's built-in escaping).
- Validate on server or database, not just frontend.
- No customer personal data in logs or error responses.

### 4.4 Eleventy & Frontend

- Use Liquid templates with Eleventy. No client-side framework.
- Reusable components in `src/_includes/components/`.
- Layouts in `src/_includes/layout/`.
- CSS in `src/assets/css/` (main.css, admin.css, public.css).
- JavaScript in `src/assets/js/` (modular, vanilla).
- Bootstrap 5.2.3 via CDN (with SRI hashes).
- Keep layouts responsive and accessible (WCAG 2.1 AA target).

## 5. Database

- **Never run migration files manually** against production. Use `supabase db push`.
- Add new migrations; never edit applied ones. Keep the SQL in the repository.
- New tables: `tenant_id`, foreign key, index, RLS, policies, grants.
- New policies use permission functions, not raw `auth.uid()` checks where possible.
- No direct INSERT/UPDATE on core tables (bookings, rooms) — use PostgreSQL functions.
- `SECURITY DEFINER` functions: fixed `search_path`, caller check, revoke from `public`, `anon`.
- Keep database and code changes in separate commits where practical.
- Explain destructive operations, confirm backup, get approval before applying.

## 6. Quality

- Handle loading, error, empty, and limit states in UI.
- Prevent double submission (disable buttons during async operations).
- Keep layouts responsive and accessible.
- Test the change and related features; compare results before and after.
- Test more than one role and tenant.
- State what was and was not tested.

## 7. Git Workflow

### 7.1 Commit Rules

- Commit after every successful milestone.
- Use sequential version numbers: v1.00, v1.01, v1.02, ...
- Commit message format:
  ```
  v1.XX - Brief description

  - Detail 1
  - Detail 2
  - Database migrations: supabase/migrations/YYYYMMDDHHMMSS_name.sql
  - Security improvements: ...
  - Tests performed: ...
  - Known limitations: ...
  ```
- Do not use vague messages like "updates", "changes", "fixes".

### 7.2 Before Every Commit

Run:
```powershell
git status
git diff --stat
git diff
git diff --check
```

Review all changes. For untracked files, inspect contents separately.

### 7.3 Before Pushing

Run:
```powershell
git status
git log -1 --oneline
git show --stat --oneline HEAD
git push origin main
git status
git log -1 --oneline
```

Verify the push completed successfully.

### 7.4 Git Safety

- Never use `git reset --hard` without explicit approval.
- Never use `git clean -fd` without explicit approval.
- Never overwrite uncommitted user changes.
- Never force-push.
- Never silently discard staged or unstaged changes.
- Never stage secrets or environment files.
- Never commit unrelated work simply to obtain a clean working tree.
- If unexpected changes appear, stop and investigate before proceeding.

## 8. Documentation

| File | Update When |
|------|-------------|
| `PROJECT_STATUS.md` | After significant work |
| `CHANGELOG.md` | Every significant code change |
| `PROJECT_ARCHITECTURE.md` | Architecture, API, or schema changes |
| `DEVELOPER_NOTES.md` | History, decisions, and reasoning |
| `DEVELOPMENT_RULES.md` | Rules or security requirements change |
| `HOWTOUSEIT.md` | User-visible changes |

Record work as done only when implemented and verified.

## 9. Response Format

Understanding → Impact → Files → Implementation → Testing → Pending → Commit. Simple language; the owner is a beginner.

## 10. Supabase Migration Workflow

1. Create migration: `supabase migration new descriptive_name`
2. Write SQL in `supabase/migrations/YYYYMMDDHHMMSS_descriptive_name.sql`
3. Write rollback in `supabase/rollback/YYYYMMDDHHMMSS_descriptive_name_rollback.sql`
4. Review SQL for safety (no destructive changes without approval)
5. Push: `supabase db push`
6. Verify: `supabase migration list`, check tables/policies in dashboard
7. Commit migration files with implementation code
8. Update documentation

## 11. Testing Requirements

Test progressively:
- Tenant isolation (Tenant A cannot access Tenant B's data)
- Authentication (invalid/expired tokens rejected)
- RBAC (Clerk cannot write, Admin cannot access Superadmin endpoints)
- Property/room ownership validation
- Room availability date overlap calculations
- Booking creation and double-booking prevention
- Expired room holds cleanup
- Occupancy validation against room type capacity
- Pricing calculations
- Subscription expiry and feature entitlements
- API input validation
- Storage access policies

Include negative tests. Do not claim security or testing complete without evidence.

## 12. Subscription & Plan Expiry Write Policy

**Decision (Phase 5 prerequisite):**

| Condition | Writes Allowed | Error Code |
|-----------|----------------|------------|
| `plan_status = 'active'` AND `plan_end_date >= current_date` | ✅ Yes | — |
| `plan_status = 'grace'` AND `now() <= grace_until` | ✅ Yes | — |
| `plan_status = 'expired'` OR (`plan_end_date < current_date` AND no active grace) | ❌ No (reads allowed) | `SUBSCRIPTION_EXPIRED` (402) |
| `tenant.status = 'suspended'` or `'deactivated'` | ❌ No (all writes blocked) | `TENANT_SUSPENDED` (403) |
| Superadmin | ✅ Bypasses all | — |

**Implementation Details:**
- Grace period: configurable per plan (default 7 days), stored in `subscription_plans.grace_days` column (additive migration if needed)
- `tenant.status = 'suspended'` blocks ALL writes including admin paths; superadmin bypasses
- `checkTenantCanWrite()` in `functions/lib/entitlements.js` enforces this policy
- Superadmin bypasses all subscription/tenant status checks
- Reads always allowed regardless of status (for dashboard visibility)

## 13. Timezone & Date Handling

**Decision:** All date-range logic uses `date` (not `timestamptz`) for `check_in_date`/`check_out_date`.

- Night calculation: `nights = check_out_date - check_in_date` (integer, no timezone shifts)
- Half-open ranges: `[check_in_date, check_out_date)` — room available for next guest on checkout date
- Holds only: `room_holds.hold_expires_at` uses `timestamptz` for precise expiry
- All date math uses `date` type; no timezone shifts in night calculations
- Availability queries ignore expired holds (`hold_expires_at <= now()`) even before cleanup runs
- Cron cleanup runs every 5 minutes via Cloudflare Pages Cron Trigger (configured in Pages Dashboard → Functions → Cron Triggers)

## 14. Capacity Rules (Phase 5 Booking)

**Per-room capacity check (Phase 5):**

- Each room_type defines: `max_adults`, `max_children`, `max_infants`, `max_occupancy`
- Booking validation: total guests (adults + children + infants) across all rooms ≤ `num_rooms × max_occupancy`
- Per-room: adults ≤ `max_adults`, children ≤ `max_children`, infants ≤ `max_infants`
- Children aged 12+ counted as adults (per `child_policy`)
- Infants: free with existing bedding per `infant_policy`; cot/extra bed charged only if requested and available
- Capacity check returns 400/409 with clear code when exceeded

## 15. Pricing Precedence (Phase 5)

**Deterministic pricing rule precedence:**

1. `date_specific` (highest specificity)
2. `special_date` 
3. `seasonal` (date range)
4. `weekend` (days_of_week)
5. Base price (lowest)

Rules of same specificity do NOT stack — highest priority wins. Adjustment types: `fixed` (add), `percentage` (of current), `multiplier` (× current). Document in `functions/lib/pricing.js`.

## 16. Rounding Rule (Phase 5)

**Monetary rounding:** Half-up at line level (per-night price, per-charge amount). Total = sum of rounded lines. Document in `functions/lib/pricing.js`.

## 17. Hold/Confirmation Workflow (Phase 5)

**Default "Pay at Hotel" flow:**

1. Public visitor submits booking form → server re-validates availability
2. Creates booking with `booking_status='pending'`, `payment_status='pay_at_hotel'`
3. Generates `booking_reference`, creates `room_holds` with short expiry (30 min)
4. Tenant admin confirms (`status='confirmed'`) or rejects (`status='cancelled'`)
5. On confirm: holds → `booking_rooms`, holds deleted
6. On expiry without confirmation: booking auto-cancels, holds release
7. Holds = single source of truth for temp blocks; `booking_rooms` = confirmed blocks

Tenant admin can also create directly (`status='confirmed'`). Auto-confirm on submit is NOT the default.

## 18. Booking Reference Format (Phase 5)

**Format:** `{TENANT_SLUG}-{YYYYMMDD}-{6 random alphanum}` (e.g., `myhotel-20260115-A3F9K2`)

- Uniqueness enforced by unique index
- Collision retry (retry up to 3 times with new random suffix)

## 19. Booking Reference Generation (Phase 5)

**Masking Rule for Audit Logs:**

- Never log full PII in `audit_logs.new_data`/`old_data`
- Mask email: `us***@example.com`
- Mask phone: `+91-XXXXX-XXXXX` (last 4 digits visible)
- Mask guest_name: first letter + `***` (e.g., `J***`)
- Apply in `audit_logs` insert helpers

## 20. Hold/Booking Cleanup Cron (Phase 5)

**Schedule:** Every 5 minutes via Cloudflare Cron Trigger

- Deletes expired `room_holds` (`hold_expires_at <= now()`)
- Auto-cancels bookings in `hold`/`pending` whose hold expired
- Availability queries ignore expired holds even before cleanup runs
- Schedule in Cloudflare Pages Dashboard → Functions → Cron Triggers: `*/5 * * * *` (every 5 min)

## 21. Overlap Constraint (Phase 5)

**Chosen approach:** Unique index on `booking_rooms (room_id, check_in_date, check_out_date)` + application-level `FOR UPDATE SKIP LOCKED` in `create_booking()` RPC.

- `booking_rooms` unique index: `UNIQUE (room_id, check_in_date, check_out_date)` prevents double allocation
- `create_booking()` RPC uses `SELECT ... FOR UPDATE SKIP LOCKED` to lock candidate rooms atomically
- If fewer than `num_rooms` locked → exception `INSUFFICIENT_AVAILABILITY`
- EXCLUDE constraint with gist/daterange considered but not used (unique index sufficient, simpler)

## 12. Milestone Completion Report

After every successfully completed milestone, provide a report with:
- Milestone name and purpose
- Version number
- Implementation details (modules, functionality)
- Database changes (migration filenames)
- Security changes (RBAC, tenant isolation)
- Testing performed and actual results
- Git commit hash, message, branch, push status
- Documentation files updated
- Pending issues/limitations
- Next milestone plan