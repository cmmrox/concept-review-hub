import { expect, test } from "@playwright/test";
import { hash } from "@node-rs/argon2";
import { PrismaClient, WorkspaceRole } from "@prisma/client";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const prisma = new PrismaClient();

function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function createWorkspaceWithMembers() {
  const ownerEmail = uniqueEmail("settings-owner");
  const reviewerEmail = uniqueEmail("settings-reviewer");
  const token = randomBytes(32).toString("base64url");
  const passwordHash = await hash("StrongPass123!");

  const workspace = await prisma.workspace.create({
    data: {
      name: `Settings Workspace ${Date.now()}`,
      slug: `settings-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    },
  });
  const owner = await prisma.user.create({
    data: {
      email: ownerEmail,
      name: "Settings Owner",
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
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + 1000 * 60 * 60),
        },
      },
    },
  });
  const reviewer = await prisma.user.create({
    data: {
      email: reviewerEmail,
      name: "Settings Reviewer",
      passwordHash,
      memberships: {
        create: {
          workspaceId: workspace.id,
          role: WorkspaceRole.REVIEWER,
          joinedAt: new Date(),
        },
      },
    },
  });

  return { owner, ownerEmail, reviewer, reviewerEmail, token, workspace };
}

function createLargeZipFixture() {
  const dir = mkdtempSync(join(tmpdir(), "crh-settings-"));
  writeFileSync(join(dir, "index.html"), "<!doctype html><html><body><h1>Large</h1></body></html>");
  writeFileSync(join(dir, "payload.txt"), randomBytes(1_200_000));
  const zipPath = join(dir, "large.zip");
  execFileSync("zip", ["-qr", zipPath, "index.html", "payload.txt"], { cwd: dir });
  return zipPath;
}

test.afterAll(async () => {
  await prisma.$disconnect();
});

test.describe("Stage 8 workspace administration", () => {
  test("owner updates member roles and filters audit events", async ({ page, context, baseURL }) => {
    const { reviewerEmail, token } = await createWorkspaceWithMembers();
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

    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: "Workspace Settings" })).toBeVisible();
    await expect(page.getByText("Dependency status")).toBeVisible();
    await expect(page.getByText("Local storage")).toBeVisible();

    const reviewerRow = page.getByTestId(`member-row-${reviewerEmail}`);
    await reviewerRow.locator('select[name="role"]').selectOption("ADMIN");
    await reviewerRow.getByRole("button", { name: "Save" }).click();

    await expect(page).toHaveURL(/\/settings\?memberUpdated=1/);
    await expect(
      page.getByTestId(`member-row-${reviewerEmail}`).locator("span", { hasText: "ADMIN" }),
    ).toBeVisible();

    await page.getByPlaceholder("Action contains").fill("member_role");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/action=member_role/);
    const auditRow = page.getByTestId("audit-event-row").filter({ hasText: "workspace.member_role_updated" }).first();
    await expect(auditRow).toBeVisible();
    await expect(auditRow.getByText(reviewerEmail)).toBeVisible();
  });

  test("audit log paginates with a stable cursor", async ({ page, context, baseURL }) => {
    const { owner, token, workspace } = await createWorkspaceWithMembers();
    const base = Date.now();
    await prisma.auditEvent.createMany({
      data: Array.from({ length: 60 }, (_, index) => ({
        workspaceId: workspace.id,
        actorId: owner.id,
        action: "qa.pagination_event",
        entityType: "concept",
        entityId: `qa-${index}`,
        createdAt: new Date(base - index * 1000),
      })),
    });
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

    await page.goto("/settings?action=qa.pagination_event");
    await expect(page.getByTestId("audit-event-row")).toHaveCount(50);
    await expect(page.getByText("qa-0", { exact: false }).first()).toBeVisible();

    await page.getByTestId("audit-older-link").click();
    await expect(page).toHaveURL(/cursor=/);
    await expect(page.getByTestId("audit-event-row")).toHaveCount(10);
    await expect(page.getByText("End of history")).toBeVisible();
    await expect(page.getByRole("link", { name: "← Newest events" })).toBeVisible();
  });

  test("last owner is protected and upload limit is enforced", async ({ page, context, baseURL }) => {
    const { ownerEmail, token, workspace } = await createWorkspaceWithMembers();
    await prisma.workspaceMember.deleteMany({
      where: {
        workspaceId: workspace.id,
        user: { email: { not: ownerEmail } },
      },
    });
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

    await page.goto("/settings");
    const ownerRow = page.getByTestId(`member-row-${ownerEmail}`);
    await ownerRow.locator('select[name="role"]').selectOption("REVIEWER");
    await ownerRow.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("A workspace must keep at least one owner.")).toBeVisible();

    await page.getByLabel("ZIP upload limit (MB)").fill("1");
    await page.getByLabel("Storage limit (GB)").fill("2");
    await page.getByRole("button", { name: "Save limits" }).click();
    await expect(page).toHaveURL(/\/settings\?limitsUpdated=1/);
    await expect(page.getByText("workspace.limits_updated")).toBeVisible();

    await page.goto("/concepts/upload");
    await page.getByLabel("Concept name").fill(`Limit Concept ${Date.now()}`);
    await page.locator('input[name="zipFile"]').setInputFiles(createLargeZipFixture());
    await page.getByRole("button", { name: "Start ingestion" }).click();
    await expect(page.getByText("ZIP file exceeds the configured upload limit.")).toBeVisible();
  });
});
