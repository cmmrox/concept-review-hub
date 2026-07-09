import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

const root = process.cwd();
const failures = [];

function requirePath(path) {
  if (!existsSync(join(root, path))) {
    failures.push(`Missing release artifact: ${path}`);
  }
}

for (const path of [
  "package-lock.json",
  "Dockerfile.dev",
  "Dockerfile.prod",
  "Dockerfile.qa",
  "docker-compose.postgres.yml",
  "docker-compose.local.yml",
  "docker-compose.prod.yml",
  "docker-compose.qa-automation.yml",
  ".env.production.example",
  "prisma/migrations/20260706120000_baseline/migration.sql",
  ".github/workflows/ci.yml",
  "docs/deployment.md",
  "docs/operations.md",
  "docs/release-checklist.md",
  "tests/e2e/launch.spec.ts",
]) {
  requirePath(path);
}

const packageJson = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
for (const script of ["qa", "qa:stage", "qa:release", "build", "docker:qa"]) {
  if (!packageJson.scripts?.[script]) {
    failures.push(`package.json is missing release script: ${script}`);
  }
}

const dockerfile = readFileSync(join(root, "Dockerfile.prod"), "utf8");
for (const phrase of ["AS runner", "NODE_ENV=production", "server.js"]) {
  if (!dockerfile.includes(phrase)) {
    failures.push(`Dockerfile.prod is missing production runner evidence: ${phrase}`);
  }
}

const ciPath = join(root, ".github/workflows/ci.yml");
if (existsSync(ciPath)) {
  const ci = readFileSync(ciPath, "utf8");
  for (const command of ["npm ci", "npx prisma validate", "npm run qa", "npm run build"]) {
    if (!ci.includes(command)) {
      failures.push(`CI workflow is missing command: ${command}`);
    }
  }
}

const releaseChecklist = readFileSync(join(root, "docs/release-checklist.md"), "utf8");
for (const heading of ["Build And Test", "Security", "Product QA", "Operations"]) {
  if (!releaseChecklist.includes(`## ${heading}`)) {
    failures.push(`Release checklist is missing section: ${heading}`);
  }
}

if (failures.length > 0) {
  console.error("Release verification failed:");
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log("Release verification passed: CI, Docker, operations, checklist, and QA release artifacts are present.");
