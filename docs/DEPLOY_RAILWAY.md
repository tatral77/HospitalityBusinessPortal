# Deploy to Railway

This puts the portal online as one Railway project with three services:

| Service | Source | Public? |
|---|---|---|
| `Postgres` | Railway's PostgreSQL template | Only while you copy data in |
| `backend` | This repository, folder `/backend` | Yes (the browser calls it directly) |
| `frontend` | This repository, folder `/frontend` | Yes |

Use these exact service names. The variables below refer to them.

## 1. Before you put real data online

**The demo accounts all share one password that is written in the code.** Step 6 changes it. Until you have done step 6, anyone who knows that password can sign in as the Owner.

Already handled in the code:

- Production builds have no demo sign-in, no pre-filled password and no "Switch Role" list. They appear only when you run the portal with `npm run dev`.
- On Railway, the API refuses to start unless `JWT_SECRET` is a random value of at least 32 characters.
- Next.js is 15.5.31, which fixes the critical security holes in 15.1.6.

Still open:

| | Problem | Where | What to do |
|---|---|---|---|
| Decide first | MFA is not real. Any 6 digits are accepted, and so is no code at all. | `backend/src/auth/auth.service.ts` | Add real MFA, or rely on strong passwords for now |
| Important | The API accepts requests from any website. | `enableCors` in `backend/src/main.ts` | Allow only the portal's address |
| Important | Several backend packages have known high-severity problems. | `npm audit --omit=dev` in `backend` | Update them and run the tests |
| Minor | Next.js 15 includes an older PostCSS with a known high-severity problem. It is used when building the site. | `npm audit --omit=dev` in `frontend` | Fixed by moving to Next.js 16, a larger upgrade |

Also check:

- The code you want is merged into `main`. Railway deploys what is on GitHub, not what is on your computer.
- If your database already has the inventory "Prepared By" column, commit that change and its migration (`20261115071647_add_inventory_prepared_by`) so the code and database match.

## 2. Create the project and database

1. In Railway, choose **New Project** and add **PostgreSQL**. Keep the name `Postgres`.
2. Add two **empty services** and name them `backend` and `frontend`.

Don't connect GitHub yet. Set the variables first, so the first build uses them.

## 3. Choose how to load the database

| | Option A: copy your current database | Option B: start with demo data |
|---|---|---|
| Use it for | Going live with your data | A trial |
| What you get | Stores, users, budgets, recaps and forecasts as they are now | The sample stores, users and figures |
| When | Now, before the first backend deploy | After step 5 |

There is no option for an empty production database. The only script that creates the first Owner account and stores is the demo seed.

### Option A: copy your current database

1. In Railway, open `Postgres` → **Settings → Networking** and add **Public Access**. This creates the variable `DATABASE_PUBLIC_URL`.
2. Check the PostgreSQL version on Railway. The local tools are version 18, and restoring into an older major version can fail.
3. On your computer, in PowerShell, make a copy of the local database. It asks for the local database password.

   ```powershell
   & "C:\Program Files\PostgreSQL\18\bin\pg_dump.exe" -h localhost -U postgres -d hospitality_expense -n dennys_ops --no-owner --no-acl -Fc -f "$env:TEMP\portal.dump"
   ```

4. Paste the value of `DATABASE_PUBLIC_URL` when this asks for it:

   ```powershell
   $target = Read-Host "DATABASE_PUBLIC_URL"
   ```

5. Restore into Railway:

   ```powershell
   & "C:\Program Files\PostgreSQL\18\bin\pg_restore.exe" -d $target --no-owner --no-acl --exit-on-error "$env:TEMP\portal.dump"
   ```

6. Delete the copy, because it contains business and payroll data:

   ```powershell
   Remove-Item "$env:TEMP\portal.dump"
   ```

7. Remove **Public Access** from `Postgres`. The backend uses the private network.

Receipts and invoices already uploaded are files in `backend\storage`, not in the database. They must be copied to the volume from step 4 separately, or their records will have no file to open.

## 4. Set up the backend

### Settings

| Setting | Value |
|---|---|
| Root Directory | `/backend` |
| Build Command | `npm run prisma:generate && npm run build` |
| Pre-deploy Command | `npm run db:migrate` |
| Start Command | `npm run start:prod` |
| Healthcheck Path | `/api/health` |
| Watch Paths | `/backend/**` |
| Replicas | 1 (a service with a volume cannot have more) |

The pre-deploy command applies new database migrations on every deploy. If one fails, the deploy stops.

### Volume

Add a **volume** to `backend` with the mount path `/data`. Uploaded receipts and invoices are stored there. **Without it, every uploaded file is lost on the next deploy.**

### Variables

| Variable | Value |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}?schema=dennys_ops` |
| `JWT_SECRET` | A long random value (command below) |
| `STORAGE_DIR` | `/data/storage` |
| `PORTAL_URL` | `https://${{frontend.RAILWAY_PUBLIC_DOMAIN}}` |
| `TZ` | `America/Chicago` |
| `RAILPACK_NODE_VERSION` | `24` |
| `RAILPACK_BUILD_APT_PACKAGES` | `... openssl` |
| `RAILPACK_DEPLOY_APT_PACKAGES` | `... openssl poppler-utils` |

- Keep `?schema=dennys_ops`. Without it the portal looks in the wrong place and finds no tables.
- Type the `...` in the two package variables exactly as shown. It keeps Railway's own packages.
- `poppler-utils` provides `pdftotext`, which reads the McLane and produce invoice PDFs. `openssl` is needed by the database library.
- Don't set `PORT`. Railway provides it.

To make a `JWT_SECRET`, run this and copy the result into Railway:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

### Email (optional)

Railway allows SMTP only on the **Pro plan and above**. On other plans, leave these unset: in-app notifications still work, but no email is sent.

`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`

## 5. Deploy the backend

1. In `backend` → **Settings → Networking**, choose **Generate Domain**.
2. Under **Source**, connect the GitHub repository and the `main` branch, then deploy the staged changes.
3. Open `https://<backend domain>/api/health`. It should show `"status":"ok","database":"ok"`.

If the domain does not respond but the deploy log says the API is listening, check that the domain's target port matches the port in the log.

**Option B only:** load the demo data now. This uses the Railway CLI (`npm install -g @railway/cli`, then `railway login` and `railway link`):

```powershell
railway ssh --service backend -- npm run db:seed
```

Never run `db:seed` on a database with real data.

## 6. Change the passwords

The portal has no "change password" screen, and every seeded account uses the password printed in the code. Do this straight after the first deploy.

1. Open a shell in the backend:

   ```powershell
   railway ssh --service backend
   ```

2. In that shell, type the new Owner password when asked. It is not shown or saved.

   ```bash
   read -rsp "New Owner password: " P; export P; echo
   ```

3. Paste this. It changes the Owner's password, then disables every account that still has the demo password.

   ```bash
   node -e '
   const { PrismaClient } = require("@prisma/client");
   const bcrypt = require("bcryptjs");
   const p = new PrismaClient();
   (async () => {
     if ((process.env.P || "").length < 12) throw new Error("Use at least 12 characters");
     const email = "owner@lonestarhospitality.com";
     await p.user.update({ where: { email }, data: { passwordHash: await bcrypt.hash(process.env.P, 12) } });
     const all = await p.user.findMany({ where: { status: "ACTIVE" } });
     const demo = all.filter((u) => bcrypt.compareSync("Dennys2026!", u.passwordHash)).map((u) => u.id);
     await p.user.updateMany({ where: { id: { in: demo } }, data: { status: "DISABLED" } });
     console.log("Password changed. Demo-password accounts disabled:", demo.length);
   })().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => p.$disconnect());
   '
   ```

4. Type `exit`.
5. Sign in as the Owner and create real accounts for your staff in **Stores, Users & Audit**.

To change another person's password, run the same steps with their email address in place of the Owner's. To use a disabled account again, also set its `status` back to `ACTIVE`.

## 7. Set up and deploy the frontend

| Setting | Value |
|---|---|
| Root Directory | `/frontend` |
| Build Command | `npm run build` |
| Start Command | `npx next start -p $PORT` |
| Healthcheck Path | `/` |
| Watch Paths | `/frontend/**` |

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_API_URL` | `https://${{backend.RAILWAY_PUBLIC_DOMAIN}}/api` |
| `RAILPACK_NODE_VERSION` | `24` |

Use that start command, not `npm start`: the script always uses port 3000 and ignores the port Railway assigns.

1. Choose **Generate Domain** for `frontend`.
2. Connect the same repository and branch, then deploy.
3. Redeploy `backend` once, so `PORTAL_URL` picks up the new frontend address.

`NEXT_PUBLIC_API_URL` is built into the site. If the backend address changes, **rebuild** the frontend; a restart is not enough.

## 8. Check it works

- [ ] The backend health page shows `ok`.
- [ ] You can sign in as the Owner with the new password, and **not** with the old demo password.
- [ ] The dashboard shows the right stores and the current week.
- [ ] Upload a McLane PDF. The items are read, with no "pdftotext is not installed" warning.
- [ ] Attach a receipt, redeploy the backend, and open the receipt again. This proves the volume works.
- [ ] Labor & Food Cost Setting → Year 2027 starts with W01, 12-31-2026.
- [ ] A report downloads as Excel.

## 9. Your own web address (optional)

Add the domain under `frontend` → **Settings → Networking**. Railway shows a **CNAME** and a **TXT** record; add both at your domain provider, because it won't verify with only one. Then change `PORTAL_URL` on `backend` to the new address and redeploy.

If you also give `backend` its own address, update `NEXT_PUBLIC_API_URL` and rebuild the frontend.

## 10. Updates, backups and going back

- **Updates:** merging into `main` deploys automatically. The backend is briefly unavailable each time, because only one copy can use the volume.
- **Backups:** turn on schedules in the **Backups** tab of both `Postgres` and the `backend` volume. Only a database in a Pro or Enterprise workspace starts with them on. Deleting a volume deletes its backups, so keep a separate copy as well.
- **Going back:** redeploy an earlier deployment from the service's list. This brings back the old code but does **not** undo database migrations, so take a backup before any update that includes one.

## Problems

| What you see | Likely cause |
|---|---|
| "Failed to fetch" at sign-in | `NEXT_PUBLIC_API_URL` was wrong or missing when the frontend was built. Fix it and rebuild. |
| Sign-in error 500, "table does not exist" | `?schema=dennys_ops` is missing from `DATABASE_URL`, or the migrations did not run. |
| The backend stops with "JWT_SECRET must be set" | The variable is missing, shorter than 32 characters, or the built-in development value. |
| Deploy stops at the pre-deploy command | A migration failed. Read that step's log; nothing new went live. |
| `Cannot find module '@prisma/client'`, or an OpenSSL or query engine error | The build command is missing `prisma:generate`, or the `openssl` package variables are not set. |
| `prisma` or `ts-node` not found | Development packages were removed from the build. Make sure `RAILPACK_PRUNE_DEPS` is not set. |
| Invoice PDFs can't be read | `poppler-utils` is missing from `RAILPACK_DEPLOY_APT_PACKAGES`. |
| Attachments vanish after a deploy | No volume at `/data`, or `STORAGE_DIR` does not point into it. |
| Emails don't arrive | SMTP needs the Pro plan. After upgrading, redeploy. |

## What has been tested

On 2026-12-19, on a Windows computer with Node 24 and PostgreSQL 18, from a clean copy of the committed code: both builds, both production start commands, copying and restoring the database, `db:migrate` and `db:seed:platform` on the copy, the health check, and the password change in step 6. The upgraded Next.js build and the demo sign-in removal were then checked in a browser. **Nothing has been run on Railway itself yet**, so expect to adjust small details on the first deploy.

Railway's documentation: [monorepos](https://docs.railway.com/guides/monorepo) · [variables](https://docs.railway.com/variables) · [PostgreSQL](https://docs.railway.com/databases/postgresql) · [volumes](https://docs.railway.com/reference/volumes) · [pre-deploy command](https://docs.railway.com/guides/pre-deploy-command) · [domains](https://docs.railway.com/networking/domains/working-with-domains) · [backups](https://docs.railway.com/reference/backups) · [SMTP limits](https://docs.railway.com/reference/outbound-networking)
