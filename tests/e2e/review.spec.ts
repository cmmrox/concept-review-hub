import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
}

function createZipFixture(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "crh-review-"));
  for (const [filePath, contents] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, filePath)), { recursive: true });
    writeFileSync(join(dir, filePath), contents);
  }
  const zipPath = join(dir, "fixture.zip");
  execFileSync("zip", ["-qr", zipPath, ...Object.keys(files)], { cwd: dir });
  return zipPath;
}

function createAttachment(name: string, contents: string) {
  const dir = mkdtempSync(join(tmpdir(), "crh-attachment-"));
  const filePath = join(dir, name);
  writeFileSync(filePath, contents);
  return filePath;
}

async function registerOwner(page: Page, prefix: string) {
  const email = uniqueEmail(prefix);
  await page.goto("/register");
  await page.getByLabel("Name", { exact: true }).fill("Review Owner");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("StrongPass123!");
  await page.getByLabel("Workspace name").fill(`Review Workspace ${Date.now()}`);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(/\/concepts/);
}

async function uploadReadyConcept(page: Page, conceptName: string) {
  const zipPath = createZipFixture({
    "index.html":
      '<!doctype html><html><head><title>Prototype Home</title><link rel="stylesheet" href="styles/site.css"></head><body><main><h1>Prototype Home</h1><a href="details.html">Details</a></main></body></html>',
    "details.html":
      '<!doctype html><html><head><title>Prototype Details</title></head><body><h1>Prototype Details</h1><a href="index.html">Home</a></body></html>',
    "styles/site.css": "body{font-family:sans-serif;background:#f8fafc;color:#0f172a} main{padding:32px}",
  });

  await page.goto("/concepts/upload");
  await page.getByLabel("Concept name").fill(conceptName);
  await page.locator('input[name="zipFile"]').setInputFiles(zipPath);
  await page.getByRole("button", { name: "Start ingestion" }).click();
  await expect(page).toHaveURL(/\/concepts\/concept_/);

  await page.getByRole("link", { name: "Ingestion review" }).click();
  await expect(page.getByText("Run: COMPLETED", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Concept detail" }).click();
  await page.getByRole("link", { name: "Open review" }).click();
  await expect(page.getByRole("heading", { name: conceptName })).toBeVisible();
}

test.describe("Stage 4 prototype review", () => {
  test("renders a secure prototype page and creates a pinned comment with attachment and reply", async ({
    page,
  }) => {
    const conceptName = `Reviewable Concept ${Date.now()}`;
    const attachmentPath = createAttachment("evidence.txt", "Button copy should be clearer.");

    await registerOwner(page, "review-owner");
    await uploadReadyConcept(page, conceptName);

    const frame = page.frameLocator('iframe[title^="Prototype preview"]');
    await expect(frame.getByRole("heading", { name: "Prototype Home" })).toBeVisible();

    await page.getByRole("button", { name: "Mobile" }).click();
    await expect(page.getByTestId("prototype-frame")).toHaveAttribute("data-viewport", "Mobile");
    await expect.poll(async () => {
      return page.getByTestId("prototype-frame").evaluate((element) => {
        return element.getBoundingClientRect().width;
      });
    }).toBeLessThanOrEqual(390);
    await page.getByRole("button", { name: "Desktop" }).click();

    await page.getByRole("button", { name: "Place pin" }).click();
    await expect(page.getByTestId("pin-placement-overlay")).toBeVisible();
    await page.getByTestId("pin-placement-overlay").click({ position: { x: 260, y: 180 } });
    await expect(page.getByLabel("Comment")).toBeEnabled();
    await page.getByLabel("Comment").fill("Please make the primary call to action clearer.");
    await page.locator('input[name="attachment"]').setInputFiles(attachmentPath);
    await page.getByRole("button", { name: "Add comment" }).click();

    await expect(page.getByText("Pin 1", { exact: true })).toBeVisible();
    await expect(page.getByText("Please make the primary call to action clearer.")).toBeVisible();
    await expect(page.getByText("evidence.txt")).toBeVisible();
    await expect(page.locator('a[href^="#comment-"]').first()).toHaveText("1");

    await page.getByPlaceholder("Reply to this thread").fill("Confirmed, this is tracked for revision.");
    await page.getByRole("button", { name: "Reply" }).click();

    await expect(page.getByText("Confirmed, this is tracked for revision.")).toBeVisible();

    await page.getByRole("button", { name: "Resolved" }).click();
    await expect(page.getByTestId("comment-status").first()).toHaveText("RESOLVED");

    await page.getByRole("button", { name: "Page note" }).click();
    await expect(page.getByLabel("Comment")).toBeEnabled();
    await page.getByLabel("Comment").fill("Whole page copy needs review.");
    await page.getByRole("button", { name: "Add comment" }).click();

    await expect(page.getByText("Page note 2")).toBeVisible();
    await expect(page.getByText("Whole page copy needs review.")).toBeVisible();
  });

  test("zooms and fullscreens the review canvas with pin flow intact", async ({ page }) => {
    const conceptName = `Zoomable Concept ${Date.now()}`;

    await registerOwner(page, "zoom-owner");
    await uploadReadyConcept(page, conceptName);

    const frame = page.frameLocator('iframe[title^="Prototype preview"]');
    await expect(frame.getByRole("heading", { name: "Prototype Home" })).toBeVisible();

    const zoomLevel = page.getByLabel("Zoom level");
    await expect(zoomLevel).toBeVisible();
    await expect(page.getByRole("button", { name: "Fit concept to viewer" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await page.getByRole("button", { name: "Actual size (100%)" }).click();
    await expect(zoomLevel).toHaveText("100%");
    await page.getByRole("button", { name: "Zoom out" }).click();
    await expect(zoomLevel).toHaveText("90%");
    await expect
      .poll(() =>
        page
          .locator('iframe[title^="Prototype preview"]')
          .evaluate(
            (element) =>
              (element as HTMLIFrameElement).contentDocument?.documentElement.style.zoom ?? "",
          ),
      )
      .toBe("0.9");
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect(zoomLevel).toHaveText("100%");

    const section = page.getByTestId("review-canvas-section");
    await page.getByRole("button", { name: "Fullscreen" }).click();
    await expect(section).toHaveAttribute("data-fullscreen", "true");
    await expect(page.getByRole("button", { name: "Exit fullscreen" })).toBeVisible();
    await expect(zoomLevel).toBeVisible();

    await page.getByRole("button", { name: "Place pin" }).click();
    await page.getByTestId("pin-placement-overlay").click({ position: { x: 120, y: 120 } });
    await expect(section).toHaveAttribute("data-fullscreen", "false");
    await expect(page.getByLabel("Comment")).toBeEnabled();

    await page.getByRole("button", { name: "Fullscreen" }).click();
    await expect(section).toHaveAttribute("data-fullscreen", "true");
    await page.keyboard.press("Escape");
    await expect(section).toHaveAttribute("data-fullscreen", "false");
  });

  test("rejects unsupported comment attachments without creating a comment", async ({ page }) => {
    const conceptName = `Attachment Validation ${Date.now()}`;
    const attachmentPath = createAttachment("bad.bin", "not an allowed review attachment");

    await registerOwner(page, "attachment-owner");
    await uploadReadyConcept(page, conceptName);

    await page.getByRole("button", { name: "Place pin" }).click();
    await expect(page.getByTestId("pin-placement-overlay")).toBeVisible();
    await page.getByTestId("pin-placement-overlay").click({ position: { x: 180, y: 140 } });
    await expect(page.getByLabel("Comment")).toBeEnabled();
    await page.getByLabel("Comment").fill("This comment should not be created.");
    await page.locator('input[name="attachment"]').setInputFiles(attachmentPath);
    await page.getByRole("button", { name: "Add comment" }).click();

    await expect(page.getByText("Attachment type is not allowed.")).toBeVisible();
    await expect(page.getByText("This comment should not be created.")).toHaveCount(0);
  });
});
