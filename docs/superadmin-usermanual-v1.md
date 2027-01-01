# RoomRental Superadmin User Manual v1.0

## Overview

This manual is for **superadmin users** of the RoomRental platform. It covers how to access the superadmin dashboard, manage tenants, plans, features, and view platform-wide analytics.

---

## Table of Contents

1. [Getting Started](#getting-started)
2. [Superadmin Dashboard](#superadmin-dashboard)
3. [Tenant Management](#tenant-management)
4. [Subscription Plans](#subscription-plans)
5. [Feature Management](#feature-management)
6. [Platform Settings](#platform-settings)
7. [Audit Logs](#audit-logs)
8. [Platform Analytics](#platform-analytics)

---

## Getting Started

### Logging In

1. Navigate to `https://roomrental.pages.dev/superadmin/login` (or `/login` and select "Superadmin" if prompted)
2. Enter your superadmin email and password
3. Click **Sign In**
4. You'll be redirected to the superadmin dashboard at `/superadmin/`

> **Note**: Only users with the `superadmin` role can access the superadmin dashboard. If you don't have access, contact your system administrator.

---

## Superadmin Dashboard

The dashboard (`/superadmin/`) provides an overview of the entire platform:

### Key Metrics
- **Total Tenants** - Total number of registered tenants
- **Active Tenants** - Tenants with `active` status
- **Suspended Tenants** - Tenants with `suspended` status
- **Expired Subscriptions** - Tenants with expired subscriptions
- **Plan Distribution** - Breakdown of tenants by subscription plan
- **Total Properties** - All properties across all tenants
- **Total Rooms** - All rooms across all properties
- **Active Bookings** - Currently confirmed bookings

### Expiry Alerts
Shows tenants whose subscriptions expire within the next 30 days.

### Platform Health
Shows system health indicators (database, auth service, storage, API latency).

---

## Tenant Management

Navigate to **Tenants** in the sidebar to manage all tenants.

### Tenant List
View all tenants with filtering and pagination:
- **Search** - Filter by business name or slug
- **Status Filter** - Filter by Active, Suspended, Cancelled, Trial
- **Plan Filter** - Filter by subscription plan

### Creating a New Tenant

1. Click **New Tenant** button
2. Fill in the required fields:
   - **Business Name** - Legal business name
   - **Slug** - Lowercase, alphanumeric with hyphens (used for subdomain: `slug.roomrental.com`)
   - **Owner Email** - Email for the tenant owner account
   - **Owner Password** - Minimum 8 characters
   - **Owner Name** - Full name of the owner
   - **Plan** - Select subscription plan (Basic or Premium)
3. Click **Create Tenant**

> **Note**: The system automatically creates the owner user account and assigns them the `owner` role for the new tenant.

### Managing Existing Tenants

Click on a tenant row to view details, or use the **Actions** menu:
- **View** - View detailed tenant information including members, properties, and audit logs
- **Edit** - Update tenant status, limits, plan, payment info
- **Deactivate** - Suspend tenant (sets status to `suspended`)

### Tenant Details View

The tenant detail modal shows:
- **Basic Info** - Business name, slug, status, creation date
- **Subscription** - Plan details, status, payment info, expiry date
- **Members** - All tenant members with roles
- **Properties** - List of properties with status
- **Recent Activity** - Recent audit log entries

---

## Subscription Plans

Navigate to **Plans** in the sidebar to manage subscription plans.

### Plan List
View all plans with:
- Name, description, price, currency, billing period
- Limits (max properties, rooms, bookings/month)
- Feature flags (advanced pricing, multiple properties, custom domain, reporting, API access)
- Active status

### Creating a Plan

1. Click **New Plan**
2. Fill in:
   - Name, description
   - Price, currency, billing period (monthly/yearly)
   - Limits (max properties, rooms, bookings/month)
   - Feature flags
2. Click **Create Plan**

### Editing a Plan

Click **Edit** on any plan to modify:
- Name, description, price, currency, billing period
- Limits and feature flags
- Active status

### Deleting a Plan

Click **Delete** on a plan. **Cannot delete if tenants are using the plan.**

---

## Feature Management

Navigate to **Features** in the sidebar to manage the feature catalog and plan entitlements.

### Feature List
View all features with:
- Key, name, description, category
- Active status
- Plan assignments (which plans have this feature enabled)

### Creating a Feature

1. Click **New Feature**
2. Enter:
   - Key (lowercase with underscores, e.g., `advanced_pricing`)
   - Name, description, category
2. Click **Create Feature**

### Assigning Features to Plans

1. Click **Assign** on a feature
2. Select plan, enable/disable, set limit value
2. Click **Assign**

### Tenant Feature Overrides

Superadmins can override feature entitlements for specific tenants:
1. Click **Override** on a feature
2. Select tenant, enable/disable, set custom limit
2. Click **Override**

---

## Platform Settings

Navigate to **Settings** in the sidebar (or `/superadmin/settings`).

### Platform Configuration

Configure platform-wide settings:
- **Platform Name** - Display name for the platform
- **Support Email** - Contact email for support
- **Brand Logo URL** - HTTPS URL for platform logo

### Platform Announcements

View and manage system-wide announcements (if implemented).

---

## Audit Logs

Navigate to **Audit Logs** in the sidebar (or `/superadmin/audit`).

### Audit Log View

View all platform activity with filters:
- **Action** - Filter by action name (e.g., `tenant.create`, `booking.update`)
- **Entity Type** - Filter by entity type (tenant, property, booking, etc.)
- **Tenant** - Filter by tenant slug or ID
- **Date Range** - Implicit via pagination

### Log Details

Click **View** on any log entry to see:
- Action, entity type, entity ID
- User who performed the action
- Tenant context
- Timestamp, IP address, user agent
- Full old and new data (JSON)

---

## Platform Analytics

Navigate to **Analytics** in the sidebar (or `/superadmin/analytics`).

> **Note**: The Analytics page is a work in progress. Some reports may show "Coming soon" or require the `feat_reporting` entitlement.

### Report Types

1. **Occupancy Report** - Daily/weekly/monthly occupancy rates, room counts, revenue
2. **Revenue Report** - Daily/weekly/monthly revenue breakdown, booking counts
3. **Bookings Report** - Booking counts by status, revenue per day/week/month

### Generating Reports

1. Select **Report Type** (Occupancy, Revenue, Bookings)
2. Select **Property** (optional - filter by property)
3. Set **Date From** and **Date To**
3. Select **Group By** (Day, Week, Month)
4. Click **Generate Report**

### Report Features

- **Summary Cards** - Key metrics at a glance
- **Paginated Table** - Daily/weekly/monthly breakdown
- **Pagination** - Navigate through results
- **CSV Export** - Download report data as CSV

### Feature Not Available

If you see "Reporting feature not available on your plan", the platform superadmin needs to enable the `reporting` feature for your tenant (or the platform admin needs to enable it globally).

---

## Troubleshooting

### Common Issues

| Issue | Solution |
|-------|----------|
| Can't access superadmin dashboard | Verify your user has `superadmin` role in `super_admins` table |
| "Feature not available" on reports | Enable `feat_reporting` in tenant feature overrides or plan |
| Can't create tenant | Check slug uniqueness, email format, password length |
| Logout not working | Clear browser cookies, try `/login` directly |

### Getting Help

- Check the **Admin User Manual** for tenant admin features
- Check the **Clerk User Manual** for clerk features
- Contact platform support at the configured support email

---

## Appendix: Quick Reference

### Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl/Cmd + K` | Focus search |
| `Escape` | Close modal |
| `Enter` | Submit form |

### Useful URLs

| Page | URL |
|------|-----|
| Superadmin Dashboard | `/superadmin/` |
| Tenant Management | `/superadmin/tenants` |
| Plans | `/superadmin/plans` |
| Features | `/superadmin/features` |
| Platform Settings | `/superadmin/settings` |
| Audit Logs | `/superadmin/audit` |
| Analytics | `/superadmin/analytics` |

---

*Version 1.0 - January 2027*
*RoomRental Platform - Superadmin User Manual*