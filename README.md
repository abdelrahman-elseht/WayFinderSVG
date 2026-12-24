# Academy wayfinding

Bilingual Arabic/English kiosk directory and source-based 2.5D map for **Building B03, Ground Floor**. The two original PDF sheets are two parts of one floor. The app includes searchable room selection, drawing thumbnails, RTL layout, speech controls, keyboard access, map pan/zoom/reset, and drawing-based route planning with bilingual turn instructions.

For repository orientation, read [memory.md](memory.md). The client's drawings and the source packs `B03_First_Floor/` and `B03_Second_Floor/` are private and not in this repository: see [docs/PRIVATE_DRAWINGS.md](docs/PRIVATE_DRAWINGS.md); use the [two-floor spec-plan handoff](docs/handoffs/B03_FLOOR_01_02_SPEC_PLANS_HANDOFF.md) to prepare their parallel implementation worktrees. When adding a source-backed floor, follow the repeatable [floor expansion runbook](docs/FLOOR_ONBOARDING.md); the local guardrails live in [AGENTS.md](AGENTS.md).

The First Floor [phase 1â€“2 bundle](specs/002-b03-first-floor-wayfinding/spec-plan.md) accounts for all 59 schedule entries: 54 mapped directory records and five individually evidenced source exceptions. It provides canonical vectors, bilingual semantics and validated drawing-based routes. Set `WAYFINDING_FLOOR_ID=01` before building to preview it; choose a supported start because no upper-floor kiosk/default origin is evidenced. See [deployment](docs/DEPLOYMENT.md) for pinned source dependencies and floor-scoped commands.

**Source confidence and routing:** 54 room records, with source-derived candidate footprints where available and markers for unresolved outlines. B03 uses an explicit `drawing-based` navigation policy: source-derived circulation can supply route lines and bilingual instructions after geometric validation. This is floor-plan guidance, not a claim of field-confirmed public or wheelchair access. The Main Entrance is the default planning origin when the physical kiosk is unconfigured; visitors can choose any supported starting room. No kiosk position or physical scale is confirmed, so the interface does not claim a current location or invent metre distances. Source room photographs were not supplied; administrators may add licensed presentation media in the CMS. Raised room geometry is illustrative, not a surveyed building height. Qualified endpoints identify a mapped suite entrance or approach; destinations with an unsupported exterior connection are explicitly shown as partial routes.

## Set up on a new computer

You need only **Git** and an internet connection, on Windows 10 or 11. You do not need Node.js, Python, admin rights, or anything else: the setup script downloads its own copies of Node.js and Python into the project folder.

### 1. Get the code

Open PowerShell or Command Prompt in the folder where you want the project:

```powershell
git clone https://github.com/abdelrahman-elseht/WayFinderSVG.git
```

```powershell
cd WayFinderSVG
```

The newest work is on the `opt/optimisation01` branch until it is merged:

```powershell
git switch opt/optimisation01
```

**For a copy that is delivered to a client**, clone without the history, which still holds the drawings, and run the check before delivery: [docs/PRIVATE_DRAWINGS.md](docs/PRIVATE_DRAWINGS.md), "Before delivering a copy".

### 2. Run the setup

```powershell
.\setup.cmd
```

Or double-click `setup.cmd` in File Explorer. It takes a few minutes the first time and:

- downloads Node.js 22.23.2 from nodejs.org into `.tools\node`, after checking its SHA-256 checksum;
- installs the npm packages;
- downloads Python 3.12.10 (python.org's package on nuget.org) into `.tools\python`, after checking its SHA-512 checksum, and creates `.venv` with the geometry packages the admin navigation editor and the source pipeline need;
- creates `apps\web\.env.local` for the CMS login;
- prepares the map files.

It installs nothing system-wide and changes no Windows settings. Run it again any time; it skips downloads that are already there.

### 3. Set the CMS password (only if you use the CMS)

The kiosk screen works without this. For `/cms` and `/admin`, open `apps\web\.env.local` and type a password of at least 5 characters after `WAYFINDING_ADMIN_PASSWORD=`. The user name is `admin` unless you change it. Git ignores this file; never commit it.

### 4. Start the app

| To | Run | Then open |
| --- | --- | --- |
| Try it or work on it | `.\run.cmd` | [localhost:3000](http://localhost:3000) |
| Run it on the kiosk (faster production build) | `.\kiosk.cmd` | [localhost:3000](http://localhost:3000) |

The CMS is at [localhost:3000/cms](http://localhost:3000/cms). Stop the app with `Ctrl+C`. If port 3000 is busy, add a port, for example `.\run.cmd -p 3001`. `kiosk.cmd` rebuilds each time, so pulled code and changed settings are always included; the build stops if any floor, content or graph data is invalid.

### After `git pull`

Run `.\setup.cmd` again if `package.json` or `package-lock.json` changed, then start the app as usual.

### Already have Node.js 22?

You can skip the scripts: `npm ci`, copy `apps/web/.env.example` to `apps/web/.env.local`, `npm run prepare:maps`, then `npm run dev` (or `npm run build` and `npm start`). If `npm ci` fails while reading the lockfile on npm 10, use `npx --yes npm@11.6.2 ci`.

### Where saved data lives

CMS drafts, published content, kiosk settings, navigation edits and uploaded media are saved under `.data/` in the repository folder. Git ignores it, so back it up yourself before moving to another computer. The map and room data that ship with the app are already in the repository.

## Checks

These use `npm` directly. If Node.js came from `setup.cmd`, first run `$env:PATH = "$PWD\.tools\node;$env:PATH"` in PowerShell.

```sh
npm run typecheck
npm test
npm run test:data
npx playwright install chromium
npm run test:e2e
```

Browser tests require the app already running on port 3000, or `QA_BASE_URL` pointing to the desired local server. Server rendering also validates imported JSON; malformed data cannot silently pass through TypeScript casts.

Tests use Playwright's installed Chromium by default. Optionally set `QA_BROWSER_CHANNEL=msedge` to use an already installed Microsoft Edge; install Chromium with the command above for the portable default.

## Reproduce the source pipeline

Install Python 3.10+ (tested with 3.12), create a virtual environment, and install pinned dependencies:

```sh
python -m venv .venv
```

Windows PowerShell:

```powershell
.venv\Scripts\python.exe -m pip install -r scripts/map-ingest/requirements.txt -r scripts/semantic-map/requirements.txt
```

macOS/Linux:

```sh
.venv/bin/python -m pip install -r scripts/map-ingest/requirements.txt -r scripts/semantic-map/requirements.txt
```

The runner selects `PYTHON_EXECUTABLE` when set, then repository `.venv`, then system Python. `PYTHON_EXECUTABLE` is an executable path, without extra command arguments. The drawings are private: set `WAYFINDING_DRAWINGS_DIR` to the private folder first, as [docs/PRIVATE_DRAWINGS.md](docs/PRIVATE_DRAWINGS.md) says.

```sh
npm run pipeline
```

This runs source ingestion, repeat-generation/source checks, semantic generation, semantic determinism and geometry checks, review-overlay rendering, contract validation, and canonical SVG copying. Original PDFs are not modified. The pipeline preserves candidate evidence. Explicit drawing-based routing can use geometrically valid candidates; it does **not** change them into field-confirmed routes.

| Command | Purpose |
| --- | --- |
| `npm run ingest` | Extract source vectors/text and align the two sheets into one floor. |
| `npm run semantic` | Generate source-derived rooms, separate content, candidate graph and review metadata. |
| `npm run review:maps` | Regenerate and check source/semantic determinism; render the review overlay. This command rewrites generated outputs. |
| `npm run validate:data` | Check runtime contracts, references, geometry, calibration and SVG viewBox without regenerating data. |
| `npm run test:data` | Reject deliberately malformed copies of the real data through the shared validator. |
| `npm run prepare:maps` | Validate then copy only each canonical `master.svg` into the matching web public path. |

## Source and application layout

| Path | Responsibility |
| --- | --- |
| `maps/B03/GF/master.svg` | Canonical cleaned vector presentation. |
| `maps/B03/GF/evidence-index.json` | Counts of the source paths and texts, no content. |
| Private: `source/`, `alignment.json`, `inspection/` | Full extraction, transforms and review images: [docs/PRIVATE_DRAWINGS.md](docs/PRIVATE_DRAWINGS.md). |
| `data/buildings/B03/GF.json` | Floor, rooms, source references and kiosk configuration. |
| `data/buildings/B03/GF.graph.json` | Source-derived navigation graph, routing policy and geometry constraints. |
| `data/buildings/B03/GF.review.json` | Semantic confidence, door evidence and unresolved geometry. |
| `content/B03/GF.json` | Localized descriptions and explicit photograph placeholders. |
| `apps/web/` | Next.js application; production asset at `public/maps/B03/GF/master.svg`. |
| `packages/map-engine/src/` | Shared types, runtime validator and data-driven building/floor/kiosk registry. |
| `packages/routing/`, `packages/search/`, `packages/i18n/`, `packages/audio/` | Replaceable routing, search, translations and browser speech services. |
| `tests/` | Unit, integration and browser tests. |

Read [project specification](docs/PROJECT_SPEC.md), [data contracts](docs/DATA_CONTRACTS.md), [source audit](docs/SOURCE_AUDIT.md), [semantic review](docs/SEMANTIC_REVIEW.md), [QA report](docs/QA_REPORT.md), [known issues](docs/KNOWN_ISSUES.md), and [deployment guide](docs/DEPLOYMENT.md) before changing evidence or configuring a physical kiosk.

Additional real floors can be passed to `createMapRegistry` and explicitly imported by the server page. IDs and building metadata must agree across the complete registry. The public page currently loads Ground Floor and Floor 01 published navigation snapshots. It adds cross-floor routes only for paired, source-reviewed escalator or elevator landings, while validating each horizontal segment against its own floor's wall and walkable-area evidence.
