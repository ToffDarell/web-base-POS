import assert from 'node:assert/strict';

export async function checkSupplierCoverage({ db, origin, cookie, password }) {
  async function call(path, method = 'GET', body, session = cookie) {
    const response = await fetch(origin + '/api/' + path, { method, headers: { origin, cookie: session, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
  }
  const a = await db.branch.create({ data: { code: 'COVER-A', name: 'Coverage A' } });
  const b = await db.branch.create({ data: { code: 'COVER-B', name: 'Coverage B' } });
  const c = await db.branch.create({ data: { code: 'COVER-C', name: 'Coverage C' } });
  for (const invalid of [
    { branchScope: 'SELECTED_BRANCHES', branchIds: [] },
    { branchScope: 'SELECTED_BRANCHES', branchIds: ['missing'] },
    { branchScope: 'ALL_BRANCHES', branchIds: [a.id] },
    { paymentTiming: 'NET_DAYS' }, { paymentTiming: 'NET_DAYS', paymentNetDays: 1.5 },
    { paymentTiming: 'CUSTOM', paymentTermsNote: ' ' }, { terms: 'CREDIT' },
  ]) assert.equal((await call('operations/suppliers', 'POST', { name: 'Invalid Supplier', ...invalid })).status, 400);
  const created = await call('operations/suppliers', 'POST', { name: 'Scoped Supplier', terms: 'COD', branchScope: 'SELECTED_BRANCHES', branchIds: [a.id, b.id], paymentTiming: 'NET_DAYS', paymentNetDays: 30 });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const supplier = created.data.supplier;
  assert.equal(supplier.paymentNetDays, 30);
  assert.deepEqual(supplier.branchIds.sort(), [a.id, b.id].sort());
  await assert.rejects(db.$transaction(async tx => {
    await tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;
    await tx.supplier.create({ data: { code: 'INVALID-DB', name: 'Invalid DB coverage', branchScope: 'SELECTED_BRANCHES' } });
  }));
  const product = await db.product.create({ data: { barcode: 'COVER-P', itemName: 'Coverage product', supplierId: supplier.id, unitCost: 10, retailPrice: 20 } });
  const body = { branchId: a.id, productId: product.id, qty: 10 };
  assert.equal((await call('operations/receivings', 'POST', body)).status, 201);
  assert.equal((await call('operations/pullouts', 'POST', { ...body, qty: 1 })).status, 201);
  assert.equal((await call('operations/receivings', 'POST', { ...body, branchId: c.id })).status, 403);
  assert.equal((await call('operations/pullouts', 'POST', { ...body, branchId: c.id })).status, 403);
  const before = JSON.stringify({ rec: await db.receivingDelivery.findMany({ where: { supplierId: supplier.id } }), po: await db.pullout.findMany({ where: { supplierId: supplier.id } }), stock: await db.inventoryBalance.findMany({ where: { productId: product.id } }) });
  assert.equal((await call(`operations/suppliers/${supplier.id}`, 'PATCH', { branchIds: [b.id], paymentTiming: 'CUSTOM', paymentNetDays: null, paymentTermsNote: '50% upfront, balance on Friday' })).status, 200);
  const after = JSON.stringify({ rec: await db.receivingDelivery.findMany({ where: { supplierId: supplier.id } }), po: await db.pullout.findMany({ where: { supplierId: supplier.id } }), stock: await db.inventoryBalance.findMany({ where: { productId: product.id } }) });
  assert.equal(before, after);
  assert.equal((await call('operations/receivings', 'POST', body)).status, 403);
  assert.equal((await call('operations/pullouts', 'POST', body)).status, 403);
  // Empty stock rows created by older workflows do not grant access to other branches.
  await db.inventoryBalance.create({ data: { branchId: c.id, productId: product.id, currentStock: 0 } });
  await call('auth/users', 'POST', { username: 'coverage.supplier', fullName: 'Supplier test', role: 'SUPPLIER', supplierId: supplier.id, password });
  const login = await call('auth/login', 'POST', { username: 'coverage.supplier', password }, '');
  assert.equal(login.status, 200);
  const scope = await call('auth/scopes', 'GET', undefined, login.cookie);
  assert.equal(scope.status, 200);
  assert.deepEqual(scope.data.branches.map(x => x.id).sort(), [a.id, b.id].sort());
  assert.equal(scope.data.suppliers.length, 1);
  const bootstrap = await call('operations/bootstrap', 'GET', undefined, login.cookie);
  assert.equal(bootstrap.status, 200);
  assert.deepEqual(bootstrap.data.branches.map(x => x.id).sort(), [a.id, b.id].sort());
  assert.ok(bootstrap.data.receivings.length && bootstrap.data.pullouts.length);
  assert.equal(bootstrap.data.suppliers[0].paymentTiming, 'CUSTOM');
  assert.equal(bootstrap.data.invoices.length, 0);
  await call('auth/users', 'POST', { username: 'coverage.manager', fullName: 'Manager test', role: 'MANAGER', branchId: a.id, password });
  const manager = await call('auth/login', 'POST', { username: 'coverage.manager', password }, '');
  const local = await call('operations/suppliers', 'POST', { name: 'Manager Supplier', branchScope: 'ALL_BRANCHES', branchIds: [c.id] }, manager.cookie);
  assert.equal(local.status, 201);
  assert.equal(local.data.supplier.branchScope, 'SELECTED_BRANCHES');
  assert.deepEqual(local.data.supplier.branchIds, [a.id]);
  assert.equal((await call(`operations/suppliers/${supplier.id}`, 'PATCH', { branchScope: 'ALL_BRANCHES' }, manager.cookie)).status, 403);
  assert.equal((await call(`operations/suppliers/${supplier.id}`, 'PATCH', { branchScope: 'ALL_BRANCHES' })).status, 200);
  const future = await db.branch.create({ data: { code: 'COVER-FUTURE', name: 'Future branch' } });
  assert.ok((await call('auth/scopes', 'GET', undefined, login.cookie)).data.branches.some(x => x.id === future.id));
  console.log('Supplier coverage checks passed: validation, DB constraint, manager lock, payment edits, history retention, movement denial and scoped reads.');
}
