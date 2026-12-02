# Legacy MRD Freeze and Decommission

The Laravel MRD application at `C:\xampp\htdocs\MRD` is a reference source only. The Next.js MRD module is the system of record after sign-off.

## 1. Freeze checklist

- Announce the freeze date to records staff and hospital administrators.
- Take a final legacy backup with `node scripts/mrd-legacy-export.mjs`.
  - Set `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`.
  - Optionally set `LEGACY_MRD_FILES_DIR` to copy legacy uploads.
- Verify `manifest.json`: table counts, database SHA-256 and upload count.
- Disable new writes in legacy MRD (read-only maintenance page or reverse-proxy deny for POST/PUT/DELETE).
- Keep the exported backup outside the web root and in the hospital's approved backup location.

## 2. Cut-over verification

- Confirm every hospital has `hospital_module` with key `mrd` enabled.
- Confirm `mrd_document`, `mrd_document_file`, `mrd_document_audit` and signing tables are present.
- Run the MRD smoke flow: upload, list, detail, download, comment, version, share link, approval, signature, signed-PDF download.
- Run `GET /api/cron/mrd` with the cron secret and verify retention and alerts.
- Confirm `/mrd/reports` shows an intact audit chain.

## 3. Redirect and shutdown

- Point legacy URLs to the new module or a short decommission notice:
  - `/login` → new hospital login
  - `/documents*` → `/mrd/documents`
  - `/requests*` → `/mrd/requests`
- Remove the legacy virtual host after the backup retention window.
- Keep the exported database and uploads for the hospital's legal retention period.

## 4. Rollback

If cut-over fails before legacy writes are disabled, re-enable the legacy application. After legacy writes are disabled, do not re-enable it without a reconciliation of both systems.
