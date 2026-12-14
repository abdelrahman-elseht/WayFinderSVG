# scripts/setup

First-time setup for a Windows PC that has only Git.

- `setup.ps1`: downloads Node.js (pinned version, SHA-256 checked against nodejs.org) into `.tools/node`, runs `npm ci`, creates `apps/web/.env.local` from `apps/web/.env.example`, and runs `npm run prepare:maps`. Started by `setup.cmd` in the repository root.

The launchers `run.cmd` (development server) and `kiosk.cmd` (production build and start) live in the repository root and put `.tools/node` on `PATH`. Nothing here installs software system-wide or needs admin rights. Source regeneration (Python) is out of scope; see the README.
