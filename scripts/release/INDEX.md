# Release checks

- `check-no-drawings.mjs` fails when a folder to be delivered holds a client drawing or data extracted from one (`npm run check:drawings`).
- `drawing-fingerprints.json` has the checksums of the private files; `make-fingerprints.mjs` writes it.

Where the drawings are and how to use them: [docs/PRIVATE_DRAWINGS.md](../../docs/PRIVATE_DRAWINGS.md).
