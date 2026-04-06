import { PrismaClient } from '@prisma/client';
import { hash } from 'argon2';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Create default admin
  const adminPhone = process.env.ADMIN_PHONE || '13800000000';
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';

  const admin = await prisma.user.upsert({
    where: { phone: adminPhone },
    update: {},
    create: {
      phone: adminPhone,
      passwordHash: await hash(adminPassword),
      nickname: '管理员',
      role: 'ADMIN',
      verificationLevel: 'GUARANTEED',
    },
  });
  console.log(`  Admin user: ${admin.phone} (${admin.id})`);

  // Create demo community
  const community = await prisma.communityCode.upsert({
    where: { code: 'DEMO2026' },
    update: {},
    create: {
      code: 'DEMO2026',
      name: 'HerLight Demo Community',
      description: 'Demo community for testing',
    },
  });
  console.log(`  Community: ${community.name} (code: ${community.code})`);

  // Create demo users
  const demoUsers = [
    { phone: '13800000001', nickname: '星光1024', isHelper: true },
    { phone: '13800000002', nickname: '月色2048', isHelper: true },
    { phone: '13800000003', nickname: '晨曦4096', isHelper: false },
  ];

  for (const data of demoUsers) {
    const user = await prisma.user.upsert({
      where: { phone: data.phone },
      update: {},
      create: {
        ...data,
        communityCode: 'DEMO2026',
        // Demo users have locations near Tsinghua University, Beijing
        lastLatitude: 39.9987 + (Math.random() - 0.5) * 0.005,
        lastLongitude: 116.3267 + (Math.random() - 0.5) * 0.005,
        lastLocationAt: new Date(),
      },
    });
    console.log(`  User: ${user.nickname} (${user.phone}) helper=${data.isHelper}`);
  }

  console.log('✅ Seed complete');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
