import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
  try {
    console.log('Testing diagnostic_bookings...');
    await prisma.$queryRawUnsafe('SELECT id, booking_group_id, collection_type, advance_amount, due_amount, payment_status, receipt_no FROM diagnostic_bookings LIMIT 1');
    console.log('✅ diagnostic_bookings OK');
  } catch (e) { console.error('❌ diagnostic_bookings ERR:', e.message); }

  try {
    console.log('Testing telemedicine_doctors...');
    await prisma.$queryRawUnsafe('SELECT id, doctor_name, photo, photo_url, profile_pic_status FROM telemedicine_doctors LIMIT 1');
    console.log('✅ telemedicine_doctors OK');
  } catch (e) { console.error('❌ telemedicine_doctors ERR:', e.message); }

  try {
    console.log('Testing hospital_video_provider...');
    await prisma.$queryRawUnsafe('SELECT * FROM hospital_video_provider LIMIT 1');
    console.log('✅ hospital_video_provider OK');
  } catch (e) { console.error('❌ hospital_video_provider ERR:', e.message); }

  await prisma.$disconnect();
}
main();
