# Cloudflare Pages Deploy Checklist — RoomRental

**Purpose:** Pre-deployment verification checklist for Cloudflare Pages production deployment.
**Version:** v1.07 | **Project:** `devwebsiteinfo/roomrental` | **Branch:** `main`

---

## 1. Build Configuration

| Setting | Value |
|---------|-------|
| **Build command** | `npx @11ty/eleventy` |
| **Output directory** | `public` |
| **Functions directory** | `functions` (repository root) |
| **Root directory** | Repository root |
| **Node.js version** | 18+ (Node.js compatibility enabled in `wrangler.toml`) |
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
3. Add to `wrangler.toml`:
   ```toml
   [[kv_namespaces]]
   binding = "RATE_LIMIT"
   id = "abc123def456"
   preview_id = "preview-namespace-id"  # optional
   ```
4. Redeploy.

**Current status (v1.07):** Not implemented — documented as Post-Launch Backlog item.

---

## 4. wrangler.toml Production Changes Needed

### Current (v1.07) — Ready for Deploy
```toml
name = "roomrental"
compatibility_date = "2024-12-01"
pages_build_output_dir = "public"

[build]
command = "npm run build"
cwd = "."

[vars]
# All vars set in Pages Dashboard (not in wrangler.toml)

[functions]
node_compat = true

[functions.cron]
cleanup-holds = "*/5 * * * *"

[[routes]]
pattern = "/admin/*"
destination = "/admin/index.html"
# ... all SPA routes ...

[headers]
# Security headers, cache rules already configured
```

### Required Changes for Production
- [ ] Remove commented example vars from `[vars]` section (or keep as documentation)
- [ ] Verify all SPA routes cover actual pages
- [ ] Add custom domain routes if using `roomrental.com` apex

---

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
4. Update `wrangler.toml` with `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_PAGES_PROJECT_NAME`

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
- **Cron Job:** Verify `cleanup-holds` runs every 5 min (check logs)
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

**Document Version:** v1.07
**Last Updated:** 1 January 2027
**Next Review:** Post-deploy + 1 week