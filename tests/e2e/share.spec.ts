import { expect, test, type Browser, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
}

function createZipFixture(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "crh-share-"));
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
  await page.getByLabel("Name", { exact: true }).fill("Share Owner");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("StrongPass123!");
  await page.getByLabel("Workspace name").fill(`Share Workspace ${Date.now()}`);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(/\/concepts/);
}

async function uploadReadyConcept(page: Page, conceptName: string) {
  const zipPath = createZipFixture({
    "index.html":
      '<!doctype html><html><head><title>Shared Home</title></head><body><main><h1>Shared Home</h1><a href="details.html">Details</a><section style="height: 1400px">Tall concept content</section><footer>End of concept</footer></main></body></html>',
    "details.html":
      '<!doctype html><html><head><title>Shared Details</title></head><body><h1>Shared Details</h1><a href="index.html">Home</a></body></html>',
  });

  await page.goto("/concepts/upload");
  await page.getByLabel("Concept name").fill(conceptName);
  await page.locator('input[name="zipFile"]').setInputFiles(zipPath);
  await page.getByRole("button", { name: "Start ingestion" }).click();
  await expect(page).toHaveURL(/\/concepts\/concept_/);
  await page.getByRole("link", { name: "Ingestion review" }).click();
  await expect(page.getByText("Run: COMPLETED", { exact: true })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("link", { name: "Concept detail" }).click();
}

async function createShareLink({
  page,
  permission,
  password,
}: {
  page: Page;
  permission: "VIEW_ONLY" | "COMMENT";
  password?: string;
}) {
  await page.getByLabel("Permission").selectOption(permission);
  await page.getByLabel("Expires in days").fill("14");
  if (password) {
    await page.getByLabel("Password").fill(password);
  }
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

test.describe("Stage 5 share links and guest review", () => {
  test("creates a password-protected comment link and allows a scoped guest comment", async ({
    browser,
    page,
  }) => {
    const conceptName = `Shared Comment Concept ${Date.now()}`;

    await registerOwner(page, "share-comment-owner");
    await uploadReadyConcept(page, conceptName);
    const token = await createShareLink({ page, permission: "COMMENT", password: "guest-pass-123" });

    const { context, guestPage } = await openGuestPage(browser, token);
    await expect(guestPage.getByRole("heading", { name: conceptName })).toBeVisible();
    await guestPage.getByLabel("Password").fill("wrong-pass");
    await guestPage.getByRole("button", { name: "Open shared review" }).click();
    await expect(guestPage.getByText("Password is incorrect.")).toBeVisible();

    await guestPage.getByLabel("Password").fill("guest-pass-123");
    await guestPage.getByRole("button", { name: "Open shared review" }).click();
    await expect(guestPage.getByText("Can comment")).toBeVisible();
    await expect(
      guestPage.frameLocator('iframe[title^="Shared prototype preview"]').getByRole("heading", {
        name: "Shared Home",
      }),
    ).toBeVisible();

    await guestPage.getByLabel("Name").fill("Guest Reviewer");
    await guestPage.getByLabel("Comment").fill("Guest feedback on the shared prototype.");
    await guestPage.getByRole("button", { name: "Add public comment" }).click();
    await expect(guestPage.getByText("Guest Reviewer: Guest feedback on the shared prototype.")).toBeVisible();

    await context.close();
  });

  test("hides internal reviewer notes from guests while public notes remain visible", async ({
    browser,
    page,
  }) => {
    const conceptName = `Shared Internal Concept ${Date.now()}`;

    await registerOwner(page, "share-internal-owner");
    await uploadReadyConcept(page, conceptName);

    // Leave one internal reviewer note and one public reviewer note on the entry page.
    await page.getByRole("link", { name: "Open review" }).click();
    await expect(page).toHaveURL(/\/review/);

    await page.getByRole("button", { name: "Page note" }).click();
    await page.getByLabel("Comment").fill("Internal reviewer note about pricing");
    await page.getByRole("checkbox", { name: /Internal note/ }).check();
    await page.getByRole("button", { name: "Add comment" }).click();
    await expect(page.getByText("Internal reviewer note about pricing")).toBeVisible();

    await page.getByRole("button", { name: "Page note" }).click();
    await page.getByLabel("Comment").fill("Public note visible to guests");
    await page.getByRole("button", { name: "Add comment" }).click();
    await expect(page.getByText("Public note visible to guests")).toBeVisible();

    // Share with the default "hide internal comments" behavior enabled.
    await page.getByRole("link", { name: "Concept detail" }).click();
    const token = await createShareLink({ page, permission: "COMMENT" });

    const { context, guestPage } = await openGuestPage(browser, token);
    await expect(guestPage.getByText("Public note visible to guests")).toBeVisible();
    await expect(guestPage.getByText("Internal reviewer note about pricing")).toHaveCount(0);
    await context.close();
  });

  test("enforces view-only links and gives guests responsive concept viewing controls", async ({
    browser,
    page,
  }, testInfo) => {
    const conceptName = `Shared View Concept ${Date.now()}`;

    await registerOwner(page, "share-view-owner");
    await uploadReadyConcept(page, conceptName);
    const token = await createShareLink({ page, permission: "VIEW_ONLY" });

    const { context, guestPage } = await openGuestPage(browser, token);
    await expect(guestPage.getByText("View only")).toBeVisible();
    await expect(guestPage.getByText("This link allows viewing only.")).toBeVisible();
    await expect(
      guestPage.frameLocator('iframe[title^="Shared prototype preview"]').getByRole("heading", {
        name: "Shared Home",
      }),
    ).toBeVisible();

    const zoomLevel = guestPage.getByLabel("Zoom level");
    await expect(zoomLevel).not.toHaveText("100%");
    await guestPage.getByRole("button", { name: "Actual size (100%)" }).click();
    await expect(zoomLevel).toHaveText("100%");
    await guestPage.getByRole("button", { name: "Zoom out" }).click();
    await expect(zoomLevel).toHaveText("90%");
    await guestPage.getByRole("button", { name: "Fit concept to viewer" }).click();
    await expect(zoomLevel).not.toHaveText("100%");

    if (testInfo.project.name === "mobile-chrome") {
      const frame = guestPage.frames().find((candidate) => candidate !== guestPage.mainFrame());
      expect(frame).toBeTruthy();
      await frame!.evaluate(() => {
        const target = document.body;
        const startTouches = [
          new Touch({ identifier: 1, target, clientX: 100, clientY: 180 }),
          new Touch({ identifier: 2, target, clientX: 200, clientY: 180 }),
        ];
        target.dispatchEvent(
          new TouchEvent("touchstart", {
            bubbles: true,
            cancelable: true,
            touches: startTouches,
          }),
        );
        const movedTouches = [
          new Touch({ identifier: 1, target, clientX: 50, clientY: 180 }),
          new Touch({ identifier: 2, target, clientX: 250, clientY: 180 }),
        ];
        target.dispatchEvent(
          new TouchEvent("touchmove", {
            bubbles: true,
            cancelable: true,
            touches: movedTouches,
          }),
        );
      });
      await expect(zoomLevel).not.toHaveText("100%");
    }

    if (process.env.QA_SCREENSHOTS === "1") {
      await guestPage.screenshot({
        path: `output/playwright/share-viewer-${testInfo.project.name}.png`,
        fullPage: true,
      });
    }

    await guestPage.getByRole("button", { name: "Fullscreen" }).click();
    await expect(guestPage.getByRole("button", { name: "Exit fullscreen" })).toBeVisible();
    const guestViewport = guestPage.viewportSize();
    if (guestViewport && guestViewport.width >= 1024) {
      // The keyboard hint is only rendered on large screens; touch devices exit
      // through the button instead.
      await expect(guestPage.getByText("Esc to exit")).toBeVisible();
    }
    await guestPage.getByLabel("Pages").selectOption({ label: "Shared Details" });
    await expect(
      guestPage.frameLocator('iframe[title^="Shared prototype preview"]').getByRole("heading", {
        name: "Shared Details",
      }),
    ).toBeVisible();
    if (process.env.QA_SCREENSHOTS === "1") {
      await guestPage.screenshot({
        path: `output/playwright/share-viewer-fullscreen-${testInfo.project.name}.png`,
      });
    }
    await guestPage.keyboard.press("Escape");
    await expect(guestPage.getByRole("button", { name: "Fullscreen" })).toBeVisible();
    await expect(guestPage.getByRole("button", { name: "Exit fullscreen" })).toBeHidden();
    await context.close();

    await page.getByRole("button", { name: "Revoke" }).first().click();
    await expect(page.getByText("Share link revoked.")).toBeVisible();

    const { context: revokedContext, guestPage: revokedGuestPage } = await openGuestPage(browser, token);
    await expect(revokedGuestPage.getByRole("heading", { name: "This link is unavailable" })).toBeVisible();
    await revokedContext.close();
  });
});
