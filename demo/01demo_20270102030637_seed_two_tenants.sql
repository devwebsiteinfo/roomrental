-- Demo Seed: Two Tenants (Demo Hotel Alpha & Demo Hotel Beta)
-- Created: 2027-01-02
-- Description: Seed two demo tenants with properties, room types, rooms, content blocks, and branding

-- ============================================================================
-- 1. TENANTS
-- ============================================================================

-- Demo Hotel Alpha (Standard plan - 00000000-0000-0000-0000-000000000004)
INSERT INTO tenants (
    id,
    business_name,
    slug,
    status,
    plan_id,
    plan_start_date,
    plan_end_date,
    plan_status,
    payment_status,
    payment_received_date,
    payment_method,
    payment_reference,
    payment_notes,
    subscription_plan_name,
    max_properties,
    max_rooms,
    max_bookings_monthly,
    feat_advanced_pricing,
    feat_multiple_properties,
    feat_custom_domain,
    feat_reporting,
    feat_api_access
) VALUES (
    gen_random_uuid(),
    'Demo Hotel Alpha',
    'demo-hotel-alpha',
    'active',
    '00000000-0000-0000-0000-000000000004', -- Standard plan
    '2027-01-02',
    '2027-02-01',
    'active',
    'paid',
    '2027-01-02',
    'manual',
    'DEMO-ALPHA-001',
    'Demo data — created for end-to-end testing',
    'Standard',
    3,
    50,
    500,
    true,
    true,
    false,
    true,
    false
) ON CONFLICT (slug) DO NOTHING;

-- Demo Hotel Beta (Elite plan - 00000000-0000-0000-0000-000000000005)
INSERT INTO tenants (
    id,
    business_name,
    slug,
    status,
    plan_id,
    plan_start_date,
    plan_end_date,
    plan_status,
    payment_status,
    payment_received_date,
    payment_method,
    payment_reference,
    payment_notes,
    subscription_plan_name,
    max_properties,
    max_rooms,
    max_bookings_monthly,
    feat_advanced_pricing,
    feat_multiple_properties,
    feat_custom_domain,
    feat_reporting,
    feat_api_access
) VALUES (
    gen_random_uuid(),
    'Demo Hotel Beta',
    'demo-hotel-beta',
    'active',
    '00000000-0000-0000-0000-000000000005', -- Elite plan
    '2027-01-02',
    '2027-02-01',
    'active',
    'paid',
    '2027-01-02',
    'manual',
    'DEMO-BETA-001',
    'Demo data — created for end-to-end testing',
    'Elite',
    5,
    100,
    2000,
    true,
    true,
    true,
    true,
    true
) ON CONFLICT (slug) DO NOTHING;

-- ============================================================================
-- 2. PROPERTIES
-- ============================================================================

-- Alpha Property (Chennai, Tamil Nadu)
INSERT INTO properties (
    id,
    tenant_id,
    name,
    slug,
    description,
    property_type,
    city,
    state,
    country,
    address_line1,
    address_line2,
    pincode,
    latitude,
    longitude,
    google_maps_url,
    contact_phone,
    contact_email,
    check_in_time,
    check_out_time,
    status
) VALUES (
    gen_random_uuid(),
    (SELECT id FROM tenants WHERE slug = 'demo-hotel-alpha'),
    'Demo Hotel Alpha Main',
    'demo-hotel-alpha-main',
    'Premium hotel in the heart of Chennai with modern amenities and exceptional service.',
    'hotel',
    'Chennai',
    'Tamil Nadu',
    'India',
    '123 Anna Salai',
    'Thousand Lights',
    '600006',
    13.0674,
    80.2376,
    'https://maps.google.com/?q=13.0674,80.2376',
    '+91 9999999999',
    'demo-alpha@hotel.test',
    '14:00',
    '11:00',
    'active'
) ON CONFLICT (tenant_id, slug) DO NOTHING;

-- Beta Property (Madurai, Tamil Nadu)
INSERT INTO properties (
    id,
    tenant_id,
    name,
    slug,
    description,
    property_type,
    city,
    state,
    country,
    address_line1,
    address_line2,
    pincode,
    latitude,
    longitude,
    google_maps_url,
    contact_phone,
    contact_email,
    check_in_time,
    check_out_time,
    status
) VALUES (
    gen_random_uuid(),
    (SELECT id FROM tenants WHERE slug = 'demo-hotel-beta'),
    'Demo Hotel Beta Main',
    'demo-hotel-beta-main',
    'Comfortable hotel in historic Madurai offering great value and traditional hospitality.',
    'hotel',
    'Madurai',
    'Tamil Nadu',
    'India',
    '456 West Veli Street',
    'Near Meenakshi Temple',
    '625001',
    9.9252,
    78.1198,
    'https://maps.google.com/?q=9.9252,78.1198',
    '+91 9888888888',
    'demo-beta@hotel.test',
    '14:00',
    '11:00',
    'active'
) ON CONFLICT (tenant_id, slug) DO NOTHING;

-- ============================================================================
-- 3. ROOM TYPES
-- ============================================================================

-- Alpha Standard Room
INSERT INTO room_types (
    id,
    property_id,
    name,
    description,
    base_price,
    currency,
    max_adults,
    max_children,
    max_infants,
    max_occupancy,
    is_active,
    sort_order
) VALUES (
    gen_random_uuid(),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main'),
    'Standard Room',
    'Comfortable standard room with modern amenities.',
    2500,
    'INR',
    2,
    1,
    1,
    4,
    true,
    1
) ON CONFLICT DO NOTHING;

-- Alpha Deluxe Room
INSERT INTO room_types (
    id,
    property_id,
    name,
    description,
    base_price,
    currency,
    max_adults,
    max_children,
    max_infants,
    max_occupancy,
    is_active,
    sort_order
) VALUES (
    gen_random_uuid(),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main'),
    'Deluxe Room',
    'Spacious deluxe room with premium amenities and city view.',
    4000,
    'INR',
    3,
    2,
    1,
    5,
    true,
    2
) ON CONFLICT DO NOTHING;

-- Beta Standard Room
INSERT INTO room_types (
    id,
    property_id,
    name,
    description,
    base_price,
    currency,
    max_adults,
    max_children,
    max_infants,
    max_occupancy,
    is_active,
    sort_order
) VALUES (
    gen_random_uuid(),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-beta-main'),
    'Standard Room',
    'Clean and comfortable standard room with essential amenities.',
    2000,
    'INR',
    2,
    1,
    1,
    4,
    true,
    1
) ON CONFLICT DO NOTHING;

-- ============================================================================
-- 4. ROOMS
-- ============================================================================

-- Alpha Standard Room - 101, 102, 103 (floor 1)
INSERT INTO rooms (id, property_id, room_type_id, room_number, floor, status)
SELECT gen_random_uuid(),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main'),
    (SELECT id FROM room_types WHERE property_id = (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main') AND name = 'Standard Room'),
    '101', 1, 'available'
WHERE NOT EXISTS (SELECT 1 FROM rooms WHERE property_id = (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main') AND room_number = '101');

INSERT INTO rooms (id, property_id, room_type_id, room_number, floor, status)
SELECT gen_random_uuid(),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main'),
    (SELECT id FROM room_types WHERE property_id = (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main') AND name = 'Standard Room'),
    '102', 1, 'available'
WHERE NOT EXISTS (SELECT 1 FROM rooms WHERE property_id = (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main') AND room_number = '102');

INSERT INTO rooms (id, property_id, room_type_id, room_number, floor, status)
SELECT gen_random_uuid(),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main'),
    (SELECT id FROM room_types WHERE property_id = (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main') AND name = 'Standard Room'),
    '103', 1, 'available'
WHERE NOT EXISTS (SELECT 1 FROM rooms WHERE property_id = (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main') AND room_number = '103');

-- Alpha Deluxe Room - 201, 202 (floor 2)
INSERT INTO rooms (id, property_id, room_type_id, room_number, floor, status)
SELECT gen_random_uuid(),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main'),
    (SELECT id FROM room_types WHERE property_id = (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main') AND name = 'Deluxe Room'),
    '201', 2, 'available'
WHERE NOT EXISTS (SELECT 1 FROM rooms WHERE property_id = (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main') AND room_number = '201');

INSERT INTO rooms (id, property_id, room_type_id, room_number, floor, status)
SELECT gen_random_uuid(),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main'),
    (SELECT id FROM room_types WHERE property_id = (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main') AND name = 'Deluxe Room'),
    '202', 2, 'available'
WHERE NOT EXISTS (SELECT 1 FROM rooms WHERE property_id = (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main') AND room_number = '202');

-- Beta Standard Room - 1001, 1002 (floor 1)
INSERT INTO rooms (id, property_id, room_type_id, room_number, floor, status)
SELECT gen_random_uuid(),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-beta-main'),
    (SELECT id FROM room_types WHERE property_id = (SELECT id FROM properties WHERE slug = 'demo-hotel-beta-main') AND name = 'Standard Room'),
    '1001', 1, 'available'
WHERE NOT EXISTS (SELECT 1 FROM rooms WHERE property_id = (SELECT id FROM properties WHERE slug = 'demo-hotel-beta-main') AND room_number = '1001');

INSERT INTO rooms (id, property_id, room_type_id, room_number, floor, status)
SELECT gen_random_uuid(),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-beta-main'),
    (SELECT id FROM room_types WHERE property_id = (SELECT id FROM properties WHERE slug = 'demo-hotel-beta-main') AND name = 'Standard Room'),
    '1002', 1, 'available'
WHERE NOT EXISTS (SELECT 1 FROM rooms WHERE property_id = (SELECT id FROM properties WHERE slug = 'demo-hotel-beta-main') AND room_number = '1002');

-- ============================================================================
-- 5. CONTENT BLOCKS (6 per tenant)
-- ============================================================================

-- Alpha Content Blocks
INSERT INTO content_blocks (tenant_id, property_id, key, title, content, content_type, is_published, sort_order) VALUES
(
    (SELECT id FROM tenants WHERE slug = 'demo-hotel-alpha'),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main'),
    'about_us',
    'About Us',
    '<p>Welcome to Demo Hotel Alpha, your premier destination in Chennai. Located in the heart of the city on Anna Salai, we offer modern comfort with traditional Tamil hospitality. Our hotel features well-appointed rooms, a multi-cuisine restaurant, and easy access to Chennai''s major business districts and tourist attractions.</p><p>Whether you''re visiting for business or leisure, our dedicated team ensures a memorable stay with personalized service and attention to detail.</p>',
    'html',
    true,
    1
),
(
    (SELECT id FROM tenants WHERE slug = 'demo-hotel-alpha'),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main'),
    'homepage_description',
    'Homepage Description',
    '<p>Experience comfort and convenience at Demo Hotel Alpha, Chennai''s premier business and leisure hotel. Book your stay today!</p>',
    'html',
    true,
    2
),
(
    (SELECT id FROM tenants WHERE slug = 'demo-hotel-alpha'),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main'),
    'faqs',
    'Frequently Asked Questions',
    '[{"question": "What are the check-in and check-out times?", "answer": "Check-in is at 2:00 PM and check-out is at 11:00 AM. Early check-in and late check-out are subject to availability and may incur additional charges."}, {"question": "Is parking available?", "answer": "Yes, we offer complimentary parking for all guests with 24/7 security monitoring."}, {"question": "Do you offer airport transfer?", "answer": "Airport transfer can be arranged at an additional cost. Please contact our front desk at least 24 hours in advance."}]',
    'json',
    true,
    3
),
(
    (SELECT id FROM tenants WHERE slug = 'demo-hotel-alpha'),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main'),
    'policies',
    'Hotel Policies',
    '<p><strong>Cancellation Policy:</strong> Free cancellation up to 24 hours before check-in. Late cancellations incur one night charge.</p><p><strong>Children Policy:</strong> Children under 5 stay free with existing bedding. Extra beds available at additional cost.</p><p><strong>Pet Policy:</strong> Pets are not allowed except service animals with documentation.</p><p><strong>Smoking Policy:</strong> All rooms are non-smoking. Designated smoking area available outdoors.</p>',
    'html',
    true,
    4
),
(
    (SELECT id FROM tenants WHERE slug = 'demo-hotel-alpha'),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main'),
    'dining',
    'Dining Options',
    '<p><strong>Spice Garden Restaurant:</strong> Multi-cuisine restaurant serving North Indian, South Indian, Chinese, and Continental dishes. Open 7:00 AM - 11:00 PM.</p><p><strong>Coffee Shop:</strong> Light snacks, beverages, and pastries. Open 24 hours.</p><p><strong>Room Service:</strong> Available 24/7 with a selection from our restaurant menu.</p>',
    'html',
    true,
    5
),
(
    (SELECT id FROM tenants WHERE slug = 'demo-hotel-alpha'),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main'),
    'directions',
    'Directions',
    '<p><strong>From Chennai Airport (MAA):</strong> 18 km, approximately 45 minutes via Grand Southern Trunk Road.</p><p><strong>From Chennai Central Railway Station:</strong> 5 km, approximately 15 minutes via Poonamallee High Road.</p><p><strong>From CMBT Bus Terminus:</strong> 12 km, approximately 30 minutes via Inner Ring Road.</p><p><strong>Nearby Landmarks:</strong> Thousand Lights Metro Station (500m), Spencer Plaza (1km), Marina Beach (4km).</p>',
    'html',
    true,
    6
) ON CONFLICT (tenant_id, property_id, key, locale) DO NOTHING;

-- Beta Content Blocks
INSERT INTO content_blocks (tenant_id, property_id, key, title, content, content_type, is_published, sort_order) VALUES
(
    (SELECT id FROM tenants WHERE slug = 'demo-hotel-beta'),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-beta-main'),
    'about_us',
    'About Us',
    '<p>Welcome to Demo Hotel Beta, ideally located in the temple city of Madurai. Situated near the iconic Meenakshi Temple, our hotel offers a perfect blend of comfort and cultural immersion. Experience the rich heritage of Madurai while enjoying modern amenities and warm hospitality.</p><p>Our hotel serves as an excellent base for exploring Madurai''s historic temples, palaces, and vibrant markets.</p>',
    'html',
    true,
    1
),
(
    (SELECT id FROM tenants WHERE slug = 'demo-hotel-beta'),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-beta-main'),
    'homepage_description',
    'Homepage Description',
    '<p>Stay in the heart of Madurai at Demo Hotel Beta. Comfortable rooms, great location, and authentic Tamil hospitality. Book now!</p>',
    'html',
    true,
    2
),
(
    (SELECT id FROM tenants WHERE slug = 'demo-hotel-beta'),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-beta-main'),
    'faqs',
    'Frequently Asked Questions',
    '[{"question": "What are the check-in and check-out times?", "answer": "Check-in is at 2:00 PM and check-out is at 11:00 AM. Early check-in and late check-out are subject to availability."}, {"question": "Is the temple within walking distance?", "answer": "Yes, Meenakshi Temple is approximately 500 meters from the hotel, a 5-minute walk."}, {"question": "Do you provide temple visit assistance?", "answer": "Our concierge can arrange guided temple visits and special darshan tickets upon request."}]',
    'json',
    true,
    3
),
(
    (SELECT id FROM tenants WHERE slug = 'demo-hotel-beta'),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-beta-main'),
    'policies',
    'Hotel Policies',
    '<p><strong>Cancellation Policy:</strong> Free cancellation up to 24 hours before check-in. Late cancellations incur one night charge.</p><p><strong>Children Policy:</strong> Children under 6 stay free with existing bedding. Extra beds available at additional cost.</p><p><strong>Pet Policy:</strong> Pets are not allowed.</p><p><strong>Smoking Policy:</strong> All rooms are non-smoking. Designated smoking area available on the terrace.</p>',
    'html',
    true,
    4
),
(
    (SELECT id FROM tenants WHERE slug = 'demo-hotel-beta'),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-beta-main'),
    'dining',
    'Dining Options',
    '<p><strong>Temple View Restaurant:</strong> Authentic South Indian vegetarian cuisine with thalis, dosas, and local specialties. Open 7:00 AM - 10:00 PM.</p><p><strong>Rooftop Cafe:</strong> Light snacks, filter coffee, and refreshments with temple views. Open 6:00 AM - 11:00 PM.</p><p><strong>Room Service:</strong> Available 7:00 AM - 10:00 PM with restaurant menu selection.</p>',
    'html',
    true,
    5
),
(
    (SELECT id FROM tenants WHERE slug = 'demo-hotel-beta'),
    (SELECT id FROM properties WHERE slug = 'demo-hotel-beta-main'),
    'directions',
    'Directions',
    '<p><strong>From Madurai Airport (IXM):</strong> 12 km, approximately 25 minutes via NH38.</p><p><strong>From Madurai Junction Railway Station:</strong> 2 km, approximately 10 minutes via West Veli Street.</p><p><strong>From Mattuthavani Bus Stand:</strong> 8 km, approximately 20 minutes via NH38.</p><p><strong>Nearby Landmarks:</strong> Meenakshi Temple (500m), Thirumalai Nayakkar Palace (1.5km), Gandhi Museum (3km).</p>',
    'html',
    true,
    6
) ON CONFLICT (tenant_id, property_id, key, locale) DO NOTHING;

-- ============================================================================
-- 6. BRANDING
-- ============================================================================

-- Alpha Branding
INSERT INTO branding (
    tenant_id,
    property_id,
    logo_url,
    favicon_url,
    primary_color,
    secondary_color,
    accent_color,
    hero_image_url,
    footer_text,
    contact_info,
    social_links
)
SELECT
    t.id,
    p.id,
    'https://placehold.co/200x60?text=Demo+Alpha',
    'https://placehold.co/32x32?text=A',
    '#2563eb',
    '#1e40af',
    '#f59e0b',
    'https://placehold.co/1600x600?text=Demo+Alpha+Hero',
    '© 2027 Demo Hotel Alpha',
    '{"phone": "+91 9999999999", "email": "demo-alpha@hotel.test", "address": "Chennai, Tamil Nadu, India"}',
    '{"facebook": "https://facebook.com/demoalpha"}'
FROM (SELECT id FROM tenants WHERE slug = 'demo-hotel-alpha' LIMIT 1) t
CROSS JOIN (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main' LIMIT 1) p
ON CONFLICT (tenant_id, property_id) DO NOTHING;

-- Beta Branding
INSERT INTO branding (
    tenant_id,
    property_id,
    logo_url,
    favicon_url,
    primary_color,
    secondary_color,
    accent_color,
    hero_image_url,
    footer_text,
    contact_info,
    social_links
)
SELECT
    t.id,
    p.id,
    'https://placehold.co/200x60?text=Demo+Beta',
    'https://placehold.co/32x32?text=B',
    '#059669',
    '#047857',
    '#f59e0b',
    'https://placehold.co/1600x600?text=Demo+Beta+Hero',
    '© 2027 Demo Hotel Beta',
    '{"phone": "+91 9888888888", "email": "demo-beta@hotel.test", "address": "Madurai, Tamil Nadu, India"}',
    '{"facebook": "https://facebook.com/demobeta"}'
FROM (SELECT id FROM tenants WHERE slug = 'demo-hotel-beta' LIMIT 1) t
CROSS JOIN (SELECT id FROM properties WHERE slug = 'demo-hotel-beta-main' LIMIT 1) p
ON CONFLICT (tenant_id, property_id) DO NOTHING;

-- ============================================================================
-- 7. AMENITY CATEGORIES & AMENITIES
-- ============================================================================

-- Amenity Categories
INSERT INTO amenity_categories (id, name, icon, sort_order, is_active) VALUES
(gen_random_uuid(), 'Room Features', 'bi-house-door', 1, true),
(gen_random_uuid(), 'Hotel Facilities', 'bi-building', 2, true),
(gen_random_uuid(), 'Services', 'bi-concierge-bell', 3, true),
(gen_random_uuid(), 'Dining', 'bi-cup-hot', 4, true),
(gen_random_uuid(), 'Wellness', 'bi-heart-pulse', 5, true)
ON CONFLICT DO NOTHING;

-- Amenities (using CTE for category lookups to avoid subquery errors)
WITH cat AS (
    SELECT name, id FROM amenity_categories WHERE is_active = true
)
INSERT INTO amenities (id, category_id, name, description, icon, is_active, is_featured)
SELECT
    gen_random_uuid(),
    (SELECT id FROM cat WHERE name = 'Room Features'),
    'Free WiFi', 'High-speed wireless internet', 'bi-wifi', true, true
UNION ALL SELECT gen_random_uuid(), (SELECT id FROM cat WHERE name = 'Room Features'), 'Air Conditioning', 'Individual climate control', 'bi-snow', true, true
UNION ALL SELECT gen_random_uuid(), (SELECT id FROM cat WHERE name = 'Room Features'), 'Flat-screen TV', 'LED TV with cable channels', 'bi-tv', true, false
UNION ALL SELECT gen_random_uuid(), (SELECT id FROM cat WHERE name = 'Room Features'), 'Minibar', 'Stocked with snacks and beverages', 'bi-cup-straw', true, false
UNION ALL SELECT gen_random_uuid(), (SELECT id FROM cat WHERE name = 'Room Features'), 'Safe', 'In-room electronic safe', 'bi-shield-lock', true, false
UNION ALL SELECT gen_random_uuid(), (SELECT id FROM cat WHERE name = 'Room Features'), 'Work Desk', 'Ergonomic workspace', 'bi-table', true, false
UNION ALL SELECT gen_random_uuid(), (SELECT id FROM cat WHERE name = 'Hotel Facilities'), 'Free Parking', 'On-site parking with security', 'bi-car-front', true, true
UNION ALL SELECT gen_random_uuid(), (SELECT id FROM cat WHERE name = 'Hotel Facilities'), '24/7 Front Desk', 'Round-the-clock reception', 'bi-clock', true, true
UNION ALL SELECT gen_random_uuid(), (SELECT id FROM cat WHERE name = 'Hotel Facilities'), 'Elevator', 'Passenger elevator access', 'bi-arrow-up-down', true, false
UNION ALL SELECT gen_random_uuid(), (SELECT id FROM cat WHERE name = 'Hotel Facilities'), 'Luggage Storage', 'Secure baggage holding', 'bi-bag', true, false
UNION ALL SELECT gen_random_uuid(), (SELECT id FROM cat WHERE name = 'Services'), 'Room Service', 'In-room dining', 'bi-bell', true, true
UNION ALL SELECT gen_random_uuid(), (SELECT id FROM cat WHERE name = 'Services'), 'Laundry Service', 'Wash, dry, and fold', 'bi-water', true, false
UNION ALL SELECT gen_random_uuid(), (SELECT id FROM cat WHERE name = 'Services'), 'Concierge', 'Tour booking and recommendations', 'bi-concierge-bell', true, true
UNION ALL SELECT gen_random_uuid(), (SELECT id FROM cat WHERE name = 'Services'), 'Airport Shuttle', 'Scheduled airport transfers', 'bi-airplane', true, false
UNION ALL SELECT gen_random_uuid(), (SELECT id FROM cat WHERE name = 'Dining'), 'Restaurant', 'On-site dining', 'bi-shop', true, true
UNION ALL SELECT gen_random_uuid(), (SELECT id FROM cat WHERE name = 'Dining'), 'Breakfast Included', 'Complimentary breakfast', 'bi-sunrise', true, true
UNION ALL SELECT gen_random_uuid(), (SELECT id FROM cat WHERE name = 'Dining'), 'Bar/Lounge', 'Evening drinks', 'bi-cup-hot', true, false
UNION ALL SELECT gen_random_uuid(), (SELECT id FROM cat WHERE name = 'Wellness'), 'Fitness Center', 'Gym and exercise equipment', 'bi-activity', true, false
UNION ALL SELECT gen_random_uuid(), (SELECT id FROM cat WHERE name = 'Wellness'), 'Spa', 'Massage and treatments', 'bi-flower1', true, false
UNION ALL SELECT gen_random_uuid(), (SELECT id FROM cat WHERE name = 'Wellness'), 'Swimming Pool', 'Outdoor/indoor pool', 'bi-droplet-half', true, true
ON CONFLICT DO NOTHING;

-- Property Amenities - Alpha (link all amenities to Alpha property)
INSERT INTO property_amenities (property_id, amenity_id, is_featured, notes)
SELECT
    p.id,
    a.id,
    a.is_featured,
    'Available to all guests'
FROM amenities a
CROSS JOIN (SELECT id FROM properties WHERE slug = 'demo-hotel-alpha-main' LIMIT 1) p
WHERE a.is_active = true
ON CONFLICT (property_id, amenity_id) DO NOTHING;

-- Property Amenities - Beta (link all amenities to Beta property)
INSERT INTO property_amenities (property_id, amenity_id, is_featured, notes)
SELECT
    p.id,
    a.id,
    a.is_featured,
    'Available to all guests'
FROM amenities a
CROSS JOIN (SELECT id FROM properties WHERE slug = 'demo-hotel-beta-main' LIMIT 1) p
WHERE a.is_active = true
ON CONFLICT (property_id, amenity_id) DO NOTHING;