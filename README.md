# IklwaLabs Link

Free, self-hosted OSINT and link analysis. The current release provides persistent cases, an interactive Cytoscape graph, typed entities, manual links, evidence provenance, CSV ingest, portable JSON bundles, DNS transform previews, idempotent application, saved layouts, shortest-path analysis, and PDF/JSON exports.

## Start locally

Requirements: Python 3.11+ and Node.js 20+.

```powershell
cd apps/api
python -m venv .venv
.venv\Scripts\pip install -e ".[dev]"
.venv\Scripts\uvicorn app.main:app --reload

# second terminal
cd apps/web
npm install
npm run dev
```

Open http://localhost:5173. The seeded **Kijani Infrastructure** case works offline. DNS is the only workflow that needs network resolution.

## Test and build

```powershell
cd apps/api
.venv\Scripts\pytest
cd ../web
npm test
npm run build
```

## CSV format

```csv
type,value
domain,example.org
organization,Kijani Research Cooperative
```

Invalid rows are returned with source row numbers; valid rows are committed. Entity values are normalized and deduplicated within a case.

## Data and backup

The local database is `data/iklwa-link.db`. Stop the API and copy that file for a consistent backup. Restore it to the same path before starting the API. Case-level portable backups are available from **JSON** in the graph toolbar and can be re-imported from **Import evidence**.

## Transform development

Transforms use the versioned manifest in `transforms/example/manifest.json`. A transform accepts typed entities and returns proposed entities, relationships, and evidence. The shipped DNS implementation demonstrates the runtime contract in `apps/api/app/main.py`: jobs produce a preview and write nothing to the graph until the analyst applies results. Result application normalizes entities and relationships, and evidence fingerprints make re-application idempotent.

Administrator-controlled discovery of arbitrary transform directories is tracked in `ROADMAP.md`; currently only the built-in trusted DNS transform is registered.
