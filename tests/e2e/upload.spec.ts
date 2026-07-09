import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
}

function createZipFixture() {
  const dir = mkdtempSync(join(tmpdir(), "crh-upload-"));
  writeFileSync(
    join(dir, "index.html"),
    "<!doctype html><html><head><title>Upload Fixture</title></head><body><a href=\"about.html\">About</a></body></html>",
  );
  writeFileSync(join(dir, "about.html"), "<!doctype html><html><body>About</body></html>");
  writeFileSync(join(dir, "style.css"), "body { font-family: system-ui; }");
  const zipPath = join(dir, "fixture.zip");
  execFileSync("zip", ["-qr", zipPath, "index.html", "about.html", "style.css"], { cwd: dir });
  return zipPath;
}

test.describe("Stage 2 concept upload intake", () => {
  test("owner uploads a ZIP and sees a processing concept", async ({ page }) => {
    const email = uniqueEmail("upload-owner");
    const password = "StrongPass123!";
    const workspaceName = `Upload Workspace ${Date.now()}`;
    const conceptName = `Uploaded Concept ${Date.now()}`;
    const zipPath = createZipFixture();

    await page.goto("/register");
    await page.getByLabel("Name", { exact: true }).fill("Upload Owner");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByLabel("Workspace name").fill(workspaceName);
    await page.getByRole("button", { name: "Create workspace" }).click();
    await expect(page).toHaveURL(/\/concepts/);

    await page.goto("/concepts/upload");
    await expect(page.getByRole("heading", { name: "Create a reviewable concept" })).toBeVisible();
    await page.getByLabel("Concept name").fill(conceptName);
    await page.locator('input[name="zipFile"]').setInputFiles(zipPath);
    await page.getByRole("button", { name: "Start ingestion" }).click();

    await expect(page).toHaveURL(/\/concepts\/concept_/);
    await expect(page.getByRole("heading", { name: conceptName })).toBeVisible();
    await expect(page.getByText("Processing", { exact: true })).toBeVisible();
    await expect(page.getByText("Latest ingestion status: QUEUED")).toBeVisible();

    await page.goto("/concepts");
    await expect(page.getByText(conceptName)).toBeVisible();
    await page.getByRole("link", { name: "Processing", exact: true }).click();
    await expect(page.getByText(conceptName)).toBeVisible();
  });

  test("rejects non-ZIP uploads", async ({ page }) => {
    const email = uniqueEmail("upload-invalid");
    const password = "StrongPass123!";
    const textPath = join(mkdtempSync(join(tmpdir(), "crh-invalid-")), "not-a-zip.txt");
    writeFileSync(textPath, "not a zip");

    await page.goto("/register");
    await page.getByLabel("Name", { exact: true }).fill("Invalid Upload Owner");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByLabel("Workspace name").fill("Invalid Upload Workspace");
    await page.getByRole("button", { name: "Create workspace" }).click();
    await expect(page).toHaveURL(/\/concepts/);

    await page.goto("/concepts/upload");
    await page.getByLabel("Concept name").fill("Bad Upload");
    await page.locator('input[name="zipFile"]').setInputFiles(textPath);
    await page.getByRole("button", { name: "Start ingestion" }).click();

    await expect(page).toHaveURL(/\/concepts\/upload\?error=/);
    await expect(page.getByText("Only ZIP files are accepted.")).toBeVisible();
  });
});
