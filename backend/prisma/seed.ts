import 'dotenv/config';
import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';

async function seedAdmin(): Promise<void> {
  const email = process.env.ADMIN_EMAIL?.trim();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password || password.length < 8) {
    throw new Error(
      'Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 8 characters before seeding',
    );
  }

  const prisma = new PrismaClient();
  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      if (existing.role !== Role.Admin) {
        throw new Error(
          `User ${email} already exists and is not an administrator`,
        );
      }
      console.info(`Administrator ${email} already exists; no changes made`);
      return;
    }

    await prisma.user.create({
      data: {
        email,
        password: await bcrypt.hash(password, 12),
        role: Role.Admin,
      },
    });
    console.info(`Administrator ${email} created`);
  } finally {
    await prisma.$disconnect();
  }
}

void seedAdmin().catch((error: unknown) => {
  console.error('Failed to seed administrator:', error);
  process.exitCode = 1;
});
