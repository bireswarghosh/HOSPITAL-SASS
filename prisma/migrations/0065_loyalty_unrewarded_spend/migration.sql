-- The production loyalty engine carries fractional spend between bills so a
-- patient is never short-changed on points (₹50 + ₹50 earns the same point as
-- ₹100). The PostgreSQL mirror was missing this column.
ALTER TABLE loyalty_accounts
  ADD COLUMN IF NOT EXISTS unrewarded_spend numeric(10,2) DEFAULT 0.00;
