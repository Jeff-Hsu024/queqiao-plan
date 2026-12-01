# Queqiao Plan
A small persistent plan extension for multi-session agent handoffs. See [SPEC](SPEC.md).
## Use
Use plan_create, plan_list, plan_get, plan_update, plan_delete. List by project or status; fetch the full plan before updating. Preserve the current revision and provide expected_revision for update/delete. summary is inline text or a handoff file path (optionally file: prefix); paths are opaque, never opened automatically. worktree is a path or null. The caller supplies updated_agent as a descriptive label.
## Build and install
Node 22.12–24, npm; SQLite via better-sqlite3 (native addon). On Windows, npm lifecycle scripts need ComSpec in the process environment; use npm.cmd if PowerShell script shims are disabled. The pinned package.json allowScripts entry permits only the better-sqlite3 12.4.1 install script under npm 12. Do not enable scripts globally. Run npm ci, npm run check, then queqiao extension install <local-package-path> --worker <worker-name>. Confirm registration via queqiao extension list and extension discovery. Existing Core and MCP are reused.
## Persistence
Default DB: LOCALAPPDATA/Queqiao/data/plan/plans.db on Windows or ~/.local/share/Queqiao/data/plan/plans.db otherwise. If QUEQIAO_DATA_DIR is set, use its plan/plans.db instead. Override via QUEQIAO_PLAN_DB in the Worker environment. A single host/account data file is scoped by authoritative workspace ID; separate Worker instances sharing an account and workspace ID should use distinct DB paths if isolation is required. Database is outside the installed package and repository. Back up the SQLite DB consistently (including WAL if copying while open, or use SQLite backup). Uninstall does not delete plan data. No sync, scheduler or dashboard.
## Development
npm ci; npm run check. Tests use synthetic temporary databases. Never commit plan DB files or actual user data.
