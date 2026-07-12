# Concept Deletion Master Test Cases

Updated: 2026-07-12

## CD-001 Confirmation and happy path

Open a concept as an owner/admin. Verify the delete button stays disabled until the exact concept
title is entered. Submit and expect the concept library success notice and no concept card.

## CD-002 Complete database cleanup

Seed versions, files, pages, links, comments, replies, attachments, share links, ingestion runs,
exports, notifications, and audit events. Delete through the UI.

Expected: the concept graph and explicitly non-cascaded exports/notifications are absent. The
audit log is append-only: prior audit rows referencing the concept are retained, and exactly one
`concept.deleted` event is appended with the actor, concept id, title, slug, and
page/comment/version/export counts.

## CD-003 Complete filesystem cleanup

Seed concept files under the canonical concept prefix and a generated export outside that prefix.

Expected: both the complete concept directory and generated export object are absent after deletion.

## CD-004 Authorization and isolation

Verify reviewers do not see the control and cannot invoke the action. Verify owner/admin deletion
cannot locate or delete a concept in another workspace.

## CD-005 Invalid and stale confirmation

Submit a wrong title or change the concept title after the form renders.

Expected: the server rejects the request and retains all concept data and storage.
