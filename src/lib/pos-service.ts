import type { DatabaseSync } from 'node:sqlite';
import { hashPassword, verifyPassword } from './auth.ts';
import { withTransaction } from './db.ts';
import { buildFbrInvoicePayload, buildFbrQrPayload, dispatchToFbr } from './fbr.ts';
import { getLocalIsoDate, getLocalIsoDateTime, roundMoney } from './format.ts';
import type {
  Branch,
  BusinessSettings,
  CompanyTenant,
  Customer,
  DashboardSummary,
  DayClosingPreview,
  DayClosingRecord,
  FbrMode,
  FbrStatus,
  FbrSyncLogRecord,
  HeldCartRecord,
  InventoryCategory,
  InvoiceDetail,
  InvoiceItemRecord,
  InvoiceRecord,
  PaymentMode,
  PosTerminal,
  ProductPriceBatchInput,
  ProductTaxBatchInput,
  ProductWithStock,
  StockOpeningBatchInput,
  StockOpeningCommitResult,
  UserRole,
  UserSummary,
} from './types.ts';

export function getBranchesWithTerminals(db: DatabaseSync): {
  branches: Branch[];
  terminals: PosTerminal[];
} {
  try {
    const cols = db.prepare("PRAGMA table_info(branches)").all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === 'company_code')) {
      db.exec("ALTER TABLE branches ADD COLUMN company_code TEXT NOT NULL DEFAULT 'SEASTONE'");
    }
    // Auto-provision default branch & terminal for any company that doesn't have one
    const companies = db.prepare("SELECT * FROM companies WHERE is_active = 1").all() as any[];
    for (const comp of companies) {
      const cCode = String(comp.company_code || '').trim();
      if (!cCode) continue;
      const count = (db.prepare("SELECT COUNT(*) as c FROM branches WHERE company_code = ?").get(cCode) as any)?.c || 0;
      if (count === 0) {
        const now = getLocalIsoDateTime();
        const bCode = `${cCode.toUpperCase()}-MAIN`;
        const bName = 'Main Outlet';
        const bDisplay = `${comp.business_name} (Main Outlet)`;
        const bAddr = comp.address || 'Commercial Area';
        const bPhone = comp.phone || '';
        const bRes = db.prepare(`
          INSERT INTO branches (code, name, display_name, address, phone, company_code, is_active, created_at)
          VALUES (?, ?, ?, ?, ?, ?, 1, ?)
        `).run(bCode, bName, bDisplay, bAddr, bPhone, cCode, now);
        const bId = Number(bRes.lastInsertRowid);
        const tCode = `POS-${cCode.toUpperCase()}-01`;
        const prefix = `${cCode.toUpperCase()}-POS`;
        db.prepare(`
          INSERT INTO pos_terminals (branch_id, terminal_code, invoice_prefix, next_sequence, fbr_pos_id, fbr_token, fbr_mode, is_active)
          VALUES (?, ?, ?, 1, '104523', 'MOCK-TOKEN-AUTO', 'MOCK', 1)
        `).run(bId, tCode, prefix);
        db.prepare(`
          INSERT INTO customers (branch_id, name, phone, cnic, ntn, is_walk_in, created_at)
          VALUES (?, ?, '', '', '', 1, ?)
        `).run(bId, `Walk-in Customer (${cCode})`, now);
      }
    }

    // Auto-clean orphaned branches, terminals, customers, and users whose company was deleted
    try {
      db.prepare(`
        DELETE FROM pos_terminals 
        WHERE branch_id IN (
          SELECT id FROM branches 
          WHERE company_code != 'SEASTONE' 
          AND company_code NOT IN (SELECT company_code FROM companies)
        )
      `).run();
      db.prepare(`
        DELETE FROM customers 
        WHERE branch_id IN (
          SELECT id FROM branches 
          WHERE company_code != 'SEASTONE' 
          AND company_code NOT IN (SELECT company_code FROM companies)
        )
      `).run();
      db.prepare(`
        DELETE FROM branch_inventory 
        WHERE branch_id IN (
          SELECT id FROM branches 
          WHERE company_code != 'SEASTONE' 
          AND company_code NOT IN (SELECT company_code FROM companies)
        )
      `).run();
      db.prepare(`
        DELETE FROM branches 
        WHERE company_code != 'SEASTONE' 
        AND company_code NOT IN (SELECT company_code FROM companies)
      `).run();
      db.prepare(`
        DELETE FROM user_rights 
        WHERE user_id IN (
          SELECT id FROM users 
          WHERE company_code != 'SEASTONE' 
          AND company_code NOT IN (SELECT company_code FROM companies)
        )
      `).run();
      db.prepare(`
        DELETE FROM users 
        WHERE company_code != 'SEASTONE' 
        AND company_code NOT IN (SELECT company_code FROM companies)
      `).run();
    } catch {}
  } catch {}
  const branches = db
    .prepare('SELECT * FROM branches WHERE is_active = 1 ORDER BY id ASC')
    .all() as unknown as Branch[];
  const terminals = db
    .prepare('SELECT * FROM pos_terminals WHERE is_active = 1 ORDER BY branch_id ASC, id ASC')
    .all() as unknown as PosTerminal[];
  return { branches, terminals };
}

export function getBusinessSettings(db: DatabaseSync): BusinessSettings {
  const rows = db.prepare('SELECT key, value FROM business_settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    software_brand: map.get('software_brand') ?? 'Softifyx',
    business_name: map.get('business_name') ?? 'M/S SEASTONE PVC PIPE INDUSTRY',
    logo_data_url: map.get('logo_data_url') ?? '',
    footer_text: map.get('footer_text') ?? 'Designed & Developed by Softifyx Technologies',
    ntn: map.get('ntn') ?? '',
    strn: map.get('strn') ?? '',
    phone: map.get('phone') ?? '0945-822140',
    email: map.get('email') ?? 'info@seastone.pk',
    address: map.get('address') ?? 'Industrial Estate, Timergara, Lower Dir, KP',
    owner_name: map.get('owner_name') ?? 'Faisal (Owner)',
    default_tax_rate: Number(map.get('default_tax_rate') ?? '18') || 18,
    default_opening_cash: Number(map.get('default_opening_cash') ?? '5000') || 0,
    receipt_footer: map.get('receipt_footer') ?? '',
    currency_symbol: map.get('currency_symbol') ?? 'Rs.',
  };
}

export function getCompanies(db: DatabaseSync): CompanyTenant[] {
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS companies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        company_code TEXT NOT NULL UNIQUE,
        business_name TEXT NOT NULL,
        owner_name TEXT NOT NULL DEFAULT '',
        ntn TEXT NOT NULL DEFAULT '',
        strn TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        address TEXT NOT NULL DEFAULT '',
        currency_symbol TEXT NOT NULL DEFAULT 'Rs.',
        default_tax_rate REAL NOT NULL DEFAULT 18,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );
    `);
    const countRow = db.prepare('SELECT COUNT(*) as cnt FROM companies').get() as { cnt: number };
    if (!countRow || countRow.cnt === 0) {
      const now = getLocalIsoDateTime();
      const s = getBusinessSettings(db);
      db.prepare(`
        INSERT INTO companies (id, company_code, business_name, owner_name, ntn, strn, phone, email, address, currency_symbol, default_tax_rate, is_active, created_at)
        VALUES (1, 'SEASTONE', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `).run(
        s.business_name,
        s.owner_name || 'Faisal (Owner)',
        s.ntn,
        s.strn,
        s.phone || '0945-822140',
        s.email || 'info@seastone.pk',
        s.address || 'Industrial Estate, Timergara, Lower Dir, KP',
        s.currency_symbol || 'Rs.',
        s.default_tax_rate || 18,
        now
      );
    }
    const branchCount = (db.prepare('SELECT COUNT(*) as c FROM branches WHERE is_active = 1').get() as { c: number }).c;
    const rows = db.prepare('SELECT * FROM companies ORDER BY id ASC').all() as unknown as Array<CompanyTenant & { id: number }>;
    return rows.map((r) => ({
      ...r,
      branch_count: branchCount,
    }));
  } catch {
    const s = getBusinessSettings(db);
    return [
      {
        id: 1,
        company_code: 'SEASTONE',
        business_name: s.business_name,
        owner_name: s.owner_name || 'Faisal (Owner)',
        ntn: s.ntn,
        strn: s.strn,
        phone: s.phone || '0945-822140',
        email: s.email || 'info@seastone.pk',
        address: s.address || 'Industrial Estate, Timergara, Lower Dir, KP',
        currency_symbol: s.currency_symbol,
        default_tax_rate: s.default_tax_rate,
        branch_count: 2,
        is_active: 1,
      },
    ];
  }
}

export function saveCompanyTenant(
  db: DatabaseSync,
  input: {
    id?: number;
    company_code: string;
    business_name: string;
    owner_name?: string;
    ntn?: string;
    strn?: string;
    phone?: string;
    email?: string;
    address?: string;
    currency_symbol?: string;
    default_tax_rate?: number;
  }
): CompanyTenant {
  const now = getLocalIsoDateTime();
  getCompanies(db); // ensures table exists
  if (input.id) {
    db.prepare(`
      UPDATE companies
      SET company_code = ?, business_name = ?, owner_name = ?, ntn = ?, strn = ?,
          phone = ?, email = ?, address = ?, currency_symbol = ?, default_tax_rate = ?
      WHERE id = ?
    `).run(
      input.company_code.trim(),
      input.business_name.trim(),
      (input.owner_name ?? '').trim(),
      (input.ntn ?? '').trim(),
      (input.strn ?? '').trim(),
      (input.phone ?? '').trim(),
      (input.email ?? '').trim(),
      (input.address ?? '').trim(),
      input.currency_symbol?.trim() || 'Rs.',
      Number(input.default_tax_rate ?? 18) || 18,
      input.id
    );
  } else {
    db.prepare(`
      INSERT INTO companies (company_code, business_name, owner_name, ntn, strn, phone, email, address, currency_symbol, default_tax_rate, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run(
      input.company_code.trim(),
      input.business_name.trim(),
      (input.owner_name ?? '').trim(),
      (input.ntn ?? '').trim(),
      (input.strn ?? '').trim(),
      (input.phone ?? '').trim(),
      (input.email ?? '').trim(),
      (input.address ?? '').trim(),
      input.currency_symbol?.trim() || 'Rs.',
      Number(input.default_tax_rate ?? 18) || 18,
      now
    );
  }
  return getCompanies(db).find((c) => c.company_code === input.company_code.trim()) || getCompanies(db)[0];
}

export function deleteCompanyTenant(
  db: DatabaseSync,
  id?: number | null,
  code?: string,
  requestingRole?: string,
  requestingUser?: string
): { success: boolean; deleted_id?: number; deleted_code?: string; companies: CompanyTenant[] } {
  const reqRole = (requestingRole || '').toUpperCase();
  const reqUser = (requestingUser || '').toLowerCase();
  if (reqRole !== 'SUPER_ADMIN' && reqUser !== 'faisal') {
    throw new Error('Unauthorized: Only Platform Super Admin (Faisal) is authorized to delete companies.');
  }

  const companies = getCompanies(db);
  if (companies.length <= 1) {
    throw new Error('Cannot delete the only registered company.');
  }

  const target = companies.find(
    (c) =>
      (id !== undefined && id !== null && c.id === id) ||
      (code && c.company_code.toLowerCase() === code.toLowerCase())
  );
  if (!target) {
    throw new Error('Company not found.');
  }

  if (target.company_code.toUpperCase() === 'SEASTONE') {
    throw new Error('Cannot delete the primary master company (SEASTONE).');
  }

  const cCode = target.company_code.trim();

  // Cascade Delete: clean up all associated resources
  try {
    db.prepare('DELETE FROM pos_terminals WHERE branch_id IN (SELECT id FROM branches WHERE company_code = ?)').run(cCode);
  } catch {}
  try {
    db.prepare('DELETE FROM customers WHERE branch_id IN (SELECT id FROM branches WHERE company_code = ?)').run(cCode);
  } catch {}
  try {
    db.prepare('DELETE FROM branch_inventory WHERE branch_id IN (SELECT id FROM branches WHERE company_code = ?)').run(cCode);
  } catch {}
  try {
    db.prepare('DELETE FROM user_rights WHERE user_id IN (SELECT id FROM users WHERE company_code = ?)').run(cCode);
  } catch {}
  try {
    db.prepare('DELETE FROM users WHERE company_code = ?').run(cCode);
  } catch {}
  try {
    db.prepare('DELETE FROM branches WHERE company_code = ?').run(cCode);
  } catch {}

  db.prepare('DELETE FROM companies WHERE id = ? OR company_code = ?').run(target.id, target.company_code);

  return {
    success: true,
    deleted_id: target.id,
    deleted_code: target.company_code,
    companies: getCompanies(db),
  };
}

export const deleteCompany = deleteCompanyTenant;

export function updateBusinessSettings(
  db: DatabaseSync,
  updates: Partial<BusinessSettings>
): BusinessSettings {
  const stmt = db.prepare(
    `INSERT INTO business_settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  );
  withTransaction(db, () => {
    for (const [k, v] of Object.entries(updates)) {
      if (v !== undefined) {
        stmt.run(k, String(v));
      }
    }
  });
  return getBusinessSettings(db);
}

export function ensureCategoriesTable(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category_type TEXT NOT NULL DEFAULT 'Finish Goods',
      parent_code TEXT DEFAULT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
  `);

  const countRow = db.prepare('SELECT COUNT(*) as c FROM categories').get() as { c: number };
  if (!countRow || countRow.c === 0) {
    const now = getLocalIsoDateTime();
    const insert = db.prepare(`
      INSERT INTO categories (code, name, category_type, parent_code, is_active, created_at)
      VALUES (?, ?, ?, ?, 1, ?)
    `);

    // Main Categories matching user's screenshot
    const mains: [string, string, string][] = [
      ['FG-1', 'FINISH GOODS', 'Finish Goods'],
      ['PVC-1', 'U-PVC PIPES', 'Finish Goods'],
      ['RAW-1', 'RAW MATERIAL', 'Raw Material'],
      ['FIT-1', 'SEASTONE FITTING', 'Finish Goods'],
      ['SAN-1', 'SANITARY WARE', 'Finish Goods'],
      ['TIL-1', 'TILES & CERAMICS', 'Finish Goods'],
      ['ADH-1', 'ADHESIVES & CHEMICALS', 'Finish Goods'],
      ['HRD-1', 'HARDWARE & ACCESSORIES', 'Finish Goods'],
    ];
    for (const [code, name, type] of mains) {
      insert.run(code, name, type, null, now);
    }

    // Sub Categories matching user's screenshot & domain
    const subs: [string, string, string, string][] = [
      ['FG-101', 'U-PVC PRESSURE PIPES', 'Finish Goods', 'FG-1'],
      ['FG-102', 'PPR-C HOT & COLD PIPES', 'Finish Goods', 'FG-1'],
      ['FG-103', 'PVC CONDUIT PIPES', 'Finish Goods', 'FG-1'],
      ['FG-104', 'SEWERAGE & DRAINAGE PIPES', 'Finish Goods', 'FG-1'],
      ['PVC-101', 'PRESSURE PIPES CLASS B', 'Finish Goods', 'PVC-1'],
      ['PVC-102', 'PRESSURE PIPES CLASS D', 'Finish Goods', 'PVC-1'],
      ['RAW-101', 'PVC RESIN COMPOUND', 'Raw Material', 'RAW-1'],
      ['RAW-102', 'STABILIZERS & CHEMICALS', 'Raw Material', 'RAW-1'],
      ['FIT-101', 'ELBOWS & TEES', 'Finish Goods', 'FIT-1'],
      ['FIT-102', 'SOCKETS & BENDS', 'Finish Goods', 'FIT-1'],
      ['FIT-103', 'VALVES & UNION', 'Finish Goods', 'FIT-1'],
      ['SAN-101', 'WASH BASINS & COUNTERTOPS', 'Finish Goods', 'SAN-1'],
      ['SAN-102', 'ONE-PIECE & RIMLESS COMMODES', 'Finish Goods', 'SAN-1'],
      ['SAN-103', 'MIXER TAPS & FAUCETS', 'Finish Goods', 'SAN-1'],
      ['TIL-101', 'PORCELAIN FLOOR TILES 60x60', 'Finish Goods', 'TIL-1'],
      ['TIL-102', 'PORCELAIN FLOOR TILES 80x80', 'Finish Goods', 'TIL-1'],
      ['TIL-103', 'CERAMIC WALL TILES 30x60', 'Finish Goods', 'TIL-1'],
      ['ADH-101', 'PVC SOLVENT CEMENT (GLUE)', 'Finish Goods', 'ADH-1'],
      ['ADH-102', 'TILE BOND ADHESIVE (BAGS)', 'Finish Goods', 'ADH-1'],
      ['HRD-101', 'PIPE CLAMPS & WALL BRACKETS', 'Finish Goods', 'HRD-1'],
      ['HRD-102', 'TEFLON TAPES & RUBBER SEALS', 'Finish Goods', 'HRD-1'],
    ];
    for (const [code, name, type, parent] of subs) {
      insert.run(code, name, type, parent, now);
    }
  }
}

export function getCategories(db: DatabaseSync): InventoryCategory[] {
  ensureCategoriesTable(db);
  return db
    .prepare('SELECT * FROM categories WHERE is_active = 1 ORDER BY code ASC')
    .all() as unknown as InventoryCategory[];
}

export function saveCategory(
  db: DatabaseSync,
  input: {
    id?: number | string;
    code: string;
    name: string;
    category_type?: string;
    parent_code?: string | null;
  }
): InventoryCategory {
  ensureCategoriesTable(db);
  const now = getLocalIsoDateTime();
  const type = input.category_type || 'Finish Goods';
  const parent = input.parent_code ? input.parent_code.trim() : null;
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();

  return withTransaction(db, () => {
    if (input.id && Number(input.id) > 0) {
      db.prepare(`
        UPDATE categories
        SET code = ?, name = ?, category_type = ?, parent_code = ?
        WHERE id = ?
      `).run(code, name, type, parent, Number(input.id));
    } else {
      db.prepare(`
        INSERT INTO categories (code, name, category_type, parent_code, is_active, created_at)
        VALUES (?, ?, ?, ?, 1, ?)
        ON CONFLICT(code) DO UPDATE SET name = excluded.name, category_type = excluded.category_type, parent_code = excluded.parent_code, is_active = 1
      `).run(code, name, type, parent, now);
    }

    const row = db.prepare('SELECT * FROM categories WHERE code = ?').get(code) as unknown as InventoryCategory;
    return row;
  });
}

export function deleteCategory(db: DatabaseSync, code: string): boolean {
  ensureCategoriesTable(db);
  return withTransaction(db, () => {
    db.prepare('UPDATE categories SET is_active = 0 WHERE code = ? OR parent_code = ?').run(code, code);
    return true;
  });
}

export function getProducts(
  db: DatabaseSync,
  options?: { branchId?: number | null; search?: string; category?: string; includeInactive?: boolean }
): ProductWithStock[] {
  const { branchId = null, search = '', category = '', includeInactive = false } = options ?? {};
  const where: string[] = [];
  const params: Array<string | number> = [];

  if (!includeInactive) {
    where.push('p.is_active = 1');
  }
  if (category && category !== 'ALL') {
    where.push('p.category = ?');
    params.push(category);
  }
  if (search.trim()) {
    const q = `%${search.trim()}%`;
    where.push('(p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ? OR p.category LIKE ?)');
    params.push(q, q, q, q);
  }

  const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const invRows = db.prepare('SELECT branch_id, product_id, stock_qty FROM branch_inventory').all() as Array<{
    branch_id: number;
    product_id: number;
    stock_qty: number;
  }>;
  const invMap = new Map<number, Record<number, number>>();
  for (const inv of invRows) {
    if (!invMap.has(inv.product_id)) {
      invMap.set(inv.product_id, {});
    }
    invMap.get(inv.product_id)![inv.branch_id] = inv.stock_qty;
  }

  if (branchId) {
    const sql = `
      SELECT p.id, p.sku, p.barcode, p.name, p.category, p.unit, p.hs_code,
             p.sale_price, p.cost_price, p.tax_rate, p.is_active,
             COALESCE(bi.stock_qty, 0) AS stock_qty
      FROM products p
      LEFT JOIN branch_inventory bi ON bi.product_id = p.id AND bi.branch_id = ?
      ${whereClause}
      ORDER BY p.category ASC, p.name ASC
    `;
    const rows = db.prepare(sql).all(branchId, ...params) as unknown as ProductWithStock[];
    return rows.map((r) => {
      const c = r.category || '';
      if (c.includes('>')) {
        const [m, s] = c.split('>');
        r.main_category = m.trim();
        r.sub_category = s.trim();
      } else {
        r.main_category = c || 'General';
        r.sub_category = c || 'General';
      }
      r.wholesale_price = r.wholesale_price || (r.sale_price > 0 ? roundMoney(r.sale_price * 0.9) : 0);
      r.hs_code = r.hs_code || '3917.2390';
      r.branch_stocks = invMap.get(r.id) || {};
      return r;
    });
  }

  const sql = `
    SELECT p.id, p.sku, p.barcode, p.name, p.category, p.unit, p.hs_code,
           p.sale_price, p.cost_price, p.tax_rate, p.is_active,
           COALESCE(SUM(bi.stock_qty), 0) AS stock_qty
    FROM products p
    LEFT JOIN branch_inventory bi ON bi.product_id = p.id
    ${whereClause}
    GROUP BY p.id
    ORDER BY p.category ASC, p.name ASC
  `;
  const rows = db.prepare(sql).all(...params) as unknown as ProductWithStock[];
  return rows.map((r) => {
    const c = r.category || '';
    if (c.includes('>')) {
      const [m, s] = c.split('>');
      r.main_category = m.trim();
      r.sub_category = s.trim();
    } else {
      r.main_category = c || 'General';
      r.sub_category = c || 'General';
    }
    r.wholesale_price = r.wholesale_price || (r.sale_price > 0 ? roundMoney(r.sale_price * 0.9) : 0);
    r.hs_code = r.hs_code || '3917.2390';
    r.branch_stocks = invMap.get(r.id) || {};
    return r;
  });
}

export function saveProduct(
  db: DatabaseSync,
  input: {
    id?: number;
    sku: string;
    barcode?: string;
    name: string;
    category?: string;
    main_category?: string;
    sub_category?: string;
    unit: string;
    hs_code?: string;
    sale_price: number;
    cost_price?: number;
    wholesale_price?: number;
    tax_rate: number;
    branch_id?: number;
    stock_qty?: number;
    is_active?: number;
  }
): ProductWithStock {
  const now = getLocalIsoDateTime();
  const cat = (
    input.sub_category && input.main_category
      ? `${input.main_category} > ${input.sub_category}`
      : input.sub_category || input.main_category || input.category || 'General'
  ).trim();

  return withTransaction(db, () => {
    let productId = input.id;
    const hsCode = (input.hs_code ?? '').trim() || '3917.2390';
    if (productId) {
      db.prepare(
        `UPDATE products
         SET sku = ?, barcode = ?, name = ?, category = ?, unit = ?, hs_code = ?,
             sale_price = ?, cost_price = ?, tax_rate = ?, is_active = ?
         WHERE id = ?`
      ).run(
        input.sku.trim(),
        (input.barcode ?? '').trim(),
        input.name.trim(),
        cat,
        input.unit.trim() || 'Pcs',
        hsCode,
        roundMoney(input.sale_price),
        roundMoney(input.cost_price ?? 0),
        roundMoney(input.tax_rate),
        input.is_active ?? 1,
        productId
      );
    } else {
      const res = db
        .prepare(
          `INSERT INTO products (sku, barcode, name, category, unit, hs_code, sale_price, cost_price, tax_rate, is_active, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
        )
        .run(
          input.sku.trim(),
          (input.barcode ?? '').trim(),
          input.name.trim(),
          cat,
          input.unit.trim() || 'Pcs',
          hsCode,
          roundMoney(input.sale_price),
          roundMoney(input.cost_price ?? 0),
          roundMoney(input.tax_rate),
          now
        );
      productId = Number(res.lastInsertRowid);

      const branches = db.prepare('SELECT id FROM branches').all() as Array<{ id: number }>;
      const invStmt = db.prepare(
        'INSERT OR IGNORE INTO branch_inventory (branch_id, product_id, stock_qty) VALUES (?, ?, 0)'
      );
      for (const b of branches) {
        invStmt.run(b.id, productId);
      }
    }

    if (input.branch_id && input.stock_qty !== undefined) {
      db.prepare(
        `INSERT INTO branch_inventory (branch_id, product_id, stock_qty)
         VALUES (?, ?, ?)
         ON CONFLICT(branch_id, product_id) DO UPDATE SET stock_qty = excluded.stock_qty`
      ).run(input.branch_id, productId, input.stock_qty);
    }

    const row = getProducts(db, { branchId: input.branch_id ?? null, includeInactive: true }).find(
      (p) => p.id === productId
    );
    if (!row) throw new Error('Failed to load saved product');
    return row;
  });
}

export function deleteProduct(db: DatabaseSync, id: number): boolean {
  return withTransaction(db, () => {
    const hasSales = db
      .prepare('SELECT id FROM invoice_items WHERE product_id = ? LIMIT 1')
      .get(id);
    if (hasSales) {
      db.prepare('UPDATE products SET is_active = 0 WHERE id = ?').run(id);
      return true;
    }
    db.prepare('DELETE FROM branch_inventory WHERE product_id = ?').run(id);
    db.prepare('DELETE FROM products WHERE id = ?').run(id);
    return true;
  });
}

export function commitStockOpeningBalances(
  db: DatabaseSync,
  payload: StockOpeningBatchInput
): StockOpeningCommitResult {
  return withTransaction(db, () => {
    const invStmt = db.prepare(`
      INSERT INTO branch_inventory (branch_id, product_id, stock_qty)
      VALUES (?, ?, ?)
      ON CONFLICT(branch_id, product_id) DO UPDATE SET stock_qty = excluded.stock_qty
    `);

    const updateCostStmt = db.prepare(`
      UPDATE products SET cost_price = ? WHERE id = ?
    `);

    let updatedCount = 0;

    for (const item of payload.items) {
      if (!item.product_id) continue;
      const targetStock = Number(item.stock_qty) || 0;
      invStmt.run(payload.branch_id, item.product_id, targetStock);

      if (item.cost_price !== undefined && Number(item.cost_price) >= 0) {
        updateCostStmt.run(Number(item.cost_price), item.product_id);
      }
      updatedCount++;
    }

    return {
      success: true,
      branch_id: payload.branch_id,
      updated_count: updatedCount,
    };
  });
}

export function updateProductPrices(
  db: DatabaseSync,
  payload: ProductPriceBatchInput
): { success: boolean; updated_count: number } {
  return withTransaction(db, () => {
    const updateStmt = db.prepare(`
      UPDATE products
      SET sale_price = ?,
          cost_price = CASE WHEN ? >= 0 THEN ? ELSE cost_price END
      WHERE id = ?
    `);

    let updatedCount = 0;
    for (const item of payload.items) {
      if (!item.product_id) continue;
      const sale = roundMoney(item.sale_price);
      const cost = item.cost_price !== undefined ? roundMoney(item.cost_price) : -1;
      updateStmt.run(sale, cost, cost, item.product_id);
      updatedCount++;
    }

    return {
      success: true,
      updated_count: updatedCount,
    };
  });
}

export function updateProductTaxRates(
  db: DatabaseSync,
  payload: ProductTaxBatchInput
): { success: boolean; updated_count: number } {
  return withTransaction(db, () => {
    const updateStmt = db.prepare(`
      UPDATE products
      SET tax_rate = ?
      WHERE id = ?
    `);

    let updatedCount = 0;
    for (const item of payload.items) {
      if (!item.product_id) continue;
      const rate = Math.max(0, Math.min(100, roundMoney(item.tax_rate)));
      updateStmt.run(rate, item.product_id);
      updatedCount++;
    }

    return {
      success: true,
      updated_count: updatedCount,
    };
  });
}

export function getCustomers(db: DatabaseSync, branchId?: number | null, companyCode?: string): Customer[] {
  if (branchId) {
    return db
      .prepare(
        `SELECT id, branch_id, name, phone, cnic, ntn, city, address, is_walk_in
         FROM customers
         WHERE branch_id IS NULL OR branch_id = ?
         ORDER BY is_walk_in DESC, name ASC`
      )
      .all(branchId) as unknown as Customer[];
  }
  if (companyCode) {
    return db
      .prepare(
        `SELECT id, branch_id, name, phone, cnic, ntn, city, address, is_walk_in
         FROM customers
         WHERE branch_id IN (SELECT id FROM branches WHERE company_code = ?)
         ORDER BY is_walk_in DESC, name ASC`
      )
      .all(companyCode.trim().toUpperCase()) as unknown as Customer[];
  }
  return db
    .prepare(
      `SELECT id, branch_id, name, phone, cnic, ntn, city, address, is_walk_in
       FROM customers
       ORDER BY is_walk_in DESC, name ASC`
    )
    .all() as unknown as Customer[];
}

export function createCustomer(
  db: DatabaseSync,
  input: {
    branch_id?: number | null;
    name: string;
    phone?: string;
    cnic?: string;
    ntn?: string;
    city?: string;
    address?: string;
  }
): Customer {
  const now = getLocalIsoDateTime();
  const res = db
    .prepare(
      `INSERT INTO customers (branch_id, name, phone, cnic, ntn, city, address, is_walk_in, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
    )
    .run(
      input.branch_id ?? null,
      input.name.trim(),
      (input.phone ?? '').trim(),
      (input.cnic ?? '').trim(),
      (input.ntn ?? '').trim(),
      (input.city ?? '').trim(),
      (input.address ?? '').trim(),
      now
    );
  return db
    .prepare(
      'SELECT id, branch_id, name, phone, cnic, ntn, city, address, is_walk_in FROM customers WHERE id = ?'
    )
    .get(Number(res.lastInsertRowid)) as unknown as Customer;
}

export function updateCustomer(
  db: DatabaseSync,
  id: number,
  input: {
    branch_id?: number | null;
    name: string;
    phone?: string;
    cnic?: string;
    ntn?: string;
    city?: string;
    address?: string;
  }
): Customer {
  db.prepare(
    `UPDATE customers
     SET branch_id = ?, name = ?, phone = ?, cnic = ?, ntn = ?, city = ?, address = ?
     WHERE id = ?`
  ).run(
    input.branch_id ?? null,
    input.name.trim(),
    (input.phone ?? '').trim(),
    (input.cnic ?? '').trim(),
    (input.ntn ?? '').trim(),
    (input.city ?? '').trim(),
    (input.address ?? '').trim(),
    id
  );
  return db
    .prepare(
      'SELECT id, branch_id, name, phone, cnic, ntn, city, address, is_walk_in FROM customers WHERE id = ?'
    )
    .get(id) as unknown as Customer;
}

export function deleteCustomer(db: DatabaseSync, id: number): boolean {
  const cust = db.prepare('SELECT is_walk_in FROM customers WHERE id = ?').get(id) as
    | { is_walk_in: number }
    | undefined;
  if (!cust || cust.is_walk_in === 1) return false;
  db.prepare('DELETE FROM customers WHERE id = ?').run(id);
  return true;
}

export function getUsers(db: DatabaseSync): UserSummary[] {
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_rights (
      user_id INTEGER PRIMARY KEY REFERENCES users(id),
      rights_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  try {
    db.prepare(`
      UPDATE users 
      SET role = 'SUPER_ADMIN', full_name = 'Faisal (Super Admin)' 
      WHERE (username = 'faisal' OR username = 'admin' OR full_name LIKE '%Faisal%') AND role != 'SUPER_ADMIN'
    `).run();
  } catch {}

  try {
    const cols = db.prepare("PRAGMA table_info(users)").all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === 'company_code')) {
      db.exec("ALTER TABLE users ADD COLUMN company_code TEXT NOT NULL DEFAULT 'SEASTONE'");
    }
  } catch {}

  const rows = db
    .prepare(
      `SELECT u.id, u.username, u.full_name, u.role, u.branch_id, u.company_code, b.display_name AS branch_name, u.is_active, r.rights_json
       FROM users u
       LEFT JOIN branches b ON b.id = u.branch_id
       LEFT JOIN user_rights r ON r.user_id = u.id
       ORDER BY u.id ASC`
    )
    .all() as unknown as Array<UserSummary & { rights_json?: string | null }>;

  return rows.map((u) => {
    let permissions: Record<string, boolean> | undefined = undefined;
    if (u.rights_json) {
      try {
        permissions = JSON.parse(u.rights_json);
      } catch {}
    }
    const { rights_json, ...rest } = u;
    return {
      ...rest,
      permissions,
    };
  });
}

export function saveUserRights(
  db: DatabaseSync,
  userId: number,
  permissions: Record<string, boolean>
): { success: boolean; permissions: Record<string, boolean> } {
  const now = getLocalIsoDateTime();
  const jsonStr = JSON.stringify(permissions);

  db.exec(`
    CREATE TABLE IF NOT EXISTS user_rights (
      user_id INTEGER PRIMARY KEY REFERENCES users(id),
      rights_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  db.prepare(`
    INSERT INTO user_rights (user_id, rights_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET rights_json = excluded.rights_json, updated_at = excluded.updated_at
  `).run(userId, jsonStr, now);

  return { success: true, permissions };
}

export function createUser(
  db: DatabaseSync,
  input: { username: string; full_name: string; password: string; role: UserRole; branch_id: number | null; company_code?: string }
): UserSummary {
  const now = getLocalIsoDateTime();
  const hash = hashPassword(input.password);
  const companyCode = input.company_code?.trim() || 'SEASTONE';
  try {
    const cols = db.prepare("PRAGMA table_info(users)").all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === 'company_code')) {
      db.exec("ALTER TABLE users ADD COLUMN company_code TEXT NOT NULL DEFAULT 'SEASTONE'");
    }
  } catch {}
  const res = db
    .prepare(
      `INSERT INTO users (username, full_name, password_hash, role, branch_id, company_code, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
    )
    .run(input.username.trim(), input.full_name.trim(), hash, input.role, input.branch_id, companyCode, now);
  return getUsers(db).find((u) => u.id === Number(res.lastInsertRowid))!;
}

export function updateUser(
  db: DatabaseSync,
  input: {
    id: number;
    full_name: string;
    role: UserRole;
    branch_id: number | null;
    company_code?: string;
    is_active: number;
    password?: string;
  }
): UserSummary {
  const companyCode = input.company_code?.trim() || 'SEASTONE';
  if (input.password && input.password.trim()) {
    const hash = hashPassword(input.password.trim());
    db.prepare(
      `UPDATE users SET full_name = ?, role = ?, branch_id = ?, company_code = ?, is_active = ?, password_hash = ? WHERE id = ?`
    ).run(input.full_name.trim(), input.role, input.branch_id, companyCode, input.is_active ? 1 : 0, hash, input.id);
  } else {
    db.prepare(
      `UPDATE users SET full_name = ?, role = ?, branch_id = ?, company_code = ?, is_active = ? WHERE id = ?`
    ).run(input.full_name.trim(), input.role, input.branch_id, companyCode, input.is_active ? 1 : 0, input.id);
  }
  const updated = getUsers(db).find((u) => u.id === input.id);
  if (!updated) throw new Error('User not found');
  return updated;
}

export function deleteUser(
  db: DatabaseSync,
  id: number,
  requestingRole?: string,
  requestingUser?: string,
  requestingCompany?: string
): { success: boolean; deleted_id: number; deleted_username: string } {
  if (!id || id <= 0) {
    throw new Error('Valid user ID is required.');
  }

  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as any;
  if (!target) {
    throw new Error('User not found.');
  }

  const targetUsername = String(target.username || '').toLowerCase().trim();
  const targetCompany = String(target.company_code || 'SEASTONE').trim();

  if (targetUsername === 'faisal' || target.id === 1) {
    throw new Error('Cannot delete the root platform Super Admin account.');
  }

  if (requestingUser && requestingUser.toLowerCase().trim() === targetUsername) {
    throw new Error('You cannot delete your own active session account.');
  }

  const isReqSuperAdmin =
    (requestingRole || '').toUpperCase() === 'SUPER_ADMIN' ||
    (requestingUser || '').toLowerCase() === 'faisal';

  if (!isReqSuperAdmin) {
    const reqCompany = (requestingCompany || 'SEASTONE').trim();
    if (targetCompany.toLowerCase() !== reqCompany.toLowerCase()) {
      throw new Error('Unauthorized: You can only delete staff members belonging to your own company entity.');
    }
  }

  try {
    const saleCount = (db.prepare('SELECT COUNT(*) as c FROM invoices WHERE user_id = ?').get(id) as any)?.c || 0;
    if (saleCount > 0) {
      throw new Error(`Cannot permanently delete this cashier because they have ${saleCount} recorded sales invoices in the ledger. Please disable the account instead to preserve financial audit history.`);
    }
  } catch (err: any) {
    if (err?.message?.includes('Cannot permanently delete this cashier')) {
      throw err;
    }
  }

  try {
    db.prepare('DELETE FROM user_rights WHERE user_id = ?').run(id);
  } catch {}

  db.prepare('DELETE FROM users WHERE id = ?').run(id);

  return {
    success: true,
    deleted_id: id,
    deleted_username: target.username,
  };
}

export function exportSystemBackup(db: DatabaseSync) {
  return {
    exported_at: getLocalIsoDateTime(),
    settings: getBusinessSettings(db),
    ...getBranchesWithTerminals(db),
    users: getUsers(db),
    products: getProducts(db, { includeInactive: true }),
    customers: getCustomers(db),
    invoices: getSalesRegister(db, { limit: 1000 }).invoices,
    day_closings: listDayClosings(db),
  };
}

export function clearAllTransactions(db: DatabaseSync): { cleared: true } {
  return withTransaction(db, () => {
    db.prepare('DELETE FROM fbr_sync_logs').run();
    db.prepare('DELETE FROM invoice_items').run();
    db.prepare('DELETE FROM invoices WHERE original_invoice_id IS NOT NULL').run();
    db.prepare('DELETE FROM invoices').run();
    db.prepare('DELETE FROM held_carts').run();
    db.prepare('DELETE FROM day_closings').run();
    db.prepare('UPDATE pos_terminals SET next_sequence = 1').run();
    return { cleared: true };
  });
}

export function systemFactoryReset(db: DatabaseSync): {
  success: boolean;
  message: string;
  product_count: number;
  user_count: number;
  branch_count: number;
  company_count: number;
} {
  return withTransaction(db, () => {
    // 1. Clear all transactions, invoices, items, logs, held carts, closings
    db.prepare('DELETE FROM fbr_sync_logs').run();
    db.prepare('DELETE FROM invoice_items').run();
    db.prepare('DELETE FROM invoices WHERE original_invoice_id IS NOT NULL').run();
    db.prepare('DELETE FROM invoices').run();
    db.prepare('DELETE FROM held_carts').run();
    db.prepare('DELETE FROM day_closings').run();

    // 2. Clear all inventory catalog (0 items)
    db.prepare('DELETE FROM branch_inventory').run();
    db.prepare('DELETE FROM products').run();
    try {
      db.prepare('DELETE FROM inventory_categories').run();
    } catch {}

    // 3. Keep 1 primary company for Faisal, clean extra companies
    try {
      db.prepare('DELETE FROM companies WHERE id > 1').run();
      db.prepare(
        "UPDATE companies SET company_code = 'SEASTONE', business_name = 'M/S SEASTONE PVC PIPE INDUSTRY', owner_name = 'Faisal (Owner)' WHERE id = 1"
      ).run();
    } catch {}

    // 4. Delete other users (keep only Super Admin Faisal active)
    try {
      db.prepare('DELETE FROM user_rights WHERE user_id != 1').run();
    } catch {}
    db.prepare("DELETE FROM users WHERE username != 'faisal' AND id != 1").run();
    db.prepare(
      "UPDATE users SET username = 'faisal', full_name = 'Faisal (Super Admin)', role = 'SUPER_ADMIN', branch_id = 1, is_active = 1 WHERE id = 1"
    ).run();

    // 5. Keep 1 default walk-in customer on branch 1
    try {
      db.prepare('DELETE FROM customers WHERE id > 1').run();
      db.prepare(
        "UPDATE customers SET branch_id = 1, name = 'Walk-in (Cash) Customer', phone = '', is_walk_in = 1 WHERE id = 1"
      ).run();
    } catch {}

    // 6. Reset to 1 primary branch (MAIN) & 1 primary terminal (POS-01) with fresh sequence 1
    try {
      db.prepare('DELETE FROM pos_terminals WHERE id > 1').run();
      db.prepare(
        "UPDATE pos_terminals SET branch_id = 1, terminal_code = 'POS-01', invoice_prefix = 'POS-01', next_sequence = 1 WHERE id = 1"
      ).run();
      db.prepare('DELETE FROM branches WHERE id > 1').run();
      db.prepare(
        "UPDATE branches SET code = 'MAIN', name = 'Main Branch', display_name = 'SEASTONE MAIN OUTLET' WHERE id = 1"
      ).run();
    } catch {}

    return {
      success: true,
      message:
        'System successfully reset to clean slate. 0 inventory items, single clean company & counter, Super Admin Faisal active.',
      product_count: 0,
      user_count: 1,
      branch_count: 1,
      company_count: 1,
    };
  });
}

export function authenticateUser(
  db: DatabaseSync,
  username: string,
  password: string
): UserSummary | null {
  const row = db
    .prepare(
      `SELECT u.*, b.display_name AS branch_name
       FROM users u
       LEFT JOIN branches b ON b.id = u.branch_id
       WHERE u.username = ? AND u.is_active = 1`
    )
    .get(username.trim()) as
    | (UserSummary & { password_hash: string })
    | undefined;
  if (!row) return null;
  if (!verifyPassword(password, row.password_hash)) return null;
  return {
    id: row.id,
    username: row.username,
    full_name: row.full_name,
    role: row.role,
    branch_id: row.branch_id,
    branch_name: row.branch_name ?? null,
    is_active: row.is_active,
  };
}

export function getDashboardSummary(
  db: DatabaseSync,
  filters: { branchId?: number | null; companyCode?: string; fromDate: string; toDate: string; limit?: number }
): DashboardSummary {
  const { branchId = null, companyCode, fromDate, toDate, limit = 15 } = filters;
  const cleanCompany = companyCode ? companyCode.trim().toUpperCase() : '';

  const whereParts = ['i.invoice_date >= ?', 'i.invoice_date <= ?'];
  const params: Array<string | number> = [fromDate, toDate];
  if (branchId) {
    whereParts.push('i.branch_id = ?');
    params.push(branchId);
  } else if (cleanCompany) {
    whereParts.push('i.branch_id IN (SELECT id FROM branches WHERE UPPER(company_code) = ?)');
    params.push(cleanCompany);
  }
  const whereClause = whereParts.join(' AND ');

  const agg = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.total_amount ELSE -i.total_amount END), 0) AS total_sale,
         COUNT(CASE WHEN i.invoice_type = 'SALE' THEN 1 END) AS total_invoices,
         COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.cash_amount ELSE -i.cash_amount END), 0) AS cash_received,
         COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.card_amount ELSE -i.card_amount END), 0) AS card_received,
         COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.bank_amount ELSE -i.bank_amount END), 0) AS bank_received,
         COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.tax_total ELSE -i.tax_total END), 0) AS tax_collected,
         COUNT(CASE WHEN i.fbr_status = 'SUBMITTED' THEN 1 END) AS fbr_submitted,
         COALESCE(SUM(CASE WHEN i.invoice_type = 'RETURN' THEN i.total_amount ELSE 0 END), 0) AS total_returns
       FROM invoices i
       WHERE ${whereClause}`
    )
    .get(...params) as {
      total_sale: number;
      total_invoices: number;
      cash_received: number;
      card_received: number;
      bank_received: number;
      tax_collected: number;
      fbr_submitted: number;
      total_returns: number;
    };

  const pendingSql = branchId
    ? `SELECT COUNT(*) AS cnt FROM invoices WHERE branch_id = ? AND fbr_status IN ('PENDING', 'FAILED')`
    : cleanCompany
    ? `SELECT COUNT(*) AS cnt FROM invoices WHERE branch_id IN (SELECT id FROM branches WHERE UPPER(company_code) = ?) AND fbr_status IN ('PENDING', 'FAILED')`
    : `SELECT COUNT(*) AS cnt FROM invoices WHERE fbr_status IN ('PENDING', 'FAILED')`;
  const pendingRow = (
    branchId
      ? db.prepare(pendingSql).get(branchId)
      : cleanCompany
      ? db.prepare(pendingSql).get(cleanCompany)
      : db.prepare(pendingSql).get()
  ) as { cnt: number };

  const branchCond = branchId
    ? 'AND b.id = ?'
    : cleanCompany
    ? 'AND UPPER(b.company_code) = ?'
    : '';
  const branchParams: Array<string | number> = [fromDate, toDate, fromDate, toDate];
  if (branchId) {
    branchParams.push(branchId);
  } else if (cleanCompany) {
    branchParams.push(cleanCompany);
  }

  const branchBreakdown = db
    .prepare(
      `SELECT
         b.id AS branch_id,
         b.name AS branch_name,
         b.display_name,
         COALESCE(SUM(CASE WHEN i.invoice_date >= ? AND i.invoice_date <= ?
           THEN (CASE WHEN i.invoice_type = 'SALE' THEN i.total_amount ELSE -i.total_amount END)
           ELSE 0 END), 0) AS total_sale,
         COUNT(CASE WHEN i.invoice_date >= ? AND i.invoice_date <= ? AND i.invoice_type = 'SALE' THEN 1 END) AS invoice_count,
         COUNT(CASE WHEN i.fbr_status IN ('PENDING', 'FAILED') THEN 1 END) AS fbr_pending
       FROM branches b
       LEFT JOIN invoices i ON i.branch_id = b.id
       WHERE b.is_active = 1 ${branchCond}
       GROUP BY b.id, b.name, b.display_name
       ORDER BY total_sale DESC, b.id ASC`
    )
    .all(...branchParams) as Array<{
      branch_id: number;
      branch_name: string;
      display_name: string;
      total_sale: number;
      invoice_count: number;
      fbr_pending: number;
    }>;

  const trendRows = db
    .prepare(
      `SELECT i.invoice_date, i.created_at, i.invoice_type, i.total_amount
       FROM invoices i
       WHERE ${whereClause}
       ORDER BY i.created_at ASC`
    )
    .all(...params) as Array<{
      invoice_date: string;
      created_at: string;
      invoice_type: string;
      total_amount: number;
    }>;

  const singleDay = fromDate === toDate;
  const trendMap = new Map<string, { sale_amount: number; invoice_count: number }>();
  for (const row of trendRows) {
    const label = singleDay
      ? `${row.created_at.slice(11, 13) || '00'}:00`
      : row.invoice_date;
    const prev = trendMap.get(label) ?? { sale_amount: 0, invoice_count: 0 };
    const delta = row.invoice_type === 'SALE' ? row.total_amount : -row.total_amount;
    trendMap.set(label, {
      sale_amount: roundMoney(prev.sale_amount + delta),
      invoice_count: prev.invoice_count + (row.invoice_type === 'SALE' ? 1 : 0),
    });
  }
  const salesTrend = Array.from(trendMap.entries()).map(([label, v]) => ({
    label,
    sale_amount: v.sale_amount,
    invoice_count: v.invoice_count,
  }));

  const lowStockItems = (
    branchId
      ? db
          .prepare(
            `SELECT p.id AS product_id, p.sku, p.name, p.unit, COALESCE(bi.stock_qty, 0) AS stock_qty
             FROM products p
             LEFT JOIN branch_inventory bi ON bi.product_id = p.id AND bi.branch_id = ?
             WHERE p.is_active = 1
             ORDER BY stock_qty ASC, p.name ASC
             LIMIT 5`
          )
          .all(branchId)
      : db
          .prepare(
            `SELECT p.id AS product_id, p.sku, p.name, p.unit, COALESCE(SUM(bi.stock_qty), 0) AS stock_qty
             FROM products p
             LEFT JOIN branch_inventory bi ON bi.product_id = p.id
             WHERE p.is_active = 1
             GROUP BY p.id, p.sku, p.name, p.unit
             ORDER BY stock_qty ASC, p.name ASC
             LIMIT 5`
          )
          .all()
  ) as Array<{
    product_id: number;
    sku: string;
    name: string;
    unit: string;
    stock_qty: number;
  }>;

  const recentInvoices = db
    .prepare(
      `SELECT i.*, b.name AS branch_name, b.display_name AS branch_display_name,
              orig.invoice_no AS original_invoice_no
       FROM invoices i
       JOIN branches b ON b.id = i.branch_id
       LEFT JOIN invoices orig ON orig.id = i.original_invoice_id
       WHERE ${whereClause}
       ORDER BY i.created_at DESC, i.id DESC
       LIMIT ?`
    )
    .all(...params, limit) as unknown as InvoiceRecord[];

  const totalSale = roundMoney(agg.total_sale);
  const avgTicket = agg.total_invoices > 0 ? roundMoney(totalSale / agg.total_invoices) : 0;

  const settings = getBusinessSettings(db);
  let openingCash = 0;
  if (branchId) {
    const prevClose = db
      .prepare(
        `SELECT counted_cash FROM day_closings
         WHERE branch_id = ? AND closing_date < ?
         ORDER BY closing_date DESC LIMIT 1`
      )
      .get(branchId, fromDate) as { counted_cash: number } | undefined;
    openingCash = prevClose ? roundMoney(prevClose.counted_cash) : roundMoney(settings.default_opening_cash);
  } else {
    for (const br of branchBreakdown) {
      const prevClose = db
        .prepare(
          `SELECT counted_cash FROM day_closings
           WHERE branch_id = ? AND closing_date < ?
           ORDER BY closing_date DESC LIMIT 1`
        )
        .get(br.branch_id, fromDate) as { counted_cash: number } | undefined;
      openingCash = roundMoney(
        openingCash + (prevClose ? prevClose.counted_cash : settings.default_opening_cash)
      );
    }
  }

  const heldRow = (
    branchId
      ? db.prepare('SELECT COUNT(*) AS cnt FROM held_carts WHERE branch_id = ?').get(branchId)
      : cleanCompany
      ? db
          .prepare('SELECT COUNT(*) AS cnt FROM held_carts WHERE branch_id IN (SELECT id FROM branches WHERE UPPER(company_code) = ?)')
          .get(cleanCompany)
      : db.prepare('SELECT COUNT(*) AS cnt FROM held_carts').get()
  ) as { cnt: number };

  return {
    total_sale: totalSale,
    total_invoices: agg.total_invoices,
    cash_received: roundMoney(agg.cash_received),
    card_received: roundMoney(agg.card_received),
    bank_received: roundMoney(agg.bank_received),
    tax_collected: roundMoney(agg.tax_collected),
    avg_ticket: avgTicket,
    fbr_pending: pendingRow.cnt,
    fbr_submitted: agg.fbr_submitted,
    total_returns: roundMoney(agg.total_returns),
    opening_cash: openingCash,
    held_carts_count: heldRow.cnt,
    branch_breakdown: branchBreakdown.map((b) => ({
      ...b,
      total_sale: roundMoney(b.total_sale),
    })),
    sales_trend: salesTrend,
    low_stock_items: lowStockItems,
    recent_invoices: recentInvoices,
  };
}

export function getSalesRegister(
  db: DatabaseSync,
  filters: {
    branchId?: number | null;
    companyCode?: string;
    fromDate?: string;
    toDate?: string;
    fbrStatus?: FbrStatus | 'ALL';
    paymentMode?: PaymentMode | 'ALL';
    invoiceType?: 'SALE' | 'RETURN' | 'ALL';
    search?: string;
    limit?: number;
    offset?: number;
  }
): {
  invoices: InvoiceRecord[];
  totalCount: number;
  totals: {
    netSale: number;
    cashReceived: number;
    cardReceived: number;
    bankReceived: number;
    pendingCount: number;
  };
} {
  const where: string[] = ['1=1'];
  const params: Array<string | number> = [];

  if (filters.branchId) {
    where.push('i.branch_id = ?');
    params.push(filters.branchId);
  } else if (filters.companyCode) {
    where.push('i.branch_id IN (SELECT id FROM branches WHERE company_code = ?)');
    params.push(filters.companyCode.trim().toUpperCase());
  }
  if (filters.fromDate) {
    where.push('i.invoice_date >= ?');
    params.push(filters.fromDate);
  }
  if (filters.toDate) {
    where.push('i.invoice_date <= ?');
    params.push(filters.toDate);
  }
  if (filters.fbrStatus && filters.fbrStatus !== 'ALL') {
    where.push('i.fbr_status = ?');
    params.push(filters.fbrStatus);
  }
  if (filters.paymentMode && filters.paymentMode !== 'ALL') {
    where.push('i.payment_mode = ?');
    params.push(filters.paymentMode);
  }
  if (filters.invoiceType && filters.invoiceType !== 'ALL') {
    where.push('i.invoice_type = ?');
    params.push(filters.invoiceType);
  }
  if (filters.search?.trim()) {
    const q = `%${filters.search.trim()}%`;
    where.push('(i.invoice_no LIKE ? OR i.fbr_invoice_no LIKE ? OR i.customer_name LIKE ? OR i.usin LIKE ?)');
    params.push(q, q, q, q);
  }

  const whereSql = where.join(' AND ');
  const summaryRow = db
    .prepare(
      `SELECT
         COUNT(*) AS total_count,
         COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.total_amount ELSE -i.total_amount END), 0) AS net_sale,
         COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.cash_amount ELSE -i.cash_amount END), 0) AS cash_received,
         COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.card_amount ELSE -i.card_amount END), 0) AS card_received,
         COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.bank_amount ELSE -i.bank_amount END), 0) AS bank_received,
         SUM(CASE WHEN i.fbr_status IN ('PENDING', 'FAILED') THEN 1 ELSE 0 END) AS pending_count
       FROM invoices i
       WHERE ${whereSql}`
    )
    .get(...params) as {
      total_count: number;
      net_sale: number;
      cash_received: number;
      card_received: number;
      bank_received: number;
      pending_count: number;
    };

  const limit = filters.limit ?? 100;
  const offset = filters.offset ?? 0;

  const invoices = db
    .prepare(
      `SELECT i.*, b.name AS branch_name, b.display_name AS branch_display_name,
              orig.invoice_no AS original_invoice_no
       FROM invoices i
       JOIN branches b ON b.id = i.branch_id
       LEFT JOIN invoices orig ON orig.id = i.original_invoice_id
       WHERE ${whereSql}
       ORDER BY i.created_at DESC, i.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset) as unknown as InvoiceRecord[];

  return {
    invoices,
    totalCount: summaryRow.total_count,
    totals: {
      netSale: roundMoney(summaryRow.net_sale),
      cashReceived: roundMoney(summaryRow.cash_received),
      cardReceived: roundMoney(summaryRow.card_received),
      bankReceived: roundMoney(summaryRow.bank_received),
      pendingCount: summaryRow.pending_count ?? 0,
    },
  };
}

export function getInvoiceDetail(
  db: DatabaseSync,
  identifier: number | string
): InvoiceDetail | null {
  const byId = typeof identifier === 'number' || /^\d+$/.test(String(identifier));
  const row = db
    .prepare(
      `SELECT i.*, b.name AS branch_name, b.display_name AS branch_display_name,
              orig.invoice_no AS original_invoice_no
       FROM invoices i
       JOIN branches b ON b.id = i.branch_id
       LEFT JOIN invoices orig ON orig.id = i.original_invoice_id
       WHERE ${byId ? 'i.id = ?' : 'i.invoice_no = ?'}`
    )
    .get(byId ? Number(identifier) : String(identifier).trim()) as
    | InvoiceRecord
    | undefined;

  if (!row) return null;

  const items = db
    .prepare('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id ASC')
    .all(row.id) as unknown as InvoiceItemRecord[];

  const returnedRows = db
    .prepare(
      `SELECT ii.product_id, SUM(ii.quantity) AS returned_qty
       FROM invoice_items ii
       JOIN invoices ret ON ret.id = ii.invoice_id
       WHERE ret.original_invoice_id = ? AND ret.invoice_type = 'RETURN'
       GROUP BY ii.product_id`
    )
    .all(row.id) as Array<{ product_id: number; returned_qty: number }>;

  const returned_quantities: Record<number, number> = {};
  for (const r of returnedRows) {
    returned_quantities[r.product_id] = r.returned_qty;
  }

  return {
    ...row,
    items,
    returned_quantities,
    fbr_qr_payload: buildFbrQrPayload({
      fbrInvoiceNo: row.fbr_invoice_no,
      posId: row.fbr_pos_id,
      usin: row.usin,
      invoiceNo: row.invoice_no,
      totalAmount: row.total_amount,
      dateTime: row.created_at,
    }),
  };
}

export async function submitInvoiceToFbr(
  db: DatabaseSync,
  invoiceId: number,
  options?: { simulateOffline?: boolean }
): Promise<InvoiceDetail> {
  const detail = getInvoiceDetail(db, invoiceId);
  if (!detail) {
    throw new Error(`Invoice ${invoiceId} not found`);
  }

  const terminal = db
    .prepare('SELECT * FROM pos_terminals WHERE id = ?')
    .get(detail.terminal_id) as unknown as PosTerminal | undefined;
  if (!terminal) {
    throw new Error('POS Terminal not found');
  }

  const customer = detail.customer_id
    ? (db.prepare('SELECT * FROM customers WHERE id = ?').get(detail.customer_id) as unknown as Customer | undefined)
    : undefined;

  let refUsin: string | null = null;
  if (detail.original_invoice_id) {
    const orig = db
      .prepare('SELECT usin FROM invoices WHERE id = ?')
      .get(detail.original_invoice_id) as { usin: string } | undefined;
    refUsin = orig?.usin ?? null;
  }

  const pctCodesByProductId: Record<number, string> = {};
  try {
    const productIds = Array.from(new Set(detail.items.map((i) => i.product_id).filter(Boolean)));
    if (productIds.length > 0) {
      const placeholders = productIds.map(() => '?').join(',');
      const prodRows = db
        .prepare(`SELECT id, hs_code FROM products WHERE id IN (${placeholders})`)
        .all(...productIds) as Array<{ id: number; hs_code?: string }>;
      for (const p of prodRows) {
        if (p.hs_code) pctCodesByProductId[p.id] = p.hs_code;
      }
    }
  } catch {
    // fallback to default PCT code if column missing
  }

  const payload = buildFbrInvoicePayload({
    invoice: detail,
    items: detail.items,
    posId: terminal.fbr_pos_id,
    buyerPhone: customer?.phone ?? '',
    buyerCnic: customer?.cnic ?? '',
    buyerNtn: customer?.ntn ?? '',
    refUsin,
    pctCodesByProductId,
  });

  const result = await dispatchToFbr({
    mode: terminal.fbr_mode,
    token: terminal.fbr_token,
    payload,
    simulateOffline: options?.simulateOffline,
  });

  const now = getLocalIsoDateTime();
  withTransaction(db, () => {
    db.prepare(
      `INSERT INTO fbr_sync_logs (
         invoice_id, invoice_no, usin, fbr_pos_id, mode, http_status, success,
         fbr_invoice_no, error_message, request_payload, response_payload, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      detail.id,
      detail.invoice_no,
      detail.usin,
      terminal.fbr_pos_id,
      terminal.fbr_mode,
      result.httpStatus,
      result.success ? 1 : 0,
      result.fbrInvoiceNo,
      result.errorMessage,
      JSON.stringify(result.requestPayload),
      result.responsePayload,
      now
    );

    if (result.success) {
      db.prepare(
        `UPDATE invoices
         SET fbr_status = 'SUBMITTED', fbr_invoice_no = ?, fbr_pos_id = ?, fbr_error = NULL, fbr_submitted_at = ?
         WHERE id = ?`
      ).run(result.fbrInvoiceNo, terminal.fbr_pos_id, now, detail.id);
    } else {
      const nextStatus: FbrStatus =
        result.httpStatus === null || result.httpStatus >= 500 ? 'PENDING' : 'FAILED';
      db.prepare(
        `UPDATE invoices
         SET fbr_status = ?, fbr_pos_id = ?, fbr_error = ?
         WHERE id = ?`
      ).run(nextStatus, terminal.fbr_pos_id, result.errorMessage, detail.id);
    }
  });

  return getInvoiceDetail(db, invoiceId)!;
}

export async function syncPendingFbrInvoices(
  db: DatabaseSync,
  branchId?: number | null
): Promise<{ attempted: number; succeeded: number; failed: number }> {
  const rows = (
    branchId
      ? db
          .prepare(
            `SELECT id FROM invoices WHERE branch_id = ? AND fbr_status IN ('PENDING', 'FAILED') ORDER BY id ASC`
          )
          .all(branchId)
      : db
          .prepare(`SELECT id FROM invoices WHERE fbr_status IN ('PENDING', 'FAILED') ORDER BY id ASC`)
          .all()
  ) as Array<{ id: number }>;

  let succeeded = 0;
  let failed = 0;
  for (const row of rows) {
    const updated = await submitInvoiceToFbr(db, row.id, { simulateOffline: false });
    if (updated.fbr_status === 'SUBMITTED') {
      succeeded += 1;
    } else {
      failed += 1;
    }
  }
  return { attempted: rows.length, succeeded, failed };
}

export interface CreateSaleInput {
  branchId: number;
  terminalId?: number;
  customerId?: number | null;
  customerName?: string;
  userId?: number | null;
  cashierName?: string;
  paymentMode: PaymentMode;
  cashAmount?: number;
  cardAmount?: number;
  bankAmount?: number;
  splitCash?: number;
  splitCard?: number;
  splitBank?: number;
  tenderedAmount?: number;
  invoiceDiscount?: number;
  discountTotal?: number;
  notes?: string;
  heldCartId?: number | null;
  simulateFbrOffline?: boolean;
  items: Array<{
    productId: number;
    quantity: number;
    unitPrice?: number;
    taxRate?: number;
    discountAmount?: number;
  }>;
}

export async function createSale(db: DatabaseSync, input: CreateSaleInput): Promise<InvoiceDetail> {
  if (!input.items || input.items.length === 0) {
    throw new Error('At least one item is required to create a sale');
  }

  const nowDate = new Date();
  const invoiceDate = getLocalIsoDate(nowDate);
  const createdAt = getLocalIsoDateTime(nowDate);

  const invoiceId = withTransaction(db, () => {
    const terminal = input.terminalId
      ? (db
          .prepare('SELECT * FROM pos_terminals WHERE id = ? AND branch_id = ? AND is_active = 1')
          .get(input.terminalId, input.branchId) as unknown as PosTerminal | undefined)
      : (db
          .prepare('SELECT * FROM pos_terminals WHERE branch_id = ? AND is_active = 1 ORDER BY id ASC LIMIT 1')
          .get(input.branchId) as unknown as PosTerminal | undefined);

    if (!terminal) {
      throw new Error('Active POS terminal not found for selected branch');
    }

    const branch = db
      .prepare('SELECT * FROM branches WHERE id = ? AND is_active = 1')
      .get(input.branchId) as unknown as Branch | undefined;
    if (!branch) {
      throw new Error('Selected branch not found');
    }

    let customerId = input.customerId ?? null;
    let customerName = input.customerName?.trim() ?? '';
    if (customerId) {
      const cust = db
        .prepare('SELECT id, name FROM customers WHERE id = ?')
        .get(customerId) as { id: number; name: string } | undefined;
      if (cust) {
        customerName = cust.name;
      }
    } else {
      const walkIn = db
        .prepare('SELECT id, name FROM customers WHERE branch_id = ? AND is_walk_in = 1 LIMIT 1')
        .get(input.branchId) as { id: number; name: string } | undefined;
      if (walkIn) {
        customerId = walkIn.id;
        if (!customerName) customerName = walkIn.name;
      }
    }
    if (!customerName) {
      customerName = `Walk-in (Cash) Customer ( ${branch.name} )`;
    }

    const seq = terminal.next_sequence;
    db.prepare('UPDATE pos_terminals SET next_sequence = next_sequence + 1 WHERE id = ?').run(terminal.id);

    const invoiceNo = `${terminal.invoice_prefix}-${seq}`;
    const usin = `${terminal.invoice_prefix}-${invoiceDate.replace(/-/g, '')}-${String(seq).padStart(4, '0')}`;

    const prodStmt = db.prepare('SELECT * FROM products WHERE id = ? AND is_active = 1');
    const computedItems: Array<{
      productId: number;
      sku: string;
      name: string;
      quantity: number;
      unitPrice: number;
      discountAmount: number;
      taxRate: number;
      taxCharged: number;
      lineTotal: number;
      lineNetSubtotal: number;
    }> = [];

    let subtotal = 0;
    let itemDiscountSum = 0;
    let taxTotal = 0;

    for (const reqItem of input.items) {
      if (!Number.isFinite(reqItem.quantity) || reqItem.quantity <= 0) {
        throw new Error('Item quantity must be greater than zero');
      }
      const product = prodStmt.get(reqItem.productId) as
        | {
            id: number;
            sku: string;
            name: string;
            sale_price: number;
            tax_rate: number;
          }
        | undefined;
      if (!product) {
        throw new Error(`Product ${reqItem.productId} not found`);
      }

      const unitPrice = roundMoney(reqItem.unitPrice ?? product.sale_price);
      const gross = roundMoney(unitPrice * reqItem.quantity);
      const discountAmt = roundMoney(Math.max(0, Math.min(gross, reqItem.discountAmount ?? 0)));
      const netSale = roundMoney(gross - discountAmt);
      const effectiveTaxRate = reqItem.taxRate !== undefined ? Number(reqItem.taxRate) : product.tax_rate;
      const taxCharged = roundMoney((netSale * effectiveTaxRate) / 100);
      const lineTotal = roundMoney(netSale + taxCharged);

      subtotal = roundMoney(subtotal + gross);
      itemDiscountSum = roundMoney(itemDiscountSum + discountAmt);
      taxTotal = roundMoney(taxTotal + taxCharged);

      computedItems.push({
        productId: product.id,
        sku: product.sku,
        name: product.name,
        quantity: reqItem.quantity,
        unitPrice,
        discountAmount: discountAmt,
        taxRate: effectiveTaxRate,
        taxCharged,
        lineTotal,
        lineNetSubtotal: netSale,
      });
    }

    const extraDiscount = roundMoney(Math.max(0, input.invoiceDiscount ?? input.discountTotal ?? 0));
    const discountTotal = roundMoney(itemDiscountSum + extraDiscount);
    const totalAmount = roundMoney(Math.max(0, subtotal - discountTotal + taxTotal));

    let cashAmount = 0;
    let cardAmount = 0;
    let bankAmount = 0;
    let tenderedAmount = roundMoney(input.tenderedAmount ?? totalAmount);
    let changeAmount = 0;

    if (input.paymentMode === 'CASH') {
      cashAmount = totalAmount;
      if (tenderedAmount < totalAmount) tenderedAmount = totalAmount;
      changeAmount = roundMoney(Math.max(0, tenderedAmount - totalAmount));
    } else if (input.paymentMode === 'CARD') {
      cardAmount = totalAmount;
      tenderedAmount = totalAmount;
    } else if (input.paymentMode === 'BANK') {
      bankAmount = totalAmount;
      tenderedAmount = totalAmount;
    } else {
      cashAmount = roundMoney(Math.max(0, input.cashAmount ?? input.splitCash ?? 0));
      cardAmount = roundMoney(Math.max(0, input.cardAmount ?? input.splitCard ?? 0));
      bankAmount = roundMoney(Math.max(0, input.bankAmount ?? input.splitBank ?? 0));
      const paid = roundMoney(cashAmount + cardAmount + bankAmount);
      if (paid < totalAmount) {
        cashAmount = roundMoney(cashAmount + (totalAmount - paid));
      }
      tenderedAmount = roundMoney(cashAmount + cardAmount + bankAmount);
    }

    const invRes = db
      .prepare(
        `INSERT INTO invoices (
           invoice_no, usin, invoice_type, original_invoice_id, branch_id, terminal_id,
           customer_id, customer_name, user_id, cashier_name, invoice_date, created_at,
           subtotal, discount_total, tax_total, total_amount, payment_mode,
           cash_amount, card_amount, bank_amount, tendered_amount, change_amount,
           fbr_status, fbr_invoice_no, fbr_pos_id, fbr_error, fbr_submitted_at, notes
         ) VALUES (?, ?, 'SALE', NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', NULL, ?, NULL, NULL, ?)`
      )
      .run(
        invoiceNo,
        usin,
        input.branchId,
        terminal.id,
        customerId,
        customerName,
        input.userId ?? null,
        input.cashierName?.trim() || 'POS Cashier',
        invoiceDate,
        createdAt,
        subtotal,
        discountTotal,
        taxTotal,
        totalAmount,
        input.paymentMode,
        cashAmount,
        cardAmount,
        bankAmount,
        tenderedAmount,
        changeAmount,
        terminal.fbr_pos_id,
        (input.notes ?? '').trim()
      );

    const newInvoiceId = Number(invRes.lastInsertRowid);

    const itemStmt = db.prepare(
      `INSERT INTO invoice_items (
         invoice_id, product_id, sku, item_name, quantity, unit_price, discount_amount,
         tax_rate, tax_charged, line_total
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const invUpdateStmt = db.prepare(
      `INSERT INTO branch_inventory (branch_id, product_id, stock_qty)
       VALUES (?, ?, ?)
       ON CONFLICT(branch_id, product_id) DO UPDATE SET stock_qty = branch_inventory.stock_qty - excluded.stock_qty`
    );

    for (const item of computedItems) {
      itemStmt.run(
        newInvoiceId,
        item.productId,
        item.sku,
        item.name,
        item.quantity,
        item.unitPrice,
        item.discountAmount,
        item.taxRate,
        item.taxCharged,
        item.lineTotal
      );
      invUpdateStmt.run(input.branchId, item.productId, item.quantity);
    }

    if (input.heldCartId) {
      db.prepare('DELETE FROM held_carts WHERE id = ?').run(input.heldCartId);
    }

    return newInvoiceId;
  });

  return submitInvoiceToFbr(db, invoiceId, {
    simulateOffline: input.simulateFbrOffline,
  });
}

export interface CreateReturnInput {
  originalInvoiceId: number;
  userId?: number | null;
  cashierName?: string;
  refundMode: PaymentMode;
  reason?: string;
  simulateFbrOffline?: boolean;
  items: Array<{
    productId: number;
    quantity: number;
  }>;
}

export async function createSalesReturn(
  db: DatabaseSync,
  input: CreateReturnInput
): Promise<InvoiceDetail> {
  if (!input.items || input.items.length === 0) {
    throw new Error('Select at least one item to return');
  }

  const orig = getInvoiceDetail(db, input.originalInvoiceId);
  if (!orig) {
    throw new Error('Original invoice not found');
  }
  if (orig.invoice_type !== 'SALE') {
    throw new Error('Returns can only be processed against a SALE invoice');
  }

  const nowDate = new Date();
  const invoiceDate = getLocalIsoDate(nowDate);
  const createdAt = getLocalIsoDateTime(nowDate);

  const returnId = withTransaction(db, () => {
    const terminal = db
      .prepare('SELECT * FROM pos_terminals WHERE id = ?')
      .get(orig.terminal_id) as unknown as PosTerminal | undefined;
    if (!terminal) {
      throw new Error('POS terminal not found');
    }

    const seq = terminal.next_sequence;
    db.prepare('UPDATE pos_terminals SET next_sequence = next_sequence + 1 WHERE id = ?').run(terminal.id);

    const invoiceNo = `${terminal.invoice_prefix}-${seq}-RET`;
    const usin = `${terminal.invoice_prefix}-${invoiceDate.replace(/-/g, '')}-${String(seq).padStart(4, '0')}-R`;

    let subtotal = 0;
    let discountTotal = 0;
    let taxTotal = 0;
    let totalAmount = 0;

    const lineRecords: Array<{
      productId: number;
      sku: string;
      itemName: string;
      quantity: number;
      unitPrice: number;
      discountAmount: number;
      taxRate: number;
      taxCharged: number;
      lineTotal: number;
    }> = [];

    for (const reqItem of input.items) {
      if (!Number.isFinite(reqItem.quantity) || reqItem.quantity <= 0) {
        throw new Error('Return quantity must be greater than zero');
      }
      const origItem = orig.items.find((i) => i.product_id === reqItem.productId);
      if (!origItem) {
        throw new Error(`Product ${reqItem.productId} is not part of original invoice`);
      }

      const alreadyReturned = orig.returned_quantities?.[reqItem.productId] ?? 0;
      const maxReturnable = roundMoney(origItem.quantity - alreadyReturned);
      if (reqItem.quantity > maxReturnable) {
        throw new Error(
          `Cannot return ${reqItem.quantity} of "${origItem.item_name}". Remaining returnable qty: ${maxReturnable}`
        );
      }

      const ratio = reqItem.quantity / origItem.quantity;
      const lineGross = roundMoney(origItem.unit_price * reqItem.quantity);
      const lineDiscount = roundMoney(origItem.discount_amount * ratio);
      const lineTax = roundMoney(origItem.tax_charged * ratio);
      const lineTotal = roundMoney(lineGross - lineDiscount + lineTax);

      subtotal = roundMoney(subtotal + lineGross);
      discountTotal = roundMoney(discountTotal + lineDiscount);
      taxTotal = roundMoney(taxTotal + lineTax);
      totalAmount = roundMoney(totalAmount + lineTotal);

      lineRecords.push({
        productId: origItem.product_id,
        sku: origItem.sku,
        itemName: origItem.item_name,
        quantity: reqItem.quantity,
        unitPrice: origItem.unit_price,
        discountAmount: lineDiscount,
        taxRate: origItem.tax_rate,
        taxCharged: lineTax,
        lineTotal,
      });
    }

    const cashAmount = input.refundMode === 'CASH' ? totalAmount : 0;
    const cardAmount = input.refundMode === 'CARD' ? totalAmount : 0;
    const bankAmount = input.refundMode === 'BANK' ? totalAmount : 0;

    const invRes = db
      .prepare(
        `INSERT INTO invoices (
           invoice_no, usin, invoice_type, original_invoice_id, branch_id, terminal_id,
           customer_id, customer_name, user_id, cashier_name, invoice_date, created_at,
           subtotal, discount_total, tax_total, total_amount, payment_mode,
           cash_amount, card_amount, bank_amount, tendered_amount, change_amount,
           fbr_status, fbr_invoice_no, fbr_pos_id, fbr_error, fbr_submitted_at, notes
         ) VALUES (?, ?, 'RETURN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'PENDING', NULL, ?, NULL, NULL, ?)`
      )
      .run(
        invoiceNo,
        usin,
        orig.id,
        orig.branch_id,
        terminal.id,
        orig.customer_id,
        orig.customer_name,
        input.userId ?? null,
        input.cashierName?.trim() || 'POS Cashier',
        invoiceDate,
        createdAt,
        subtotal,
        discountTotal,
        taxTotal,
        totalAmount,
        input.refundMode,
        cashAmount,
        cardAmount,
        bankAmount,
        totalAmount,
        terminal.fbr_pos_id,
        (input.reason ?? 'Customer Return').trim()
      );

    const newReturnId = Number(invRes.lastInsertRowid);

    const itemStmt = db.prepare(
      `INSERT INTO invoice_items (
         invoice_id, product_id, sku, item_name, quantity, unit_price, discount_amount,
         tax_rate, tax_charged, line_total
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const invRestoreStmt = db.prepare(
      `INSERT INTO branch_inventory (branch_id, product_id, stock_qty)
       VALUES (?, ?, ?)
       ON CONFLICT(branch_id, product_id) DO UPDATE SET stock_qty = branch_inventory.stock_qty + excluded.stock_qty`
    );

    for (const line of lineRecords) {
      itemStmt.run(
        newReturnId,
        line.productId,
        line.sku,
        line.itemName,
        line.quantity,
        line.unitPrice,
        line.discountAmount,
        line.taxRate,
        line.taxCharged,
        line.lineTotal
      );
      invRestoreStmt.run(orig.branch_id, line.productId, line.quantity);
    }

    return newReturnId;
  });

  return submitInvoiceToFbr(db, returnId, {
    simulateOffline: input.simulateFbrOffline,
  });
}

export function holdCart(
  db: DatabaseSync,
  input: {
    branchId: number;
    customerId?: number | null;
    customerName: string;
    userId?: number | null;
    cashierName?: string;
    discountTotal?: number;
    notes?: string;
    items: Array<{
      productId: number;
      sku: string;
      name: string;
      unitPrice: number;
      taxRate: number;
      quantity: number;
      discountAmount: number;
    }>;
  }
): HeldCartRecord {
  if (!input.items.length) {
    throw new Error('Cannot hold an empty cart');
  }
  const now = getLocalIsoDateTime();
  const holdCode = `HOLD-${Date.now().toString().slice(-6)}`;
  const itemCount = input.items.reduce((sum, i) => sum + i.quantity, 0);
  const itemsTotal = input.items.reduce((sum, i) => {
    const net = Math.max(0, i.unitPrice * i.quantity - i.discountAmount);
    return sum + net * (1 + i.taxRate / 100);
  }, 0);
  const totalAmount = roundMoney(Math.max(0, itemsTotal - (input.discountTotal ?? 0)));

  const res = db
    .prepare(
      `INSERT INTO held_carts (
         hold_code, branch_id, customer_id, customer_name, user_id, cashier_name,
         items_json, discount_total, notes, total_amount, item_count, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      holdCode,
      input.branchId,
      input.customerId ?? null,
      input.customerName,
      input.userId ?? null,
      input.cashierName ?? 'Cashier',
      JSON.stringify(input.items),
      roundMoney(input.discountTotal ?? 0),
      (input.notes ?? '').trim(),
      totalAmount,
      itemCount,
      now
    );

  return db
    .prepare(
      `SELECT h.*, b.display_name AS branch_display_name
       FROM held_carts h
       JOIN branches b ON b.id = h.branch_id
       WHERE h.id = ?`
    )
    .get(Number(res.lastInsertRowid)) as unknown as HeldCartRecord;
}

export function listHeldCarts(
  db: DatabaseSync,
  branchId?: number | null,
  companyCode?: string
): HeldCartRecord[] {
  if (branchId) {
    return db
      .prepare(
        `SELECT h.*, b.display_name AS branch_display_name
         FROM held_carts h
         JOIN branches b ON b.id = h.branch_id
         WHERE h.branch_id = ?
         ORDER BY h.created_at DESC, h.id DESC`
      )
      .all(branchId) as unknown as HeldCartRecord[];
  }
  const cleanCompany = companyCode ? companyCode.trim().toUpperCase() : '';
  if (cleanCompany) {
    return db
      .prepare(
        `SELECT h.*, b.display_name AS branch_display_name
         FROM held_carts h
         JOIN branches b ON b.id = h.branch_id
         WHERE UPPER(b.company_code) = ?
         ORDER BY h.created_at DESC, h.id DESC`
      )
      .all(cleanCompany) as unknown as HeldCartRecord[];
  }
  return db
    .prepare(
      `SELECT h.*, b.display_name AS branch_display_name
       FROM held_carts h
       JOIN branches b ON b.id = h.branch_id
       ORDER BY h.created_at DESC, h.id DESC`
    )
    .all() as unknown as HeldCartRecord[];
}

export function deleteHeldCart(db: DatabaseSync, id: number): void {
  db.prepare('DELETE FROM held_carts WHERE id = ?').run(id);
}

export function getDayClosingPreview(
  db: DatabaseSync,
  branchId: number,
  closingDate: string,
  openingCash = 0
): DayClosingPreview {
  const branch = db
    .prepare('SELECT id, display_name FROM branches WHERE id = ?')
    .get(branchId) as { id: number; display_name: string } | undefined;
  if (!branch) {
    throw new Error('Branch not found');
  }

  const agg = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN invoice_type = 'SALE' THEN total_amount ELSE 0 END), 0) AS gross_sales,
         COUNT(CASE WHEN invoice_type = 'SALE' THEN 1 END) AS sales_count,
         COALESCE(SUM(CASE WHEN invoice_type = 'RETURN' THEN total_amount ELSE 0 END), 0) AS returns_total,
         COUNT(CASE WHEN invoice_type = 'RETURN' THEN 1 END) AS returns_count,
         COALESCE(SUM(CASE WHEN invoice_type = 'SALE' THEN cash_amount ELSE 0 END), 0) AS cash_sales,
         COALESCE(SUM(CASE WHEN invoice_type = 'RETURN' THEN cash_amount ELSE 0 END), 0) AS cash_refunds,
         COALESCE(SUM(CASE WHEN invoice_type = 'SALE' THEN card_amount ELSE -card_amount END), 0) AS card_sales,
         COALESCE(SUM(CASE WHEN invoice_type = 'SALE' THEN bank_amount ELSE -bank_amount END), 0) AS bank_sales
       FROM invoices
       WHERE branch_id = ? AND invoice_date = ?`
    )
    .get(branchId, closingDate) as {
      gross_sales: number;
      sales_count: number;
      returns_total: number;
      returns_count: number;
      cash_sales: number;
      cash_refunds: number;
      card_sales: number;
      bank_sales: number;
    };

  const existing = db
    .prepare(
      `SELECT dc.*, b.display_name AS branch_display_name
       FROM day_closings dc
       JOIN branches b ON b.id = dc.branch_id
       WHERE dc.branch_id = ? AND dc.closing_date = ?`
    )
    .get(branchId, closingDate) as unknown as DayClosingRecord | undefined;

  const netSales = roundMoney(agg.gross_sales - agg.returns_total);
  const effectiveOpening = existing ? existing.opening_cash : roundMoney(openingCash);
  const expectedCash = roundMoney(effectiveOpening + agg.cash_sales - agg.cash_refunds);

  return {
    branch_id: branch.id,
    branch_display_name: branch.display_name,
    closing_date: closingDate,
    opening_cash: effectiveOpening,
    gross_sales: roundMoney(agg.gross_sales),
    sales_count: agg.sales_count,
    returns_total: roundMoney(agg.returns_total),
    returns_count: agg.returns_count,
    net_sales: netSales,
    cash_sales: roundMoney(agg.cash_sales),
    cash_refunds: roundMoney(agg.cash_refunds),
    card_sales: roundMoney(agg.card_sales),
    bank_sales: roundMoney(agg.bank_sales),
    expected_cash: expectedCash,
    already_closed: existing ?? null,
  };
}

export function submitDayClosing(
  db: DatabaseSync,
  input: {
    branchId: number;
    closingDate: string;
    openingCash: number;
    countedCash: number;
    userId?: number | null;
    closedByName?: string;
    notes?: string;
  }
): DayClosingRecord {
  const preview = getDayClosingPreview(db, input.branchId, input.closingDate, input.openingCash);
  if (preview.already_closed) {
    throw new Error(`Day closing for ${input.closingDate} is already finalized.`);
  }

  const now = getLocalIsoDateTime();
  const netCash = roundMoney(preview.cash_sales - preview.cash_refunds);
  const counted = roundMoney(input.countedCash);
  const variance = roundMoney(counted - preview.expected_cash);

  const res = db
    .prepare(
      `INSERT INTO day_closings (
         branch_id, closing_date, user_id, closed_by_name, opening_cash,
         gross_sales, returns_total, net_sales, cash_received, card_received, bank_received,
         expected_cash, counted_cash, variance, notes, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.branchId,
      input.closingDate,
      input.userId ?? null,
      input.closedByName?.trim() || 'Manager',
      roundMoney(input.openingCash),
      preview.gross_sales,
      preview.returns_total,
      preview.net_sales,
      netCash,
      preview.card_sales,
      preview.bank_sales,
      preview.expected_cash,
      counted,
      variance,
      (input.notes ?? '').trim(),
      now
    );

  return db
    .prepare(
      `SELECT dc.*, b.display_name AS branch_display_name
       FROM day_closings dc
       JOIN branches b ON b.id = dc.branch_id
       WHERE dc.id = ?`
    )
    .get(Number(res.lastInsertRowid)) as unknown as DayClosingRecord;
}

export function listDayClosings(db: DatabaseSync, branchId?: number | null): DayClosingRecord[] {
  if (branchId) {
    return db
      .prepare(
        `SELECT dc.*, b.display_name AS branch_display_name
         FROM day_closings dc
         JOIN branches b ON b.id = dc.branch_id
         WHERE dc.branch_id = ?
         ORDER BY dc.closing_date DESC, dc.id DESC`
      )
      .all(branchId) as unknown as DayClosingRecord[];
  }
  return db
    .prepare(
      `SELECT dc.*, b.display_name AS branch_display_name
       FROM day_closings dc
       JOIN branches b ON b.id = dc.branch_id
       ORDER BY dc.closing_date DESC, dc.id DESC`
    )
    .all() as unknown as DayClosingRecord[];
}

export function getReportsData(
  db: DatabaseSync,
  filters: { branchId?: number | null; companyCode?: string; fromDate: string; toDate: string }
) {
  const { branchId = null, companyCode, fromDate, toDate } = filters;
  const branchWhere = branchId
    ? 'AND i.branch_id = ?'
    : companyCode
    ? 'AND i.branch_id IN (SELECT id FROM branches WHERE company_code = ?)'
    : '';
  const branchCompWhere = branchId
    ? 'AND b.id = ?'
    : companyCode
    ? 'AND b.company_code = ?'
    : '';
  const baseParams: Array<string | number> = branchId
    ? [fromDate, toDate, branchId]
    : companyCode
    ? [fromDate, toDate, companyCode.trim().toUpperCase()]
    : [fromDate, toDate];

  const branchComparison = db
    .prepare(
      `SELECT
         b.id AS branch_id,
         b.display_name,
         COUNT(CASE WHEN i.invoice_type = 'SALE' THEN 1 END) AS invoice_count,
         COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.total_amount ELSE 0 END), 0) AS gross_sales,
         COALESCE(SUM(CASE WHEN i.invoice_type = 'RETURN' THEN i.total_amount ELSE 0 END), 0) AS returns_total,
         COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.total_amount ELSE -i.total_amount END), 0) AS net_sales,
         COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.tax_total ELSE -i.tax_total END), 0) AS net_tax
       FROM branches b
       LEFT JOIN invoices i
         ON i.branch_id = b.id AND i.invoice_date >= ? AND i.invoice_date <= ?
       WHERE b.is_active = 1 ${branchCompWhere}
       GROUP BY b.id
       ORDER BY net_sales DESC`
    )
    .all(...(branchId ? [fromDate, toDate, branchId] : companyCode ? [fromDate, toDate, companyCode.trim().toUpperCase()] : [fromDate, toDate])) as Array<{
      branch_id: number;
      display_name: string;
      invoice_count: number;
      gross_sales: number;
      returns_total: number;
      net_sales: number;
      net_tax: number;
    }>;

  const topProducts = db
    .prepare(
      `SELECT
         ii.product_id,
         ii.sku,
         ii.item_name,
         SUM(CASE WHEN i.invoice_type = 'SALE' THEN ii.quantity ELSE -ii.quantity END) AS net_qty,
         SUM(CASE WHEN i.invoice_type = 'SALE' THEN ii.line_total ELSE -ii.line_total END) AS net_revenue,
         SUM(CASE WHEN i.invoice_type = 'SALE' THEN ii.tax_charged ELSE -ii.tax_charged END) AS net_tax
       FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id
       WHERE i.invoice_date >= ? AND i.invoice_date <= ? ${branchWhere}
       GROUP BY ii.product_id, ii.sku, ii.item_name
       ORDER BY net_revenue DESC
       LIMIT 100`
    )
    .all(...baseParams) as Array<{
      product_id: number;
      sku: string;
      item_name: string;
      net_qty: number;
      net_revenue: number;
      net_tax: number;
    }>;

  const taxSummary = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN (i.subtotal - i.discount_total) ELSE 0 END), 0) AS taxable_sales,
         COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.tax_total ELSE 0 END), 0) AS output_tax,
         COALESCE(SUM(CASE WHEN i.invoice_type = 'RETURN' THEN (i.subtotal - i.discount_total) ELSE 0 END), 0) AS return_taxable,
         COALESCE(SUM(CASE WHEN i.invoice_type = 'RETURN' THEN i.tax_total ELSE 0 END), 0) AS return_tax
       FROM invoices i
       WHERE i.invoice_date >= ? AND i.invoice_date <= ? ${branchWhere}`
    )
    .get(...baseParams) as {
      taxable_sales: number;
      output_tax: number;
      return_taxable: number;
      return_tax: number;
    };

  const fbrWhere = branchId
    ? 'AND i.branch_id = ?'
    : companyCode
    ? 'AND i.branch_id IN (SELECT id FROM branches WHERE company_code = ?)'
    : '';
  const fbrParams = branchId
    ? [branchId]
    : companyCode
    ? [companyCode.trim().toUpperCase()]
    : [];

  const fbrLogs = db
    .prepare(
      `SELECT l.*
       FROM fbr_sync_logs l
       JOIN invoices i ON i.id = l.invoice_id
       WHERE 1=1 ${fbrWhere}
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT 50`
    )
    .all(...fbrParams) as unknown as FbrSyncLogRecord[];

  return {
    branchComparison,
    topProducts,
    taxSummary: {
      taxable_sales: roundMoney(taxSummary.taxable_sales),
      output_tax: roundMoney(taxSummary.output_tax),
      return_taxable: roundMoney(taxSummary.return_taxable),
      return_tax: roundMoney(taxSummary.return_tax),
      net_tax_payable: roundMoney(taxSummary.output_tax - taxSummary.return_tax),
    },
    fbrLogs,
  };
}

export function saveBranchAndTerminal(
  db: DatabaseSync,
  input: {
    branchId?: number;
    code: string;
    name: string;
    address: string;
    phone: string;
    company_code?: string;
    terminalId?: number;
    terminalCode: string;
    invoicePrefix: string;
    fbrPosId: string;
    fbrToken: string;
    fbrMode: FbrMode;
    requestingRole?: string;
    requestingUser?: string;
  }
) {
  const reqRole = (input.requestingRole || '').toUpperCase();
  const reqUser = (input.requestingUser || '').toLowerCase();
  if (!input.branchId && reqRole && reqRole !== 'SUPER_ADMIN' && reqUser !== 'faisal' && reqUser !== 'admin') {
    throw new Error('Unauthorized: Only Platform Super Admin (Faisal) is authorized to provision new branches.');
  }

  const branchCode = input.code.trim().toUpperCase();
  const branchName = input.name.trim();
  const terminalCode = (input.terminalCode || '').trim().toUpperCase() || `TERM-${branchCode}`;
  const invoicePrefix = (input.invoicePrefix || '').trim().toUpperCase() || `${branchCode}-POS`;
  const fbrPosId = (input.fbrPosId || '').trim() || '104521';

  if (!branchCode || !branchName) {
    throw new Error('Branch code and outlet short name are required.');
  }

  const dupBranch = input.branchId
    ? (db.prepare('SELECT id FROM branches WHERE UPPER(code) = ? AND id != ?').get(branchCode, input.branchId) as { id: number } | undefined)
    : (db.prepare('SELECT id FROM branches WHERE UPPER(code) = ?').get(branchCode) as { id: number } | undefined);
  if (dupBranch) {
    throw new Error(`Branch code "${branchCode}" already exists. Please use a unique branch code.`);
  }

  const dupTerm = input.terminalId
    ? (db.prepare('SELECT id FROM pos_terminals WHERE UPPER(terminal_code) = ? AND id != ?').get(terminalCode, input.terminalId) as { id: number } | undefined)
    : (db.prepare('SELECT id FROM pos_terminals WHERE UPPER(terminal_code) = ?').get(terminalCode) as { id: number } | undefined);
  if (dupTerm) {
    throw new Error(`Counter code "${terminalCode}" already exists. Please enter a unique Counter Code.`);
  }

  const now = getLocalIsoDateTime();
  const companyCode = input.company_code ? input.company_code.trim() : 'SEASTONE';
  let compName = 'SEASTONE RETAIL OUTLET';
  try {
    const fetched = db.prepare('SELECT business_name FROM companies WHERE company_code = ?').get(companyCode) as any;
    if (fetched?.business_name) {
      compName = String(fetched.business_name).toUpperCase();
    }
  } catch {}
  const displayName = `${compName} ( ${branchName.toUpperCase()} )`;

  return withTransaction(db, () => {
    let branchId = input.branchId;
    if (branchId) {
      db.prepare(
        `UPDATE branches SET code = ?, name = ?, display_name = ?, address = ?, phone = ?, company_code = ? WHERE id = ?`
      ).run(branchCode, branchName, displayName, input.address.trim(), input.phone.trim(), companyCode, branchId);
    } else {
      const bRes = db
        .prepare(
          `INSERT INTO branches (code, name, display_name, address, phone, company_code, is_active, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
        )
        .run(branchCode, branchName, displayName, input.address.trim(), input.phone.trim(), companyCode, now);
      branchId = Number(bRes.lastInsertRowid);

      db.prepare(
        `INSERT INTO customers (branch_id, name, phone, cnic, ntn, is_walk_in, created_at)
         VALUES (?, ?, '', '', '', 1, ?)`
      ).run(branchId, `Walk-in (Cash) Customer ( ${branchName} )`, now);

      const products = db.prepare('SELECT id FROM products').all() as Array<{ id: number }>;
      const invStmt = db.prepare(
        'INSERT OR IGNORE INTO branch_inventory (branch_id, product_id, stock_qty) VALUES (?, ?, 0)'
      );
      for (const p of products) {
        invStmt.run(branchId, p.id);
      }
    }

    if (input.terminalId) {
      db.prepare(
        `UPDATE pos_terminals
         SET terminal_code = ?, invoice_prefix = ?, fbr_pos_id = ?, fbr_token = ?, fbr_mode = ?
         WHERE id = ?`
      ).run(
        terminalCode,
        invoicePrefix,
        fbrPosId,
        input.fbrToken.trim(),
        input.fbrMode,
        input.terminalId
      );
    } else {
      db.prepare(
        `INSERT INTO pos_terminals (branch_id, terminal_code, invoice_prefix, next_sequence, fbr_pos_id, fbr_token, fbr_mode, is_active)
         VALUES (?, ?, ?, 1, ?, ?, ?, 1)`
      ).run(
        branchId,
        terminalCode,
        invoicePrefix,
        fbrPosId,
        input.fbrToken.trim(),
        input.fbrMode
      );
    }

    return getBranchesWithTerminals(db);
  });
}

export function updateTerminalFbrConfig(
  db: DatabaseSync,
  input: {
    terminalId: number;
    fbrPosId: string;
    fbrToken: string;
    fbrMode: FbrMode;
    requestingRole?: string;
    requestingUser?: string;
    requestingCompany?: string;
  }
): { branches: Branch[]; terminals: PosTerminal[] } {
  const row = db
    .prepare(
      `SELECT t.id, b.company_code
       FROM pos_terminals t
       JOIN branches b ON b.id = t.branch_id
       WHERE t.id = ?`
    )
    .get(input.terminalId) as { id: number; company_code?: string } | undefined;

  if (!row) {
    throw new Error('POS Terminal not found');
  }

  const reqRole = (input.requestingRole || '').toUpperCase();
  const reqUser = (input.requestingUser || '').toLowerCase();
  const isSuperAdmin = reqRole === 'SUPER_ADMIN' || reqUser === 'faisal' || reqUser === 'admin';
  if (!isSuperAdmin && input.requestingCompany) {
    const targetCompany = (row.company_code || 'SEASTONE').toUpperCase();
    if (targetCompany !== input.requestingCompany.trim().toUpperCase()) {
      throw new Error('Unauthorized: You can only update FBR credentials for your own company terminals.');
    }
  }

  const cleanPosId = input.fbrPosId.trim();
  if (!cleanPosId) {
    throw new Error('FBR POS ID is required.');
  }

  db.prepare(
    `UPDATE pos_terminals
     SET fbr_pos_id = ?, fbr_token = ?, fbr_mode = ?
     WHERE id = ?`
  ).run(cleanPosId, input.fbrToken.trim(), input.fbrMode || 'MOCK', input.terminalId);

  return getBranchesWithTerminals(db);
}

export function deleteBranch(
  db: DatabaseSync,
  branchId: number,
  requestingRole?: string,
  requestingUser?: string
): { branches: Branch[]; terminals: PosTerminal[] } {
  if (branchId <= 1) {
    throw new Error('Cannot delete the primary main headquarters outlet.');
  }

  const reqRole = (requestingRole || '').toUpperCase();
  const reqUser = (requestingUser || '').toLowerCase();
  if (reqRole !== 'SUPER_ADMIN' && reqUser !== 'faisal') {
    throw new Error('Unauthorized: Only Platform Super Admin (Faisal) is authorized to delete branches.');
  }

  try {
    const salesCount = (db.prepare('SELECT COUNT(*) as c FROM invoices WHERE branch_id = ?').get(branchId) as any)?.c || 0;
    if (salesCount > 0) {
      throw new Error(`Cannot delete branch because it has ${salesCount} recorded sales invoices in the ledger. Please disable it instead to protect financial audit history.`);
    }
  } catch (err: any) {
    if (err?.message?.includes('Cannot delete branch because it has')) {
      throw err;
    }
  }

  withTransaction(db, () => {
    db.prepare('DELETE FROM pos_terminals WHERE branch_id = ?').run(branchId);
    db.prepare('DELETE FROM customers WHERE branch_id = ?').run(branchId);
    db.prepare('DELETE FROM branch_inventory WHERE branch_id = ?').run(branchId);
    db.prepare('UPDATE users SET branch_id = 1 WHERE branch_id = ?').run(branchId);
    db.prepare('DELETE FROM branches WHERE id = ?').run(branchId);
  });

  return getBranchesWithTerminals(db);
}

