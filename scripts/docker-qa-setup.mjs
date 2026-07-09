import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function run(command, args) {
  execFileSync(command, args, { stdio: "inherit" });
}

const migrations = readdirSync(join(process.cwd(), "prisma", "migrations"))
  .filter((entry) => !entry.startsWith("."))
  .sort();

const baselineMigration = migrations[0];

if (!baselineMigration) {
  throw new Error("No Prisma migrations found.");
}

try {
  const [{ count: migrationTableCount }] = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS count
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = '_prisma_migrations'
  `;

  const [{ count: userTableCount }] = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS count
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_type = 'BASE TABLE'
      AND table_name <> '_prisma_migrations'
  `;

  if (migrationTableCount === 0 && userTableCount > 0) {
    run("npx", ["prisma", "migrate", "resolve", "--applied", baselineMigration]);
  }
} finally {
  await prisma.$disconnect();
}

run("npx", ["prisma", "migrate", "deploy"]);
