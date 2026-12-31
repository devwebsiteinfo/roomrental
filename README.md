# RoomRental

Multi-tenant Hotel Booking SaaS Platform

## Overview

RoomRental is a commercial SaaS platform where independent hotel/residency owners can subscribe to manage their properties, rooms, bookings, and public hotel websites.

## Tech Stack

- **Frontend**: Eleventy (11ty) + Liquid templates + Bootstrap 5.2.3
- **Backend**: Cloudflare Pages Functions
- **Database**: Supabase (PostgreSQL 17 + Auth + Storage)
- **Hosting**: Cloudflare Pages

## Project Structure

```
roomrental/
├── src/                    # Eleventy source files
│   ├── _includes/          # Liquid partials & components
│   ├── admin/              # Tenant admin pages
│   ├── clerk/              # Clerk read-only pages
│   ├── superadmin/         # Platform admin pages
│   ├── public/             # Public hotel website pages
│   ├── assets/             # CSS, JS, images
│   └── data/               # Global data files
├── functions/              # Cloudflare Pages Functions
│   ├── api/                # API endpoints
│   └── lib/                # Shared libraries
├── supabase/               # Supabase project
│   ├── migrations/         # SQL migrations
│   └── rollback/           # Rollback scripts
├── docs/                   # Documentation
├── public/                 # Build output (gitignored)
└── package.json
```

## Getting Started

### Prerequisites

- Node.js 18+
- npm 9+
- Supabase CLI (`npm install -g supabase`)
- Cloudflare account

### Installation

```bash
# Clone repository
git clone git@github-devwebsiteinfo:devwebsiteinfo/roomrental.git
cd roomrental

# Install dependencies
npm install

# Configure environment
cp .env.example .env.local
# Edit .env.local with your Supabase credentials

# Start development server
npm run dev
```

### Environment Variables

| Variable | Description |
|----------|-------------|
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_ANON_KEY` | Supabase anonymous key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (Cloudflare secret) |
| `SESSION_SECRET` | 32+ character random string for session encryption |
| `APP_BASE_URL` | Base URL for the application |

### Development

```bash
# Start Eleventy dev server
npm run dev

# Build for production
npm run build

# Preview production build
npx serve public
```

### Database Migrations

```bash
# Create new migration
supabase migration new descriptive_name

# Push to remote Supabase
supabase db push

# List migration status
supabase migration list
```

## Deployment

### Cloudflare Pages

1. Connect GitHub repository to Cloudflare Pages
2. Configure build settings:
   - Build command: `npm run build`
   - Output directory: `public`
   - Root directory: `/`
3. Add environment variables in Cloudflare Dashboard
4. Deploy

### Custom Domains (Future)

For subdomain-based tenant websites:
1. Add wildcard custom hostname: `*.roomrental.com`
2. Configure DNS: CNAME `*.roomrental.com` → `roomrental.pages.dev`

## Architecture

### Multi-Tenancy

- Single database schema with `tenant_id` on all tenant-scoped tables
- Row Level Security (RLS) on every table
- Subdomain-based tenant identification (`{slug}.roomrental.com`)

### Authentication

- Supabase Auth (email/password)
- Encrypted HttpOnly cookie sessions (AES-GCM)
- Service-role key only in Cloudflare secrets

### RBAC

| Role | Scope | Capabilities |
|------|-------|--------------|
| Superadmin | Platform | All tenant management, plans, features |
| Tenant Owner | Own Tenant | Full property/room/booking management |
| Tenant Admin | Own Tenant | Same as Owner minus subscription |
| Clerk | Own Tenant | Read-only access |

## Documentation

- [Architecture](docs/PROJECT_ARCHITECTURE.md)
- [Development Rules](docs/DEVELOPMENT_RULES.md)
- [Developer Notes](docs/DEVELOPER_NOTES.md)
- [How to Use](docs/HOWTOUSEIT.md)
- [Project Status](docs/PROJECT_STATUS.md)
- [Changelog](docs/CHANGELOG.md)

## Current Status

**Version**: v1.00 - Project Foundation Complete

- [x] Eleventy + Liquid + Bootstrap 5.2.3 setup
- [x] Project structure and configuration
- [x] Base layouts and UI components
- [x] Cloudflare Functions structure
- [x] Session handling (AES-GCM cookie)
- [x] Generic data gateway pattern
- [x] All 6 mandatory documentation files

**Next**: Phase 2 - Database schema, migrations, authentication

## License

MIT License - see LICENSE file for details