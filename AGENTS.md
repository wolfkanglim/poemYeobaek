# AGENTS.md

## Project snapshot
- Static, no-build frontend (vanilla ES modules + import map in `index.html`); no `package.json`, bundler, or automated lint/test setup.
- App entry: `index.html` -> `js/main.js` (wires UI, catalog, carousel/gallery/viewer, studio, local library/comments).
- Public catalog is `data/poems.json` (loaded by `js/data.js`). If fetch fails, `js/data.js` falls back to embedded `FALLBACK_ITEMS`.
- Shared/static assets live in `images/`, `audios/`, `media/videos/` (see `media/videos/README.txt`).

## Run / verify
- Do **not** open via `file://`; ES modules/import maps require an HTTP server.
- Local run (from repo root): `npx serve .` (or VS Code Live Server on `index.html`; `.vscode/settings.json` sets port 5501).
- No build/lint/test commands exist. Verification is manual in a browser (smoke flow: load page, open poem/video modal, studio unlock/publish, upload flow as relevant).
- `_audio_export_test.html` is a manual browser debug page for video/audio export; it is not an automated test.

## Data / behavior that is easy to break
- `js/data.js` is the source of truth for catalog normalization/defaults/storage keys:
  - `LOCAL_CATALOG_KEY` (`yeobaek.catalog.local.v1`) stores locally published catalog and takes precedence over `data/poems.json` when present.
  - `UPLOADS_KEY` / IndexedDB `yeobaek-media` store uploaded media metadata/files (video/audio/background).
  - `DELETED_KEY` hides static catalog items only in the current browser; it does not remove files from `data/poems.json` or `media/videos/`.
- Publishing flow is manual redeploy (Option A): `publishCatalog()` saves local catalog; `downloadCatalog()` downloads `poems.json`. For shareable uploaded videos, place the MP4 in `media/videos/` and update/deploy `data/poems.json` with matching `media.src` (UI expects `./media/videos/<file>.mp4`).
- Studio is admin-gated client-side (`js/auth.js`, `DEV_PASSCODE`, sessionStorage key). This is not real security; do not treat it as protected auth.
- Video export (`js/video-export.js`) depends on browser `MediaRecorder`/canvas capture and MP4 codec support; unsupported browsers fail at runtime. Keep export changes compatible with the existing player/render pipeline (`js/player.js`).
- Comments/library/profile drafts are browser-local (`localStorage`/IndexedDB) and not shared across users unless represented in deployed static files.

## Change guidance
- Preserve Korean UI/content and existing data shape in `data/poems.json` / normalized item schema (`js/data.js`) unless the task requires a schema change.
- When changing catalog/media behavior, update related paths together: `js/data.js` normalization + `js/main.js`/`js/studio.js` flow + `README.md` when user-facing workflow changes.
- Keep edits minimal; this repo contains many large media assets and no automated regression suite.
