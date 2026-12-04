# Empty boss test setup

In the project PowerShell terminal, set `DATABASE_URL` and `DATABASE_URL_UNPOOLED` to the intended Neon test database's direct connection string. Keep credentials private. Existing local `.env.local` settings are not replaced.

Run each command separately, stopping on errors:

```powershell
pnpm db:generate
pnpm db:migrate
node scripts/setup-boss-test.mjs
```

This creates Branch 1 through Branch 4 (codes BOSS-BR-1 through BOSS-BR-4), one Test Supplier business record, and these accounts:

| Username | Role | Scope |
| --- | --- | --- |
| boss.admin | Admin | All branches; created only if no active unrestricted Admin exists |
| boss.manager | Branch Manager | Branch 1 |
| boss.cashier | Cashier | Branch 1 |
| boss.supplier | Supplier | Test Supplier |

The command prints a unique generated password for each new account once. Save the output privately; do not post it or commit it. Existing Admin credentials are preserved. Use the Admin's Users & access screen to create additional branch staff or reset a lost password.

No products, stock, sales, shifts, or payments are created or deleted. Existing data remains. Do not run `pnpm db:seed`, which adds sample business data. Conflicting usernames roll back the entire setup. A completed setup marker makes reruns do nothing, even after manual changes. This is a manual setup command, not a Vercel build step.

Verify the script without touching a database: `node --test scripts/setup-boss-test.test.mjs`.
