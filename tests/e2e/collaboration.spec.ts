import { expect, test, type Browser, type Page } from "@playwright/test";
import { hash } from "@node-rs/argon2";
import { PrismaClient, WorkspaceRole } from "@prisma/client";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const prisma = new PrismaClient();

function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function createRawToken() {
  return randomBytes(32).toString("base64url");
}

function createZipFixture(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "crh-collaboration-"));
  for (const [filePath, contents] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, filePath)), { recursive: true });
    writeFileSync(join(dir, filePath), contents);
  }
  const zipPath = join(dir, "fixture.zip");
  execFileSync("zip", ["-qr", zipPath, ...Object.keys(files)], { cwd: dir });
  return zipPath;
}

async function registerOwner(page: Page, prefix: string) {
  const email = uniqueEmail(prefix);
  await page.goto("/register");
  await page.getByLabel("Name", { exact: true }).fill("Collaboration Owner");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("StrongPass123!");
  await page.getByLabel("Workspace name").fill(`Collaboration Workspace ${Date.now()}`);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(/\/concepts/);
  return email;
}

async function createReviewer(ownerEmail: string) {
  const owner = await prisma.user.findUnique({
    where: { email: ownerEmail },
    include: { memberships: true },
  });
  if (!owner?.memberships[0]) {
    throw new Error("Owner workspace membership not found.");
  }

  const reviewerEmail = uniqueEmail("collab-reviewer");
  const reviewer = await prisma.user.create({
    data: {
      name: "Collaboration Reviewer",
      email: reviewerEmail,
      passwordHash: await hash("StrongPass123!"),
      memberships: {
        create: {
          workspaceId: owner.memberships[0].workspaceId,
          role: WorkspaceRole.REVIEWER,
          joinedAt: new Date(),
        },
      },
    },
  });

  const token = createRawToken();
  await prisma.session.create({
    data: {
      userId: reviewer.id,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 1000 * 60 * 60),
    },
  });

  return { reviewerEmail, token };
}

async function openSessionPage(browser: Browser, token: string, baseURL?: string) {
  const context = await browser.newContext();
  await context.addCookies([
    {
      name: "crh_session",
      value: token,
      domain: new URL(baseURL ?? "http://localhost:3000").hostname,
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  return { context, page: await context.newPage() };
}

async function uploadReadyConcept(page: Page, conceptName: string, heading = "Collaboration Home") {
  const zipPath = createZipFixture({
    "index.html": `<!doctype html><html><head><title>${heading}</title></head><body><main><h1>${heading}</h1><a href="details.html">Details</a></main></body></html>`,
    "details.html":
      '<!doctype html><html><head><title>Collaboration Details</title></head><body><h1>Collaboration Details</h1><a href="index.html">Home</a></body></html>',
  });

  await page.goto("/concepts/upload");
  await page.getByLabel("Concept name").fill(conceptName);
  await page.locator('input[name="zipFile"]').setInputFiles(zipPath);
  await page.getByRole("button", { name: "Start ingestion" }).click();
  await expect(page).toHaveURL(/\/concepts\/concept_/);
  await page.getByRole("link", { name: "Ingestion review" }).click();
  await page.getByRole("button", { name: "Run scan again" }).click();
  await expect(page.getByText("Ready")).toBeVisible();
  await page.getByRole("link", { name: "Open review" }).click();
}

async function addPinnedComment(page: Page, body: string) {
  await page.getByRole("button", { name: "Place pin" }).click();
  await expect(page.getByTestId("pin-placement-overlay")).toBeVisible();
  await page.getByTestId("pin-placement-overlay").click({ position: { x: 220, y: 160 } });
  await expect(page.getByLabel("Comment")).toBeEnabled();
  await page.getByLabel("Comment").fill(body);
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(page.getByText(body)).toBeVisible();
}

test.afterAll(async () => {
  await prisma.$disconnect();
});

test.describe("Stage 7 collaboration, notifications, and versioning", () => {
  test("mentions create reviewer notifications in the feedback inbox", async ({ browser, page, baseURL }) => {
    const ownerEmail = await registerOwner(page, "collab-mention-owner");
    const { reviewerEmail, token } = await createReviewer(ownerEmail);
    const conceptName = `Mention Concept ${Date.now()}`;
    const commentBody = `Please review this flow @${reviewerEmail}`;

    await uploadReadyConcept(page, conceptName);
    await addPinnedComment(page, commentBody);

    const { context, page: reviewerPage } = await openSessionPage(browser, token, baseURL);
    await reviewerPage.goto("/feedback");
    await expect(reviewerPage.getByText("1 unread notifications")).toBeVisible();
    await expect(reviewerPage.getByText("You were mentioned in feedback")).toBeVisible();
    await expect(reviewerPage.getByText(commentBody).first()).toBeVisible();
    await reviewerPage.getByRole("button", { name: "Mark read" }).click();
    await expect(reviewerPage.getByText("0 unread notifications")).toBeVisible();
    await context.close();
  });

  test("new versions preserve old feedback and expose drift filters", async ({ page }) => {
    const conceptName = `Versioned Concept ${Date.now()}`;
    await registerOwner(page, "collab-version-owner");
    await uploadReadyConcept(page, conceptName, "Version One Home");
    await addPinnedComment(page, "This v1 comment should show drift after re-upload.");

    await page.getByRole("link", { name: "Concept detail" }).click();
    const v2ZipPath = createZipFixture({
      "index.html":
        '<!doctype html><html><head><title>Version Two Home</title></head><body><main><h1>Version Two Home</h1></main></body></html>',
    });
    await page.locator('input[name="zipFile"]').setInputFiles(v2ZipPath);
    await page.getByRole("button", { name: "Upload new version", exact: true }).click();
    await expect(page).toHaveURL(/\/ingestion/);
    await page.getByRole("button", { name: "Run scan again" }).click();
    await expect(page.getByText("Ready")).toBeVisible();
    await page.getByRole("link", { name: "Concept detail" }).click();
    await expect(page.getByText("Version 2").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Current" })).toBeVisible();

    await page.goto("/feedback?version=DRIFTED");
    await expect(page.getByText("Target drift")).toBeVisible();
    await expect(page.getByText("This v1 comment should show drift after re-upload.")).toBeVisible();
  });
});
