-- Support entity-filtered audit log pagination ordered by recency.
CREATE INDEX "AuditEvent_workspaceId_entityType_createdAt_idx"
ON "AuditEvent"("workspaceId", "entityType", "createdAt");
