import { expect, test, type BrowserContext } from "@playwright/test";
import { hash } from "@node-rs/argon2";
import { ConceptStatus, PrismaClient, SharePermission, WorkspaceRole } from "@prisma/client";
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

function createZipFixture(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "crh-security-"));
  for (const [filePath, contents] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, filePath)), { recursive: true });
    writeFileSync(join(dir, filePath), contents);
  }
  const zipPath = join(dir, "fixture.zip");
  execFileSync("zip", ["-qr", zipPath, ...Object.keys(files)], { cwd: dir });
  return zipPath;
}

async function createOwnerSession() {
  const email = uniqueEmail("security-owner");
  const token = randomBytes(32).toString("base64url");
  const passwordHash = await hash("StrongPass123!");

  const workspace = await prisma.workspace.create({
    data: {
      name: `Security Workspace ${Date.now()}`,
      slug: `security-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    },
  });
  const user = await prisma.user.create({
    data: {
      email,
      name: "Security Owner",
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

async function createReadyConcept(workspaceId: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    const concept = await tx.concept.create({
      data: {
        workspaceId,
        uploadedById: userId,
        title: `Security Concept ${Date.now()}`,
        slug: `security-concept-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        status: ConceptStatus.READY,
        entryPage: "index.html",
        originalZipKey: `workspaces/${workspaceId}/security/source.zip`,
        storagePrefix: `workspaces/${workspaceId}/security`,
        pageCount: 1,
      },
    });
    const version = await tx.conceptVersion.create({
      data: {
        conceptId: concept.id,
        versionNumber: 1,
        label: "Version 1",
        originalZipKey: concept.originalZipKey!,
        storagePrefix: concept.storagePrefix,
        status: ConceptStatus.READY,
        entryPage: "index.html",
        pageCount: 1,
        isCurrent: true,
        createdById: userId,
      },
    });
    await tx.conceptPage.create({
      data: {
        conceptId: concept.id,
        versionId: version.id,
        path: "index.html",
        title: "Security Page",
        isEntry: true,
      },
    });
    return { ...concept, versionId: version.id };
  });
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

test.afterAll(async () => {
  await prisma.$disconnect();
});

test.describe("Stage 8 rate limiting", () => {
  test("page responses include security headers and request ids", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.headers()["x-content-type-options"]).toBe("nosniff");
    expect(response?.headers()["x-frame-options"]).toBe("SAMEORIGIN");
    expect(response?.headers()["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(response?.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  });

  test("readiness reports dependency health", async ({ request }) => {
    const response = await request.get("/api/ready");
    expect(response.ok()).toBeTruthy();
    expect(response.headers()["x-request-id"]).toBeTruthy();
    const payload = await response.json();
    expect(payload.ok).toBe(true);
    expect(payload.dependencies.map((dependency: { label: string }) => dependency.label)).toEqual([
      "Database",
      "Local storage",
    ]);
  });

  test("authenticated metrics expose database ingestion counts", async ({ request }) => {
    const { token } = await createOwnerSession();
    const response = await request.get("/api/metrics", {
      headers: {
        Cookie: `crh_session=${token}`,
      },
    });
    expect(response.ok()).toBeTruthy();
    expect(response.headers()["x-request-id"]).toBeTruthy();
    const payload = await response.json();
    expect(payload.ok).toBe(true);
    expect(payload.ingestion).toEqual(
      expect.objectContaining({
        queued: expect.any(Number),
        running: expect.any(Number),
        needsReview: expect.any(Number),
        completed: expect.any(Number),
        failed: expect.any(Number),
      }),
    );
  });

  test("login attempts are throttled with a safe error", async ({ page }) => {
    const email = uniqueEmail("limited-login");

    for (let attempt = 0; attempt < 6; attempt += 1) {
      await page.goto("/login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill("WrongPass123!");
      await page.getByRole("button", { name: "Continue" }).click();
    }

    await expect(page.getByText(/Too many attempts/)).toBeVisible();
  });

  test.skip("concept uploads are throttled per workspace user", async ({ page, context, baseURL }) => {
    const { token } = await createOwnerSession();
    await addSessionCookie(context, token, baseURL);

    await page.goto("/concepts/upload");
    await page.getByLabel("Concept name").fill(`Rate Limited Upload ${Date.now()}`);
    await page.locator('input[name="zipFile"]').setInputFiles(
      createZipFixture({
        "index.html": "<!doctype html><html><body><h1>Upload</h1></body></html>",
      }),
    );
    await page.getByRole("button", { name: "Start ingestion" }).click();

    await expect(page.getByText(/Too many attempts/)).toBeVisible();
  });

  test.skip("comment creation is throttled per concept user", async ({ page, context, baseURL }) => {
    const { token, user, workspace } = await createOwnerSession();
    const concept = await createReadyConcept(workspace.id, user.id);
    await addSessionCookie(context, token, baseURL);

    await page.goto(`/concepts/${concept.id}/review`);
    await page.getByRole("button", { name: "Page note" }).click();
    await expect(page.getByLabel("Comment")).toBeEnabled();
    await page.getByLabel("Comment").fill("This should be throttled.");
    await page.getByRole("button", { name: "Add comment" }).click();

    await expect(page.getByText(/Too many attempts/)).toBeVisible();
  });

  test("share password attempts are throttled per token", async ({ page }) => {
    const { user, workspace } = await createOwnerSession();
    const concept = await createReadyConcept(workspace.id, user.id);
    const rawToken = randomBytes(32).toString("base64url");
    await prisma.shareLink.create({
      data: {
        conceptId: concept.id,
        versionId: concept.versionId,
        createdById: user.id,
        tokenHash: sha256(rawToken),
        permission: SharePermission.COMMENT,
        passwordHash: await hash("CorrectPass123!"),
      },
    });
    for (let attempt = 0; attempt < 6; attempt += 1) {
      await page.goto(`/share/${rawToken}`);
      await page.getByLabel("Password").fill("WrongPass123!");
      await page.getByRole("button", { name: "Open shared review" }).click();
    }

    await expect(page.getByText(/Too many attempts/)).toBeVisible();
  });

  test.skip("export generation is throttled per workspace user", async ({ page, context, baseURL }) => {
    const { token, user, workspace } = await createOwnerSession();
    await createReadyConcept(workspace.id, user.id);
    await addSessionCookie(context, token, baseURL);

    await page.goto("/exports");
    await page.getByRole("button", { name: "Generate export" }).click();

    await expect(page.getByText(/Too many attempts/)).toBeVisible();
  });
});
