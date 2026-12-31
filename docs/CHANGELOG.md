# CHANGELOG

## v1.00 — 31 December 2026 (Initial Project Foundation)

- Project structure initialized with Eleventy + Liquid + Bootstrap 5.2.3
- Directory structure created for multi-tenant SaaS (src/, functions/, docs/, supabase/)
- Configuration files: package.json, .eleventy.js, .gitignore, .env.example, wrangler.toml
- Documentation foundation: all 6 mandatory docs files created
  - PROJECT_ARCHITECTURE.md — Architecture overview, database design, API endpoints, RBAC
  - DEVELOPMENT_RULES.md — Coding standards, security requirements, Git workflow, migration rules
  - CHANGELOG.md — This file
  - DEVELOPER_NOTES.md — Technical decisions, implementation details, known issues
  - HOWTOUSEIT.md — User guide for development and deployment
  - PROJECT_STATUS.md — Current status, completed/pending modules, known issues
- Base Liquid layouts: base.liquid (public), admin.liquid (tenant admin), superadmin.liquid (platform admin)
- Reusable UI components: navbar, sidebar, card, table, modal, toast, form
- Asset structure: CSS (main, admin, public), JS (api-client, auth, utils placeholders)
- Cloudflare Pages Functions structure: _middleware.js, session.js, API route organization
- Supabase session handling adapted from invoice project (AES-GCM encrypted HttpOnly cookie)
- Generic data gateway pattern (allow-listed tables/RPCs with anon key + user token)
- Git repository configured with remote github-devwebsiteinfo, branch main
- Initial commit pushed to GitHub

### Database
- No migrations in Phase 1. Database schema work begins in Phase 2.

### Security
- Session cookie: AES-GCM encrypted, HttpOnly, Secure, SameSite=Strict, 30-day expiry
- Service-role key server-only (Cloudflare secrets)
- RLS-enforced data gateway pattern established
- Input validation and output encoding conventions documented

### Testing
- Eleventy build verified: `npm run build` outputs to `public/`
- Development server tested: `npm run dev` serves on localhost:8080
- Placeholder public page and admin page render correctly

### Git
- Commit: v1.00 - Initial project foundation and documentation
- Branch: main
- Push: Verified successful to github-devwebsiteinfo

### Documentation
- All 6 mandatory docs files created and populated
- PROJECT_ARCHITECTURE.md reflects approved architectural decisions
- DEVELOPMENT_RULES.md establishes coding and security standards
- DEVELOPER_NOTES.md records Phase 1 decisions
- HOWTOUSEIT.md provides setup and development instructions
- PROJECT_STATUS.md tracks v1.00 completion

### Pending Issues
- Database schema not yet implemented (Phase 2)
- Authentication endpoints not yet implemented (Phase 2)
- Public hotel website templates are placeholders (Phase 6)
- Admin dashboards are placeholders (Phase 7)
- No automated tests yet

### Next Milestone
Phase 2: Supabase migrations, core database schema, tenant model, user model, RBAC, RLS, authentication.