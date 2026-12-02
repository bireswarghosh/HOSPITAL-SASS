const XLSX = require('xlsx')
const { PrismaClient } = require('@prisma/client')

const FILE = 'E:/Uploading_India_generic_medicine_master_20000_FINAL.xlsx'
const BATCH = 1000

const text = (value, max = null) => {
  if (value === null || value === undefined) return null
  const s = String(value).replace(/\u00a0/g, ' ').trim()
  if (!s) return null
  return max ? s.slice(0, max) : s
}

const p = new PrismaClient()

;(async () => {
  const wb = XLSX.readFile(FILE)
  const sheet = wb.Sheets[wb.SheetNames[0]]
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' })
  console.log('excel rows', rows.length)

  const mapped = rows.map((row, index) => ({
    medicine_id: Number(row['Medicine ID']) || index + 1,
    record_type: text(row['Record Type'], 100),
    generic_name: text(row['Generic Name'], 255) || 'Unknown',
    brand_name: text(row['Brand Name'], 255),
    composition: text(row['Composition / Active Ingredients']),
    strength: text(row['Strength'], 100),
    form: text(row['Form'], 100),
    route: text(row['Route'], 100),
    category: text(row['Category'], 150),
    subcategory: text(row['Subcategory'], 150),
    indication: text(row['Why to Use (General Indication)']),
    how_to_use: text(row['How to Use (General Instructions)']),
    adult_dose: text(row['Adult Dose Reference']),
    frequency: text(row['Frequency Reference']),
    duration: text(row['Duration Reference']),
    precautions: text(row['Important Precautions']),
    side_effects: text(row['Common Side Effects']),
    prescription_required: text(row['Prescription Required'], 100),
    manufacturer: text(row['Manufacturer / Marketer'], 255),
    pack_size: text(row['Pack Size'], 150),
    market: text(row['Market'], 100),
    reference_source: text(row['Reference Source']),
    verification_status: text(row['Verification Status'], 150),
    last_verified_date: text(row['Last Verified Date'], 100),
    notes: text(row['Notes']),
  }))

  // De-duplicate in case the workbook contains repeated Medicine IDs.
  const unique = Array.from(new Map(mapped.map((row) => [row.medicine_id, row])).values())
  console.log('unique rows', unique.length)

  await p.generic_medicine_master.deleteMany({})
  let inserted = 0
  for (let i = 0; i < unique.length; i += BATCH) {
    const batch = unique.slice(i, i + BATCH)
    const result = await p.generic_medicine_master.createMany({ data: batch, skipDuplicates: true })
    inserted += result.count
    console.log(`batch ${Math.floor(i / BATCH) + 1}: +${result.count} (total ${inserted})`)
  }
  console.log('DONE inserted', inserted)
  await p.$disconnect()
})().catch(async (err) => {
  console.error(err)
  await p.$disconnect()
  process.exit(1)
})
