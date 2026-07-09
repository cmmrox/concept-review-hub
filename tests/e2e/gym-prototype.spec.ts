import { expect, test, type ConsoleMessage, type Page } from "@playwright/test";
import { existsSync } from "node:fs";

const gymPrototypeZipPath = "/Users/cmmrox/Personal/Projects/Concepts/gym_prototype.zip";

function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
}

async function registerOwner(page: Page) {
  await page.goto("/register");
  await page.getByLabel("Name", { exact: true }).fill("Gym Prototype Owner");
  await page.getByLabel("Email").fill(uniqueEmail("gym-prototype-owner"));
  await page.getByLabel("Password").fill("StrongPass123!");
  await page.getByLabel("Workspace name").fill(`Gym Prototype QA ${Date.now()}`);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(/\/concepts/, { timeout: 30_000 });
}

function isIgnoredConsoleMessage(message: ConsoleMessage) {
  const text = message.text();
  return (
    text.includes("React DevTools") ||
    text.includes("[HMR]") ||
    text.includes("allow-scripts and allow-same-origin")
  );
}

test.describe("Gym prototype regression", () => {
  test("renders every uploaded Jymly prototype page without blank iframes", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium-desktop", "Full prototype visual sweep runs on desktop only.");
    test.skip(!existsSync(gymPrototypeZipPath), "gym_prototype.zip is not available on this machine.");
    test.setTimeout(120_000);

    const consoleProblems: string[] = [];
    page.on("console", (message) => {
      if (!isIgnoredConsoleMessage(message) && ["error", "warning"].includes(message.type())) {
        consoleProblems.push(`${message.type()}: ${message.text()}`);
      }
    });
    page.on("pageerror", (error) => consoleProblems.push(`pageerror: ${error.message}`));

    await registerOwner(page);

    await page.goto("/concepts/upload");
    await page.getByLabel("Concept name").fill(`Jymly Gym Prototype ${Date.now()}`);
    await page.locator('input[name="zipFile"]').setInputFiles(gymPrototypeZipPath);
    await page.getByRole("button", { name: "Start ingestion" }).click();
    await expect(page).toHaveURL(/\/concepts\/concept_/, { timeout: 30_000 });

    await page.getByRole("link", { name: "Ingestion review" }).click();
    await page.getByRole("button", { name: "Run scan again" }).click();
    await expect(page.getByText(/Run: (COMPLETED|NEEDS_REVIEW)/)).toBeVisible({ timeout: 60_000 });

    await page.getByRole("link", { name: "Open review" }).click();
    await expect(page).toHaveURL(/\/review/, { timeout: 30_000 });

    const pageLinks = page
      .locator('a[href*="/review?"][href*="pageId="]')
      .filter({ hasNotText: "v1" });
    await expect(pageLinks).toHaveCount(10);

    const count = await pageLinks.count();
    for (let index = 0; index < count; index += 1) {
      const link = pageLinks.nth(index);
      const label = (await link.textContent())?.trim() ?? `page ${index + 1}`;
      await link.click();

      const frame = page.frameLocator('iframe[title^="Prototype preview"]');
      await expect.poll(
        async () => {
          return frame.locator("body").evaluate((body) => {
            const htmlBody = body as HTMLBodyElement;
            return {
              textLength: htmlBody.innerText.trim().length,
              visibleElements: Array.from(htmlBody.querySelectorAll("*")).filter((element) => {
                const rect = element.getBoundingClientRect();
                const style = getComputedStyle(element);
                return (
                  rect.width > 0 &&
                  rect.height > 0 &&
                  rect.width * rect.height > 100 &&
                  style.display !== "none" &&
                  style.visibility !== "hidden" &&
                  Number(style.opacity) !== 0
                );
              }).length,
              unrenderedDcTags: body.querySelectorAll("x-dc, sc-for, sc-if").length,
            };
          });
        },
        { message: `${label} should render visible prototype content`, timeout: 15_000 },
      ).toMatchObject({
        textLength: expect.any(Number),
        visibleElements: expect.any(Number),
        unrenderedDcTags: 0,
      });

      const stats = await frame.locator("body").evaluate((body) => ({
        textLength: (body as HTMLBodyElement).innerText.trim().length,
        visibleElements: Array.from((body as HTMLBodyElement).querySelectorAll("*")).filter((element) => {
          const rect = element.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0 && rect.width * rect.height > 100;
        }).length,
      }));
      expect(stats.textLength, `${label} iframe text`).toBeGreaterThan(0);
      expect(stats.visibleElements, `${label} visible elements`).toBeGreaterThan(0);
    }

    expect(consoleProblems).toEqual([]);
  });
});
