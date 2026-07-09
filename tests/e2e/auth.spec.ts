import { expect, test } from "@playwright/test";
import { PrismaClient, WorkspaceRole } from "@prisma/client";
import { hash } from "@node-rs/argon2";
import { createHash, randomBytes } from "node:crypto";

function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
}

const prisma = new PrismaClient();

function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

async function createAuthenticatedMember(role: WorkspaceRole) {
  const email = uniqueEmail(role.toLowerCase());
  const token = randomBytes(32).toString("base64url");
  const passwordHash = await hash("StrongPass123!");

  const { user, workspace } = await prisma.$transaction(async (tx) => {
    const createdUser = await tx.user.create({
      data: {
        email,
        name: `${role} User`,
        passwordHash,
      },
    });
    const createdWorkspace = await tx.workspace.create({
      data: {
        name: `${role} Workspace ${Date.now()}`,
        slug: `${role.toLowerCase()}-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      },
    });
    await tx.workspaceMember.create({
      data: {
        workspaceId: createdWorkspace.id,
        userId: createdUser.id,
        role,
        joinedAt: new Date(),
      },
    });
    await tx.session.create({
      data: {
        userId: createdUser.id,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + 1000 * 60 * 60),
      },
    });
    return { user: createdUser, workspace: createdWorkspace };
  });

  return { email, token, user, workspace };
}

test.describe("Stage 1 authentication and workspace", () => {
  test("registers an owner, creates a workspace, logs out, and logs back in", async ({ page }) => {
    const email = uniqueEmail("owner");
    const password = "StrongPass123!";
    const workspaceName = `QA Workspace ${Date.now()}`;

    await page.goto("/register");
    await page.getByLabel("Name", { exact: true }).fill("QA Owner");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByLabel("Workspace name").fill(workspaceName);
    await page.getByRole("button", { name: "Create workspace" }).click();

    await expect(page).toHaveURL(/\/concepts/);
    await expect(page.getByRole("heading", { name: "Concept Library" })).toBeVisible();
    await expect(page.getByText(workspaceName)).toBeVisible();
    await expect(page.getByText("OWNER", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Uploads" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();

    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.goto("/concepts");
    await expect(page).toHaveURL(/\/login/);

    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page).toHaveURL(/\/concepts/);
    await expect(page.getByText(workspaceName)).toBeVisible();
  });

  test("rejects duplicate registration and weak passwords", async ({ page }) => {
    const email = uniqueEmail("duplicate");
    const password = "StrongPass123!";

    await page.goto("/register");
    await page.getByLabel("Name", { exact: true }).fill("Duplicate Owner");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByLabel("Workspace name").fill("Duplicate Workspace");
    await page.getByRole("button", { name: "Create workspace" }).click();
    await expect(page).toHaveURL(/\/concepts/);
    await page.getByRole("button", { name: "Log out" }).click();

    await page.goto("/register");
    await page.getByLabel("Name", { exact: true }).fill("Duplicate Owner");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByLabel("Workspace name").fill("Duplicate Workspace");
    await page.getByRole("button", { name: "Create workspace" }).click();
    await expect(page.getByText("An account with that email already exists.")).toBeVisible();

    await page.goto("/register");
    await page.getByLabel("Name", { exact: true }).fill("Weak Password Owner");
    await page.getByLabel("Email").fill(uniqueEmail("weak"));
    await page.getByLabel("Password").fill("short");
    await page.getByLabel("Workspace name").fill("Weak Workspace");
    await page.getByRole("button", { name: "Create workspace" }).click();
    await expect(page.getByText("Password must be at least 10 characters.")).toBeVisible();
  });

  test("owner can create a pending workspace invitation", async ({ page }) => {
    const email = uniqueEmail("invite-owner");
    const inviteEmail = uniqueEmail("reviewer");
    const password = "StrongPass123!";
    const workspaceName = `Invite Workspace ${Date.now()}`;

    await page.goto("/register");
    await page.getByLabel("Name", { exact: true }).fill("Invite Owner");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByLabel("Workspace name").fill(workspaceName);
    await page.getByRole("button", { name: "Create workspace" }).click();

    await page.getByRole("link", { name: "Settings" }).click();
    await expect(page.getByRole("heading", { name: "Workspace Settings" })).toBeVisible();
    await page.getByLabel("Email").fill(inviteEmail);
    await page.getByLabel("Invite role").selectOption("REVIEWER");
    await page.getByRole("button", { name: "Invite member" }).click();

    await expect(page).toHaveURL(/\/settings\?invited=1/);
    await expect(page.getByText(inviteEmail)).toBeVisible();
    await expect(page.getByText("workspace.invitation_created")).toBeVisible();
  });

  test("reviewer cannot access owner/admin routes", async ({ page, context, baseURL }) => {
    const { token, workspace } = await createAuthenticatedMember(WorkspaceRole.REVIEWER);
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

    await page.goto("/concepts");
    await expect(page.getByRole("heading", { name: "Concept Library" })).toBeVisible();
    await expect(page.getByText(workspace.name)).toBeVisible();
    await expect(page.getByText("REVIEWER", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Uploads" })).not.toBeVisible();
    await expect(page.getByRole("link", { name: "Settings" })).not.toBeVisible();

    await page.goto("/settings");
    await expect(page).toHaveURL(/\/concepts\?error=forbidden/);

    await page.goto("/concepts/upload");
    await expect(page).toHaveURL(/\/concepts\?error=forbidden/);
  });
});
