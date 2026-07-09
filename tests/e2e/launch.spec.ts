import { expect, test, type BrowserContext, type Page } from "@playwright/test";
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

function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

async function createOwnerSession() {
  const email = uniqueEmail("launch-owner");
  const token = randomBytes(32).toString("base64url");
  const passwordHash = await hash("StrongPass123!");
  const workspace = await prisma.workspace.create({
    data: {
      name: `Launch Workspace ${Date.now()}`,
      slug: `launch-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    },
  });
  const user = await prisma.user.create({
    data: {
      email,
      name: "Launch Owner",
      passwordHash,
      memberships: {
        create: {
          workspaceId: workspace.id,
          role: WorkspaceRole.OWNER,
          joinedAt: new Date(),
        },
      },
      sessions: {
        create: {
          tokenHash: sha256(token),
          expiresAt: new Date(Date.now() + 1000 * 60 * 60),
        },
      },
    },
  });
  return { token, user, workspace };
}

async function addSessionCookie(context: BrowserContext, token: string, baseURL?: string) {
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
}

function createStressZipFixture(pageCount = 40) {
  const dir = mkdtempSync(join(tmpdir(), "crh-launch-"));
  const links = Array.from({ length: pageCount }, (_, index) => {
    const pageName = `pages/page-${index + 1}.html`;
    return `<a href="${pageName}">Page ${index + 1}</a>`;
  }).join("\n");
  writeFileSync(
    join(dir, "index.html"),
    `<!doctype html><html><body><h1>Launch Stress</h1>${links}</body></html>`,
  );
  for (let index = 0; index < pageCount; index += 1) {
    const filePath = `pages/page-${index + 1}.html`;
    mkdirSync(dirname(join(dir, filePath)), { recursive: true });
    writeFileSync(
      join(dir, filePath),
      `<!doctype html><html><body><h1>Page ${index + 1}</h1><a href="../index.html">Home</a></body></html>`,
    );
  }
  const zipPath = join(dir, "stress.zip");
  execFileSync("zip", ["-qr", zipPath, "index.html", "pages"], { cwd: dir });
  return zipPath;
}

async function expectAccessiblePage(page: Page) {
  const issues = await page.evaluate(() => {
    const isVisible = (element: Element) => {
      const htmlElement = element as HTMLElement;
      return Boolean(htmlElement.offsetParent || element.getClientRects().length);
    };
    const hasAccessibleText = (element: Element) => {
      const ariaLabel = element.getAttribute("aria-label");
      const labelledBy = element.getAttribute("aria-labelledby");
      const title = element.getAttribute("title");
      return Boolean(
        element.textContent?.trim() ||
          ariaLabel?.trim() ||
          labelledBy?.trim() ||
          title?.trim(),
      );
    };
    const results: string[] = [];

    if (!document.querySelector("main")) {
      results.push("Page is missing a main landmark.");
    }
    if (!document.querySelector("h1")) {
      results.push("Page is missing an h1.");
    }

    for (const control of Array.from(document.querySelectorAll("input, select, textarea"))) {
      const input = control as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
      if (!isVisible(input) || input.type === "hidden") {
        continue;
      }
      const hasLabel = Boolean(
        input.getAttribute("aria-label") ||
          input.getAttribute("aria-labelledby") ||
          document.querySelector(`label[for="${CSS.escape(input.id)}"]`) ||
          input.closest("label"),
      );
      if (!hasLabel) {
        results.push(`Control ${input.name || input.id || input.tagName} is missing an accessible name.`);
      }
    }

    for (const interactive of Array.from(document.querySelectorAll("a, button"))) {
      if (isVisible(interactive) && !hasAccessibleText(interactive)) {
        results.push(`${interactive.tagName.toLowerCase()} is missing accessible text.`);
      }
    }

    for (const image of Array.from(document.querySelectorAll("img"))) {
      if (!image.hasAttribute("alt")) {
        results.push("Image is missing alt text.");
      }
    }

    const ids = Array.from(document.querySelectorAll("[id]"), (element) => element.id);
    const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
    if (duplicateIds.length > 0) {
      results.push(`Duplicate ids found: ${[...new Set(duplicateIds)].join(", ")}`);
    }

    return results;
  });

  expect(issues).toEqual([]);
}

async function expectLoadWithinBudget(page: Page, path: string, budgetMs: number) {
  const startedAt = Date.now();
  const response = await page.goto(path, { waitUntil: "domcontentloaded" });
  const elapsed = Date.now() - startedAt;
  expect(response?.ok()).toBeTruthy();
  expect(elapsed).toBeLessThan(budgetMs);
}

test.afterAll(async () => {
  await prisma.$disconnect();
});

test.describe("Stage 9 production launch hardening", () => {
  test("core public/auth pages pass accessibility smoke and keyboard navigation", async ({ page }) => {
    await page.goto("/");
    await expectAccessiblePage(page);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: /Open workspace/ })).toBeFocused();

    await page.goto("/login");
    await expectAccessiblePage(page);
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Email")).toBeFocused();

    await page.goto("/register");
    await expectAccessiblePage(page);
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Name", { exact: true })).toBeFocused();
  });

  test("authenticated core pages pass accessibility smoke and timing budgets", async ({ page, context, baseURL }) => {
    const { token } = await createOwnerSession();
    await addSessionCookie(context, token, baseURL);

    for (const path of ["/concepts", "/concepts/upload", "/feedback", "/exports", "/settings"]) {
      await expectLoadWithinBudget(page, path, 6_000);
      await expectAccessiblePage(page);
      await expect(page.locator("body")).toBeVisible();
    }
  });

  test("readiness and metrics remain stable under repeated launch smoke requests", async ({ request }) => {
    const { token } = await createOwnerSession();
    const requests = Array.from({ length: 8 }, async () => {
      const ready = await request.get("/api/ready");
      const metrics = await request.get("/api/metrics", {
        headers: { Cookie: `crh_session=${token}` },
      });
      return { ready, metrics };
    });

    for (const { ready, metrics } of await Promise.all(requests)) {
      expect(ready.ok()).toBeTruthy();
      expect(metrics.ok()).toBeTruthy();
      expect(ready.headers()["x-request-id"]).toBeTruthy();
      expect(metrics.headers()["x-request-id"]).toBeTruthy();
    }
  });

  test("large navigation ZIP upload is accepted without destabilizing intake", async ({ page, context, baseURL }) => {
    const { token } = await createOwnerSession();
    await addSessionCookie(context, token, baseURL);

    await page.goto("/concepts/upload");
    await page.getByLabel("Concept name").fill(`Launch Stress ${Date.now()}`);
    await page.locator('input[name="zipFile"]').setInputFiles(createStressZipFixture());
    await page.getByRole("button", { name: "Start ingestion" }).click();

    await expect(page).toHaveURL(/\/concepts\/concept_/);
    await expect(page.getByText("Processing", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Ingestion review" })).toBeVisible();
  });
});
