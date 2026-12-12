# Runbook

Day-to-day operation of the Lone Star Hospitality Denny's Operations Platform on a single Windows server or developer machine.

## Components

| Part | Folder | Port | Start (dev) | Start (prod) |
|---|---|---|---|---|
| API (NestJS + Prisma) | `backend/` | 4000 | `npm run start:dev` | `npm run build && npm run start:prod` |
| Web (Next.js) | `frontend/` | 3000 | `npm run dev` | `npm run build && npm start` |
| Database | PostgreSQL | 5432 | Windows service `postgresql-x64-18` | — |

From the repository root, `npm run dev` starts both API and web together.

## Environment variables (API)

| Variable | Default | Purpose |
|---|---|---|
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`, `DB_SCHEMA` | `localhost`, `5432`, `hospitality_expense`, `postgres`, —, `dennys_ops` | Database connection. `DATABASE_URL` overrides all of them. |
| `PORT` | `4000` | API port. |
| `JWT_SECRET` | built-in dev value | **Set a long random value in production.** |
| `STORAGE_DIR` | `backend/storage` | Uploaded receipts and invoices. Back this folder up with the database. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | not set | Email notifications. Without `SMTP_HOST`, nothing is emailed; in-app notifications still work. |
| `PORTAL_URL` | `http://localhost:3000` | Link included in notification emails. |
| `PDFTOTEXT_PATH` | auto-detected | Full path to Poppler's `pdftotext`. Needed to read McLane/produce invoice PDFs. Found automatically on `PATH`, in Git for Windows (`C:\Program Files\Git\mingw64\bin`) or `C:\Program Files\poppler`. |

Web: `NEXT_PUBLIC_API_URL` (default `http://localhost:4000/api`) in `frontend/.env.local`.

Keep secrets in system/user environment variables or `backend/.env` (git-ignored). The Prisma CLI wrapper `backend/scripts/prisma.js` builds `DATABASE_URL` from the `DB_*` variables, so no connection string with a password has to be written anywhere.

## First-time setup

```bash
npm run install:all
npm run db:setup        # prisma generate + migrate deploy + full seed
```

`db:setup` seeds demo data **and** platform reference data. On an existing database that already has real data, apply migrations and load only the reference data instead:

```bash
npm run db:migrate --prefix backend          # apply new migrations
npm run db:seed:platform --prefix backend    # roles, approval rules, vendors, categories, job titles, store hours (idempotent)
```

## Database migrations

Schema changes are versioned in `backend/prisma/migrations` (`0_init` is the baseline of the original schema).

| Task | Command (in `backend/`) |
|---|---|
| Apply pending migrations | `npm run db:migrate` |
| Show migration status | `npm run db:migrate:status` |
| Create a migration after editing `schema.prisma` | `npm run db:migrate:create -- --name <change_name>` (interactive terminal), or `node scripts/prisma.js migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script > prisma/migrations/<timestamp>_<name>/migration.sql` |
| Regenerate the Prisma client | `npm run prisma:generate` (stop the API first on Windows — the engine DLL is locked while it runs) |

Never use `prisma db push` against a database that has migration history.

## Backups

```powershell
npm run db:backup --prefix backend                       # -> backend/backups/dennys_ops-<timestamp>.dump, keeps 14 days
powershell -File backend\scripts\backup-db.ps1 -OutDir D:\Backups -KeepDays 30
```

Restore (drops and recreates the schema — stop the API and take a fresh backup first):

```powershell
npm run db:restore --prefix backend -- -File backend\backups\dennys_ops-20261109-120000.dump
```

The scripts find `pg_dump` / `pg_restore` / `psql` on `PATH` or under `C:\Program Files\PostgreSQL\*\bin`. `backup-db.sh` is provided for Linux hosts.

Suggested schedule: a nightly Windows Task Scheduler job running `backup-db.ps1`, plus a copy of `backend/storage` (attachments) to the same destination.

## Receipt scanning (OCR)

Paid-out receipts are read with Tesseract OCR running inside the API (`tesseract.js`). The English model ships in the `@tesseract.js-data/eng` package, so nothing is downloaded at runtime and receipts never leave the server. Text PDFs are read with `pdftotext`. Scanned (image-only) PDFs cannot be read — ask staff to photograph the receipt instead. HEIC photos are refused with a message to switch the phone camera to JPG ("Most Compatible").

## Health check

`GET http://localhost:4000/api/health` (no login) returns `{"status":"ok","database":"ok",...}` or HTTP 503 when the database is unreachable. Point uptime monitoring at it.

## Tests

| Command | What it does |
|---|---|
| `npm test --prefix backend` | Unit tests (invoice parsers — including the real McLane and produce PDFs in `backend/test/fixtures` — and report export). Needs `pdftotext`; no database. |
| `npm run test:e2e --prefix backend` | End-to-end API tests. Drops and rebuilds the **`dennys_ops_test`** schema (migrations + seed), then exercises RBAC, approvals, voids, attachments, AP lifecycle, reports, employees, scheduling and inventory. The `dennys_ops` schema is never touched. |
| `npm run lint` (root) | Type-checks backend and frontend. |

## Troubleshooting

| Symptom | Fix |
|---|---|
| `npm run start:prod` says `Cannot find module …/dist/…` | Run `npm run build` first. Builds are non-incremental, so a fresh build always emits every file. |
| `EPERM … query_engine-windows.dll.node` during `prisma generate` | The API is running and holds the engine file. Stop it, generate, start again. |
| Login returns 500 "table does not exist" | Migrations were not applied: `npm run db:migrate --prefix backend`. |
| The web app shows a 500 after a build | A `next build` replaced `.next` under a running `next dev`. Restart `npm run dev`. |
| Invoice PDFs read badly / "pdftotext is not installed" warning | Install Git for Windows or Poppler, or set `PDFTOTEXT_PATH`. Without it a basic reader is used and every field must be checked. |
| Uploaded PDF rejected as "no readable text" | It is a scanned image. Enter the invoice manually (Inventory → Invoices) or upload a CSV export. |
| Emails not arriving | Check `SMTP_*` variables; failures are logged as warnings by `MailService` and never block the action. |
