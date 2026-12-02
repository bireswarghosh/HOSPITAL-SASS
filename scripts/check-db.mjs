// Simple script to test each DATABASE URL against Prisma client
import { PrismaClient } from "@prisma/client";

const urls = {
  PRISMA_DATABASE_URL: process.env.appstromed_PRISMA_DATABASE_URL,
  DATABASE_URL_POOLED: process.env.appstromed_DATABASE_URL_POOLED,
  POSTGRES_URL: process.env.appstromed_POSTGRES_URL,
  PRISMA_DATABASE_URL2: process.env.appstromed_PRISMA_DATABASE_URL // duplicate for completeness
};

async function test(urlName, url) {
  try {
    const prisma = new PrismaClient({ datasources: { db: { url } } });
    // simple query – list first few users (adjust model name if needed)
    const users = await prisma.user.findMany({ take: 3 });
    console.log(`${urlName}: SUCCESS, users count=${users.length}`);
    await prisma.$disconnect();
  } catch (e) {
    console.error(`${urlName}: FAILED ->`, e.message);
  }
}

(async () => {
  for (const [name, url] of Object.entries(urls)) {
    if (!url) { console.log(`${name}: URL not set`); continue; }
    await test(name, url);
  }
})();
