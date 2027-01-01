# RoomRental Admin User Manual v1.0

## Overview

This manual is for **tenant administrators** (owners and admins) of the RoomRental platform. It covers how to access the admin dashboard and manage all aspects of your hotel/residency business.

---

## Table of Contents

1. [Getting Started](#getting-started)
2. [Admin Dashboard](#admin-dashboard)
3. [Property Management](#property-management)
4. [Room Type Management](#room-type-management)
5. [Room Inventory](#room-inventory)
6. [Amenities Management](#amenities-management)
9. [Content Management](#content-management)
10. [Branding](#branding)
10. [Pricing & Additional Charges](#pricing--additional-charges)
11. [Staff Management](#staff-management)
12. [Reports](#reports)
13. [Settings](#settings)

---

## Getting Started

### Logging In

1. Navigate to `https://your-subdomain.roomrental.com/login` or `https://roomrental.pages.dev/login`
2. Enter your email and password
3. Click **Sign In**
4. You'll be redirected to the admin dashboard at `/admin/`

> **Note**: Your access level depends on your role:
> - **Owner** - Full access to all features
> - **Admin** - Full access except owner-only actions
> - **Clerk** - Read-only access to bookings, rooms, availability

---

## Admin Dashboard

The dashboard (`/admin/`) provides an overview of your property:

### Key Metrics
- **Total Properties** - Number of properties under your tenant
- **Total Rooms** - All rooms across all properties
- **Active Bookings** - Currently confirmed bookings
- **Monthly Revenue** - Revenue for the current month

### Quick Actions
- **Check Availability** - Quick link to availability search
- **New Booking** - Create a new booking
- **New Property** - Add a new property (if permitted by plan)

### Recent Activity
- Recent bookings with status
- Upcoming check-ins/check-outs
- System notifications

---

## Property Management

Navigate to **Properties** in the sidebar to manage your hotel/residency properties.

### Property List
View all properties with:
- Name, slug, type, status
- Room type count, room count
- City, country
- Created date

### Creating a New Property

1. Click **New Property**
2. Fill in required fields:
   - **Name** - Property name (e.g., "Grand Hotel")
   - **Slug** - URL-friendly identifier (lowercase, hyphens only)
   - **Property Type** - Hotel, Resort, Apartment, Hostel, Guest House, Other
   - **Status** - Active/Inactive
3. Optional fields:
   - Description, address, contact info
   - Check-in/out times (default 14:00/11:00)
   - Images (URLs)
   - Policies (JSON)
4. Click **Create Property**

> **Note**: The number of properties you can create depends on your subscription plan.

### Managing Properties

Click **Edit** on any property to update:
- Basic info (name, type, status)
- Address and contact details
- Check-in/out times
- Images and gallery
- Policies (JSON format)

### Deactivating a Property

1. Click **Deactivate** on the property
2. Confirm deactivation
> **Note**: Cannot deactivate if there are active rooms. Deactivate rooms first.

---

## Room Type Management

Navigate to **Room Types** in the sidebar (or via a property's detail page).

### Room Type List
View all room types for a property with:
- Name, base price, currency
- Max occupancy, bed configuration
- Room count, active status
- Sort order

### Creating a Room Type

1. Select a property from the dropdown
2. Click **New Room Type**
3. Fill in:
   - **Name** - e.g., "Deluxe King Room"
   - **Base Price** - Nightly rate
   - **Currency** - INR, USD, EUR, etc.
   - **Max Adults/Children/Infants** - Capacity limits
   - **Max Occupancy** - Total guests
   - **Bed Configuration** - e.g., "1 King", "2 Twin"
   - **Room Size** - Square feet
   - **Number of Beds**
   - **Extra Bed** - Available? Charge?
   - **Child/Infant Policy** - Text descriptions
   - **Images** - URLs (one per line)
   - **Amenities** - Select from available amenities
4. Click **Create Room Type**

### Managing Room Types

- **Edit** - Update any field
- **Deactivate** - Set inactive (cannot delete if rooms exist)
- **Delete** - Only if no rooms exist for this type

---

## Room Inventory

Navigate to **Rooms** in the sidebar (or via a property's detail page).

### Room List
View actual room inventory:
- Room number, room type, floor
- Status (available, maintenance, blocked, unavailable)
- Room type details (name, base price)

### Adding a Room

1. Select a property
2. Click **New Room**
3. Enter:
   - **Room Number** - Unique within property (e.g., "101", "201A")
   - **Room Type** - Select from property's room types
   - **Floor** - Optional
   - **Status** - Available/Maintenance/Blocked/Unavailable
   - **Notes** - Internal notes
2. Click **Create Room**

### Managing Rooms

- **Edit** - Change room number, type, floor, status, notes
- **Delete** - Only if no active bookings exist

> **Note**: Room numbers must be unique within a property.

---

## Amenities Management

Navigate to **Amenities** in the sidebar.

### Amenity Categories
- **Global** - Platform-wide (read-only for tenants)
- **Tenant Custom** - Created by you, editable

### Categories
- Create/edit/delete tenant-specific categories
- Assign icons and sort order
- Global categories are read-only

### Amenities
- Create tenant-specific amenities
- Assign to categories
- Mark as featured
- Set icon (Bootstrap Icons class, e.g., `bi bi-wifi`)

### Property Amenities
1. Select a property
2. Click **Attach Amenities**
3. Select amenities (filter by category, search)
4. Mark as featured
3. Save

### Room Type Amenities
1. Select a room type
2. Click **Attach Amenities**
3. Select amenities
3. Save

---

## Content Management

Navigate to **Content** in the sidebar.

### Content Blocks
Manage all content for your hotel website:
- **Key** - Unique identifier (lowercase, underscores, e.g., `homepage_hero`, `about_us`)
- **Title** - Display title
- **Content** - HTML, Markdown, or Plain text
- **Content Type** - html, markdown, plain
- **Locale** - en, hi, es, fr
- **Property** - Global (no property) or specific property
- **Published** - Visible on public site
- **Sort Order** - Display order

### Common Content Keys

| Key | Purpose | Type |
|-----|---------|------|
| `homepage_hero` | Homepage hero section | html |
| `about_us` | About Us page | html |
| `cancellation_policy` | Cancellation policy | html |
| `privacy_policy` | Privacy policy | html |
| `terms_conditions` | Terms & conditions | html |
| `faqs` | FAQs page | html |
| `dining_info` | Dining information | html |
| `directions` | Directions/location | html |
| `check_in_out` | Check-in/out info | html |
| `house_rules` | House rules | html |
| `amenities_list` | Amenities page | html |
| `room_features` | Room features | html |
| `gallery_images` | Gallery images | html |
| `testimonials` | Guest testimonials | html |
| `contact_info` | Contact information | html |
| `social_links` | Social media links | html |

### Creating Content

1. Click **New Content Block**
2. Enter:
   - **Key** - Lowercase with underscores (required)
   - **Title** - Display title
   - **Content** - Main content (HTML/Markdown/plain)
   - **Type** - html, markdown, plain
   - **Locale** - en, hi, es, fr
   - **Property** - Specific property or global
   - **Published** - Visible on public site
   - **Sort Order** - Display order
3. Click **Create**

> **Note**: HTML content is sanitized server-side for security.

---

## Branding

Navigate to **Branding** in the sidebar.

### Tenant Branding (Global)

Configure branding applied to all properties:
- **Logo URL** - Main logo (SVG/PNG, ~200x60px)
- **Favicon URL** - Favicon (32x32px)
- **Colors** - Primary, secondary, accent (color picker + hex)
- **Font Family** - Web-safe or Google Font name
- **Hero Image** - Background image for hero sections
- **Footer Text** - Footer copyright/text
- **Contact Info** - JSON object (phone, email, address)
- **Social Links** - JSON object (Facebook, Instagram, Twitter, etc.)

### Property Branding Override

1. Select a property from the dropdown
2. Override specific branding for that property
3. Click **Save Property Branding**
3. Click **Clear Override** to revert to tenant defaults

### Live Preview

Colors update in real-time as you pick them.

---

## Pricing & Additional Charges

Navigate to **Pricing** in the sidebar.

### Pricing Rules

Create dynamic pricing rules:

| Rule Type | Description |
|-----------|-------------|
| **Seasonal** | Date range with price adjustment |
| **Weekend** | Specific days of week |
| **Date Specific** | Single date or range |
| **Special Date** | Single special date (holiday, event) |

**Adjustment Types:**
- **Fixed** - Add/subtract fixed amount (₹)
- **Percentage** - Add/subtract percentage (%)
- **Multiplier** - Multiply base price (×)

### Creating a Pricing Rule

1. Click **New Pricing Rule**
2. Select property
3. Enter:
   - **Name** - e.g., "Summer Peak"
   - **Rule Type** - seasonal/weekend/date_specific/special_date
   - **Adjustment Type** - fixed/percentage/multiplier
   - **Adjustment Value** - Amount/percentage/multiplier
   - **Priority** - Higher = applied first
   - **Dates/Days** - Based on rule type
4. Click **Create**

### Additional Charges

Configure extra charges per property:

| Charge Type | Description |
|-------------|-------------|
| Extra Bed | Additional bed in room |
| Breakfast | Breakfast per person |
| Early Check-in | Early arrival |
| Late Checkout | Late departure |
| Cot | Baby cot |
| Airport Transfer | Airport shuttle |
| Spa | Spa services |
| Laundry | Laundry service |
| Parking | Parking fee |
| WiFi | Premium WiFi |
| Other | Custom charge |

**Options:**
- Taxable (adds tax)
- Per Night (charged per night)
- Per Room (charged per room)
- Per Guest (charged per guest)

---

## Staff Management

Navigate to **Staff** in the sidebar.

### Staff List
View all staff members:
- Name, email, role, status
- Join date

### Roles

| Role | Permissions |
|------|-------------|
| **Owner** | Full access, can create other owners |
| **Admin** | Full access except owner management |
| **Clerk** | Read-only: bookings, rooms, availability |

### Inviting Staff

1. Click **Invite Staff**
2. Enter:
   - Email, full name
   - Role (owner/admin/clerk - based on your permissions)
   - Password (optional - auto-generated if blank)
   - Send invitation email
2. Click **Invite**

### Managing Staff

- **Edit** - Change role, activate/deactivate
- **Deactivate** - Set inactive (cannot deactivate yourself or last owner)

---

## Reports

Navigate to **Reports** in the sidebar.

> **Note**: Reports require the `feat_reporting` entitlement. If not available, you'll see "Reporting feature not available on your plan".

### Report Types

1. **Occupancy Report** - Room occupancy rates, availability, revenue
2. **Revenue Report** - Room revenue, additional charges, taxes, total revenue
3. **Bookings Report** - Booking counts by status, revenue

### Generating Reports

1. Select **Report Type** (Occupancy/Revenue/Bookings)
2. Select **Property** (optional)
3. Set **Date From** and **Date To**
3. Select **Group By** (Day/Week/Month)
4. Click **Generate Report**

### Report Features

- **Summary Cards** - Key metrics
- **Paginated Table** - Daily/weekly/monthly breakdown
- **CSV Export** - Download data as CSV
- **Group By** - Day, Week, Month

---

## Settings

Navigate to **Settings** in the sidebar.

### Hold Duration

Configure how long a room is held during booking:
- **Hold Duration** - Minutes (5-60, default 10)

### Default Check-in/out Times

Set default times for new properties:
- **Check-in** - Default 14:00 (configurable per property)
- **Check-out** - Default 11:00 (configurable per property)

---

## Troubleshooting

### Common Issues

| Issue | Solution |
|-------|----------|
| Can't access admin dashboard | Verify you have `owner` or `admin` role |
| "Feature not available" on reports | Upgrade plan to include `feat_reporting` |
| Can't create property | Check plan limit (`max_properties`) |
| Can't create room type | Check plan limit (`max_rooms`) |
| Login failed | Check email/password, clear browser cache |
| Changes not saving | Check internet connection, try again |

### Plan Limits

| Plan | Properties | Rooms | Bookings/Month | Features |
|------|------------|-------|----------------|----------|
| Basic | 1 | 20 | 100 | Basic only |
| Premium | 5 | 100 | 1000 | All features |

### Getting Help

- Check the **Clerk Manual** for read-only features
- Check the **Superadmin Manual** for platform-wide features
- Contact support at the configured support email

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
| Admin Dashboard | `/admin/` |
| Properties | `/admin/properties` |
| Room Types | `/admin/room-types` (via property) |
| Rooms | `/admin/rooms` (via property) |
| Amenities | `/admin/amenities` |
| Content | `/admin/content` |
| Branding | `/admin/branding` |
| Pricing | `/admin/pricing` |
| Staff | `/admin/staff` |
| Reports | `/admin/reports` |
| Settings | `/admin/settings` |

---

*Version 1.0 - January 2027*
*RoomRental Platform - Admin User Manual*