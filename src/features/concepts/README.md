# Concepts Feature

Concept library, detail pages, concept metadata, page lists, thumbnails, status filters, and
owner/admin permanent deletion. Deletion is workspace-scoped and removes the concept graph,
concept notifications, generated exports, concept storage, and export objects. The audit log is
append-only: prior events referencing the concept are retained and a `concept.deleted` event
captures the actor and a summary of what was removed.
