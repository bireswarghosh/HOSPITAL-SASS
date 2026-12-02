# MRD Platform Operations

## Storage

Local private storage is the default. To use S3 or Cloudflare R2:

```env
MRD_STORAGE_DRIVER=s3
S3_BUCKET=mrd-private
S3_REGION=auto
S3_ENDPOINT=https://<account>.r2.cloudflarestorage.com
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_FORCE_PATH_STYLE=true
```

Files are written to the private bucket/prefix and streamed through authenticated MRD routes. Do not make the bucket public.

## Text extraction and OCR

Extraction starts after document upload and new-version upload. It can be re-run from the document detail page or:

```http
POST /api/mrd/documents/:id/extract
```

- Digital PDF text is extracted with PDF.js.
- Scanned PDFs and images are OCR'd with Tesseract.
- Disable OCR with `MRD_OCR_ENABLED=false`.
- Set `TESSERACT_LANG` (default `eng`) for another language pack.

OCR is CPU intensive. On serverless hosting, keep documents small or run extraction in a dedicated worker.

## Scheduled retention and expiry alerts

`GET /api/cron/mrd` is scheduled daily in `vercel.json` at 02:00.

It applies retention policies and creates deduplicated expiry alerts. Configure:

```env
CRON_SECRET=...
```

Send it as `Authorization: Bearer $CRON_SECRET`. Alerts are visible at `/mrd/alerts` and are emailed to active hospital admins when `SMTP_*` is configured.

## Patient portal

Patients request a magic link at `/mrd/portal`. The link expires after 24 hours and only shows document requests matching the email used on the request. In production, SMTP must be configured; the dev link is only returned outside production.

## Watermarking

Enable watermarking per document. PDF downloads then contain the document number, user name and date on every page. Append `?watermark=1` to a document file download to watermark a single download even when the document setting is off.
