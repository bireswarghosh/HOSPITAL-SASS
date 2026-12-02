import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // 1. Ensure default hospital exists
  let hospital = await prisma.hospital.findFirst({ where: { hospital_code: 'LORDS' } });
  if (!hospital) {
    hospital = await prisma.hospital.create({
      data: {
        hospital_code: 'LORDS',
        slug: 'lords-health-care',
        hospital_name: 'LORDS HEALTH CARE (NURSING HOME)',
        city: 'Howrah',
        status: 'active',
      },
    });
    console.log('✅ Created Hospital:', hospital.hospital_id, hospital.hospital_code);
  } else {
    console.log('✅ Hospital already exists:', hospital.hospital_id, hospital.hospital_code);
  }

  // 2. Ensure bireswar / bireswar user exists in authentication
  const existingUser = await prisma.authentication.findFirst({
    where: { UserName: 'bireswar' },
  });
  const passwordHash = await bcrypt.hash('bireswar', 10);

  if (!existingUser) {
    const user = await prisma.authentication.create({
      data: {
        UserName: 'bireswar',
        Password: passwordHash,
        Admin: 1,
        UserRoleId: 0,
        Active: 'Y',
      },
    });
    await prisma.hospital_user.create({
      data: { hospital_id: hospital.hospital_id, user_id: user.UserId, role: 'admin', is_active: true },
    });
    console.log('✅ Created Admin User: bireswar / bireswar (id:', user.UserId, ')');
  } else {
    await prisma.authentication.update({
      where: { UserId: existingUser.UserId },
      data: { Password: passwordHash, Active: 'Y', Admin: 1 },
    });
    console.log('✅ Updated Admin User: bireswar / bireswar (id:', existingUser.UserId, ')');
  }

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error('❌ Seed error:', e);
  process.exit(1);
});
