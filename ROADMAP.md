# Roadmap and acceptance criteria

## Completed release slice

- Case creation/reopening and SQLite persistence.
- Cytoscape graph with drag, multi-select, zoom, search, layout switching, and saved positions.
- Typed/manual entities and links with normalization and case-local deduplication.
- CSV import with row-level validation and portable JSON import/export.
- Evidence records with UTC collection time, transform/version, source, record fingerprint, and preserved observations.
- Background DNS A/AAAA jobs with progress, cancellation flag, preview, explicit application, readable failure state, and idempotent results.
- Shortest paths with supporting relationship IDs; connected-components and common-neighbor API operations.
- PDF report and seeded offline investigation.

## M1 gaps

- CSV column mapping UI. Acceptance: map arbitrary headers to type/value, preview ten rows, and prevent commit until all required columns validate.
- Branch hide/restore and grouping. Acceptance: graph commands hide selected descendants, restore them, and create/remove visual groups without deleting records.
- DNS MX/NS. Acceptance: offline fixtures and live resolver paths return MX/NS evidence through the same preview/application flow.

## M2 gaps

- External transform SDK loader. Acceptance: an administrator can add a trusted local manifest/entry point, restart the worker, and run it without core edits; schema, network allowlist, timeout, bounded retry, cache, and rate limit are enforced.
- RDAP trusted discovery, local evidence extraction, and imported indicator correlation. Acceptance: each has offline fixtures, typed schemas, evidence provenance, cancellation, and idempotency tests.
- Durable worker. Acceptance: queued/running jobs survive API restarts, are claimed by a separate worker, enforce timeout/retry, and retain history. The current thread worker is not restart-durable.
- Named snapshots and merge preview. Acceptance: snapshots restore graph visibility/layout; merge shows field/evidence changes and retains every source record.
- Analysis UI for common neighbors/components. Acceptance: the UI exposes both existing API operations and highlights the supporting links.
- CSV export and benchmark. Acceptance: entity/link/evidence tables export independently; a seeded ≥10k-node graph records load, layout, search, and path timings on documented hardware.

## M3 gaps

- Authentication and case roles. Acceptance: server-enforced admin/analyst/viewer permissions cover cases, jobs, attachments, and exports; cross-case access tests fail closed.
- Evidence attachments. Acceptance: streamed uploads have size/type policy, SHA-256, immutable storage references, download authorization, and JSON/PDF linkage.
- Append-only audit history. Acceptance: edits, merges, imports, transform lifecycle, and exports record actor/time/action/object and cannot be mutated through the API.
- PostgreSQL and production deployment. Acceptance: Compose runs web/API/durable worker/PostgreSQL, health checks gate startup, secrets are external, migrations are repeatable, and backup/restore is verified automatically.
