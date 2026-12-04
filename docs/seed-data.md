# Local test data

Run `pnpm db:local` to start the persistent local Prisma development database. On first setup, it writes its connection and a random Admin seed password into the ignored `.env.local` file. It preserves an existing `DATABASE_URL`; it never silently switches an existing database.

In another terminal, run `pnpm db:migrate`, then `pnpm db:seed`.

The seed creates:

- One real Admin login (`SEED_ADMIN_USERNAME`, default `admin`) with access to every branch. Use `SEED_ADMIN_PASSWORD` from `.env.local` to sign in. The password is stored as a hash in PostgreSQL. Existing Admin passwords are never replaced.
- Three branches: Main Branch, Downtown Branch, Market Branch.
- Twelve products with retail prices, wholesale prices, supplier costs and independent stock balances in every branch.
- Three supplier business records, including one consignment supplier. **No supplier user accounts** are created.
- Four completed test sales per branch, on today/yesterday/7 days ago/30 days ago in Manila time. Each branch has different quantities and totals, including retail/wholesale and cash/GCash examples.

All test sales are attributed to the Admin. No cashier or manager accounts are created. Sales have `TEST-SEED-` order numbers, no official invoice numbers, and no official Z-reading counters. These are test transactions and must not be used for BIR filing.

The seed runs in one transaction. A seed audit marker makes reruns a no-op, preserving subsequent manual changes. Reserved TEST codes must be unused on the first run; conflicts roll back the transaction. The script refuses to run with NODE_ENV=production. Run it only against a development database.

Verify the initial dataset with `node scripts/verify-seed.mjs` before manual testing changes the data. Data persists across database restarts. Restart the local database with `pnpm db:local` if it stops; do not run two copies at once.

Login and account management are connected. The Admin dashboard and register still need business-data API integration. Backend seed data does not replace the hardcoded frontend preview arrays automatically. See `accounts-api.md` for account endpoints; business data endpoints are a separate backend integration task.
