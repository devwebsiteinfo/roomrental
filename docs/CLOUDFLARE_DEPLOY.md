# Cloudflare Pages Deploy Checklist — RoomRental

**Purpose:** Pre-deployment verification checklist for Cloudflare Pages production deployment.
**Version:** v1.07.33 | **Project:** `devwebsiteinfo/roomrental` | **Branch:** `main`

---

## 1. Build Configuration

| Setting | Value |
|---------|-------|
| **Build command** | `npx @11ty/eleventy` |
| **Output directory** | `public` |
| **Functions directory** | `functions` (repository root) |
| **Root directory** | Repository root |
| **Node.js version** | 18+ (Node.js compatibility set in Pages Dashboard > Functions > Compatibility flags) |
| **Package manager** | npm (package-lock.json committed for reproducible installs) |

---

## 2. Required Environment Variables

### Plain Variables (Pages → Settings → Environment Variables)
| Variable | Description | Example |
|----------|-------------|---------|
| `SUPABASE_URL` | Supabase project URL | `https://ljzkfhsoszueqvldsynn.supabase.co` |
| `SUPABASE_ANON_KEY` | Supabase anonymous key (client-safe) | `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...` |
| `SESSION_SECRET` | 32+ char random for AES-GCM session encryption | `openssl rand -base64 32` output |
| `APP_BASE_URL` | Production base URL for redirects/emails | `https://roomrental.com` |

### Encrypted Secrets (Pages → Settings → Environment Variables → Add as Secret)
| Variable | Description | Example |
|----------|-------------|---------|
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key (server-only, never in frontend) | `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...` |

### Optional (Future Phases)
| Variable | Description |
|----------|-------------|
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account ID for Custom Hostnames API |
| `CLOUDFLARE_PAGES_PROJECT_NAME` | Pages project name (e.g., `roomrental`) |
| `RESEND_API_KEY` | Resend API key for email notifications |
| `MAIL_FROM` | From address for transactional emails |

---

## 3. KV Namespace (Required for Rate Limiting — Post-Launch)

If implementing rate limiting (Step 4 chose option a):

1. Create KV namespace in Cloudflare Dashboard:
   ```
   Workers & Pages → KV → Create namespace → "roomrental-rate-limit"
   ```
2. Get the binding ID (e.g., `abc123def456`)
3. Add KV namespace binding in Cloudflare Pages Dashboard:
   - Go to Pages project → Settings → Functions → KV Namespace Bindings
   - Add binding: `RATE_LIMIT` → namespace ID
3. Redeploy (push to main).

**Current status (v1.07):** Not implemented — documented as Post-Launch Backlog item.

---

## 4. Cloudflare Pages Configuration (No wrangler.toml needed)

**Cloudflare Pages does not use `wrangler.toml`** for configuration. Pages auto-discovers:
- `functions/` directory at repository root (Pages Functions)
- `public/` directory (build output, configured in Pages Dashboard)
- Scheduled functions in `functions/_scheduled.js`
- Routing is automatic based on `public/` file structure

All configuration is done in **Cloudflare Pages Dashboard**:
- **Build command**: `npx @11ty/eleventy`
- **Build output directory**: `public`
- **Root directory**: Repository root
- **Node.js compatibility**: Enable in Pages Dashboard → Settings → Functions → Compatibility flags
- **Environment variables**: Set in Pages Dashboard → Settings → Environment Variables
- **Cron triggers**: Configure in Pages Dashboard → Functions → Cron Triggers (e.g., `*/5 * * * *` for cleanup-holds)
- **Custom domains**: Add in Pages Dashboard → Custom domains

---

## 5. Custom Domain / Subdomain DNS Setup

## 5. Custom Domain / Subdomain DNS Setup

### Wildcard Subdomain (Primary Multi-Tenant Strategy)
| Record | Type | Name | Target | Proxy |
|--------|------|------|--------|-------|
| Wildcard | CNAME | `*.roomrental.com` | `roomrental.pages.dev` | Proxied |
| Apex | CNAME | `roomrental.com` | `roomrental.pages.dev` | Proxied |

### Cloudflare Custom Hostnames (For Tenant Custom Domains — Future)
1. Enable "Cloudflare for SaaS" in dashboard
2. Configure fallback origin: `roomrental.pages.dev`
3. Add custom hostnames via API per tenant
4. Set `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_PAGES_PROJECT_NAME` as environment variables in Pages Dashboard

---

## 6. Pre-Deploy Verification (Local)

Run these before pushing to `main`:

```bash
# 1. Clean install
npm ci

# 2. Syntax check all API files
node --check functions/api/tenant/dashboard.js
node --check functions/api/tenant/pricing.js
node --check functions/api/tenant/reports.js
node --check functions/api/clerk/dashboard.js
node --check functions/api/clerk/bookings.js
node --check functions/api/public/pricing.js
node --check functions/_scheduled.js

# 3. Eleventy dryrun
npx @11ty/eleventy --dryrun

# 4. Full build
npx @11ty/eleventy

# 5. Verify output
ls public/admin/index.html public/clerk/index.html public/index.html

# 6. Sanitizer test
node -e "
import { sanitizeHtml } from './functions/lib/sanitize.js';
const r = sanitizeHtml('<script>alert(1)</script>Hello');
console.log('Sanitizer OK:', r === 'Hello');
"
```

---

## 7. Post-Deploy Smoke Tests

After deploy completes (check Pages dashboard for "Success"):

### Test 1: Public Site API
```bash
curl -s -o /dev/null -w "%{http_code}" https://roomrental.com/api/public/site?slug=demo
# Expect: 200
```

### Test 2: Sanitized Content Render
```bash
curl -s https://roomrental.com/api/public/site?slug=demo | jq '.content_blocks[0].content'
# Verify: No <script>, <style>, javascript: in output
```

### Test 3: Auth Login Sets HttpOnly Cookie
```bash
curl -i -X POST https://roomrental.com/api/session \
  -H "Content-Type: application/json" \
  -d '{"email":"test@demo.com","password":"password"}' \
  | grep -i "set-cookie.*roomrental_session.*HttpOnly"
# Expect: Set-Cookie header with roomrental_session, HttpOnly, Secure, SameSite=Strict
```

### Test 4: Admin Dashboard Loads Behind Login
```bash
# 1. Login, capture cookie
# 2. Request admin page
curl -b "roomrental_session=..." https://demo.roomrental.com/admin/ | grep -c "Dashboard"
# Expect: HTML with dashboard content (not login redirect)
```

### Test 5: Clerk Dashboard Loads Behind Login
```bash
curl -b "roomrental_session=..." https://demo.roomrental.com/clerk/ | grep -c "Clerk Dashboard"
# Expect: HTML with clerk dashboard content
```

### Test 6: Cross-Tenant Isolation (if multiple tenants exist)
```bash
# Tenant A slug: demo, Tenant B slug: demo2
curl -s https://roomrental.com/api/public/site?slug=demo | jq '.tenant.slug'
# Expect: "demo"
curl -s https://roomrental.com/api/public/properties/<demo2-property-slug>
# Expect: 404 or empty (not demo's property)
```

### Test 7: Suspended Tenant Returns Unavailable
```bash
# Via Supabase: UPDATE tenants SET status='suspended' WHERE slug='demo';
curl -s -o /dev/null -w "%{http_code}" https://demo.roomrental.com/api/public/site
# Expect: 404 or 503
# Revert: UPDATE tenants SET status='active' WHERE slug='demo';
```

### Test 8: RLS Spot-Check (Anon Key)
```bash
curl -H "apikey: $SUPABASE_ANON_KEY" \
  https://ljzkfhsoszueqvldsynn.supabase.co/rest/v1/tenants
# Expect: [] (empty array - RLS blocks all)
```

---

## 8. Rollback Plan

If smoke tests fail:
1. Cloudflare Pages Dashboard → Deployments → Click "..." on previous successful deployment → "Promote to production"
2. Or: `git revert HEAD && git push origin main` (triggers new build)
3. DNS: No changes needed (points to Pages)

---

## 9. Monitoring & Alerts (Post-Launch)

- **Pages Functions Logs:** Dashboard → Functions → Logs (filter by status >= 400)
- **Supabase Logs:** Dashboard → Logs → API Gateway (check for 5xx)
- **Cron Job:** Verify scheduled function runs every 5 min (check Pages Dashboard → Functions → Logs)
- **Uptime:** Configure external monitoring (UptimeRobot, Better Uptime) on `/api/health` or public homepage

---

## 10. Sign-Off Checklist

| Item | Verified By | Date |
|------|-------------|------|
| All env vars set in Pages Dashboard |  |  |
| Service role key marked as Secret |  |  |
| Build passes locally (`npm run build`) |  |  |
| Dryrun passes (`npx @11ty/eleventy --dryrun`) |  |  |
| All API syntax checks pass |  |  |
| Sanitizer test passes |  |  |
| Deploy triggered (push to main) |  |  |
| Pages build succeeds |  |  |
| Smoke Test 1-8 all pass |  |  |
| Custom domain DNS configured |  |  |
| Monitoring alerts configured |  |  |
| Team notified of deploy |  |  |

---

**Document Version:** v1.07.33
**Last Updated:** 2 January 2027
**Next Review:** Post-deploy + 1 week