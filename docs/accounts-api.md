# Real accounts — backend and frontend handoff

Login at `/login`, server page guards, account identity, logout, and real Users & access forms are connected. Unauthenticated visitors are redirected to login. The supplier account landing page reads only that supplier's database inventory. Business data in the Admin dashboard and register still needs API integration.

## First-time setup

1. Provide a PostgreSQL database. Add `DATABASE_URL` and `APP_ORIGIN` to `.env.local`. Example origin: `http://localhost:3000` in development, the exact HTTPS origin in production (no trailing slash).
2. Run `pnpm db:generate` and `pnpm db:migrate`. The initial migration creates the existing domain tables and account tables; it does not seed sample users or products. An existing populated database requires a migration baseline first.
3. Run `pnpm account:create-admin` in an interactive terminal. Choose a username, full name, and password. Password input is hidden. This command refuses to create another bootstrap Admin once an Admin exists.
4. Create the real branch and supplier records using Prisma Studio (`pnpm exec prisma studio`) before assigning staff or supplier accounts. Do not reuse mock IDs.

## API contract

Requests and responses use JSON. Mutating requests require the matching `Origin` header; browser `fetch` supplies it. Sessions use an HttpOnly, SameSite=Strict cookie, Secure in production, expiring after eight hours. Same-origin frontend requests automatically send it. Do not store passwords or session tokens in localStorage.

| Method | Path | Body / result |
| --- | --- | --- |
| POST | `/api/auth/login` | `{username,password}` → `{user}` |
| GET | `/api/auth/me` | `{user}` or 401 |
| POST | `/api/auth/logout` | Revokes current session → `{ok:true}` |
| POST | `/api/auth/password` | `{currentPassword,password}`; revokes all own sessions and requires login again |
| GET | `/api/auth/users` | Admin only; `{users}` (up to 500) |
| POST | `/api/auth/users` | Admin only; `{username,fullName,password,role,branchId?,supplierId?}` → 201 `{user}` |
| PATCH | `/api/auth/users/:id` | Admin only; `{isActive:boolean}` and/or `{password}`. Revokes all target sessions. Cannot target yourself. |
| GET | `/api/auth/scopes` | Admin only; `{branches:[{id,code,name}],suppliers:[{id,code,name}]}` |

Public user: `{id,username,fullName,role,branchId,supplierId,isActive}`. Password hashes are never returned. Roles are exactly ADMIN, MANAGER (Branch Manager), CASHIER, SUPPLIER. Admin has neither scope ID; managers/cashiers require a branch; suppliers require a supplier ID and no branch.

Usernames are case insensitive, 3–64 letters/numbers/dots/underscores/hyphens. Passwords are 12–128 characters. Errors are `{error:string}` with 400 invalid request, 401 no valid session/credentials, 403 insufficient access/origin, 404 missing account, 409 duplicate username, 413 oversized body, 429 throttled, 503 unavailable database.

Login allows five attempts per username per 15 minutes plus a global 300-attempt cap per 15 minutes, stored in PostgreSQL across server instances. Password changes have a separate per-account limit. Sessions store hashed random tokens; passwords use salted scrypt. Password changes, resets and account status changes revoke sessions. Account administration writes an audit event in the same transaction.

## Frontend integration status

- Implemented: login, logout, server page guards, session-derived roles, account listing/creation, enable/disable, Admin password resets, real branch/supplier choices in account forms.
- Supplier sessions see their own database inventory and cannot use the Admin supplier selector.
- Remaining: own-password-change UI and all business-data read/write integration for the Admin workspace and cashier register. Use real branch IDs and enforce scope in every business endpoint.
- Workspace components are now `app/AdminWorkspace.tsx`, `app/pos/RegisterWorkspace.tsx`, and `app/supplier-portal/SupplierWorkspace.tsx`; each `page.tsx` is a server authentication wrapper. Preserve those guards when editing the frontend.

## Remaining business backend work

Existing sales, inventory, reports and supervisor-approval flows remain a separate integration task. This account API does not make client-side stock or invoice mutations authoritative. Every business API must call `currentAccount()`, check role, and apply branch/supplier filtering server-side. Production void approval must verify an actual supervisor account and perform the void on the server, with an audit record.

No real accounts are created by tests. The integration test uses a temporary in-memory PostgreSQL-compatible test server and shuts it down afterward.

Verification: `pnpm test:accounts`; `pnpm build` then `pnpm test:accounts:integration`. Integration requires free local ports and permission for Prisma's development runtime cache.
