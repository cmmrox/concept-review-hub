import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

const root = process.cwd();

const requiredPaths = [
  "README.md",
  ".env.example",
  "Dockerfile.dev",
  "Dockerfile.prod",
  "Dockerfile.qa",
  "docker-compose.postgres.yml",
  "docker-compose.local.yml",
  "docker-compose.prod.yml",
  "docker-compose.qa-automation.yml",
  "package.json",
  "scripts/release-verify.mjs",
  "scripts/docker-qa-setup.mjs",
  "playwright.config.ts",
  "prisma/schema.prisma",
  "docs/implementation-plan.md",
  "docs/progress.md",
  "docs/project-structure.md",
  "docs/qa-automation.md",
  "docs/release-checklist.md",
  "docs/operations.md",
  "docs/deployment.md",
  ".github/workflows/ci.yml",
  "src/app/page.tsx",
  "src/app/api/health/route.ts",
  "src/app/(app)/concepts/page.tsx",
  "src/app/(app)/concepts/upload/page.tsx",
  "src/app/(app)/concepts/[conceptId]/review/page.tsx",
  "src/app/share/[token]/page.tsx",
  "tests/e2e/stage-00-foundation.spec.ts",
  "tests/e2e/auth.spec.ts",
  "tests/e2e/upload.spec.ts",
  "tests/e2e/ingestion.spec.ts",
  "tests/e2e/review.spec.ts",
  "tests/e2e/share.spec.ts",
  "tests/e2e/export.spec.ts",
  "tests/e2e/collaboration.spec.ts",
  "tests/e2e/settings.spec.ts",
  "tests/e2e/security.spec.ts",
  "tests/e2e/launch.spec.ts",
];

const schemaModels = [
  "User",
  "Workspace",
  "WorkspaceMember",
  "Concept",
  "ConceptFile",
  "ConceptPage",
  "ConceptLink",
  "Comment",
  "CommentReply",
  "CommentAttachment",
  "ShareLink",
  "AiIngestionRun",
  "ExportRecord",
  "AuditEvent",
  "Session",
  "WorkspaceInvitation",
];

const planStages = [
  "Stage 0",
  "Stage 1",
  "Stage 2",
  "Stage 3",
  "Stage 4",
  "Stage 5",
  "Stage 6",
  "Stage 7",
  "Stage 8",
  "Stage 9",
];

const failures = [];

for (const path of requiredPaths) {
  if (!existsSync(join(root, path))) {
    failures.push(`Missing required path: ${path}`);
  }
}

const schemaPath = join(root, "prisma/schema.prisma");
if (existsSync(schemaPath)) {
  const schema = readFileSync(schemaPath, "utf8");
  for (const model of schemaModels) {
    if (!schema.includes(`model ${model} `)) {
      failures.push(`Prisma schema is missing model: ${model}`);
    }
  }
}

const planPath = join(root, "docs/implementation-plan.md");
if (existsSync(planPath)) {
  const plan = readFileSync(planPath, "utf8");
  for (const stage of planStages) {
    if (!plan.includes(stage)) {
      failures.push(`Implementation plan is missing ${stage}`);
    }
  }
  for (const phrase of ["Deliverable", "QA test cases", "Playwright coverage"]) {
    if (!plan.includes(phrase)) {
      failures.push(`Implementation plan is missing required phrase: ${phrase}`);
    }
  }
}

const packagePath = join(root, "package.json");
if (existsSync(packagePath)) {
  const pkg = JSON.parse(readFileSync(packagePath, "utf8"));
  for (const script of ["dev", "build", "qa", "qa:stage", "qa:release", "qa:docker:setup", "test:e2e", "docker:qa"]) {
    if (!pkg.scripts?.[script]) {
      failures.push(`package.json is missing script: ${script}`);
    }
  }
}

if (failures.length > 0) {
  console.error("Stage QA failed:");
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log("Stage QA passed: project structure, domain schema, docs, and QA harness are present.");
