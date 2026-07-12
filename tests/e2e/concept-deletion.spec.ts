import { expect, test } from "@playwright/test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { prisma } from "../../src/lib/prisma";

function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
}

test.describe("Concept deletion", () => {
  test("owner permanently deletes the concept and every owned database and storage artifact", async ({ page }) => {
    const email = uniqueEmail("delete-owner");
    const password = "StrongPass123!";
    const conceptTitle = `Disposable Concept ${Date.now()}`;

    await page.goto("/register");
    await page.getByLabel("Name", { exact: true }).fill("Delete Owner");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByLabel("Workspace name").fill(`Delete Workspace ${Date.now()}`);
    await page.getByRole("button", { name: "Create workspace" }).click();
    await expect(page).toHaveURL(/\/concepts/);

    const registeredOwner = await prisma.user.findUniqueOrThrow({
      where: { email },
      include: { memberships: true },
    });
    const membership = registeredOwner.memberships[0]!;
    const conceptId = `concept_delete_${Date.now()}`;
    const storagePrefix = `workspaces/${membership.workspaceId}/concepts/${conceptId}`;
    await prisma.concept.create({
      data: {
        id: conceptId,
        workspaceId: membership.workspaceId,
        uploadedById: registeredOwner.id,
        title: conceptTitle,
        slug: `disposable-${Date.now()}`,
        status: "READY",
        entryPage: "index.html",
        originalZipKey: `${storagePrefix}/source/fixture.zip`,
        storagePrefix,
        pageCount: 1,
        lastActivityAt: new Date(),
        versions: {
          create: {
            versionNumber: 1,
            label: "Version 1",
            originalZipKey: `${storagePrefix}/source/fixture.zip`,
            storagePrefix,
            status: "READY",
            entryPage: "index.html",
            pageCount: 1,
            isCurrent: true,
            createdById: registeredOwner.id,
          },
        },
        aiIngestionRuns: { create: { status: "COMPLETED" } },
      },
    });
    const seededVersion = await prisma.conceptVersion.findFirstOrThrow({ where: { conceptId } });
    const seededPage = await prisma.conceptPage.create({
      data: {
        conceptId,
        versionId: seededVersion.id,
        path: "index.html",
        title: "Delete Fixture",
        isEntry: true,
      },
    });
    await prisma.conceptFile.create({
      data: {
        conceptId,
        versionId: seededVersion.id,
        path: "index.html",
        storageKey: `${storagePrefix}/files/index.html`,
        mimeType: "text/html",
        sizeBytes: 20,
      },
    });
    await page.goto(`/concepts/${conceptId}`);

    const concept = await prisma.concept.findFirstOrThrow({
      where: { title: conceptTitle },
      include: {
        pages: { take: 1 },
        versions: { where: { isCurrent: true }, take: 1 },
        workspace: { include: { members: { include: { user: true } } } },
      },
    });
    const pageRecord = concept.pages[0] ?? seededPage;
    const version = concept.versions[0];
    const owner = concept.workspace.members.find(({ user }) => user.email === email)?.user;
    expect(pageRecord).toBeTruthy();
    expect(version).toBeTruthy();
    expect(owner).toBeTruthy();

    const attachmentKey = `${concept.storagePrefix}/comments/qa/attachment.png`;
    const exportKey = `workspaces/${concept.workspaceId}/exports/delete-qa-${concept.id}.json`;
    const storageRoot = resolve(process.env.LOCAL_STORAGE_ROOT ?? "./storage");
    const attachmentPath = resolve(storageRoot, attachmentKey);
    const exportPath = resolve(storageRoot, exportKey);
    mkdirSync(resolve(attachmentPath, ".."), { recursive: true });
    mkdirSync(resolve(exportPath, ".."), { recursive: true });
    writeFileSync(attachmentPath, "attachment");
    writeFileSync(exportPath, "export");

    const seeded = await prisma.$transaction(async (tx) => {
      const comment = await tx.comment.create({
        data: {
          conceptId: concept.id,
          versionId: version!.id,
          pageId: pageRecord!.id,
          authorId: owner!.id,
          targetType: "PAGE",
          body: "Delete this comment",
          attachments: {
            create: {
              storageKey: attachmentKey,
              filename: "attachment.png",
              mimeType: "image/png",
              sizeBytes: 10,
            },
          },
          replies: { create: { authorId: owner!.id, body: "Delete this reply" } },
        },
      });
      const shareLink = await tx.shareLink.create({
        data: {
          conceptId: concept.id,
          versionId: version!.id,
          createdById: owner!.id,
          tokenHash: `delete-${concept.id}`,
        },
      });
      const exportRecord = await tx.exportRecord.create({
        data: {
          workspaceId: concept.workspaceId,
          conceptId: concept.id,
          createdById: owner!.id,
          status: "COMPLETED",
          storageKey: exportKey,
        },
      });
      await tx.notification.create({
        data: {
          workspaceId: concept.workspaceId,
          userId: owner!.id,
          conceptId: concept.id,
          commentId: comment.id,
          type: "qa",
          title: "Delete notification",
          body: "Delete notification body",
        },
      });
      await tx.auditEvent.create({
        data: {
          workspaceId: concept.workspaceId,
          actorId: owner!.id,
          action: "qa.concept_child",
          entityType: "ShareLink",
          entityId: shareLink.id,
          metadata: { conceptId: concept.id },
        },
      });
      return { commentId: comment.id, exportId: exportRecord.id, shareLinkId: shareLink.id };
    });

    const deleteButton = page.getByRole("button", { name: "Delete concept permanently" });
    await expect(page.getByRole("heading", { name: "Danger zone" })).toBeVisible();
    await expect(deleteButton).toBeDisabled();
    await page.getByLabel(`Type ${conceptTitle} to confirm`).fill("wrong title");
    await expect(deleteButton).toBeDisabled();
    await deleteButton.evaluate((button) => button.removeAttribute("disabled"));
    await deleteButton.click();
    await expect(page).toHaveURL(/error=delete-confirmation/);
    await expect(page.getByText("The confirmation did not match the concept name.")).toBeVisible();
    await expect.poll(() => prisma.concept.count({ where: { id: concept.id } })).toBe(1);
    await page.getByLabel(`Type ${conceptTitle} to confirm`).fill(conceptTitle);
    await expect(page.getByRole("button", { name: "Delete concept permanently" })).toBeEnabled();
    await page.getByRole("button", { name: "Delete concept permanently" }).click();

    await expect(page).toHaveURL(/\/concepts\?deleted=/);
    await expect(page.getByText(`${conceptTitle} and all of its data were permanently deleted.`)).toBeVisible();
    await expect(page.getByText(conceptTitle, { exact: true })).toHaveCount(0);

    const [deletedConcept, commentCount, exportCount, shareLinkCount, notificationCount, relatedAuditCount, deletionAuditCount] =
      await Promise.all([
        prisma.concept.findUnique({ where: { id: concept.id } }),
        prisma.comment.count({ where: { id: seeded.commentId } }),
        prisma.exportRecord.count({ where: { id: seeded.exportId } }),
        prisma.shareLink.count({ where: { id: seeded.shareLinkId } }),
        prisma.notification.count({ where: { conceptId: concept.id } }),
        prisma.auditEvent.count({
          where: { metadata: { path: ["conceptId"], equals: concept.id } },
        }),
        prisma.auditEvent.count({
          where: { workspaceId: concept.workspaceId, action: "concept.deleted", metadata: { path: ["title"], equals: conceptTitle } },
        }),
      ]);

    expect(deletedConcept).toBeNull();
    expect(commentCount).toBe(0);
    expect(exportCount).toBe(0);
    expect(shareLinkCount).toBe(0);
    expect(notificationCount).toBe(0);
    // The audit log is append-only: history referencing the deleted concept survives.
    expect(relatedAuditCount).toBe(1);
    expect(deletionAuditCount).toBe(1);
    expect(existsSync(resolve(storageRoot, concept.storagePrefix))).toBe(false);
    expect(existsSync(exportPath)).toBe(false);
  });

  test("reviewer does not receive concept deletion controls", async ({ page }) => {
    const email = uniqueEmail("delete-reviewer");
    const password = "StrongPass123!";

    await page.goto("/register");
    await page.getByLabel("Name", { exact: true }).fill("Read Only Reviewer");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByLabel("Workspace name").fill(`Reviewer Workspace ${Date.now()}`);
    await page.getByRole("button", { name: "Create workspace" }).click();
    await expect(page).toHaveURL(/\/concepts/);

    const user = await prisma.user.findUniqueOrThrow({
      where: { email },
      include: { memberships: true },
    });
    const membership = user.memberships[0]!;
    const concept = await prisma.concept.create({
      data: {
        workspaceId: membership.workspaceId,
        uploadedById: user.id,
        title: "Reviewer Cannot Delete",
        slug: `reviewer-cannot-delete-${Date.now()}`,
        status: "READY",
        storagePrefix: `workspaces/${membership.workspaceId}/concepts/reviewer-delete-test`,
      },
    });
    await prisma.workspaceMember.update({
      where: { id: membership.id },
      data: { role: "REVIEWER" },
    });

    await page.goto(`/concepts/${concept.id}`);
    await expect(page.getByRole("heading", { name: "Reviewer Cannot Delete" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Danger zone" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Delete concept permanently" })).toHaveCount(0);
  });
});
