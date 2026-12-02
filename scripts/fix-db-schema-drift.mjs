import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  console.log('1. Fixing diagnostic_bookings.payment_status...');
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "diagnostic_bookings"
    ADD COLUMN IF NOT EXISTS "payment_status" VARCHAR(20) DEFAULT 'unpaid'
  `);
  console.log('✅ diagnostic_bookings.payment_status ready');

  console.log('2. Creating telemedicine_doctors if not exists...');
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "telemedicine_doctors" (
      "id" SERIAL PRIMARY KEY,
      "hospital_id" INTEGER,
      "doctor_name" VARCHAR(255) NOT NULL,
      "qualification" VARCHAR(255),
      "department_name" VARCHAR(255),
      "online_rate" DOUBLE PRECISION DEFAULT 0,
      "offline_rate" DOUBLE PRECISION DEFAULT 0,
      "on_call" VARCHAR(50),
      "experience" VARCHAR(100),
      "area_of_expertise" TEXT,
      "legacy_doctor_id" INTEGER,
      "photo" VARCHAR(500),
      "photo_url" VARCHAR(500),
      "profile_pic_status" VARCHAR(50),
      "status" VARCHAR(20) DEFAULT 'on',
      "sl_no" INTEGER DEFAULT 0,
      "created_at" TIMESTAMP(0) DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(0) DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "idx_telemedicine_doctors_hospital_id" ON "telemedicine_doctors"("hospital_id")
  `);
  const docCols = [
    `ALTER TABLE "telemedicine_doctors" ADD COLUMN IF NOT EXISTS "department_id" INTEGER`,
    `ALTER TABLE "telemedicine_doctors" ADD COLUMN IF NOT EXISTS "email" VARCHAR(255)`,
    `ALTER TABLE "telemedicine_doctors" ADD COLUMN IF NOT EXISTS "phone" VARCHAR(50)`,
    `ALTER TABLE "telemedicine_doctors" ADD COLUMN IF NOT EXISTS "username" VARCHAR(100)`,
    `ALTER TABLE "telemedicine_doctors" ADD COLUMN IF NOT EXISTS "telemedicine_schedule" TEXT`,
    `ALTER TABLE "telemedicine_doctors" ADD COLUMN IF NOT EXISTS "max_daily_bookings" INTEGER DEFAULT 0`,
    `ALTER TABLE "telemedicine_doctors" ADD COLUMN IF NOT EXISTS "booking_quota_config" TEXT`
  ];
  for (const sql of docCols) {
    await prisma.$executeRawUnsafe(sql);
  }
  console.log('✅ telemedicine_doctors ready');

  console.log('3. Creating platform_video_provider and hospital_video_provider if not exists...');
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "platform_video_provider" (
      "provider" VARCHAR(40) PRIMARY KEY,
      "enabled" BOOLEAN NOT NULL DEFAULT false,
      "is_default" BOOLEAN NOT NULL DEFAULT false,
      "priority" INTEGER NOT NULL DEFAULT 0,
      "config_json" TEXT NOT NULL DEFAULT '{}',
      "updated_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "platform_video_provider" ADD COLUMN IF NOT EXISTS "priority" INTEGER NOT NULL DEFAULT 0
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "hospital_video_provider" (
      "hospital_id" INTEGER NOT NULL,
      "provider" VARCHAR(40) NOT NULL,
      "enabled" BOOLEAN NOT NULL DEFAULT false,
      "is_default" BOOLEAN NOT NULL DEFAULT false,
      "priority" INTEGER NOT NULL DEFAULT 0,
      "config_json" TEXT NOT NULL DEFAULT '{}',
      "updated_at" TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY ("hospital_id", "provider")
    )
  `);
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "hospital_video_provider" ADD COLUMN IF NOT EXISTS "priority" INTEGER NOT NULL DEFAULT 0
  `);
  console.log('✅ platform_video_provider & hospital_video_provider ready');

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error('❌ Migration error:', e);
  process.exit(1);
});
