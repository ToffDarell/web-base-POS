# Supplier coverage and payment terms — Gemini handoff

## Supplier fields

Every supplier returned by operations bootstrap, auth scopes, supplier creation, and supplier PATCH now includes:

```json
{
  "id": "supplier-id",
  "code": "SUP-001",
  "name": "Regional Distributor",
  "terms": "COD",
  "branchScope": "SELECTED_BRANCHES",
  "branchIds": ["branch-a", "branch-b"],
  "paymentTiming": "NET_DAYS",
  "paymentNetDays": 30,
  "paymentTermsNote": null
}
```

- `terms`: `CONS` = Consignment; `COD` = Outright purchase. COD is retained for compatibility; do not label it “cash on delivery” as a purchase arrangement.
- `branchScope`: `ALL_BRANCHES` or `SELECTED_BRANCHES`. ALL includes current and future branches and has an empty `branchIds` array. SELECTED requires at least one existing active branch ID. Duplicate IDs are normalized.
- `paymentTiming`: `ON_DELIVERY`, `NET_DAYS`, `WEEKLY`, `BI_MONTHLY`, `PDC`, `CUSTOM`.
- `paymentNetDays`: null or an integer 1–3650. Required for NET_DAYS; optional for other timings as reminder metadata.
- `paymentTermsNote`: null or text up to 2,000 characters. CUSTOM requires nonblank text. Notes may describe any arrangement.

The API stores timing metadata; it does not generate due dates, deductions, scheduled reminders, or payout amounts from it. WEEKLY/BI_MONTHLY/PDC/CUSTOM have no automatic schedule interpretation.

## Endpoints

| Endpoint | Authorization and behavior |
| --- | --- |
| `POST /api/operations/suppliers` | Admin or Manager. Existing name/code/contact fields remain supported; accepts all fields above except id. Returns 201 `{supplierId, supplier}`. Manager coverage is forcibly SELECTED_BRANCHES with their own branch, regardless of supplied coverage. |
| `PATCH /api/operations/suppliers/:id` | Admin only. Accepts `terms`, `branchScope`, `branchIds`, `paymentTiming`, `paymentNetDays`, `paymentTermsNote`. Returns `{supplier}`. |
| `GET /api/operations/bootstrap` | Authenticated. Supplier metadata includes the new fields. Supplier accounts receive only their own suppliers/products and allowed branches. Supplier sales remain aggregated as quantities, without customer invoices. |
| `GET /api/auth/scopes` | Now available to all authenticated roles with server filtering. Returns `{branches, suppliers}`. Admin sees all active choices; Manager/Cashier their branch and relevant suppliers; Supplier their own supplier and current/historical branches. Branch choices include `isActive`. |
| `POST /api/operations/receivings` | Existing payload remains unchanged. Requires the product's supplier to actively cover the resolved branch. |
| `POST /api/operations/pullouts` | Existing payload remains unchanged. Requires active supplier coverage even when stock remains at a removed branch. Admin can restore coverage before processing another pullout. |

POST defaults: `terms=CONS`; `branchScope=ALL_BRANCHES`; timing defaults to BI_MONTHLY for CONS and ON_DELIVERY for COD; optional days/note default null. Existing suppliers migrate to ALL_BRANCHES, with their prior CONS/COD arrangement preserved and equivalent timing defaults.

PATCH is partial: omitted fields retain their values. Setting `branchScope=ALL_BRANCHES` without branchIds clears assignments. Switching to SELECTED requires branchIds; a selected supplier can update branchIds without resending branchScope. Sending `branchIds: []` while selected is rejected. Explicit null clears days/note, subject to timing validation. Changing terms alone does not change payment timing. Contact/name updates are outside this PATCH contract.

## History and UI behavior

- Coverage changes edit supplier metadata and assignments only. They do not rewrite or delete products, stock, sales, deliveries, pullouts, or settlements.
- Supplier branch visibility is current active coverage **plus** branches containing their stock, recorded physical count, deliveries, sales, pullouts, or settlements. Historical inactive branches remain readable. Automatically created empty inventory rows alone do not grant access.
- A branch may therefore appear in reports without being eligible for new deliveries/pullouts. Use `branchScope` and `branchIds` to distinguish current coverage from historical visibility; never infer coverage from a nonempty branch list or stock.
- Suppliers tab: All branches / Selected branches control; require a nonempty selection for selected scope. Manager creation shows only the fixed assigned branch. Editing coverage/payment terms requires Admin.
- Products: use the enriched supplier options; show arrangement and payment timing separately. Supplier visibility does not authorize an out-of-coverage receiving/pullout.
- Users & access: use `/auth/scopes` to label supplier choices with coverage; do not create duplicate supplier identities per branch.
- Supplier Portal: populate branch options from bootstrap/scopes, show historical branches as readable, and keep transactions limited to active coverage. Server filtering is authoritative.

Errors: 400 invalid fields/branches/empty selected coverage, 401 unsigned-in, 403 forbidden role or movement outside coverage, 404 missing supplier, 409 duplicate supplier code. The database also enforces coverage cardinality and valid payment metadata. Coverage edits and new movements lock the same supplier row to prevent races.

Verification: `pnpm build`, then `pnpm test:accounts:integration`. The integration suite runs migrations against a disposable database and exercises supplier coverage, manager restrictions, historical access, payment validation, and movement rejection. No permanent supplier login accounts are created by these tests.
