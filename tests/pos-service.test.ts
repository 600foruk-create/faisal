import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryDb } from '../src/lib/db.ts';
import {
  buildFbrInvoicePayload,
  buildFbrQrPayload,
  FBR_ENDPOINTS,
  normalizePctCode,
} from '../src/lib/fbr.ts';
import { getLocalIsoDate } from '../src/lib/format.ts';
import {
  authenticateUser,
  clearAllTransactions,
  commitStockOpeningBalances,
  createCustomer,
  createSale,
  createSalesReturn,
  createUser,
  deleteCategory,
  deleteCompany,
  deleteBranch,
  deleteCustomer,
  deleteProduct,
  deleteUser,
  exportSystemBackup,
  getBranchesWithTerminals,
  saveBranchAndTerminal,
  getBusinessSettings,
  getCategories,
  getCompanies,
  getCustomers,
  getDashboardSummary,
  getDayClosingPreview,
  getInvoiceDetail,
  getProducts,
  getUsers,
  holdCart,
  listHeldCarts,
  saveCategory,
  saveCompanyTenant,
  saveProduct,
  submitDayClosing,
  syncPendingFbrInvoices,
  updateBusinessSettings,
  updateCustomer,
  updateProductPrices,
  updateProductTaxRates,
  updateTerminalFbrConfig,
  updateUser,
} from '../src/lib/pos-service.ts';

describe('Multi-Branch POS & FBR Integration Service', () => {
  it('seeds consolidated today metrics matching reference dashboard', () => {
    const db = createInMemoryDb(true);
    const today = getLocalIsoDate();
    const summary = getDashboardSummary(db, {
      branchId: null,
      fromDate: today,
      toDate: today,
    });

    assert.equal(summary.total_invoices, 6);
    assert.equal(summary.total_sale, 459895.52);
    assert.equal(summary.cash_received, 459895.52);
    assert.equal(summary.fbr_pending, 0);
    assert.equal(summary.fbr_submitted, 6);
    assert.ok(summary.avg_ticket > 0);
    assert.ok(summary.tax_collected > 0);
    assert.equal(summary.branch_breakdown.length, 2);
    assert.ok(summary.sales_trend.length >= 1);
    assert.equal(summary.low_stock_items.length, 5);
    assert.equal(summary.recent_invoices.length, 6);
    assert.equal(summary.recent_invoices[0].invoice_no, 'SWT-A-POS-63');
  });

  it('creates a sale, deducts branch stock, and fiscalizes with Mock FBR', async () => {
    const db = createInMemoryDb(true);
    const { branches } = getBranchesWithTerminals(db);
    const timergara = branches[0];
    const beforeProducts = getProducts(db, { branchId: timergara.id });
    const item = beforeProducts[0];

    const invoice = await createSale(db, {
      branchId: timergara.id,
      paymentMode: 'CASH',
      tenderedAmount: 15000,
      items: [{ productId: item.id, quantity: 2 }],
    });

    assert.equal(invoice.invoice_no, 'SWT-A-POS-64');
    assert.equal(invoice.fbr_status, 'SUBMITTED');
    assert.ok(invoice.fbr_invoice_no);
    assert.equal(invoice.items.length, 1);
    assert.equal(invoice.subtotal, item.sale_price * 2);

    const afterProducts = getProducts(db, { branchId: timergara.id });
    const updatedItem = afterProducts.find((p) => p.id === item.id)!;
    assert.equal(updatedItem.stock_qty, item.stock_qty - 2);
  });

  it('queues offline FBR invoice as PENDING and syncs it later', async () => {
    const db = createInMemoryDb(true);
    const { branches } = getBranchesWithTerminals(db);
    const mingora = branches[1];
    const products = getProducts(db, { branchId: mingora.id });
    const today = getLocalIsoDate();

    const invoice = await createSale(db, {
      branchId: mingora.id,
      paymentMode: 'CASH',
      simulateFbrOffline: true,
      items: [{ productId: products[0].id, quantity: 1 }],
    });

    assert.equal(invoice.fbr_status, 'PENDING');
    assert.equal(invoice.fbr_invoice_no, null);

    const beforeSync = getDashboardSummary(db, {
      branchId: mingora.id,
      fromDate: today,
      toDate: today,
    });
    assert.equal(beforeSync.fbr_pending, 1);

    const syncRes = await syncPendingFbrInvoices(db, mingora.id);
    assert.equal(syncRes.attempted, 1);
    assert.equal(syncRes.succeeded, 1);
    assert.equal(syncRes.failed, 0);

    const afterSync = getDashboardSummary(db, {
      branchId: mingora.id,
      fromDate: today,
      toDate: today,
    });
    assert.equal(afterSync.fbr_pending, 0);
  });

  it('processes partial sales return, restores stock, and blocks over-returning', async () => {
    const db = createInMemoryDb(true);
    const { branches } = getBranchesWithTerminals(db);
    const branchId = branches[0].id;
    const products = getProducts(db, { branchId });
    const targetProduct = products[2];
    const initialStock = targetProduct.stock_qty;

    const sale = await createSale(db, {
      branchId,
      paymentMode: 'CASH',
      items: [{ productId: targetProduct.id, quantity: 3 }],
    });

    const ret = await createSalesReturn(db, {
      originalInvoiceId: sale.id,
      refundMode: 'CASH',
      reason: 'Damaged tiles',
      items: [{ productId: targetProduct.id, quantity: 2 }],
    });

    assert.equal(ret.invoice_type, 'RETURN');
    assert.equal(ret.fbr_status, 'SUBMITTED');

    const afterStock = getProducts(db, { branchId }).find((p) => p.id === targetProduct.id)!.stock_qty;
    assert.equal(afterStock, initialStock - 3 + 2);

    const refreshedSale = getInvoiceDetail(db, sale.id)!;
    assert.equal(refreshedSale.returned_quantities?.[targetProduct.id], 2);

    await assert.rejects(
      () =>
        createSalesReturn(db, {
          originalInvoiceId: sale.id,
          refundMode: 'CASH',
          items: [{ productId: targetProduct.id, quantity: 2 }],
        }),
      /Remaining returnable qty: 1/
    );
  });

  it('holds and recalls a cart and finalizes day closing accurately', async () => {
    const db = createInMemoryDb(true);
    const { branches } = getBranchesWithTerminals(db);
    const branchId = branches[0].id;
    const products = getProducts(db, { branchId });
    const today = getLocalIsoDate();

    const held = holdCart(db, {
      branchId,
      customerName: 'Walk-in Test',
      items: [
        {
          productId: products[0].id,
          sku: products[0].sku,
          name: products[0].name,
          unitPrice: products[0].sale_price,
          taxRate: products[0].tax_rate,
          quantity: 1,
          discountAmount: 0,
        },
      ],
    });
    assert.equal(listHeldCarts(db, branchId).length, 1);

    await createSale(db, {
      branchId,
      paymentMode: 'CASH',
      heldCartId: held.id,
      items: [{ productId: products[0].id, quantity: 1 }],
    });
    assert.equal(listHeldCarts(db, branchId).length, 0);

    const preview = getDayClosingPreview(db, branchId, today, 5000);
    assert.equal(preview.already_closed, null);

    const closing = submitDayClosing(db, {
      branchId,
      closingDate: today,
      openingCash: 5000,
      countedCash: preview.expected_cash - 100,
      notes: 'Short by 100',
    });
    assert.equal(closing.variance, -100);

    assert.throws(() =>
      submitDayClosing(db, {
        branchId,
        closingDate: today,
        openingCash: 5000,
        countedCash: preview.expected_cash,
      })
    );
  });

  it('authenticates seeded admin and cashier accounts', () => {
    const db = createInMemoryDb(true);
    const faisal = authenticateUser(db, 'faisal', 'admin123');
    assert.ok(faisal);
    assert.equal(faisal.role, 'SUPER_ADMIN');

    const admin = authenticateUser(db, 'admin', 'admin123');
    assert.ok(admin);
    assert.equal(admin.role, 'ADMIN');

    const bad = authenticateUser(db, 'admin', 'wrongpass');
    assert.equal(bad, null);
  });

  it('updates branding settings, user roles/passwords, and exports backup without hashes', () => {
    const db = createInMemoryDb(true);
    const updatedSettings = updateBusinessSettings(db, {
      software_brand: 'Softifyx Pro',
      business_name: 'M/S SEASTONE PVC PIPE INDUSTRY',
      logo_data_url: 'data:image/png;base64,AAAA',
      footer_text: 'Powered by Softifyx',
      default_opening_cash: 7500,
    });
    assert.equal(updatedSettings.software_brand, 'Softifyx Pro');
    assert.equal(updatedSettings.logo_data_url, 'data:image/png;base64,AAAA');
    assert.equal(getBusinessSettings(db).default_opening_cash, 7500);

    const users = getUsers(db);
    const cashier = users.find((u) => u.username === 'cashier.timergara')!;
    const promoted = updateUser(db, {
      id: cashier.id,
      full_name: 'Bilal Khan (Manager)',
      role: 'MANAGER',
      branch_id: cashier.branch_id,
      is_active: 1,
      password: 'newpass99',
    });
    assert.equal(promoted.role, 'MANAGER');
    assert.ok(authenticateUser(db, 'cashier.timergara', 'newpass99'));

    const today = getLocalIsoDate();
    const dash = getDashboardSummary(db, { branchId: 1, fromDate: today, toDate: today });
    assert.equal(dash.opening_cash, 7500);
    assert.equal(dash.held_carts_count, 0);

    const backup = exportSystemBackup(db);
    assert.equal(backup.settings.software_brand, 'Softifyx Pro');
    assert.equal(backup.branches.length, 2);
    for (const u of backup.users as unknown as Array<Record<string, unknown>>) {
      assert.equal('password_hash' in u, false);
    }
  });

  it('clears transactions while keeping company settings, branches, users, and products', () => {
    const db = createInMemoryDb(true);
    assert.ok(getDashboardSummary(db, { fromDate: '2000-01-01', toDate: '2099-12-31' }).total_invoices > 0);

    const res = clearAllTransactions(db);
    assert.equal(res.cleared, true);

    const after = getDashboardSummary(db, { fromDate: '2000-01-01', toDate: '2099-12-31' });
    assert.equal(after.total_invoices, 0);
    assert.equal(after.held_carts_count, 0);
    assert.equal(getUsers(db).length >= 3, true);
    assert.equal(getProducts(db, { includeInactive: true }).length > 0, true);
  });

  it('creates, updates, and deletes customers while protecting walk-in profile', () => {
    const db = createInMemoryDb(true);
    const initial = getCustomers(db);
    const walkIn = initial.find((c) => c.is_walk_in === 1)!;
    assert.ok(walkIn);

    // Walk-in deletion should fail
    const cannotDeleteWalkIn = deleteCustomer(db, walkIn.id);
    assert.equal(cannotDeleteWalkIn, false);

    // Create new customer
    const created = createCustomer(db, {
      branch_id: 1,
      name: 'Haji Usman Hardware',
      phone: '0300-9876543',
      cnic: '13302-1234567-1',
      ntn: '1234567-8',
    });
    assert.equal(created.name, 'Haji Usman Hardware');
    assert.equal(created.phone, '0300-9876543');
    assert.equal(created.is_walk_in, 0);

    // Update customer
    const updated = updateCustomer(db, created.id, {
      branch_id: 2,
      name: 'Haji Usman Hardware & Sanitary',
      phone: '0300-9876544',
      cnic: '13302-1234567-1',
      ntn: '9999999-9',
    });
    assert.equal(updated.name, 'Haji Usman Hardware & Sanitary');
    assert.equal(updated.phone, '0300-9876544');
    assert.equal(updated.branch_id, 2);

    // Delete customer
    const deleted = deleteCustomer(db, created.id);
    assert.equal(deleted, true);

    const remaining = getCustomers(db);
    assert.equal(remaining.some((c) => c.id === created.id), false);
  });

  it('registers, updates, and deletes inventory catalog products', () => {
    const db = createInMemoryDb(true);
    const initial = getProducts(db, { includeInactive: true });
    assert.ok(initial.length > 0);

    // Register new finished goods item
    const created = saveProduct(db, {
      sku: 'FG-999999',
      barcode: '896999999999',
      name: '4" Heavy Duty Pressure Pipe',
      category: 'PVC Pipes',
      unit: 'Kgs',
      sale_price: 1850,
      cost_price: 1400,
      tax_rate: 18,
      branch_id: 1,
      stock_qty: 250,
      is_active: 1,
    });
    assert.equal(created.sku, 'FG-999999');
    assert.equal(created.sale_price, 1850);
    assert.equal(created.stock_qty, 250);

    // Update product
    const updated = saveProduct(db, {
      id: created.id,
      sku: 'FG-999999',
      name: '4" Heavy Duty Pressure Pipe - Class D',
      category: 'PVC Pipes',
      unit: 'Kgs',
      sale_price: 1950,
      cost_price: 1450,
      tax_rate: 18,
      is_active: 1,
    });
    assert.equal(updated.name, '4" Heavy Duty Pressure Pipe - Class D');
    assert.equal(updated.sale_price, 1950);

    // Delete product (no sales history, so it gets removed)
    const deleted = deleteProduct(db, created.id);
    assert.equal(deleted, true);

    const after = getProducts(db, { includeInactive: true });
    assert.equal(after.some((p) => p.id === created.id), false);
  });

  it('manages 3-tier inventory categories and subcategories', () => {
    const db = createInMemoryDb(true);
    const initial = getCategories(db);
    assert.ok(initial.length > 0);

    // Save new main category
    const main = saveCategory(db, {
      code: 'TENANT-1',
      name: 'ELECTRONICS & MOTORS',
      category_type: 'Finish Goods',
    });
    assert.equal(main.code, 'TENANT-1');
    assert.equal(main.name, 'ELECTRONICS & MOTORS');

    // Save subcategory under main
    const sub = saveCategory(db, {
      code: 'TENANT-101',
      name: 'SUBMERSIBLE PUMPS',
      category_type: 'Finish Goods',
      parent_code: 'TENANT-1',
    });
    assert.equal(sub.code, 'TENANT-101');
    assert.equal(sub.parent_code, 'TENANT-1');

    // Verify retrieval
    const cats = getCategories(db);
    assert.ok(cats.some((c) => c.code === 'TENANT-1'));
    assert.ok(cats.some((c) => c.code === 'TENANT-101'));

    // Delete category
    const deleted = deleteCategory(db, 'TENANT-1');
    assert.equal(deleted, true);
    const remaining = getCategories(db);
    assert.equal(remaining.some((c) => c.code === 'TENANT-1'), false);
  });

  it('commits bulk stock opening balances per branch and updates valuation accurately', () => {
    const db = createInMemoryDb(true);
    const branchId = 1;

    // Get current products for Branch 1
    const beforeProducts = getProducts(db, { branchId, includeInactive: true });
    assert.ok(beforeProducts.length >= 2);

    const p1 = beforeProducts[0];
    const p2 = beforeProducts[1];

    // Commit new opening stock balances
    const result = commitStockOpeningBalances(db, {
      branch_id: branchId,
      as_of_date: '2026-11-18',
      notes: 'Initial fiscal stock float audit',
      items: [
        { product_id: p1.id, stock_qty: 350, cost_price: 185.5 },
        { product_id: p2.id, stock_qty: 120, cost_price: 450.0 },
      ],
    });

    assert.equal(result.success, true);
    assert.equal(result.branch_id, 1);
    assert.equal(result.updated_count, 2);

    // Verify stock is now set exactly to 350 and 120 in Branch 1
    const afterProducts = getProducts(db, { branchId, includeInactive: true });
    const afterP1 = afterProducts.find((p) => p.id === p1.id);
    const afterP2 = afterProducts.find((p) => p.id === p2.id);

    assert.ok(afterP1);
    assert.ok(afterP2);
    assert.equal(afterP1.stock_qty, 350);
    assert.equal(afterP1.cost_price, 185.5);
    assert.equal(afterP2.stock_qty, 120);
    assert.equal(afterP2.cost_price, 450.0);
  });

  it('updates product prices in bulk and recalculates margins accurately', () => {
    const db = createInMemoryDb(true);
    const products = getProducts(db, { includeInactive: true });
    assert.ok(products.length >= 2);

    const p1 = products[0];
    const p2 = products[1];

    const result = updateProductPrices(db, {
      items: [
        { product_id: p1.id, sale_price: 1550.0, cost_price: 1100.0 },
        { product_id: p2.id, sale_price: 2800.0, cost_price: 2100.0 },
      ],
    });

    assert.equal(result.success, true);
    assert.equal(result.updated_count, 2);

    const afterProducts = getProducts(db, { includeInactive: true });
    const afterP1 = afterProducts.find((p) => p.id === p1.id);
    const afterP2 = afterProducts.find((p) => p.id === p2.id);

    assert.ok(afterP1);
    assert.ok(afterP2);
    assert.equal(afterP1.sale_price, 1550.0);
    assert.equal(afterP1.cost_price, 1100.0);
    assert.equal(afterP2.sale_price, 2800.0);
    assert.equal(afterP2.cost_price, 2100.0);
  });

  it('updates product sales tax rates in bulk and reflects on taxable calculations', () => {
    const db = createInMemoryDb(true);
    const products = getProducts(db, { includeInactive: true });
    assert.ok(products.length >= 2);

    const p1 = products[0];
    const p2 = products[1];

    const result = updateProductTaxRates(db, {
      items: [
        { product_id: p1.id, tax_rate: 0.0 }, // Exempt / Zero-rated
        { product_id: p2.id, tax_rate: 5.0 }, // Reduced 5%
      ],
    });

    assert.equal(result.success, true);
    assert.equal(result.updated_count, 2);

    const afterProducts = getProducts(db, { includeInactive: true });
    const afterP1 = afterProducts.find((p) => p.id === p1.id);
    const afterP2 = afterProducts.find((p) => p.id === p2.id);

    assert.ok(afterP1);
    assert.ok(afterP2);
    assert.equal(afterP1.tax_rate, 0.0);
    assert.equal(afterP2.tax_rate, 5.0);
  });

  it('provisions branch and terminal on company creation, and cascade deletes all upon company deletion', () => {
    const db = createInMemoryDb(true);
    // 1. Create a secondary company
    const saved = saveCompanyTenant(db, {
      company_code: 'TEST-CO',
      business_name: 'Test Secondary Company',
      owner_name: 'Tester',
      phone: '03001234567',
      address: 'Test City',
    });
    assert.ok(saved.id);

    // 2. Load branches and verify TEST-CO auto-provisioned a branch and terminal
    const { branches, terminals } = getBranchesWithTerminals(db);
    const coBranch = branches.find((b) => b.company_code === 'TEST-CO');
    assert.ok(coBranch);
    const coTerm = terminals.find((t) => t.branch_id === coBranch.id);
    assert.ok(coTerm);

    // 3. Create a user for TEST-CO
    const coUser = createUser(db, {
      username: 'test.cashier',
      full_name: 'Test Cashier',
      password: 'password123',
      role: 'CASHIER',
      branch_id: coBranch.id,
      company_code: 'TEST-CO',
    });
    assert.ok(coUser.id);

    // Verify user exists
    const usersBefore = getUsers(db);
    assert.ok(usersBefore.some((u) => u.company_code === 'TEST-CO'));

    // 4. Delete the company and verify cascade deletion
    const delResult = deleteCompany(db, undefined, 'TEST-CO', 'SUPER_ADMIN', 'faisal');
    assert.equal(delResult.success, true);

    // 5. Verify company, its branches, terminals, and users are completely gone
    const companiesAfter = getCompanies(db);
    assert.ok(!companiesAfter.some((c) => c.company_code === 'TEST-CO'));

    const { branches: branchesAfter, terminals: terminalsAfter } = getBranchesWithTerminals(db);
    assert.ok(!branchesAfter.some((b) => b.company_code === 'TEST-CO'));
    assert.ok(!terminalsAfter.some((t) => t.terminal_code.includes('TEST-CO')));

    const usersAfter = getUsers(db);
    assert.ok(!usersAfter.some((u) => u.company_code === 'TEST-CO'));
  });

  it('enforces smart safe deletion rules for user accounts', () => {
    const db = createInMemoryDb(true);

    // 1. Root user 'faisal' cannot be deleted
    assert.throws(
      () => deleteUser(db, 1, 'SUPER_ADMIN', 'faisal'),
      /Cannot delete the root platform Super Admin/
    );

    // 2. Active user cannot delete their own session account
    const users = getUsers(db);
    const cashier = users.find((u) => u.username === 'cashier.timergara')!;
    assert.throws(
      () => deleteUser(db, cashier.id, 'CASHIER', 'cashier.timergara', 'SEASTONE'),
      /cannot delete your own active session/
    );

    // 3. Company Admin cannot delete staff of another company
    const newCoUser = createUser(db, {
      username: 'other.user',
      full_name: 'Other User',
      password: 'password123',
      role: 'CASHIER',
      branch_id: null,
      company_code: 'OTHER-CO',
    });
    assert.throws(
      () => deleteUser(db, newCoUser.id, 'ADMIN', 'admin.timergara', 'SEASTONE'),
      /Unauthorized: You can only delete staff members belonging to your own company/
    );

    // 4. Super Admin can delete a user with no transactions
    const result = deleteUser(db, newCoUser.id, 'SUPER_ADMIN', 'faisal');
    assert.equal(result.success, true);
    assert.equal(result.deleted_username, 'other.user');

    const afterUsers = getUsers(db);
    assert.ok(!afterUsers.some((u) => u.id === newCoUser.id));
  });

  it('enforces smart safe deletion rules for branch outlets', () => {
    const db = createInMemoryDb(true);
    const { branches } = getBranchesWithTerminals(db);
    const mainBranch = branches.find((b) => b.id === 1)!;
    const secondaryBranch = branches.find((b) => b.id === 2)!;

    // 1. Cannot delete main headquarters branch (id <= 1)
    assert.throws(
      () => deleteBranch(db, mainBranch.id, 'SUPER_ADMIN', 'faisal'),
      /Cannot delete the primary/
    );

    // 2. Non-super admin cannot delete branch
    assert.throws(
      () => deleteBranch(db, secondaryBranch.id, 'ADMIN', 'admin.timergara'),
      /Unauthorized: Only Platform Super Admin/
    );

    // 3. Branch with invoices cannot be deleted (Audit Guard)
    assert.throws(
      () => deleteBranch(db, secondaryBranch.id, 'SUPER_ADMIN', 'faisal'),
      /Cannot delete branch because it has/
    );

    // 4. Provision a branch without invoices, then Super Admin can delete it cleanly
    const created = saveBranchAndTerminal(db, {
      code: 'TEST-BR',
      name: 'Test Branch',
      address: 'Test Address',
      phone: '0300-1111111',
      company_code: 'SEASTONE',
      terminalCode: 'TEST-TERM',
      invoicePrefix: 'TT',
      fbrPosId: '999999',
      fbrToken: 'TEST-TOKEN',
      fbrMode: 'MOCK',
    });
    const testBranch = created.branches.find((b) => b.code === 'TEST-BR')!;
    const delResult = deleteBranch(db, testBranch.id, 'SUPER_ADMIN', 'faisal');
    assert.ok(Array.isArray(delResult.branches));
    assert.ok(!delResult.branches.some((b) => b.id === testBranch.id));
    assert.ok(!delResult.terminals.some((t) => t.branch_id === testBranch.id));

    // Verify branch and its terminal are deleted from DB
    const { branches: afterBranches, terminals: afterTerminals } = getBranchesWithTerminals(db);
    assert.ok(!afterBranches.some((b) => b.id === testBranch.id));
    assert.ok(!afterTerminals.some((t) => t.branch_id === testBranch.id));
  });

  it('builds FBR IMS payloads with PCTCode, QR payload, and updates terminal credentials safely', async () => {
    assert.equal(FBR_ENDPOINTS.SANDBOX, 'https://esp.fbr.gov.pk:8244/FBR/v1/api/Live/PostData');
    assert.equal(FBR_ENDPOINTS.PRODUCTION, 'https://gw.fbr.gov.pk/imsp/v1/api/Live/PostData');
    assert.equal(normalizePctCode('3917.2390'), '39172390');
    assert.equal(normalizePctCode(''), '39172390');

    const db = createInMemoryDb(true);
    const { branches, terminals } = getBranchesWithTerminals(db);
    const mainBranch = branches[0];
    const mainTerminal = terminals.find((t) => t.branch_id === mainBranch.id)!;

    // Save custom hs_code on product and confirm sale payload + QR
    const prod = getProducts(db, { branchId: mainBranch.id })[0];
    const savedProd = saveProduct(db, {
      id: prod.id,
      sku: prod.sku,
      barcode: prod.barcode,
      name: prod.name,
      category: prod.category,
      unit: prod.unit,
      hs_code: '3917.4000',
      sale_price: prod.sale_price,
      cost_price: prod.cost_price,
      tax_rate: prod.tax_rate,
    });
    assert.equal(savedProd.hs_code, '3917.4000');

    const invoice = await createSale(db, {
      branchId: mainBranch.id,
      paymentMode: 'CASH',
      items: [{ productId: savedProd.id, quantity: 1 }],
    });
    assert.equal(
      invoice.fbr_qr_payload,
      buildFbrQrPayload({
        fbrInvoiceNo: invoice.fbr_invoice_no,
        posId: invoice.fbr_pos_id,
        usin: invoice.usin,
        invoiceNo: invoice.invoice_no,
        totalAmount: invoice.total_amount,
        dateTime: invoice.created_at,
      })
    );
    assert.equal(invoice.fbr_qr_payload, invoice.fbr_invoice_no);

    const payload = buildFbrInvoicePayload({
      invoice,
      items: invoice.items,
      posId: mainTerminal.fbr_pos_id,
      pctCodesByProductId: { [savedProd.id]: savedProd.hs_code || '3917.2390' },
    });
    assert.equal(payload.Items[0].PCTCode, '39174000');
    assert.equal(payload.Items[0].FurtherTax, 0);

    // Own company admin can update FBR POSID & Sandbox token on own terminal
    const updated = updateTerminalFbrConfig(db, {
      terminalId: mainTerminal.id,
      fbrPosId: '887766',
      fbrToken: 'SANDBOX-TOKEN-XYZ',
      fbrMode: 'SANDBOX',
      requestingRole: 'BRANCH_ADMIN',
      requestingUser: 'mgr',
      requestingCompany: 'SEASTONE',
    });
    const refreshedTerm = updated.terminals.find((t) => t.id === mainTerminal.id)!;
    assert.equal(refreshedTerm.fbr_pos_id, '887766');
    assert.equal(refreshedTerm.fbr_token, 'SANDBOX-TOKEN-XYZ');
    assert.equal(refreshedTerm.fbr_mode, 'SANDBOX');

    // Cross-company admin is blocked from editing SEASTONE terminal FBR credentials
    assert.throws(
      () =>
        updateTerminalFbrConfig(db, {
          terminalId: mainTerminal.id,
          fbrPosId: '111111',
          fbrToken: 'HIJACK',
          fbrMode: 'SANDBOX',
          requestingRole: 'BRANCH_ADMIN',
          requestingUser: 'other_admin',
          requestingCompany: 'OTHER_CO',
        }),
      /Unauthorized/
    );
  });

  it('rejects duplicate branch code and duplicate counter code with clear errors when creating branch', () => {
    const db = createInMemoryDb(true);
    const { branches, terminals } = getBranchesWithTerminals(db);
    const existingBranch = branches[0];
    const existingTerm = terminals[0];

    assert.throws(
      () =>
        saveBranchAndTerminal(db, {
          code: existingBranch.code,
          name: 'Dup Code Branch',
          address: '',
          phone: '',
          company_code: 'SEASTONE',
          terminalCode: 'NEW-UNIQ-TERM',
          invoicePrefix: 'NEW-POS',
          fbrPosId: '555666',
          fbrToken: '',
          fbrMode: 'MOCK',
          requestingRole: 'SUPER_ADMIN',
          requestingUser: 'admin',
        }),
      /already exists/
    );

    assert.throws(
      () =>
        saveBranchAndTerminal(db, {
          code: 'NEW-UNIQ-BR',
          name: 'Dup Term Branch',
          address: '',
          phone: '',
          company_code: 'SEASTONE',
          terminalCode: existingTerm.terminal_code,
          invoicePrefix: 'NEW-POS',
          fbrPosId: '555667',
          fbrToken: '',
          fbrMode: 'MOCK',
          requestingRole: 'SUPER_ADMIN',
          requestingUser: 'admin',
        }),
      /already exists/
    );

    const ok = saveBranchAndTerminal(db, {
      code: 'NEW-UNIQ-BR',
      name: 'Unique Branch',
      address: 'Timergara',
      phone: '03001234567',
      company_code: 'SEASTONE',
      terminalCode: 'TERM-NEW-1',
      invoicePrefix: 'NEW-POS',
      fbrPosId: '555668',
      fbrToken: '',
      fbrMode: 'MOCK',
      requestingRole: 'SUPER_ADMIN',
      requestingUser: 'admin',
    });
    assert.ok(ok.branches.some((b) => b.code === 'NEW-UNIQ-BR'));
  });

  it('persists discountTotal, split payment aliases, custom item taxRate, cashier identity, and stock/dashboard updates', async () => {
    const db = createInMemoryDb(true);
    const { branches, terminals } = getBranchesWithTerminals(db);
    const branch = branches.find((b) => b.company_code === 'SEASTONE')!;
    const terminal = terminals.find((t) => t.branch_id === branch.id)!;
    const products = getProducts(db, { branchId: branch.id });
    const prod = products[0];
    const initialStock = prod.stock_qty;
    const initialSeq = terminal.next_sequence;

    const invoice = await createSale(db, {
      branchId: branch.id,
      terminalId: terminal.id,
      userId: 1,
      cashierName: 'Bilal Counter 1',
      paymentMode: 'SPLIT',
      discountTotal: 50,
      splitCash: 450,
      splitCard: 300,
      splitBank: 300,
      items: [
        {
          productId: prod.id,
          quantity: 2,
          unitPrice: 500,
          taxRate: 10,
        },
      ],
    });

    assert.equal(invoice.cashier_name, 'Bilal Counter 1');
    assert.equal(invoice.discount_total, 50);
    assert.equal(invoice.cash_amount, 450);
    assert.equal(invoice.card_amount, 300);
    assert.equal(invoice.bank_amount, 300);
    // 2 * 500 = 1000 subtotal, tax 10% = 100, minus 50 invoice discount = 1050
    assert.equal(invoice.subtotal, 1000);
    assert.equal(invoice.tax_total, 100);
    assert.equal(invoice.total_amount, 1050);
    assert.equal(invoice.items[0].tax_rate, 10);

    const updatedProducts = getProducts(db, { branchId: branch.id });
    assert.equal(updatedProducts.find((p) => p.id === prod.id)!.stock_qty, initialStock - 2);

    const updatedTerms = getBranchesWithTerminals(db).terminals;
    assert.equal(updatedTerms.find((t) => t.id === terminal.id)!.next_sequence, initialSeq + 1);

    const today = getLocalIsoDate();
    const dash = getDashboardSummary(db, {
      branchId: branch.id,
      fromDate: today,
      toDate: today,
    });
    assert.ok(dash.recent_invoices.some((r) => r.id === invoice.id && r.cashier_name === 'Bilal Counter 1'));
  });

  it('isolates dashboard metrics and held carts by companyCode', () => {
    const db = createInMemoryDb(true);
    const today = getLocalIsoDate();

    saveCompanyTenant(db, {
      company_code: 'ACME-CO',
      business_name: 'ACME Pipes',
      owner_name: 'Ali',
      phone: '03001112233',
      address: 'Lahore',
    });

    const { branches } = getBranchesWithTerminals(db);
    const acmeBranch = branches.find((b) => b.company_code === 'ACME-CO')!;
    assert.ok(acmeBranch);

    // Hold a cart in ACME-CO
    const prod = getProducts(db, { branchId: acmeBranch.id })[0];
    const acmeCart = holdCart(db, {
      branchId: acmeBranch.id,
      cashierName: 'ACME Cashier',
      customerName: 'ACME Walk-in',
      items: [
        {
          productId: prod.id,
          sku: prod.sku,
          name: prod.name,
          unitPrice: 100,
          taxRate: 18,
          quantity: 1,
          discountAmount: 0,
        },
      ],
    });

    const seastoneHolds = listHeldCarts(db, null, 'SEASTONE');
    const acmeHolds = listHeldCarts(db, null, 'ACME-CO');
    assert.ok(!seastoneHolds.some((h) => h.id === acmeCart.id));
    assert.ok(acmeHolds.some((h) => h.id === acmeCart.id));

    const seastoneDash = getDashboardSummary(db, {
      branchId: null,
      fromDate: today,
      toDate: today,
      companyCode: 'SEASTONE',
    });
    assert.ok(seastoneDash.branch_breakdown.every((b) => b.branch_id !== acmeBranch.id));
    assert.ok(seastoneDash.recent_invoices.every((i) => i.branch_id !== acmeBranch.id));

    const acmeDash = getDashboardSummary(db, {
      branchId: null,
      fromDate: today,
      toDate: today,
      companyCode: 'ACME-CO',
    });
    assert.equal(acmeDash.held_carts_count, 1);
    assert.ok(acmeDash.branch_breakdown.some((b) => b.branch_id === acmeBranch.id));
  });
});

