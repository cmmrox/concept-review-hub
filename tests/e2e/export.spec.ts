import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { PrismaClient, WorkspaceRole } from "@prisma/client";
import { hash } from "@node-rs/argon2";

const prisma = new PrismaClient();

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function createRawToken() {
  return randomBytes(32).toString("base64url");
}

function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
}

function createZipFixture(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "crh-export-"));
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
  await page.getByLabel("Name", { exact: true }).fill("Export Owner");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("StrongPass123!");
  await page.getByLabel("Workspace name").fill(`Export Workspace ${Date.now()}`);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(/\/concepts/);
  return email;
}

async function uploadReadyConceptWithComment(page: Page, conceptName: string) {
  const zipPath = createZipFixture({
    "index.html":
      '<!doctype html><html><head><title>Export Home</title></head><body><main><h1>Export Home</h1><a href="details.html">Details</a></main></body></html>',
    "details.html":
      '<!doctype html><html><head><title>Export Details</title></head><body><h1>Export Details</h1><a href="index.html">Home</a></body></html>',
  });

  await page.goto("/concepts/upload");
  await page.getByLabel("Concept name").fill(conceptName);
  await page.locator('input[name="zipFile"]').setInputFiles(zipPath);
  await page.getByRole("button", { name: "Start ingestion" }).click();
  await expect(page).toHaveURL(/\/concepts\/concept_/);
  await page.getByRole("link", { name: "Ingestion review" }).click();
  await expect(page.getByText("Run: COMPLETED", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Open review" }).click();
  await page.getByRole("button", { name: "Page note" }).click();
  await expect(page.getByLabel("Comment")).toBeEnabled();
  await page.getByLabel("Comment").fill("Export this unresolved review comment.");
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(page.getByText("Export this unresolved review comment.")).toBeVisible();

  await page.getByRole("button", { name: "Annotate", exact: true }).click();
  const frame = page.frameLocator('iframe[title^="Prototype preview"]');
  await frame.getByRole("heading", { name: "Export Home" }).click();
  await expect(page.getByTestId("selected-element-chip")).toBeVisible();
  await page.getByLabel("Comment").fill("Export this element annotation.");
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(page.getByText("Export this element annotation.")).toBeVisible();
}

async function createReviewerSessionForOwnerWorkspace(ownerEmail: string) {
  const owner = await prisma.user.findUnique({
    where: { email: ownerEmail },
    include: { memberships: true },
  });
  if (!owner?.memberships[0]) {
    throw new Error("Owner workspace membership not found.");
  }

  const reviewerEmail = uniqueEmail("export-reviewer");
  const reviewer = await prisma.user.create({
    data: {
      name: "Export Reviewer",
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
  return token;
}

test.afterAll(async () => {
  await prisma.$disconnect();
});

test.describe("Stage 6 Claude-ready exports", () => {
  test("owner generates and downloads a concept JSON export", async ({ page }) => {
    const conceptName = `Exportable Concept ${Date.now()}`;

    await registerOwner(page, "export-owner");
    await uploadReadyConceptWithComment(page, conceptName);

    await page.goto("/exports");
    await expect(page.getByRole("heading", { name: "Claude-ready feedback package" })).toBeVisible();
    await page.getByRole("button", { name: "Generate export" }).click();
    await expect(page.getByText("COMPLETED").first()).toBeVisible();
    await expect(page.getByText("2 pages · 2 comments", { exact: true })).toBeVisible();

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("link", { name: "Download JSON" }).first().click();
    const download = await downloadPromise;
    const path = await download.path();
    expect(path).toBeTruthy();
    const json = JSON.parse(await download.createReadStream().then(async (stream) => {
      const chunks: Buffer[] = [];
      for await (const chunk of stream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      return Buffer.concat(chunks).toString("utf8");
    }));

    expect(json.schemaVersion).toBe("1.2");
    expect(json.instructionsForClaude).toContain("target.type");
    expect(json.instructionsForClaude).toContain("CSS selector");
    expect(json.concepts[0].title).toBe(conceptName);
    expect(json.concepts[0].pages).toHaveLength(2);
    expect(json.concepts[0].pages.every((exportedPage: { isReviewEnabled: boolean }) => exportedPage.isReviewEnabled)).toBe(true);
    expect(json.concepts[0].reviewConfigurations[0].pageConfigRevision).toBe(0);
    expect(json.concepts[0].comments[0].body).toBe("Export this unresolved review comment.");
    expect(json.concepts[0].commentTargetCounts).toEqual({ PAGE: 1, AREA: 0, ELEMENT: 1 });
    const elementComment = json.concepts[0].comments.find(
      (comment: { target: { type: string } }) => comment.target.type === "ELEMENT",
    );
    expect(elementComment.body).toBe("Export this element annotation.");
    expect(elementComment.target.selector).toBe("body > main > h1");
    expect(elementComment.target.textSnippet).toBe("Export Home");
    expect(elementComment.pagePath).toBe("index.html");
    expect(json.concepts[0].links.length).toBeGreaterThan(0);
    expect(json.concepts[0].ingestion.length).toBeGreaterThan(0);
  });

  test("reviewer cannot access export UI", async ({ browser, page, baseURL }) => {
    const ownerEmail = await registerOwner(page, "export-rbac-owner");
    const reviewerToken = await createReviewerSessionForOwnerWorkspace(ownerEmail);

    const context = await browser.newContext();
    await context.addCookies([
      {
        name: "crh_session",
        value: reviewerToken,
        domain: new URL(baseURL ?? "http://localhost:3000").hostname,
        path: "/",
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
    const reviewerPage = await context.newPage();
    await reviewerPage.goto("/exports");
    await expect(reviewerPage).toHaveURL(/\/concepts\?error=forbidden/);
    await context.close();
  });
});
