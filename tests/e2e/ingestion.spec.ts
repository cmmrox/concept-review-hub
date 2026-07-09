import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
}

function createZipFixture(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "crh-ingestion-"));
  for (const [filePath, contents] of Object.entries(files)) {
    writeFileSync(join(dir, filePath), contents);
  }
  const zipPath = join(dir, "fixture.zip");
  execFileSync("zip", ["-qr", zipPath, ...Object.keys(files)], { cwd: dir });
  return zipPath;
}

async function registerOwner(page: import("@playwright/test").Page, prefix: string) {
  const email = uniqueEmail(prefix);
  await page.goto("/register");
  await page.getByLabel("Name", { exact: true }).fill("Ingestion Owner");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("StrongPass123!");
  await page.getByLabel("Workspace name").fill(`Ingestion Workspace ${Date.now()}`);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(/\/concepts/);
}

async function uploadConcept(page: import("@playwright/test").Page, conceptName: string, zipPath: string) {
  await page.goto("/concepts/upload");
  await page.getByLabel("Concept name").fill(conceptName);
  await page.locator('input[name="zipFile"]').setInputFiles(zipPath);
  await page.getByRole("button", { name: "Start ingestion" }).click();
  await expect(page).toHaveURL(/\/concepts\/concept_/);
}

test.describe("Stage 3 deterministic ingestion", () => {
  test("scans a connected index and marks concept ready", async ({ page }) => {
    const conceptName = `Connected Concept ${Date.now()}`;
    const zipPath = createZipFixture({
      "index.html":
        "<!doctype html><html><head><title>Home</title></head><body><a href=\"about.html\">About</a></body></html>",
      "about.html":
        "<!doctype html><html><head><title>About</title></head><body><a href=\"index.html\">Home</a></body></html>",
    });

    await registerOwner(page, "connected-owner");
    await uploadConcept(page, conceptName, zipPath);

    await page.getByRole("link", { name: "Ingestion review" }).click();
    await page.getByRole("button", { name: "Run scan again" }).click();

    await expect(page.getByRole("heading", { name: conceptName })).toBeVisible();
    await expect(page.getByText("Ready")).toBeVisible();
    await expect(page.getByText("Run: COMPLETED")).toBeVisible();
    await expect(page.getByText("Entry candidate: index.html")).toBeVisible();
    await expect(page.getByText("No warnings.")).toBeVisible();
    await expect(page.getByText("Home", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("About", { exact: true }).first()).toBeVisible();
  });

  test("generates and approves a review index for weak navigation", async ({ page }) => {
    const conceptName = `Weak Navigation ${Date.now()}`;
    const zipPath = createZipFixture({
      "landing.html":
        "<!doctype html><html><head><title>Landing</title></head><body><a href=\"missing.html\">Missing</a></body></html>",
      "orphan.html": "<!doctype html><html><head><title>Orphan</title></head><body>Orphan</body></html>",
    });

    await registerOwner(page, "weak-nav-owner");
    await uploadConcept(page, conceptName, zipPath);

    await page.getByRole("link", { name: "Ingestion review" }).click();
    await page.getByRole("button", { name: "Run scan again" }).click();

    await expect(page.getByText("Needs review")).toBeVisible();
    await expect(page.getByText("Run: NEEDS_REVIEW")).toBeVisible();
    await expect(page.getByText("Recommended entry: review-index.html")).toBeVisible();
    await expect(page.getByText("orphan HTML page")).toBeVisible();
    await expect(page.getByText("broken internal HTML link")).toBeVisible();
    await expect(page.getByText("Broken links: 1")).toBeVisible();
    await expect(page.getByText("Orphan pages: 1")).toBeVisible();

    await page.getByRole("button", { name: "Approve index" }).click();
    await expect(page).toHaveURL(/\/concepts\/concept_/);
    await expect(page.getByText("Ready")).toBeVisible();
    await expect(page.getByText("Entry: review-index.html")).toBeVisible();
  });
});
