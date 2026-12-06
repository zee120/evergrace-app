/**
 * Restores the two progression demo accounts to their starting state, without
 * re-running the full seed (which recreates the flagship syllabus).
 *
 *   DATABASE_URL=postgresql://…/evergrace_test npm run db:demo-reset
 *
 * Touches only demo-member@example.com and demo-basic@example.com and their
 * own LessonCompletion rows. Prints the target database first so the operator
 * can confirm it.
 */
import { PrismaClient } from "@prisma/client";

import { seedDemoAccounts } from "./demo-accounts";

const prisma = new PrismaClient();

async function main() {
  const [{ current_database }] = await prisma.$queryRaw<{ current_database: string }[]>`SELECT current_database()`;
  console.log(`Target database: ${current_database}`);

  for (const line of await seedDemoAccounts(prisma)) console.log(`  ${line}`);
  console.log("Demo accounts reset.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
