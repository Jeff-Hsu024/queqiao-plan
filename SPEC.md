# Queqiao Plan v0.1.0
A Worker-native persistent plan store, not an executor. API v1. All operations are scoped to the Worker and the authoritative workspace ID. No cross-worker synchronization.
## Data contract
Plan: plan_id (server UUID), project (nonempty project identifier), path (nonempty project path), worktree (nullable worktree path, default null), goal (nonempty), summary (inline text or a file path, default empty), status, steps, created_at, updated_at, updated_agent, revision (starts at 1). Paths are opaque strings; no file access or existence check. For long handoffs prefer a path, optionally prefixed with "file:" for clarity. Steps have stable unique id within plan, desc, status. Array order is execution guidance only. Status values: pending, in_progress, completed, blocked, cancelled. Plan status is explicit, independent of steps. UTC ISO timestamps; updated_agent is a caller-supplied label, not verified identity.
## Tools
plan_create: project, path, worktree?, goal, summary?, status?, steps?, updated_agent. Return full plan.
plan_list: status?, project?, query?, limit (1–100 default 20), offset (default 0). Searches literal substring of project/path/worktree/goal/summary; ordered updated_at DESC then plan_id ASC. Returns total and plan summaries without steps.
plan_get: plan_id. Return full plan.
plan_update: plan_id, expected_revision, updated_agent, optional project/path/worktree/goal/summary/status/steps/step_updates. At least one mutable field. steps replaces ordered array; step_updates patches existing IDs (desc/status), mutually exclusive. No implicit reset. Unknown or duplicate IDs rejected. All changes atomic; revision increments on successful update.
plan_delete: plan_id, expected_revision. Hard delete, explicit request, revision checked. No history in v0.1.
Errors: VALIDATION, NOT_FOUND, REVISION_CONFLICT (current_revision), STORAGE_ERROR. No cross-workspace existence disclosure.
## Persistence
SQLite, WAL, busy timeout, schema user_version=1. Local Worker data path independent of installation and repository. DB scoped by workspace_id. One row per plan; JSON steps. No DB files or real user data in repository. No automatic loading of handoff files. No DAG, scheduler, dashboard, external MCP server or new Core tool.
## Acceptance
Unit and integration tests: CRUD, literal search, pagination, partial updates, replacement, revision conflicts, concurrent writers, workspace isolation, invalid input rollback, persistence after close/reopen, manifest registration. CI Windows and Linux. Live Worker deployment and restart/upgrade evidence tracked separately.
