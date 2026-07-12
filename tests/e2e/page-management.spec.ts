import { expect, test, type Browser, type Page } from "@playwright/test";
import { PrismaClient, WorkspaceRole } from "@prisma/client";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const prisma = new PrismaClient();

function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
}

function createZipFixture(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "crh-page-management-"));
  for (const [filePath, contents] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, filePath)), { recursive: true });
    writeFileSync(join(dir, filePath), contents);
  }
  const zipPath = join(dir, "fixture.zip");
  execFileSync("zip", ["-qr", zipPath, ...Object.keys(files)], { cwd: dir });
  return zipPath;
}

async function registerOwner(page: Page) {
  const email = uniqueEmail("page-manager-owner");
  await page.goto("/register");
  await page.getByLabel("Name", { exact: true }).fill("Page Manager Owner");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("StrongPass123!");
  await page.getByLabel("Workspace name").fill(`Page Manager Workspace ${Date.now()}`);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(/\/concepts/);
  return email;
}

async function uploadConcept(page: Page, conceptName: string) {
  const zipPath = createZipFixture({
    "index.html":
      '<!doctype html><html><head><title>Management Home</title></head><body><h1>Management Home</h1><a href="details.html">Details</a><a href="archive.html">Archive</a></body></html>',
    "details.html":
      '<!doctype html><html><head><title>Management Details</title></head><body><h1>Management Details</h1><a href="index.html">Home</a></body></html>',
    "archive.html":
      '<!doctype html><html><head><title>Management Archive</title></head><body><h1>Management Archive</h1><a href="index.html">Home</a></body></html>',
  });

  await page.goto("/concepts/upload");
  await page.getByLabel("Concept name").fill(conceptName);
  await page.locator('input[name="zipFile"]').setInputFiles(zipPath);
  await page.getByRole("button", { name: "Start ingestion" }).click();
  await expect(page).toHaveURL(/\/concepts\/concept_/);
  const conceptId = new URL(page.url()).pathname.split("/").at(-1)!;
  await page.getByRole("link", { name: "Ingestion review" }).click();
  await expect(page.getByText("Run: COMPLETED", { exact: true })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("link", { name: "Concept detail" }).click();
  return conceptId;
}

async function uploadGeneratedIndexConcept(page: Page, conceptName: string) {
  const zipPath = createZipFixture({
    "one.html":
      "<!doctype html><html><head><title>Generated Screen One</title></head><body><h1>Generated Screen One</h1></body></html>",
    "two.html":
      "<!doctype html><html><head><title>Generated Screen Two</title></head><body><h1>Generated Screen Two</h1></body></html>",
  });
  await page.goto("/concepts/upload");
  await page.getByLabel("Concept name").fill(conceptName);
  await page.locator('input[name="zipFile"]').setInputFiles(zipPath);
  await page.getByRole("button", { name: "Start ingestion" }).click();
  await expect(page).toHaveURL(/\/concepts\/concept_/);
  return new URL(page.url()).pathname.split("/").at(-1)!;
}

async function createShareLink(page: Page) {
  await page.getByLabel("Permission").selectOption("VIEW_ONLY");
  await page.getByRole("button", { name: "Create share link" }).click();
  const shareText = await page.locator("text=/\\/share\\//").first().textContent();
  const token = shareText?.match(/\/share\/([A-Za-z0-9_-]+)/)?.[1];
  expect(token).toBeTruthy();
  return token!;
}

async function openGuestPage(browser: Browser, token: string) {
  const context = await browser.newContext();
  const guestPage = await context.newPage();
  await guestPage.goto(`/share/${token}`);
  return { context, guestPage };
}

test.afterAll(async () => {
  await prisma.$disconnect();
});

test.describe("Page review management", () => {
  test("persists ordering and reversible visibility across internal and guest review", async ({
    browser,
    page,
  }) => {
    const email = await registerOwner(page);
    const conceptId = await uploadConcept(page, `Managed Pages ${Date.now()}`);

    await page.getByRole("button", { name: "Manage pages" }).click();
    await page.getByRole("button", { name: "Move Management Home down" }).click();
    await page.getByLabel("Disable Management Archive").uncheck();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Page order and visibility saved.")).toBeVisible();
    await expect(page.getByText("2 of 3 enabled for review")).toBeVisible();
    await expect(page.getByText("Disabled", { exact: true })).toBeVisible();

    const previewHref = await page.getByRole("link", { name: "Preview" }).getAttribute("href");
    expect(previewHref).toBeTruthy();
    const deniedResponse = await page.request.get(previewHref!.replace("?preview=1", ""));
    expect(deniedResponse.status()).toBe(404);

    await page.getByRole("link", { name: "Open review" }).click();
    const reviewPageLinks = page.getByRole("navigation", { name: "Review pages" }).getByRole("link");
    await expect(reviewPageLinks).toHaveCount(2);
    await expect(reviewPageLinks.first()).toHaveText("Management Details");
    await expect(page.getByRole("navigation", { name: "Review pages" }).getByText("Management Archive")).toHaveCount(0);

    await page.getByRole("link", { name: "Concept detail" }).click();
    const token = await createShareLink(page);
    const { context, guestPage } = await openGuestPage(browser, token);
    const guestPageLinks = guestPage.getByRole("navigation", { name: "Shared prototype pages" }).getByRole("link");
    await expect(guestPageLinks).toHaveCount(2);
    await expect(guestPageLinks.first()).toHaveText("Management Details");
    await expect(guestPage.getByText("Management Archive", { exact: true })).toHaveCount(0);
    await context.close();

    await page.goto(`/concepts/${conceptId}`);
    await page.getByRole("button", { name: "Manage pages" }).click();
    await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
    await page.getByLabel("Enable Management Archive").check();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("3 of 3 enabled for review")).toBeVisible();

    await prisma.workspaceMember.update({
      where: {
        workspaceId_userId: {
          workspaceId: (await prisma.user.findUniqueOrThrow({ where: { email }, include: { memberships: true } })).memberships[0].workspaceId,
          userId: (await prisma.user.findUniqueOrThrow({ where: { email } })).id,
        },
      },
      data: { role: WorkspaceRole.REVIEWER },
    });
    await page.goto(`/concepts/${conceptId}`);
    await expect(page.getByRole("button", { name: "Manage pages" })).toHaveCount(0);
  });

  test("rebuilds an app-generated review index from enabled pages", async ({ page }) => {
    await registerOwner(page);
    const conceptId = await uploadGeneratedIndexConcept(page, `Generated Index ${Date.now()}`);
    const version = await prisma.conceptVersion.findFirstOrThrow({
      where: { conceptId, isCurrent: true },
      select: { id: true },
    });

    await page.getByRole("button", { name: "Manage pages" }).click();
    await page.getByLabel("Disable Generated Screen Two").uncheck();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Page order and visibility saved.")).toBeVisible();

    const response = await page.request.get(
      `/api/concepts/${conceptId}/versions/${version.id}/files/review-index.html`,
    );
    expect(response.ok()).toBe(true);
    const html = await response.text();
    expect(html).toContain("Generated Screen One");
    expect(html).not.toContain("Generated Screen Two");
  });
});
