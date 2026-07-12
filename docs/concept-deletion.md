# Concept Deletion

Added: 2026-07-12  
Updated: 2026-07-12

Owners and admins can permanently delete a concept from its detail page. Reviewers never receive
the destructive control. The user must type the exact current concept title; the server checks that
confirmation against the database value and rechecks workspace ownership and role authorization.

Deletion removes all concept versions, files, pages, links, comments, replies, attachments, share
links, ingestion runs, notifications, and generated export records. Database foreign-key cascades
handle the core graph, while the deletion service explicitly removes records whose schemas
intentionally do not cascade (`ExportRecord` and `Notification` rows).

Audit history is append-only and is intentionally retained: events that reference the deleted
concept stay in the workspace audit log so the activity trail remains complete, and a
`concept.deleted` event records the actor, concept id, title, slug, and page/comment/version/export
counts at deletion time.

The canonical `workspaces/<workspaceId>/concepts/<conceptId>` storage tree and every generated
export object recorded for the concept are removed after the database transaction.

QA must cover exact-title confirmation, owner/admin visibility, reviewer control absence,
cross-workspace lookup denial, relational cleanup, exceptional non-cascade cleanup, concept-folder
cleanup, generated-export cleanup, the library success state, and the deletion audit event.
