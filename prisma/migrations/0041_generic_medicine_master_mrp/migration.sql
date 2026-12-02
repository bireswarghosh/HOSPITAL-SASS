-- MRP is not present in the source Generic Medicine Master workbook. This
-- nullable column is filled from a verified price sheet or through the MRP
-- editor; NULL means the price has not been verified.
ALTER TABLE "Generic_Medicine_Master"
  ADD COLUMN IF NOT EXISTS mrp numeric(12,2);
