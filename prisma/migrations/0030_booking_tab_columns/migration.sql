-- Fix schema drift reported by `/Patient-list` tabs:
-- Prisma selects every model scalar, so any model column missing in PG
-- breaks the whole query (diagnostic `test_ids`, nursing `assigned_at`).
-- Backfill-safe: all new columns nullable / defaulted, no data rewrite.
ALTER TABLE diagnostic_bookings
  ADD COLUMN IF NOT EXISTS test_ids jsonb,
  ADD COLUMN IF NOT EXISTS booking_for varchar(20) DEFAULT 'myself',
  ADD COLUMN IF NOT EXISTS relationship varchar(50),
  ADD COLUMN IF NOT EXISTS patient_age integer,
  ADD COLUMN IF NOT EXISTS patient_gender varchar(10),
  ADD COLUMN IF NOT EXISTS collection_lat numeric(10, 8),
  ADD COLUMN IF NOT EXISTS collection_lng numeric(11, 8),
  ADD COLUMN IF NOT EXISTS collection_distance_km numeric(6, 2),
  ADD COLUMN IF NOT EXISTS razorpay_order_id varchar(100),
  ADD COLUMN IF NOT EXISTS razorpay_payment_id varchar(100),
  ADD COLUMN IF NOT EXISTS case_entry_id integer,
  ADD COLUMN IF NOT EXISTS case_entry_status varchar(50);

ALTER TABLE appointment_booking_app_nursing_bookings
  ADD COLUMN IF NOT EXISTS assigned_at timestamp(0),
  ADD COLUMN IF NOT EXISTS completed_at timestamp(0);
