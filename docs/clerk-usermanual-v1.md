# RoomRental Clerk User Manual v1.0

## Overview

This manual is for **clerks** (front desk staff) of the RoomRental platform. It covers read-only access to bookings, rooms, and availability.

---

## Table of Contents

1. [Getting Started](#getting-started)
2. [Clerk Dashboard](#clerk-dashboard)
3. [Viewing Bookings](#viewing-bookings)
4. [Checking Availability](#checking-availability)
5. [Viewing Rooms](#viewing-rooms)
6. [Today's Activity](#todays-activity)

---

## Getting Started

### Logging In

1. Navigate to `https://your-subdomain.roomrental.com/login` or `https://roomrental.pages.dev/login`
2. Enter your email and password
3. Click **Sign In**
4. You'll be redirected to the clerk dashboard at `/clerk/`

> **Note**: Clerks have **read-only** access. You cannot create, edit, or delete any data. Contact your admin/owner if you need to make changes.

---

## Clerk Dashboard

The dashboard (`/clerk/`) provides a quick overview:

### Room Status Overview
- **Total Rooms** - All rooms in the property
- **Available** - Ready for check-in
- **Occupied** - Currently checked in
- **Maintenance** - Under maintenance
- **Blocked** - Blocked for other reasons

### Today's Activity
- **Check-ins Today** - Guests arriving today
- **Check-outs Today** - Guests departing today

### Quick Actions
- **Check Availability** - Search room availability
- **View Bookings** - See all bookings

---

## Viewing Bookings

Navigate to **Bookings** in the sidebar.

### Booking List
View all bookings with filtering:
- **Status Filter** - Inquiry, Hold, Pending, Confirmed, Cancelled, No-show, Checked-in, Checked-out
- **Property Filter** - Filter by property
- **Room Type Filter** - Filter by room type
- **Date Range** - Filter by check-in/check-out dates
- **Search** - Search by guest name, email, booking reference

### Booking Details

Click on any booking to view:
- **Guest Info** - Name, email, phone, country
- **Stay Details** - Check-in/out dates, nights, guests (adults/children/infants), rooms
- **Room Assignment** - Room number, room type, floor
- **Pricing** - Base price, total amount, currency
- **Status** - Current booking status
- **Special Requests** - Guest requests
- **Payment Status** - Unpaid, Pay at hotel, Partial, Paid, Refunded

> **Note**: Clerks cannot change booking status, assign rooms, or modify bookings. Contact your admin/owner for changes.

---

## Checking Availability

Navigate to **Availability** in the sidebar.

### Searching Availability

1. Select **Check-in Date** and **Check-out Date**
2. Enter **Guests** (Adults, Children, Infants)
3. Enter **Rooms** needed
4. Click **Search Availability**

### Results

View available room types with:
- Room type name and image
- Base price per night
- Maximum occupancy
- Available count
- Bed configuration
- Amenities

Click **Book** on a room type to start a booking (requires admin/owner permissions).

> **Note**: Clerks can view availability but cannot create bookings or holds.

---

## Viewing Rooms

Navigate to **Rooms** in the sidebar.

### Room List

View all rooms with filters:
- **Property** - Select property
- **Room Type** - Filter by room type
- **Status** - Available, Maintenance, Blocked, Unavailable

### Room Details

Click on a room to view:
- Room number, floor
- Room type (name, base price)
- Property name
- Current status
- Notes

> **Note**: Clerks cannot create, edit, or delete rooms.

---

## Today's Activity

The dashboard shows today's activity:

### Check-ins Today
List of guests checking in today:
- Guest name
- Room number
- Check-in time
- Booking reference

### Check-outs Today
List of guests checking out today:
- Guest name
- Room number
- Check-out time
- Booking reference

---

## Permissions Summary

| Feature | Clerk Access |
|---------|--------------|
| Dashboard | ✅ Read |
| Bookings List | ✅ Read |
| Booking Details | ✅ Read |
| Availability Search | ✅ Read |
| Rooms List | ✅ Read |
| Room Details | ✅ Read |
| Check-ins/Check-outs | ✅ Read |
| Create/Edit/Delete | ❌ No Access |
| Reports | ❌ No Access |
| Settings | ❌ No Access |
| Staff Management | ❌ No Access |

---

## Troubleshooting

### Common Issues

| Issue | Solution |
|-------|----------|
| Can't log in | Check email/password, clear browser cache |
| "Access Denied" | You don't have permission for that feature |
| Data not loading | Refresh page, check internet connection |
| Missing data | Contact your admin - data may not exist |

### Getting Help

- Ask your **Admin** or **Owner** for help with permissions
- Contact **Support** at the configured support email
- Check the **Admin Manual** for admin features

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
| Clerk Dashboard | `/clerk/` |
| Bookings | `/clerk/bookings` |
| Availability | `/clerk/availability` |
| Rooms | `/clerk/rooms` |
| Check-ins | `/clerk/check-ins` |
| Check-outs | `/clerk/check-outs` |

---

*Version 1.0 - January 2027*
*RoomRental Platform - Clerk User Manual*