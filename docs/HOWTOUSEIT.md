# HOWTOUSEIT.md — RoomRental User Guide

Guide for developers and operators to install, configure, develop, deploy, and operate RoomRental.

## 1. Prerequisites

- **Node.js** 18+ (LTS recommended)
- **npm** 9+ (comes with Node.js)
- **Git** for version control
- **Supabase CLI** v2+ (`npm install -g supabase` or download binary)
- **Cloudflare Account** with Pages access
- **GitHub Account** with access to `devwebsiteinfo/roomrental`
- **PowerShell 5.1+** (Windows 11) or Bash

## 2. Initial Setup

### 2.1 Clone Repository

```powershell
# Using SSH (configured for github-devwebsiteinfo)
git clone git@github-devwebsiteinfo:devwebsiteinfo/roomrental.git
cd roomrental
```

### 2.2 Install Dependencies

```powershell
npm install
```

### 2.3 Configure Environment

```powershell
# Copy example environment file
cp .env.example .env.local

# Edit .env.local with your values
# Required for local development:
# - SUPABASE_URL
# - SUPABASE_ANON_KEY
# - SESSION_SECRET (generate with: openssl rand -base64 32)
```

### 2.4 Link Supabase Project (Already Done)

```powershell
# Verify link status
supabase projects list
# Should show roomrental (ljzkfhsoszueqvldsynn) as linked

# Check connection
supabase status
# Note: Requires Docker for local status; remote project is linked
```

## 3. Development Workflow

### 3.1 Start Development Server

```powershell
npm run dev
```
- Eleventy dev server at `http://localhost:8080`
- Hot reload for `src/` changes
- Cloudflare Functions not available locally (deploy to preview for testing)

### 3.2 Build for Production

```powershell
npm run build
```
- Outputs to `public/` directory
- This is what Cloudflare Pages deploys

### 3.3 Preview Production Build Locally

```powershell
npx serve public
```

### 3.4 Database Migrations (Phase 2+)

```powershell
# Create new migration
supabase migration new descriptive_name
# Edits supabase/migrations/YYYYMMDDHHMMSS_descriptive_name.sql

# Create rollback file
# Edits supabase/rollback/YYYYMMDDHHMMSS_descriptive_name_rollback.sql

# Push to remote Supabase
supabase db push

# Verify migration
supabase migration list
```

**Rules:**
- Never edit applied migrations
- Always create rollback file
- Commit migration files with code changes
- No `supabase db reset` (no local Docker)

### 3.5 Git Workflow

```powershell
# Check status
git status

# Review changes
git diff
git diff --check

# Stage changes
git add .

# Commit with version number
git commit -m "v1.XX - Description

- Detail 1
- Detail 2
- Database migrations: supabase/migrations/YYYYMMDDHHMMSS_name.sql
- Tests performed: ...
"

# Push
git push origin main
```

## 4. Cloudflare Pages Deployment

### 4.1 Initial Setup (One-time)

1. Go to Cloudflare Dashboard > Pages
2. Connect to Git > GitHub > `devwebsiteinfo/roomrental`
3. Configure:
   - **Project name**: `roomrental`
   - **Production branch**: `main`
   - **Build command**: `npm run build`
   - **Build output directory**: `public`
   - **Root directory**: `/` (repository root)
4. Add Environment Variables (Settings > Environment variables):
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SESSION_SECRET`
5. Add Secrets (Settings > Environment variables > Secrets):
   - `SUPABASE_SERVICE_ROLE_KEY`
6. Save and deploy

### 4.2 Custom Domains (Future)

For subdomain-based tenant websites:
1. Add wildcard custom hostname: `*.roomrental.com`
2. Configure DNS: CNAME `*.roomrental.com` → `roomrental.pages.dev`
3. Cloudflare SSL: Full (Strict)

### 4.3 Preview Deployments

Every push to any branch creates a preview deployment at `https://<branch>.<project>.pages.dev`.

## 5. Supabase Dashboard Operations

### 5.1 Authentication

- Go to Authentication > Users to manage users
- Disable "Enable email confirmations" for development if needed
- Configure email templates in Authentication > Email Templates

### 5.2 Database

- SQL Editor for running queries
- Table Editor for viewing data
- Authentication > Policies for RLS policies

### 5.3 Storage

- Create bucket `hotel-images` (Phase 2)
- Configure RLS policies on `storage.objects`

### 5.4 Logs

- Database > Logs for query logs
- Auth > Logs for authentication logs

## 6. Role-Based Access

### 6.1 Superadmin

- Access: `/superadmin/`
- Capabilities: Manage all tenants, plans, features, platform settings, audit logs

### 6.2 Tenant Admin (Owner)

- Access: `/admin/`
- Capabilities: Manage own properties, rooms, bookings, amenities, content, branding, staff

### 6.3 Tenant Admin (Admin)

- Access: `/admin/`
- Capabilities: Same as Owner but cannot manage subscription or delete tenant

### 6.4 Clerk

- Access: `/clerk/`
- Capabilities: **Read-only** — view rooms, availability, bookings, guest details

## 7. Public Hotel Website

Each tenant gets a public website at:
- **Subdomain**: `https://{slug}.roomrental.com` (production)
- **Local dev**: `http://localhost:8080/{slug}/` (path-based fallback)

Pages included:
- Homepage with hero, search availability
- Room listings with filters
- Room detail with gallery
- Availability search (check-in/out, guests, rooms)
- Booking form
- Booking confirmation
- About Us, Amenities, Dining, Policies, FAQs, Contact, Location

All content editable via tenant admin dashboard.

## 8. Troubleshooting

| Problem | Solution |
|---------|----------|
| `npm run dev` fails | Check Node.js version (18+), delete `node_modules`, re-run `npm install` |
| Eleventy build errors | Check Liquid syntax in templates, check `.eleventy.js` config |
| Supabase connection fails | Verify `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `.env.local` |
| Session not persisting | Check `SESSION_SECRET` length (32+ chars), cookie settings (Secure requires HTTPS) |
| Cloudflare deploy fails | Check build logs in Cloudflare Dashboard, verify environment variables |
| RLS policy blocks query | Verify user is member of active tenant, check policy syntax in Supabase |
| Migration push fails | Check SQL syntax, verify no destructive changes, check Supabase dashboard for conflicts |

## 9. Useful Commands Reference

```powershell
# Project
npm run dev              # Start dev server
npm run build            # Production build
npm run clean            # Remove public/ directory

# Git
git status               # Working tree status
git log --oneline -10    # Recent commits
git diff                 # Unstaged changes
git diff --cached        # Staged changes

# Supabase
supabase migration new name        # Create migration file
supabase db push                   # Push migrations to remote
supabase migration list            # List migration status
supabase projects list             # List linked projects

# Cloudflare (wrangler)
npx wrangler pages dev public      # Preview Pages Functions locally (experimental)
npx wrangler pages deploy public   # Manual deploy (normally auto on push)
```

## 10. File Locations Quick Reference

| Purpose | Location |
|---------|----------|
| Public hotel templates | `src/public/` |
| Tenant admin templates | `src/admin/` |
| Clerk templates | `src/clerk/` |
| Superadmin templates | `src/superadmin/` |
| Shared layouts | `src/_includes/layout/` |
| UI components | `src/_includes/components/` |
| CSS | `src/assets/css/` |
| JavaScript | `src/assets/js/` |
| API Functions | `functions/api/` |
| Function libraries | `functions/lib/` |
| Database migrations | `supabase/migrations/` |
| Rollback scripts | `supabase/rollback/` |
| Documentation | `docs/` |
| Build output | `public/` (gitignored) |