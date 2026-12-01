<?php
declare(strict_types=1);

function cast_branch(array $r): array
{
    $r['id'] = (int)$r['id'];
    $r['is_active'] = (int)$r['is_active'];
    if (!isset($r['company_code']) || empty($r['company_code'])) {
        $r['company_code'] = 'SEASTONE';
    }
    return $r;
}

function cast_terminal(array $r): array
{
    $r['id'] = (int)$r['id'];
    $r['branch_id'] = (int)$r['branch_id'];
    $r['next_sequence'] = (int)$r['next_sequence'];
    $r['is_active'] = (int)$r['is_active'];
    return $r;
}

function cast_user(array $r): array
{
    $r['id'] = (int)$r['id'];
    $r['branch_id'] = $r['branch_id'] !== null ? (int)$r['branch_id'] : null;
    $r['is_active'] = (int)$r['is_active'];
    if (isset($r['rights_json']) && $r['rights_json'] !== null && $r['rights_json'] !== '') {
        $decoded = json_decode((string)$r['rights_json'], true);
        if (is_array($decoded)) {
            $r['permissions'] = $decoded;
        }
    }
    unset($r['rights_json']);
    unset($r['password_hash']);
    return $r;
}

function cast_product(array $r): array
{
    $r['id'] = (int)$r['id'];
    $r['sale_price'] = (float)$r['sale_price'];
    $r['cost_price'] = (float)($r['cost_price'] ?? 0);
    $r['wholesale_price'] = (float)($r['wholesale_price'] ?? ($r['sale_price'] > 0 ? round($r['sale_price'] * 0.9, 2) : 0));
    $r['tax_rate'] = (float)($r['tax_rate'] ?? 18);
    $r['stock_qty'] = (float)($r['stock_qty'] ?? 0);
    $r['is_active'] = (int)$r['is_active'];
    $r['hs_code'] = (string)($r['hs_code'] ?? '3917.2390');

    $cat = (string)($r['category'] ?? '');
    if (!empty($r['main_category'])) {
        $r['main_category'] = (string)$r['main_category'];
        $r['sub_category'] = (string)($r['sub_category'] ?? '');
    } elseif (strpos($cat, '>') !== false) {
        $parts = explode('>', $cat, 2);
        $r['main_category'] = trim($parts[0]);
        $r['sub_category'] = trim($parts[1]);
    } else {
        $r['main_category'] = $cat ?: 'General';
        $r['sub_category'] = $cat ?: 'General';
    }
    return $r;
}

function cast_customer(array $r): array
{
    $r['id'] = (int)$r['id'];
    $r['branch_id'] = $r['branch_id'] !== null ? (int)$r['branch_id'] : null;
    $r['is_walk_in'] = (int)$r['is_walk_in'];
    $r['city'] = (string)($r['city'] ?? '');
    $r['address'] = (string)($r['address'] ?? '');
    return $r;
}

function cast_invoice_item(array $r): array
{
    $r['id'] = (int)$r['id'];
    $r['invoice_id'] = (int)$r['invoice_id'];
    $r['product_id'] = (int)$r['product_id'];
    $r['quantity'] = (float)$r['quantity'];
    $r['unit_price'] = (float)$r['unit_price'];
    $r['discount_amount'] = (float)$r['discount_amount'];
    $r['tax_rate'] = (float)$r['tax_rate'];
    $r['tax_charged'] = (float)$r['tax_charged'];
    $r['line_total'] = (float)$r['line_total'];
    return $r;
}

function cast_invoice(array $r): array
{
    $r['id'] = (int)$r['id'];
    $r['original_invoice_id'] = $r['original_invoice_id'] !== null ? (int)$r['original_invoice_id'] : null;
    $r['branch_id'] = (int)$r['branch_id'];
    $r['terminal_id'] = (int)$r['terminal_id'];
    $r['customer_id'] = $r['customer_id'] !== null ? (int)$r['customer_id'] : null;
    $r['user_id'] = $r['user_id'] !== null ? (int)$r['user_id'] : null;
    $r['subtotal'] = (float)$r['subtotal'];
    $r['discount_total'] = (float)$r['discount_total'];
    $r['tax_total'] = (float)$r['tax_total'];
    $r['total_amount'] = (float)$r['total_amount'];
    $r['cash_amount'] = (float)$r['cash_amount'];
    $r['card_amount'] = (float)$r['card_amount'];
    $r['bank_amount'] = (float)$r['bank_amount'];
    $r['tendered_amount'] = (float)$r['tendered_amount'];
    $r['change_amount'] = (float)$r['change_amount'];
    return $r;
}

function cast_held_cart(array $r): array
{
    $r['id'] = (int)$r['id'];
    $r['branch_id'] = (int)$r['branch_id'];
    $r['customer_id'] = $r['customer_id'] !== null ? (int)$r['customer_id'] : null;
    $r['user_id'] = $r['user_id'] !== null ? (int)$r['user_id'] : null;
    $r['discount_total'] = (float)$r['discount_total'];
    $r['total_amount'] = (float)$r['total_amount'];
    $r['item_count'] = (int)$r['item_count'];
    return $r;
}

function cast_day_closing(array $r): array
{
    $r['id'] = (int)$r['id'];
    $r['branch_id'] = (int)$r['branch_id'];
    $r['user_id'] = $r['user_id'] !== null ? (int)$r['user_id'] : null;
    $r['opening_cash'] = (float)$r['opening_cash'];
    $r['gross_sales'] = (float)$r['gross_sales'];
    $r['returns_total'] = (float)$r['returns_total'];
    $r['net_sales'] = (float)$r['net_sales'];
    $r['cash_received'] = (float)$r['cash_received'];
    $r['card_received'] = (float)$r['card_received'];
    $r['bank_received'] = (float)$r['bank_received'];
    $r['expected_cash'] = (float)$r['expected_cash'];
    $r['counted_cash'] = (float)$r['counted_cash'];
    $r['variance'] = (float)$r['variance'];
    return $r;
}

function ensure_branches_company_column(PDO $pdo): void
{
    static $done = false;
    if ($done) return;
    $done = true;
    try {
        if (is_sqlite_pdo($pdo)) {
            $cols = $pdo->query("PRAGMA table_info(branches)")->fetchAll(PDO::FETCH_ASSOC);
            $has = false;
            foreach ($cols as $col) {
                if (($col['name'] ?? '') === 'company_code') { $has = true; break; }
            }
            if (!$has) {
                $pdo->exec("ALTER TABLE branches ADD COLUMN company_code TEXT NOT NULL DEFAULT 'SEASTONE'");
            }
        } else {
            $cols = $pdo->query("SHOW COLUMNS FROM branches LIKE 'company_code'")->fetchAll();
            if (empty($cols)) {
                $pdo->exec("ALTER TABLE branches ADD COLUMN company_code VARCHAR(32) NOT NULL DEFAULT 'SEASTONE'");
            }
        }

        // Auto-provision default branch & terminal for any company that doesn't have one
        $companies = $pdo->query("SELECT * FROM companies WHERE is_active = 1")->fetchAll();
        foreach ($companies as $comp) {
            $cCode = trim((string)$comp['company_code']);
            if ($cCode === '') continue;
            $bCountStmt = $pdo->prepare("SELECT COUNT(*) FROM branches WHERE company_code = ?");
            $bCountStmt->execute([$cCode]);
            $bCount = (int)$bCountStmt->fetchColumn();
            if ($bCount === 0) {
                $now = date('Y-m-d H:i:s');
                $bCode = strtoupper($cCode) . '-MAIN';
                $bName = 'Main Outlet';
                $bDisplay = trim((string)$comp['business_name']) . ' (Main Outlet)';
                $bAddr = trim((string)($comp['address'] ?: 'Commercial Area'));
                $bPhone = trim((string)($comp['phone'] ?: ''));

                $insB = $pdo->prepare(
                    "INSERT INTO branches (code, name, display_name, address, phone, company_code, is_active, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, 1, ?)"
                );
                $insB->execute([$bCode, $bName, $bDisplay, $bAddr, $bPhone, $cCode, $now]);
                $newBranchId = (int)$pdo->lastInsertId();

                // POS Terminal
                $termCode = 'POS-' . strtoupper($cCode) . '-01';
                $prefix = strtoupper($cCode) . '-POS';
                $insT = $pdo->prepare(
                    "INSERT INTO pos_terminals (branch_id, terminal_code, invoice_prefix, next_sequence, fbr_pos_id, fbr_token, fbr_mode, is_active)
                     VALUES (?, ?, ?, 1, '104523', 'MOCK-TOKEN-AUTO', 'MOCK', 1)"
                );
                $insT->execute([$newBranchId, $termCode, $prefix]);

                // Walk-in Customer
                $insC = $pdo->prepare(
                    "INSERT INTO customers (branch_id, name, phone, cnic, ntn, is_walk_in, created_at)
                     VALUES (?, ?, '', '', '', 1, ?)"
                );
                $insC->execute([$newBranchId, 'Walk-in Customer (' . $cCode . ')', $now]);

                // Branch Inventory seeding
                $prodIds = $pdo->query('SELECT id FROM products')->fetchAll(PDO::FETCH_COLUMN);
                $invIgnoreSql = is_sqlite_pdo($pdo)
                    ? 'INSERT OR IGNORE INTO branch_inventory (branch_id, product_id, stock_qty) VALUES (?, ?, 0)'
                    : 'INSERT IGNORE INTO branch_inventory (branch_id, product_id, stock_qty) VALUES (?, ?, 0)';
                $invStmt = $pdo->prepare($invIgnoreSql);
                foreach ($prodIds as $pid) {
                    $invStmt->execute([$newBranchId, $pid]);
                }
            }
        }

        // Clean up orphaned branches, terminals, customers, and users whose company no longer exists
        try {
            $pdo->exec("
                DELETE FROM pos_terminals 
                WHERE branch_id IN (
                    SELECT id FROM branches 
                    WHERE company_code != 'SEASTONE' 
                    AND company_code NOT IN (SELECT company_code FROM companies)
                )
            ");
            $pdo->exec("
                DELETE FROM customers 
                WHERE branch_id IN (
                    SELECT id FROM branches 
                    WHERE company_code != 'SEASTONE' 
                    AND company_code NOT IN (SELECT company_code FROM companies)
                )
            ");
            $pdo->exec("
                DELETE FROM branch_inventory 
                WHERE branch_id IN (
                    SELECT id FROM branches 
                    WHERE company_code != 'SEASTONE' 
                    AND company_code NOT IN (SELECT company_code FROM companies)
                )
            ");
            $pdo->exec("
                DELETE FROM branches 
                WHERE company_code != 'SEASTONE' 
                AND company_code NOT IN (SELECT company_code FROM companies)
            ");
            $pdo->exec("
                DELETE FROM user_rights 
                WHERE user_id IN (
                    SELECT id FROM users 
                    WHERE company_code != 'SEASTONE' 
                    AND company_code NOT IN (SELECT company_code FROM companies)
                )
            ");
            $pdo->exec("
                DELETE FROM users 
                WHERE company_code != 'SEASTONE' 
                AND company_code NOT IN (SELECT company_code FROM companies)
            ");
        } catch (Throwable $e) {}
    } catch (Throwable $e) {}
}

function mysql_get_branches_with_terminals(PDO $pdo): array
{
    ensure_branches_company_column($pdo);
    $branches = array_map(
        'cast_branch',
        $pdo->query('SELECT * FROM branches WHERE is_active = 1 ORDER BY id ASC')->fetchAll()
    );
    $terminals = array_map(
        'cast_terminal',
        $pdo->query('SELECT * FROM pos_terminals WHERE is_active = 1 ORDER BY branch_id ASC, id ASC')->fetchAll()
    );
    return ['branches' => $branches, 'terminals' => $terminals];
}

function mysql_get_business_settings(PDO $pdo): array
{
    $rows = $pdo->query('SELECT setting_key, setting_value FROM business_settings')->fetchAll();
    $map = [];
    foreach ($rows as $r) {
        $map[$r['setting_key']] = $r['setting_value'];
    }
    return [
        'software_brand' => $map['software_brand'] ?? 'Softifyx',
        'business_name' => $map['business_name'] ?? 'M/S SEASTONE PVC PIPE INDUSTRY',
        'logo_data_url' => $map['logo_data_url'] ?? '',
        'footer_text' => $map['footer_text'] ?? 'Designed & Developed by Softifyx Technologies',
        'ntn' => $map['ntn'] ?? '',
        'strn' => $map['strn'] ?? '',
        'phone' => $map['phone'] ?? '0945-822140',
        'email' => $map['email'] ?? 'info@seastone.pk',
        'address' => $map['address'] ?? 'Industrial Estate, Timergara, Lower Dir, KP',
        'owner_name' => $map['owner_name'] ?? 'Faisal (Owner)',
        'default_tax_rate' => (float)($map['default_tax_rate'] ?? 18),
        'default_opening_cash' => (float)($map['default_opening_cash'] ?? 5000),
        'receipt_footer' => $map['receipt_footer'] ?? '',
        'currency_symbol' => $map['currency_symbol'] ?? 'Rs.',
    ];
}

function mysql_update_business_settings(PDO $pdo, array $updates): array
{
    $allowed = [
        'software_brand',
        'business_name',
        'logo_data_url',
        'footer_text',
        'ntn',
        'strn',
        'phone',
        'email',
        'address',
        'owner_name',
        'default_tax_rate',
        'default_opening_cash',
        'receipt_footer',
        'currency_symbol',
    ];
    $sql = is_sqlite_pdo($pdo)
        ? 'INSERT INTO business_settings (setting_key, setting_value) VALUES (?, ?)
           ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value'
        : 'INSERT INTO business_settings (setting_key, setting_value) VALUES (?, ?)
           ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)';
    $stmt = $pdo->prepare($sql);
    $pdo->beginTransaction();
    try {
        foreach ($allowed as $k) {
            if (array_key_exists($k, $updates) && $updates[$k] !== null) {
                $stmt->execute([$k, (string)$updates[$k]]);
            }
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
    return mysql_get_business_settings($pdo);
}

function mysql_get_companies(PDO $pdo): array
{
    try {
        $isSqlite = is_sqlite_pdo($pdo);
        $pdo->exec(
            $isSqlite
                ? 'CREATE TABLE IF NOT EXISTS companies (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    company_code VARCHAR(50) NOT NULL UNIQUE,
                    business_name VARCHAR(150) NOT NULL,
                    owner_name VARCHAR(100) NOT NULL DEFAULT "",
                    ntn VARCHAR(50) NOT NULL DEFAULT "",
                    strn VARCHAR(50) NOT NULL DEFAULT "",
                    phone VARCHAR(50) NOT NULL DEFAULT "",
                    email VARCHAR(100) NOT NULL DEFAULT "",
                    address VARCHAR(255) NOT NULL DEFAULT "",
                    currency_symbol VARCHAR(20) NOT NULL DEFAULT "Rs.",
                    default_tax_rate DECIMAL(5,2) NOT NULL DEFAULT 18.00,
                    is_active TINYINT(1) NOT NULL DEFAULT 1,
                    created_at DATETIME NOT NULL
                )'
                : 'CREATE TABLE IF NOT EXISTS companies (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    company_code VARCHAR(50) NOT NULL UNIQUE,
                    business_name VARCHAR(150) NOT NULL,
                    owner_name VARCHAR(100) NOT NULL DEFAULT "",
                    ntn VARCHAR(50) NOT NULL DEFAULT "",
                    strn VARCHAR(50) NOT NULL DEFAULT "",
                    phone VARCHAR(50) NOT NULL DEFAULT "",
                    email VARCHAR(100) NOT NULL DEFAULT "",
                    address VARCHAR(255) NOT NULL DEFAULT "",
                    currency_symbol VARCHAR(20) NOT NULL DEFAULT "Rs.",
                    default_tax_rate DECIMAL(5,2) NOT NULL DEFAULT 18.00,
                    is_active TINYINT(1) NOT NULL DEFAULT 1,
                    created_at DATETIME NOT NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'
        );
        $count = (int)$pdo->query('SELECT COUNT(*) FROM companies')->fetchColumn();
        if ($count === 0) {
            $now = date('Y-m-d H:i:s');
            $s = mysql_get_business_settings($pdo);
            $ins = $pdo->prepare(
                'INSERT INTO companies (id, company_code, business_name, owner_name, ntn, strn, phone, email, address, currency_symbol, default_tax_rate, is_active, created_at)
                 VALUES (1, "SEASTONE", ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)'
            );
            $ins->execute([
                $s['business_name'],
                $s['owner_name'],
                $s['ntn'],
                $s['strn'],
                $s['phone'],
                $s['email'],
                $s['address'],
                $s['currency_symbol'],
                $s['default_tax_rate'],
                $now,
            ]);
        }
        $branchCount = (int)$pdo->query('SELECT COUNT(*) FROM branches WHERE is_active = 1')->fetchColumn();
        $rows = $pdo->query('SELECT * FROM companies ORDER BY id ASC')->fetchAll();
        return array_map(function ($r) use ($branchCount) {
            $r['id'] = (int)$r['id'];
            $r['default_tax_rate'] = (float)$r['default_tax_rate'];
            $r['is_active'] = (int)$r['is_active'];
            $r['branch_count'] = $branchCount;
            return $r;
        }, $rows);
    } catch (Throwable $e) {
        $s = mysql_get_business_settings($pdo);
        return [
            [
                'id' => 1,
                'company_code' => 'SEASTONE',
                'business_name' => $s['business_name'],
                'owner_name' => $s['owner_name'],
                'ntn' => $s['ntn'],
                'strn' => $s['strn'],
                'phone' => $s['phone'],
                'email' => $s['email'],
                'address' => $s['address'],
                'currency_symbol' => $s['currency_symbol'],
                'default_tax_rate' => $s['default_tax_rate'],
                'branch_count' => 2,
                'is_active' => 1,
            ],
        ];
    }
}

function mysql_save_company(PDO $pdo, array $input): array
{
    mysql_get_companies($pdo); // ensures table exists
    $code = trim((string)($input['company_code'] ?? ''));
    $name = trim((string)($input['business_name'] ?? ''));
    if ($code === '' || $name === '') {
        throw new InvalidArgumentException('Company code and business name are required');
    }
    $id = !empty($input['id']) ? (int)$input['id'] : null;
    $owner = trim((string)($input['owner_name'] ?? ''));
    $ntn = trim((string)($input['ntn'] ?? ''));
    $strn = trim((string)($input['strn'] ?? ''));
    $phone = trim((string)($input['phone'] ?? ''));
    $email = trim((string)($input['email'] ?? ''));
    $addr = trim((string)($input['address'] ?? ''));
    $curr = trim((string)($input['currency_symbol'] ?? 'Rs.'));
    $tax = (float)($input['default_tax_rate'] ?? 18);

    if ($id) {
        $stmt = $pdo->prepare(
            'UPDATE companies SET company_code = ?, business_name = ?, owner_name = ?, ntn = ?, strn = ?,
             phone = ?, email = ?, address = ?, currency_symbol = ?, default_tax_rate = ? WHERE id = ?'
        );
        $stmt->execute([$code, $name, $owner, $ntn, $strn, $phone, $email, $addr, $curr, $tax, $id]);
    } else {
        $now = date('Y-m-d H:i:s');
        $stmt = $pdo->prepare(
            'INSERT INTO companies (company_code, business_name, owner_name, ntn, strn, phone, email, address, currency_symbol, default_tax_rate, is_active, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)'
        );
        $stmt->execute([$code, $name, $owner, $ntn, $strn, $phone, $email, $addr, $curr, $tax, $now]);
    }
    $all = mysql_get_companies($pdo);
    foreach ($all as $c) {
        if ($c['company_code'] === $code) return $c;
    }
    return $all[0];
}

function mysql_delete_company(PDO $pdo, ?int $id = null, string $code = '', ?string $reqRole = null, ?string $reqUser = null): array
{
    $reqRole = strtoupper(trim((string)($reqRole ?? '')));
    $reqUser = strtolower(trim((string)($reqUser ?? '')));
    if ($reqRole !== 'SUPER_ADMIN' && $reqUser !== 'faisal') {
        throw new RuntimeException('Unauthorized: Only Platform Super Admin (Faisal) is authorized to delete companies.');
    }

    $companies = mysql_get_companies($pdo);
    if (count($companies) <= 1) {
        throw new RuntimeException('Cannot delete the only registered company.');
    }

    $target = null;
    foreach ($companies as $c) {
        if (($id !== null && $c['id'] === $id) || ($code !== '' && strcasecmp((string)$c['company_code'], $code) === 0)) {
            $target = $c;
            break;
        }
    }
    if (!$target) {
        throw new RuntimeException('Company not found.');
    }

    if (strtoupper((string)$target['company_code']) === 'SEASTONE') {
        throw new RuntimeException('Cannot delete the primary master company (SEASTONE).');
    }

    $cCode = trim((string)$target['company_code']);

    // Cascade Delete: Clean all associated resources belonging to this company
    try {
        $pdo->prepare('DELETE FROM pos_terminals WHERE branch_id IN (SELECT id FROM branches WHERE company_code = ?)')->execute([$cCode]);
    } catch (Throwable $e) {}

    try {
        $pdo->prepare('DELETE FROM customers WHERE branch_id IN (SELECT id FROM branches WHERE company_code = ?)')->execute([$cCode]);
    } catch (Throwable $e) {}

    try {
        $pdo->prepare('DELETE FROM branch_inventory WHERE branch_id IN (SELECT id FROM branches WHERE company_code = ?)')->execute([$cCode]);
    } catch (Throwable $e) {}

    try {
        $pdo->prepare('DELETE FROM user_rights WHERE user_id IN (SELECT id FROM users WHERE company_code = ?)')->execute([$cCode]);
    } catch (Throwable $e) {}

    try {
        $pdo->prepare('DELETE FROM users WHERE company_code = ?')->execute([$cCode]);
    } catch (Throwable $e) {}

    try {
        $pdo->prepare('DELETE FROM branches WHERE company_code = ?')->execute([$cCode]);
    } catch (Throwable $e) {}

    $stmt = $pdo->prepare('DELETE FROM companies WHERE id = ? OR company_code = ?');
    $stmt->execute([$target['id'], $target['company_code']]);

    return [
        'success' => true,
        'deleted_id' => $target['id'],
        'deleted_code' => $target['company_code'],
        'companies' => mysql_get_companies($pdo),
    ];
}

function ensure_user_rights_table(PDO $pdo): void
{
    $isSqlite = is_sqlite_pdo($pdo);
    try {
        $pdo->exec(
            $isSqlite
                ? 'CREATE TABLE IF NOT EXISTS user_rights (
                    user_id INTEGER PRIMARY KEY,
                    rights_json TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )'
                : 'CREATE TABLE IF NOT EXISTS user_rights (
                    user_id INT PRIMARY KEY,
                    rights_json LONGTEXT NOT NULL,
                    updated_at DATETIME NOT NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'
        );
    } catch (Throwable $e) {}
}

function ensure_users_company_column(PDO $pdo): void
{
    static $done = false;
    if ($done) return;
    $done = true;
    try {
        if (is_sqlite_pdo($pdo)) {
            $cols = $pdo->query("PRAGMA table_info(users)")->fetchAll(PDO::FETCH_ASSOC);
            $has = false;
            foreach ($cols as $col) {
                if (($col['name'] ?? '') === 'company_code') { $has = true; break; }
            }
            if (!$has) {
                $pdo->exec("ALTER TABLE users ADD COLUMN company_code TEXT NOT NULL DEFAULT 'SEASTONE'");
            }
        } else {
            $cols = $pdo->query("SHOW COLUMNS FROM users LIKE 'company_code'")->fetchAll();
            if (empty($cols)) {
                $pdo->exec("ALTER TABLE users ADD COLUMN company_code VARCHAR(32) NOT NULL DEFAULT 'SEASTONE'");
            }
        }
    } catch (Throwable $e) {}
}

function mysql_get_users(PDO $pdo): array
{
    ensure_user_rights_table($pdo);
    ensure_users_company_column($pdo);

    try {
        $pdo->exec(
            "UPDATE users 
             SET role = 'SUPER_ADMIN', full_name = 'Faisal (Super Admin)' 
             WHERE (username = 'faisal' OR username = 'admin' OR full_name LIKE '%Faisal%') AND role != 'SUPER_ADMIN'"
        );
    } catch (Throwable $e) {}

    $rows = $pdo->query(
        'SELECT u.id, u.username, u.full_name, u.role, u.branch_id, u.company_code, b.display_name AS branch_name, u.is_active, r.rights_json
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         LEFT JOIN user_rights r ON r.user_id = u.id
         ORDER BY u.id ASC'
    )->fetchAll();
    return array_map('cast_user', $rows);
}

function mysql_save_user_rights(PDO $pdo, int $userId, array $permissions): array
{
    if ($userId <= 0) {
        throw new RuntimeException('Invalid user ID for rights assignment');
    }

    ensure_user_rights_table($pdo);

    $now = date('Y-m-d H:i:s');
    $json = json_encode($permissions, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $isSqlite = is_sqlite_pdo($pdo);

    $stmt = $pdo->prepare(
        $isSqlite
            ? 'INSERT INTO user_rights (user_id, rights_json, updated_at)
               VALUES (?, ?, ?)
               ON CONFLICT(user_id) DO UPDATE SET rights_json = excluded.rights_json, updated_at = excluded.updated_at'
            : 'INSERT INTO user_rights (user_id, rights_json, updated_at)
               VALUES (?, ?, ?)
               ON DUPLICATE KEY UPDATE rights_json = VALUES(rights_json), updated_at = VALUES(updated_at)'
    );
    $stmt->execute([$userId, $json, $now]);

    return ['success' => true, 'user_id' => $userId, 'permissions' => $permissions];
}

function mysql_system_factory_reset(PDO $pdo): array
{
    $isSqlite = is_sqlite_pdo($pdo);
    $pdo->beginTransaction();
    try {
        // 1. Clear all transactions, invoices, items, logs, held carts, closings
        $pdo->exec('DELETE FROM fbr_sync_logs');
        $pdo->exec('DELETE FROM invoice_items');
        if ($isSqlite) {
            $pdo->exec('DELETE FROM invoices');
        } else {
            $pdo->exec('DELETE FROM invoices WHERE original_invoice_id IS NOT NULL');
            $pdo->exec('DELETE FROM invoices');
        }
        $pdo->exec('DELETE FROM held_carts');
        $pdo->exec('DELETE FROM day_closings');

        // 2. Clear all inventory catalog (0 items)
        $pdo->exec('DELETE FROM branch_inventory');
        $pdo->exec('DELETE FROM products');
        try {
            $pdo->exec('DELETE FROM inventory_categories');
        } catch (Throwable $e) {}

        // 3. Keep 1 primary company for Faisal, clean extra companies
        try {
            $pdo->exec('DELETE FROM companies WHERE id > 1');
            $pdo->exec("UPDATE companies SET company_code = 'SEASTONE', business_name = 'M/S SEASTONE PVC PIPE INDUSTRY', owner_name = 'Faisal (Owner)' WHERE id = 1");
        } catch (Throwable $e) {}

        // 4. Update and clean users first (keep only Super Admin Faisal active)
        ensure_user_rights_table($pdo);
        try {
            $pdo->exec("DELETE FROM user_rights WHERE user_id != 1");
            $pdo->exec("DELETE FROM users WHERE username != 'faisal' AND id != 1");
            $adminHash = password_hash('admin123', PASSWORD_BCRYPT);
            $pdo->exec("UPDATE users SET username = 'faisal', full_name = 'Faisal (Super Admin)', role = 'SUPER_ADMIN', branch_id = 1, is_active = 1 WHERE id = 1");
        } catch (Throwable $e) {}

        // 5. Clean customers (keep only 1 default walk-in customer on branch 1)
        try {
            $pdo->exec('DELETE FROM customers WHERE id > 1');
            $pdo->exec("UPDATE customers SET branch_id = 1, name = 'Walk-in (Cash) Customer', phone = '', is_walk_in = 1 WHERE id = 1");
        } catch (Throwable $e) {}

        // 6. Reset to 1 primary branch (MAIN) & 1 primary terminal (POS-01) with fresh sequence 1
        try {
            $pdo->exec('DELETE FROM pos_terminals WHERE id > 1');
            $pdo->exec("UPDATE pos_terminals SET branch_id = 1, terminal_code = 'POS-01', invoice_prefix = 'POS-01', next_sequence = 1 WHERE id = 1");
            $pdo->exec('DELETE FROM branches WHERE id > 1');
            $pdo->exec("UPDATE branches SET code = 'MAIN', name = 'Main Branch', display_name = 'SEASTONE MAIN OUTLET' WHERE id = 1");
        } catch (Throwable $e) {}

        // Ensure user 1 (Faisal) has permanent full rights
        $allRights = [
            'my_company' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'my_logo' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'companies_list' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'user_logins' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'user_rights' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'passwords' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'financial_year' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'clear_transactions' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'branches_counters' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'system_settings' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'backup_utility' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'customers' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'chart_of_inventory' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'opening_balances' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'price_settings' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'tax_rates' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'pos_billing' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'hold_recall' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'sales_return' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'day_closing' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'sales_register' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'sale_summary' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'top_products' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'gst_tax_summary' => ['allowed' => true, 'editor' => true, 'viewer' => true],
            'stock_valuation' => ['allowed' => true, 'editor' => true, 'viewer' => true],
        ];
        $json = json_encode($allRights, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $now = date('Y-m-d H:i:s');
        $stmt = $pdo->prepare(
            $isSqlite
                ? 'INSERT INTO user_rights (user_id, rights_json, updated_at) VALUES (1, ?, ?) ON CONFLICT(user_id) DO UPDATE SET rights_json = excluded.rights_json, updated_at = excluded.updated_at'
                : 'INSERT INTO user_rights (user_id, rights_json, updated_at) VALUES (1, ?, ?) ON DUPLICATE KEY UPDATE rights_json = VALUES(rights_json), updated_at = VALUES(updated_at)'
        );
        $stmt->execute([$json, $now]);

        $pdo->commit();
        return [
            'success' => true,
            'message' => 'System successfully reset to clean slate. 0 inventory items, single clean company & counter, Super Admin Faisal active.',
            'product_count' => 0,
            'user_count' => 1,
            'branch_count' => 1,
            'company_count' => 1,
        ];
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}

function mysql_create_user(PDO $pdo, array $input): array
{
    ensure_users_company_column($pdo);
    $now = date('Y-m-d H:i:s');
    $hash = password_hash((string)$input['password'], PASSWORD_BCRYPT);
    $branchId = !empty($input['branch_id']) ? (int)$input['branch_id'] : null;
    $companyCode = !empty($input['company_code']) ? trim((string)$input['company_code']) : 'SEASTONE';

    $stmt = $pdo->prepare(
        'INSERT INTO users (username, full_name, password_hash, role, branch_id, company_code, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
    );
    $stmt->execute([
        trim((string)$input['username']),
        trim((string)$input['full_name']),
        $hash,
        (string)($input['role'] ?? 'CASHIER'),
        $branchId,
        $companyCode,
        $now,
    ]);
    $newId = (int)$pdo->lastInsertId();
    foreach (mysql_get_users($pdo) as $u) {
        if ($u['id'] === $newId) return $u;
    }
    throw new RuntimeException('Failed to load created user');
}

function mysql_update_user(PDO $pdo, array $input): array
{
    ensure_users_company_column($pdo);
    $id = (int)($input['id'] ?? 0);
    if ($id <= 0) {
        throw new RuntimeException('Valid user ID is required');
    }
    $fullName = trim((string)($input['full_name'] ?? ''));
    $role = (string)($input['role'] ?? 'CASHIER');
    $branchId = !empty($input['branch_id']) ? (int)$input['branch_id'] : null;
    $companyCode = !empty($input['company_code']) ? trim((string)$input['company_code']) : 'SEASTONE';
    $isActive = !empty($input['is_active']) ? 1 : 0;
    $password = trim((string)($input['password'] ?? ''));

    if ($password !== '') {
        $hash = password_hash($password, PASSWORD_BCRYPT);
        $pdo->prepare(
            'UPDATE users SET full_name = ?, role = ?, branch_id = ?, company_code = ?, is_active = ?, password_hash = ? WHERE id = ?'
        )->execute([$fullName, $role, $branchId, $companyCode, $isActive, $hash, $id]);
    } else {
        $pdo->prepare(
            'UPDATE users SET full_name = ?, role = ?, branch_id = ?, company_code = ?, is_active = ? WHERE id = ?'
        )->execute([$fullName, $role, $branchId, $companyCode, $isActive, $id]);
    }

    foreach (mysql_get_users($pdo) as $u) {
        if ($u['id'] === $id) return $u;
    }
    throw new RuntimeException('User not found');
}

function mysql_delete_user(PDO $pdo, int $id, string $reqRole = '', string $reqUser = '', string $reqCompany = ''): array
{
    if ($id <= 0) {
        throw new RuntimeException('Valid user ID is required.');
    }

    $stmt = $pdo->prepare('SELECT * FROM users WHERE id = ?');
    $stmt->execute([$id]);
    $target = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$target) {
        throw new RuntimeException('User not found.');
    }

    $targetUsername = strtolower(trim((string)$target['username']));
    $targetCompany = trim((string)($target['company_code'] ?: 'SEASTONE'));

    if ($targetUsername === 'faisal' || $target['id'] == 1) {
        throw new RuntimeException('Cannot delete the root platform Super Admin account.');
    }

    if ($reqUser !== '' && strtolower(trim($reqUser)) === $targetUsername) {
        throw new RuntimeException('You cannot delete your own active session account.');
    }

    $isReqSuperAdmin = ($reqRole === 'SUPER_ADMIN' || strtolower(trim($reqUser)) === 'faisal');
    if (!$isReqSuperAdmin) {
        $reqCompanyClean = trim($reqCompany ?: 'SEASTONE');
        if (strcasecmp($targetCompany, $reqCompanyClean) !== 0) {
            throw new RuntimeException('Unauthorized: You can only delete staff members belonging to your own company entity.');
        }
    }

    try {
        $chkStmt = $pdo->prepare('SELECT COUNT(*) FROM invoices WHERE user_id = ?');
        $chkStmt->execute([$id]);
        $saleCount = (int)$chkStmt->fetchColumn();
        if ($saleCount > 0) {
            throw new RuntimeException('Cannot permanently delete this cashier because they have ' . $saleCount . ' recorded sales invoices in the ledger. Please disable the account instead to preserve financial audit history.');
        }
    } catch (Throwable $e) {
        if (strpos($e->getMessage(), 'Cannot permanently delete this cashier') !== false) {
            throw $e;
        }
    }

    try {
        $pdo->prepare('DELETE FROM user_rights WHERE user_id = ?')->execute([$id]);
    } catch (Throwable $e) {}

    $del = $pdo->prepare('DELETE FROM users WHERE id = ?');
    $del->execute([$id]);

    return [
        'success' => true,
        'deleted_id' => $id,
        'deleted_username' => $target['username'],
    ];
}

function mysql_export_system_backup(PDO $pdo): array
{
    $bt = mysql_get_branches_with_terminals($pdo);
    $reg = mysql_get_sales_register($pdo, ['limit' => 1000]);
    return [
        'exported_at' => date('Y-m-d H:i:s'),
        'settings' => mysql_get_business_settings($pdo),
        'branches' => $bt['branches'],
        'terminals' => $bt['terminals'],
        'users' => mysql_get_users($pdo),
        'products' => mysql_get_products($pdo, ['includeInactive' => true]),
        'customers' => mysql_get_customers($pdo),
        'invoices' => $reg['invoices'],
        'day_closings' => mysql_list_day_closings($pdo),
    ];
}

function mysql_clear_all_transactions(PDO $pdo): array
{
    $pdo->beginTransaction();
    try {
        $pdo->exec('DELETE FROM fbr_sync_logs');
        $pdo->exec('DELETE FROM invoice_items');
        $pdo->exec('DELETE FROM invoices WHERE original_invoice_id IS NOT NULL');
        $pdo->exec('DELETE FROM invoices');
        $pdo->exec('DELETE FROM held_carts');
        $pdo->exec('DELETE FROM day_closings');
        $pdo->exec('UPDATE pos_terminals SET next_sequence = 1');
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
    return ['cleared' => true];
}

function mysql_authenticate_user(PDO $pdo, string $username, string $password): ?array
{
    $stmt = $pdo->prepare(
        'SELECT u.*, b.display_name AS branch_name
         FROM users u
         LEFT JOIN branches b ON b.id = u.branch_id
         WHERE u.username = ? AND u.is_active = 1'
    );
    $stmt->execute([trim($username)]);
    $row = $stmt->fetch();
    if (!$row) return null;
    if (!password_verify($password, (string)$row['password_hash'])) return null;
    return cast_user($row);
}

function ensure_products_hs_code_column(PDO $pdo): void
{
    static $done = false;
    if ($done) return;
    $done = true;
    try {
        if (is_sqlite_pdo($pdo)) {
            $cols = $pdo->query('PRAGMA table_info(products)')->fetchAll(PDO::FETCH_ASSOC);
            $has = false;
            foreach ($cols as $col) {
                if (($col['name'] ?? '') === 'hs_code') { $has = true; break; }
            }
            if (!$has) {
                $pdo->exec("ALTER TABLE products ADD COLUMN hs_code TEXT NOT NULL DEFAULT '3917.2390'");
            }
        } else {
            $cols = $pdo->query("SHOW COLUMNS FROM products LIKE 'hs_code'")->fetchAll();
            if (empty($cols)) {
                $pdo->exec("ALTER TABLE products ADD COLUMN hs_code VARCHAR(32) NOT NULL DEFAULT '3917.2390'");
            }
        }
    } catch (Throwable $e) {}
}

function mysql_get_products(PDO $pdo, array $options = []): array
{
    ensure_products_hs_code_column($pdo);
    $branchId = $options['branchId'] ?? null;
    $search = trim((string)($options['search'] ?? ''));
    $category = (string)($options['category'] ?? '');
    $includeInactive = !empty($options['includeInactive']);

    $where = [];
    $params = [];
    if (!$includeInactive) {
        $where[] = 'p.is_active = 1';
    }
    if ($category !== '' && $category !== 'ALL') {
        $where[] = 'p.category = ?';
        $params[] = $category;
    }
    if ($search !== '') {
        $q = "%{$search}%";
        $where[] = '(p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ? OR p.category LIKE ?)';
        array_push($params, $q, $q, $q, $q);
    }
    $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

    $invMap = [];
    try {
        $invStmt = $pdo->query('SELECT branch_id, product_id, stock_qty FROM branch_inventory');
        if ($invStmt) {
            foreach ($invStmt->fetchAll() as $inv) {
                $pid = (int)$inv['product_id'];
                $bid = (int)$inv['branch_id'];
                $qty = (float)$inv['stock_qty'];
                if (!isset($invMap[$pid])) {
                    $invMap[$pid] = [];
                }
                $invMap[$pid][$bid] = $qty;
            }
        }
    } catch (Throwable $t) {
        // ignore if table missing
    }

    if ($branchId) {
        $sql = "SELECT p.id, p.sku, p.barcode, p.name, p.category, p.unit, p.hs_code,
                       p.sale_price, p.cost_price, p.tax_rate, p.is_active,
                       COALESCE(bi.stock_qty, 0) AS stock_qty
                FROM products p
                LEFT JOIN branch_inventory bi ON bi.product_id = p.id AND bi.branch_id = ?
                {$whereSql}
                ORDER BY p.category ASC, p.name ASC";
        $stmt = $pdo->prepare($sql);
        $stmt->execute(array_merge([(int)$branchId], $params));
        $rows = array_map('cast_product', $stmt->fetchAll());
        foreach ($rows as &$item) {
            $item['branch_stocks'] = $invMap[$item['id']] ?? [];
        }
        unset($item);
        return $rows;
    }

    $sql = "SELECT p.id, p.sku, p.barcode, p.name, p.category, p.unit, p.hs_code,
                   p.sale_price, p.cost_price, p.tax_rate, p.is_active,
                   COALESCE(SUM(bi.stock_qty), 0) AS stock_qty
            FROM products p
            LEFT JOIN branch_inventory bi ON bi.product_id = p.id
            {$whereSql}
            GROUP BY p.id
            ORDER BY p.category ASC, p.name ASC";
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = array_map('cast_product', $stmt->fetchAll());
    foreach ($rows as &$item) {
        $item['branch_stocks'] = $invMap[$item['id']] ?? [];
    }
    unset($item);
    return $rows;
}

function mysql_save_product(PDO $pdo, array $input): array
{
    ensure_products_hs_code_column($pdo);
    $now = date('Y-m-d H:i:s');
    $mainCat = trim((string)($input['main_category'] ?? ''));
    $subCat = trim((string)($input['sub_category'] ?? ''));
    if ($subCat && $mainCat) {
        $cat = "{$mainCat} > {$subCat}";
    } else {
        $cat = $subCat ?: ($mainCat ?: (trim((string)($input['category'] ?? 'General')) ?: 'General'));
    }
    $hsCode = trim((string)($input['hs_code'] ?? '')) ?: '3917.2390';

    $pdo->beginTransaction();
    try {
        $productId = !empty($input['id']) ? (int)$input['id'] : null;
        if ($productId) {
            $stmt = $pdo->prepare(
                'UPDATE products
                 SET sku = ?, barcode = ?, name = ?, category = ?, unit = ?, hs_code = ?,
                     sale_price = ?, cost_price = ?, tax_rate = ?, is_active = ?
                 WHERE id = ?'
            );
            $stmt->execute([
                trim((string)$input['sku']),
                trim((string)($input['barcode'] ?? '')),
                trim((string)$input['name']),
                $cat,
                trim((string)($input['unit'] ?? 'Pcs')) ?: 'Pcs',
                $hsCode,
                round_money((float)$input['sale_price']),
                round_money((float)($input['cost_price'] ?? 0)),
                round_money((float)$input['tax_rate']),
                isset($input['is_active']) ? (int)$input['is_active'] : 1,
                $productId,
            ]);
        } else {
            $stmt = $pdo->prepare(
                'INSERT INTO products (sku, barcode, name, category, unit, hs_code, sale_price, cost_price, tax_rate, is_active, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)'
            );
            $stmt->execute([
                trim((string)$input['sku']),
                trim((string)($input['barcode'] ?? '')),
                trim((string)$input['name']),
                $cat,
                trim((string)($input['unit'] ?? 'Pcs')) ?: 'Pcs',
                $hsCode,
                round_money((float)$input['sale_price']),
                round_money((float)($input['cost_price'] ?? 0)),
                round_money((float)$input['tax_rate']),
                $now,
            ]);
            $productId = (int)$pdo->lastInsertId();

            $branchIds = $pdo->query('SELECT id FROM branches')->fetchAll(PDO::FETCH_COLUMN);
            $invIgnoreSql = is_sqlite_pdo($pdo)
                ? 'INSERT OR IGNORE INTO branch_inventory (branch_id, product_id, stock_qty) VALUES (?, ?, 0)'
                : 'INSERT IGNORE INTO branch_inventory (branch_id, product_id, stock_qty) VALUES (?, ?, 0)';
            $invStmt = $pdo->prepare($invIgnoreSql);
            foreach ($branchIds as $bid) {
                $invStmt->execute([(int)$bid, $productId]);
            }
        }

        if (!empty($input['branch_id']) && array_key_exists('stock_qty', $input)) {
            $invSetSql = is_sqlite_pdo($pdo)
                ? 'INSERT INTO branch_inventory (branch_id, product_id, stock_qty)
                   VALUES (?, ?, ?)
                   ON CONFLICT(branch_id, product_id) DO UPDATE SET stock_qty = excluded.stock_qty'
                : 'INSERT INTO branch_inventory (branch_id, product_id, stock_qty)
                   VALUES (?, ?, ?)
                   ON DUPLICATE KEY UPDATE stock_qty = VALUES(stock_qty)';
            $pdo->prepare($invSetSql)->execute([(int)$input['branch_id'], $productId, (float)$input['stock_qty']]);
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }

    $products = mysql_get_products($pdo, [
        'branchId' => !empty($input['branch_id']) ? (int)$input['branch_id'] : null,
        'includeInactive' => true,
    ]);
    foreach ($products as $p) {
        if ($p['id'] === $productId) return $p;
    }
    throw new RuntimeException('Failed to load saved product');
}

function mysql_ensure_categories_table(PDO $pdo): void
{
    $isSqlite = is_sqlite_pdo($pdo);
    $pdo->exec(
        $isSqlite
            ? 'CREATE TABLE IF NOT EXISTS categories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                code TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                category_type TEXT NOT NULL DEFAULT "Finish Goods",
                parent_code TEXT DEFAULT NULL,
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
              )'
            : 'CREATE TABLE IF NOT EXISTS categories (
                id INT AUTO_INCREMENT PRIMARY KEY,
                code VARCHAR(50) NOT NULL UNIQUE,
                name VARCHAR(150) NOT NULL,
                category_type VARCHAR(50) NOT NULL DEFAULT "Finish Goods",
                parent_code VARCHAR(50) NULL,
                is_active TINYINT(1) NOT NULL DEFAULT 1,
                created_at DATETIME NOT NULL
              )'
    );

    $count = (int)$pdo->query('SELECT COUNT(*) FROM categories')->fetchColumn();
    if ($count === 0) {
        $now = date('Y-m-d H:i:s');
        $insert = $pdo->prepare(
            'INSERT INTO categories (code, name, category_type, parent_code, is_active, created_at)
             VALUES (?, ?, ?, ?, 1, ?)'
        );

        $mains = [
            ['FG-1', 'FINISH GOODS', 'Finish Goods'],
            ['PVC-1', 'U-PVC PIPES', 'Finish Goods'],
            ['RAW-1', 'RAW MATERIAL', 'Raw Material'],
            ['FIT-1', 'SEASTONE FITTING', 'Finish Goods'],
            ['SAN-1', 'SANITARY WARE', 'Finish Goods'],
            ['TIL-1', 'TILES & CERAMICS', 'Finish Goods'],
            ['ADH-1', 'ADHESIVES & CHEMICALS', 'Finish Goods'],
            ['HRD-1', 'HARDWARE & ACCESSORIES', 'Finish Goods'],
        ];
        foreach ($mains as $m) {
            $insert->execute([$m[0], $m[1], $m[2], null, $now]);
        }

        $subs = [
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
        foreach ($subs as $s) {
            $insert->execute([$s[0], $s[1], $s[2], $s[3], $now]);
        }
    }
}

function mysql_get_categories(PDO $pdo): array
{
    mysql_ensure_categories_table($pdo);
    $rows = $pdo->query('SELECT * FROM categories WHERE is_active = 1 ORDER BY code ASC')->fetchAll();
    return array_map(function ($r) {
        $r['id'] = (int)$r['id'];
        $r['is_active'] = (int)$r['is_active'];
        return $r;
    }, $rows);
}

function mysql_save_category(PDO $pdo, array $input): array
{
    mysql_ensure_categories_table($pdo);
    $now = date('Y-m-d H:i:s');
    $code = strtoupper(trim((string)$input['code']));
    $name = trim((string)$input['name']);
    $type = !empty($input['category_type']) ? trim((string)$input['category_type']) : 'Finish Goods';
    $parent = !empty($input['parent_code']) ? trim((string)$input['parent_code']) : null;
    $id = !empty($input['id']) ? (int)$input['id'] : null;

    if ($id && $id > 0) {
        $stmt = $pdo->prepare('UPDATE categories SET code = ?, name = ?, category_type = ?, parent_code = ? WHERE id = ?');
        $stmt->execute([$code, $name, $type, $parent, $id]);
    } else {
        $isSqlite = is_sqlite_pdo($pdo);
        $sql = $isSqlite
            ? 'INSERT INTO categories (code, name, category_type, parent_code, is_active, created_at)
               VALUES (?, ?, ?, ?, 1, ?)
               ON CONFLICT(code) DO UPDATE SET name = excluded.name, category_type = excluded.category_type, parent_code = excluded.parent_code, is_active = 1'
            : 'INSERT INTO categories (code, name, category_type, parent_code, is_active, created_at)
               VALUES (?, ?, ?, ?, 1, ?)
               ON DUPLICATE KEY UPDATE name = VALUES(name), category_type = VALUES(category_type), parent_code = VALUES(parent_code), is_active = 1';
        $stmt = $pdo->prepare($sql);
        $stmt->execute([$code, $name, $type, $parent, $now]);
    }

    $row = $pdo->prepare('SELECT * FROM categories WHERE code = ?');
    $row->execute([$code]);
    $cat = $row->fetch();
    $cat['id'] = (int)$cat['id'];
    $cat['is_active'] = (int)$cat['is_active'];
    return $cat;
}

function mysql_delete_category(PDO $pdo, string $code): bool
{
    mysql_ensure_categories_table($pdo);
    $stmt = $pdo->prepare('UPDATE categories SET is_active = 0 WHERE code = ? OR parent_code = ?');
    $stmt->execute([$code, $code]);
    return true;
}

function mysql_delete_product(PDO $pdo, int $id): bool
{
    $hasSales = $pdo->prepare('SELECT id FROM invoice_items WHERE product_id = ? LIMIT 1');
    $hasSales->execute([$id]);
    if ($hasSales->fetch()) {
        $upd = $pdo->prepare('UPDATE products SET is_active = 0 WHERE id = ?');
        $upd->execute([$id]);
        return true;
    }
    $delInv = $pdo->prepare('DELETE FROM branch_inventory WHERE product_id = ?');
    $delInv->execute([$id]);
    $del = $pdo->prepare('DELETE FROM products WHERE id = ?');
    $del->execute([$id]);
    return true;
}

function mysql_commit_stock_opening(PDO $pdo, array $payload): array
{
    $branchId = (int)($payload['branch_id'] ?? 1);
    $items = (array)($payload['items'] ?? []);

    $isSqlite = is_sqlite_pdo($pdo);
    $invSql = $isSqlite
        ? 'INSERT INTO branch_inventory (branch_id, product_id, stock_qty)
           VALUES (?, ?, ?)
           ON CONFLICT(branch_id, product_id) DO UPDATE SET stock_qty = excluded.stock_qty'
        : 'INSERT INTO branch_inventory (branch_id, product_id, stock_qty)
           VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE stock_qty = VALUES(stock_qty)';

    $invStmt = $pdo->prepare($invSql);
    $costStmt = $pdo->prepare('UPDATE products SET cost_price = ? WHERE id = ?');
    $updatedCount = 0;

    $pdo->beginTransaction();
    try {
        foreach ($items as $item) {
            $productId = (int)($item['product_id'] ?? 0);
            if ($productId <= 0) continue;
            $stockQty = (float)($item['stock_qty'] ?? 0);
            $invStmt->execute([$branchId, $productId, $stockQty]);

            if (isset($item['cost_price']) && is_numeric($item['cost_price']) && (float)$item['cost_price'] >= 0) {
                $costStmt->execute([(float)$item['cost_price'], $productId]);
            }
            $updatedCount++;
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    return [
        'success' => true,
        'branch_id' => $branchId,
        'updated_count' => $updatedCount,
    ];
}

function mysql_update_product_prices(PDO $pdo, array $payload): array
{
    $items = (array)($payload['items'] ?? []);
    $sql = 'UPDATE products
            SET sale_price = :sale,
                cost_price = CASE WHEN :cost >= 0 THEN :cost ELSE cost_price END
            WHERE id = :id';
    $stmt = $pdo->prepare($sql);
    $updatedCount = 0;

    $pdo->beginTransaction();
    try {
        foreach ($items as $item) {
            $id = (int)($item['product_id'] ?? 0);
            if ($id <= 0) continue;
            $sale = round((float)($item['sale_price'] ?? 0), 2);
            $cost = isset($item['cost_price']) && is_numeric($item['cost_price'])
                ? round((float)$item['cost_price'], 2)
                : -1;
            $stmt->execute([
                ':sale' => $sale,
                ':cost' => $cost,
                ':id' => $id,
            ]);
            $updatedCount++;
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    return [
        'success' => true,
        'updated_count' => $updatedCount,
    ];
}

function mysql_update_product_tax_rates(PDO $pdo, array $payload): array
{
    $items = (array)($payload['items'] ?? []);
    $sql = 'UPDATE products SET tax_rate = :tax_rate WHERE id = :id';
    $stmt = $pdo->prepare($sql);
    $updatedCount = 0;

    $pdo->beginTransaction();
    try {
        foreach ($items as $item) {
            $id = (int)($item['product_id'] ?? 0);
            if ($id <= 0) continue;
            $taxRate = max(0, min(100, round((float)($item['tax_rate'] ?? 0), 2)));
            $stmt->execute([
                ':tax_rate' => $taxRate,
                ':id' => $id,
            ]);
            $updatedCount++;
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    return [
        'success' => true,
        'updated_count' => $updatedCount,
    ];
}

function mysql_get_customers(PDO $pdo, ?int $branchId = null, ?string $companyCode = null): array
{
    if ($branchId) {
        $stmt = $pdo->prepare(
            'SELECT id, branch_id, name, phone, cnic, ntn, is_walk_in
             FROM customers
             WHERE branch_id IS NULL OR branch_id = ?
             ORDER BY is_walk_in DESC, name ASC'
        );
        $stmt->execute([$branchId]);
        return array_map('cast_customer', $stmt->fetchAll());
    }
    if ($companyCode) {
        $stmt = $pdo->prepare(
            'SELECT id, branch_id, name, phone, cnic, ntn, is_walk_in
             FROM customers
             WHERE branch_id IN (SELECT id FROM branches WHERE company_code = ?)
             ORDER BY is_walk_in DESC, name ASC'
        );
        $stmt->execute([trim(strtoupper($companyCode))]);
        return array_map('cast_customer', $stmt->fetchAll());
    }
    $rows = $pdo->query(
        'SELECT id, branch_id, name, phone, cnic, ntn, is_walk_in
         FROM customers
         ORDER BY is_walk_in DESC, name ASC'
    )->fetchAll();
    return array_map('cast_customer', $rows);
}

function mysql_create_customer(PDO $pdo, array $input): array
{
    $now = date('Y-m-d H:i:s');
    $branchVal = !empty($input['branch_id']) ? (int)$input['branch_id'] : (!empty($input['branchId']) ? (int)$input['branchId'] : null);
    $stmt = $pdo->prepare(
        'INSERT INTO customers (branch_id, name, phone, cnic, ntn, is_walk_in, created_at)
         VALUES (?, ?, ?, ?, ?, 0, ?)'
    );
    $stmt->execute([
        $branchVal,
        trim((string)$input['name']),
        trim((string)($input['phone'] ?? '')),
        trim((string)($input['cnic'] ?? '')),
        trim((string)($input['ntn'] ?? '')),
        $now,
    ]);
    $id = (int)$pdo->lastInsertId();
    $row = $pdo->prepare('SELECT id, branch_id, name, phone, cnic, ntn, is_walk_in FROM customers WHERE id = ?');
    $row->execute([$id]);
    return cast_customer($row->fetch());
}

function mysql_update_customer(PDO $pdo, int $id, array $input): array
{
    $stmt = $pdo->prepare(
        'UPDATE customers
         SET branch_id = ?, name = ?, phone = ?, cnic = ?, ntn = ?
         WHERE id = ?'
    );
    $stmt->execute([
        !empty($input['branch_id']) ? (int)$input['branch_id'] : null,
        trim((string)$input['name']),
        trim((string)($input['phone'] ?? '')),
        trim((string)($input['cnic'] ?? '')),
        trim((string)($input['ntn'] ?? '')),
        $id,
    ]);
    $row = $pdo->prepare('SELECT id, branch_id, name, phone, cnic, ntn, is_walk_in FROM customers WHERE id = ?');
    $row->execute([$id]);
    return cast_customer($row->fetch());
}

function mysql_delete_customer(PDO $pdo, int $id): bool
{
    $stmt = $pdo->prepare('SELECT is_walk_in FROM customers WHERE id = ?');
    $stmt->execute([$id]);
    $cust = $stmt->fetch();
    if (!$cust || (int)$cust['is_walk_in'] === 1) {
        return false;
    }
    $del = $pdo->prepare('DELETE FROM customers WHERE id = ?');
    $del->execute([$id]);
    return true;
}

function mysql_get_dashboard_summary(PDO $pdo, ?int $branchId, string $fromDate, string $toDate, int $limit = 15, ?string $companyCode = null): array
{
    ensure_branches_company_column($pdo);
    $cleanCompany = $companyCode ? strtoupper(trim($companyCode)) : '';
    $where = ['i.invoice_date >= ?', 'i.invoice_date <= ?'];
    $params = [$fromDate, $toDate];
    if ($branchId) {
        $where[] = 'i.branch_id = ?';
        $params[] = $branchId;
    } elseif ($cleanCompany !== '') {
        $where[] = 'i.branch_id IN (SELECT id FROM branches WHERE UPPER(company_code) = ?)';
        $params[] = $cleanCompany;
    }
    $whereSql = implode(' AND ', $where);

    $aggStmt = $pdo->prepare(
        "SELECT
           COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.total_amount ELSE -i.total_amount END), 0) AS total_sale,
           COUNT(CASE WHEN i.invoice_type = 'SALE' THEN 1 END) AS total_invoices,
           COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.cash_amount ELSE -i.cash_amount END), 0) AS cash_received,
           COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.card_amount ELSE -i.card_amount END), 0) AS card_received,
           COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.bank_amount ELSE -i.bank_amount END), 0) AS bank_received,
           COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.tax_total ELSE -i.tax_total END), 0) AS tax_collected,
           COUNT(CASE WHEN i.fbr_status = 'SUBMITTED' THEN 1 END) AS fbr_submitted,
           COALESCE(SUM(CASE WHEN i.invoice_type = 'RETURN' THEN i.total_amount ELSE 0 END), 0) AS total_returns
         FROM invoices i
         WHERE {$whereSql}"
    );
    $aggStmt->execute($params);
    $agg = $aggStmt->fetch();

    if ($branchId) {
        $pendStmt = $pdo->prepare("SELECT COUNT(*) FROM invoices WHERE branch_id = ? AND fbr_status IN ('PENDING', 'FAILED')");
        $pendStmt->execute([$branchId]);
    } elseif ($cleanCompany !== '') {
        $pendStmt = $pdo->prepare("SELECT COUNT(*) FROM invoices WHERE branch_id IN (SELECT id FROM branches WHERE UPPER(company_code) = ?) AND fbr_status IN ('PENDING', 'FAILED')");
        $pendStmt->execute([$cleanCompany]);
    } else {
        $pendStmt = $pdo->query("SELECT COUNT(*) FROM invoices WHERE fbr_status IN ('PENDING', 'FAILED')");
    }
    $pendingCount = (int)$pendStmt->fetchColumn();

    $bFilter = $branchId ? 'AND b.id = ?' : ($cleanCompany !== '' ? 'AND UPPER(b.company_code) = ?' : '');
    $bParams = [$fromDate, $toDate, $fromDate, $toDate];
    if ($branchId) {
        $bParams[] = $branchId;
    } elseif ($cleanCompany !== '') {
        $bParams[] = $cleanCompany;
    }
    $bStmt = $pdo->prepare(
        "SELECT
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
         WHERE b.is_active = 1 {$bFilter}
         GROUP BY b.id, b.name, b.display_name
         ORDER BY total_sale DESC, b.id ASC"
    );
    $bStmt->execute($bParams);
    $branchBreakdown = array_map(function (array $r): array {
        return [
            'branch_id' => (int)$r['branch_id'],
            'branch_name' => (string)$r['branch_name'],
            'display_name' => (string)$r['display_name'],
            'total_sale' => round_money((float)$r['total_sale']),
            'invoice_count' => (int)$r['invoice_count'],
            'fbr_pending' => (int)$r['fbr_pending'],
        ];
    }, $bStmt->fetchAll());

    $trendStmt = $pdo->prepare(
        "SELECT i.invoice_date, i.created_at, i.invoice_type, i.total_amount
         FROM invoices i
         WHERE {$whereSql}
         ORDER BY i.created_at ASC"
    );
    $trendStmt->execute($params);
    $singleDay = ($fromDate === $toDate);
    $trendMap = [];
    foreach ($trendStmt->fetchAll() as $row) {
        $label = $singleDay ? (substr((string)$row['created_at'], 11, 2) ?: '00') . ':00' : (string)$row['invoice_date'];
        if (!isset($trendMap[$label])) {
            $trendMap[$label] = ['label' => $label, 'sale_amount' => 0.0, 'invoice_count' => 0];
        }
        $delta = $row['invoice_type'] === 'SALE' ? (float)$row['total_amount'] : -(float)$row['total_amount'];
        $trendMap[$label]['sale_amount'] = round_money($trendMap[$label]['sale_amount'] + $delta);
        if ($row['invoice_type'] === 'SALE') {
            $trendMap[$label]['invoice_count'] += 1;
        }
    }
    $salesTrend = array_values($trendMap);

    if ($branchId) {
        $lowStmt = $pdo->prepare(
            'SELECT p.id AS product_id, p.sku, p.name, p.unit, COALESCE(bi.stock_qty, 0) AS stock_qty
             FROM products p
             LEFT JOIN branch_inventory bi ON bi.product_id = p.id AND bi.branch_id = ?
             WHERE p.is_active = 1
             ORDER BY stock_qty ASC, p.name ASC
             LIMIT 5'
        );
        $lowStmt->execute([$branchId]);
    } else {
        $lowStmt = $pdo->query(
            'SELECT p.id AS product_id, p.sku, p.name, p.unit, COALESCE(SUM(bi.stock_qty), 0) AS stock_qty
             FROM products p
             LEFT JOIN branch_inventory bi ON bi.product_id = p.id
             WHERE p.is_active = 1
             GROUP BY p.id, p.sku, p.name, p.unit
             ORDER BY stock_qty ASC, p.name ASC
             LIMIT 5'
        );
    }
    $lowStockItems = array_map(function (array $r): array {
        return [
            'product_id' => (int)$r['product_id'],
            'sku' => (string)$r['sku'],
            'name' => (string)$r['name'],
            'unit' => (string)$r['unit'],
            'stock_qty' => (float)$r['stock_qty'],
        ];
    }, $lowStmt->fetchAll());

    $safeLimit = max(1, (int)$limit);
    $recStmt = $pdo->prepare(
        "SELECT i.*, b.name AS branch_name, b.display_name AS branch_display_name,
                orig.invoice_no AS original_invoice_no
         FROM invoices i
         JOIN branches b ON b.id = i.branch_id
         LEFT JOIN invoices orig ON orig.id = i.original_invoice_id
         WHERE {$whereSql}
         ORDER BY i.created_at DESC, i.id DESC
         LIMIT {$safeLimit}"
    );
    $recStmt->execute($params);
    $recent = array_map('cast_invoice', $recStmt->fetchAll());

    $totalSale = round_money((float)$agg['total_sale']);
    $totalInv = (int)$agg['total_invoices'];
    $avgTicket = $totalInv > 0 ? round_money($totalSale / $totalInv) : 0.0;

    $settings = mysql_get_business_settings($pdo);
    $openingCash = 0.0;
    $prevStmt = $pdo->prepare(
        'SELECT counted_cash FROM day_closings WHERE branch_id = ? AND closing_date < ? ORDER BY closing_date DESC LIMIT 1'
    );
    if ($branchId) {
        $prevStmt->execute([$branchId, $fromDate]);
        $prevRow = $prevStmt->fetch();
        $openingCash = $prevRow ? round_money((float)$prevRow['counted_cash']) : round_money((float)$settings['default_opening_cash']);
    } else {
        foreach ($branchBreakdown as $br) {
            $prevStmt->execute([(int)$br['branch_id'], $fromDate]);
            $prevRow = $prevStmt->fetch();
            $openingCash = round_money($openingCash + ($prevRow ? (float)$prevRow['counted_cash'] : (float)$settings['default_opening_cash']));
        }
    }

    if ($branchId) {
        $hStmt = $pdo->prepare('SELECT COUNT(*) FROM held_carts WHERE branch_id = ?');
        $hStmt->execute([$branchId]);
    } elseif ($cleanCompany !== '') {
        $hStmt = $pdo->prepare('SELECT COUNT(*) FROM held_carts WHERE branch_id IN (SELECT id FROM branches WHERE UPPER(company_code) = ?)');
        $hStmt->execute([$cleanCompany]);
    } else {
        $hStmt = $pdo->query('SELECT COUNT(*) FROM held_carts');
    }
    $heldCount = (int)$hStmt->fetchColumn();

    return [
        'total_sale' => $totalSale,
        'total_invoices' => $totalInv,
        'cash_received' => round_money((float)$agg['cash_received']),
        'card_received' => round_money((float)$agg['card_received']),
        'bank_received' => round_money((float)$agg['bank_received']),
        'tax_collected' => round_money((float)$agg['tax_collected']),
        'avg_ticket' => $avgTicket,
        'fbr_pending' => $pendingCount,
        'fbr_submitted' => (int)$agg['fbr_submitted'],
        'total_returns' => round_money((float)$agg['total_returns']),
        'opening_cash' => $openingCash,
        'held_carts_count' => $heldCount,
        'branch_breakdown' => $branchBreakdown,
        'sales_trend' => $salesTrend,
        'low_stock_items' => $lowStockItems,
        'recent_invoices' => $recent,
    ];
}

function mysql_get_sales_register(PDO $pdo, array $filters): array
{
    $where = ['1=1'];
    $params = [];

    if (!empty($filters['branchId'])) {
        $where[] = 'i.branch_id = ?';
        $params[] = (int)$filters['branchId'];
    } elseif (!empty($filters['companyCode'])) {
        $where[] = 'i.branch_id IN (SELECT id FROM branches WHERE company_code = ?)';
        $params[] = trim(strtoupper((string)$filters['companyCode']));
    }
    if (!empty($filters['fromDate'])) {
        $where[] = 'i.invoice_date >= ?';
        $params[] = (string)$filters['fromDate'];
    }
    if (!empty($filters['toDate'])) {
        $where[] = 'i.invoice_date <= ?';
        $params[] = (string)$filters['toDate'];
    }
    if (!empty($filters['fbrStatus']) && $filters['fbrStatus'] !== 'ALL') {
        $where[] = 'i.fbr_status = ?';
        $params[] = (string)$filters['fbrStatus'];
    }
    if (!empty($filters['paymentMode']) && $filters['paymentMode'] !== 'ALL') {
        $where[] = 'i.payment_mode = ?';
        $params[] = (string)$filters['paymentMode'];
    }
    if (!empty($filters['invoiceType']) && $filters['invoiceType'] !== 'ALL') {
        $where[] = 'i.invoice_type = ?';
        $params[] = (string)$filters['invoiceType'];
    }
    if (!empty($filters['search']) && trim((string)$filters['search']) !== '') {
        $q = '%' . trim((string)$filters['search']) . '%';
        $where[] = '(i.invoice_no LIKE ? OR i.fbr_invoice_no LIKE ? OR i.customer_name LIKE ? OR i.usin LIKE ?)';
        array_push($params, $q, $q, $q, $q);
    }

    $whereSql = implode(' AND ', $where);
    $sumStmt = $pdo->prepare(
        "SELECT
           COUNT(*) AS total_count,
           COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.total_amount ELSE -i.total_amount END), 0) AS net_sale,
           COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.cash_amount ELSE -i.cash_amount END), 0) AS cash_received,
           COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.card_amount ELSE -i.card_amount END), 0) AS card_received,
           COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.bank_amount ELSE -i.bank_amount END), 0) AS bank_received,
           COALESCE(SUM(CASE WHEN i.fbr_status IN ('PENDING', 'FAILED') THEN 1 ELSE 0 END), 0) AS pending_count
         FROM invoices i
         WHERE {$whereSql}"
    );
    $sumStmt->execute($params);
    $sum = $sumStmt->fetch();

    $limit = max(1, (int)($filters['limit'] ?? 100));
    $offset = max(0, (int)($filters['offset'] ?? 0));

    $listStmt = $pdo->prepare(
        "SELECT i.*, b.name AS branch_name, b.display_name AS branch_display_name,
                orig.invoice_no AS original_invoice_no
         FROM invoices i
         JOIN branches b ON b.id = i.branch_id
         LEFT JOIN invoices orig ON orig.id = i.original_invoice_id
         WHERE {$whereSql}
         ORDER BY i.created_at DESC, i.id DESC
         LIMIT {$limit} OFFSET {$offset}"
    );
    $listStmt->execute($params);
    $invoices = array_map('cast_invoice', $listStmt->fetchAll());

    return [
        'invoices' => $invoices,
        'totalCount' => (int)$sum['total_count'],
        'totals' => [
            'netSale' => round_money((float)$sum['net_sale']),
            'cashReceived' => round_money((float)$sum['cash_received']),
            'cardReceived' => round_money((float)$sum['card_received']),
            'bankReceived' => round_money((float)$sum['bank_received']),
            'pendingCount' => (int)$sum['pending_count'],
        ],
    ];
}

function mysql_get_invoice_detail(PDO $pdo, $identifier): ?array
{
    $byId = is_int($identifier) || preg_match('/^\d+$/', (string)$identifier);
    $sql = 'SELECT i.*, b.name AS branch_name, b.display_name AS branch_display_name,
                   orig.invoice_no AS original_invoice_no
            FROM invoices i
            JOIN branches b ON b.id = i.branch_id
            LEFT JOIN invoices orig ON orig.id = i.original_invoice_id
            WHERE ' . ($byId ? 'i.id = ?' : 'i.invoice_no = ?');
    $stmt = $pdo->prepare($sql);
    $stmt->execute([$byId ? (int)$identifier : trim((string)$identifier)]);
    $row = $stmt->fetch();
    if (!$row) return null;

    $invoice = cast_invoice($row);

    $itemsStmt = $pdo->prepare('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id ASC');
    $itemsStmt->execute([$invoice['id']]);
    $items = array_map('cast_invoice_item', $itemsStmt->fetchAll());

    $retStmt = $pdo->prepare(
        "SELECT ii.product_id, SUM(ii.quantity) AS returned_qty
         FROM invoice_items ii
         JOIN invoices ret ON ret.id = ii.invoice_id
         WHERE ret.original_invoice_id = ? AND ret.invoice_type = 'RETURN'
         GROUP BY ii.product_id"
    );
    $retStmt->execute([$invoice['id']]);
    $returned = [];
    foreach ($retStmt->fetchAll() as $r) {
        $returned[(string)(int)$r['product_id']] = (float)$r['returned_qty'];
    }

    $invoice['items'] = $items;
    $invoice['returned_quantities'] = (object)$returned;
    $invoice['fbr_qr_payload'] = build_fbr_qr_payload($invoice);
    return $invoice;
}

function mysql_submit_invoice_to_fbr(PDO $pdo, int $invoiceId, bool $simulateOffline = false): array
{
    $detail = mysql_get_invoice_detail($pdo, $invoiceId);
    if (!$detail) {
        throw new RuntimeException("Invoice {$invoiceId} not found");
    }

    $termStmt = $pdo->prepare('SELECT * FROM pos_terminals WHERE id = ?');
    $termStmt->execute([$detail['terminal_id']]);
    $terminal = $termStmt->fetch();
    if (!$terminal) {
        throw new RuntimeException('POS Terminal not found');
    }

    $customer = null;
    if ($detail['customer_id']) {
        $cStmt = $pdo->prepare('SELECT * FROM customers WHERE id = ?');
        $cStmt->execute([$detail['customer_id']]);
        $customer = $cStmt->fetch() ?: null;
    }

    $refUsin = null;
    if ($detail['original_invoice_id']) {
        $oStmt = $pdo->prepare('SELECT usin FROM invoices WHERE id = ?');
        $oStmt->execute([$detail['original_invoice_id']]);
        $refUsin = $oStmt->fetchColumn() ?: null;
    }

    $pctCodesByProductId = [];
    try {
        ensure_products_hs_code_column($pdo);
        $productIds = array_values(array_unique(array_filter(array_map(static function (array $it): int {
            return (int)($it['product_id'] ?? 0);
        }, $detail['items']))));
        if (!empty($productIds)) {
            $placeholders = implode(',', array_fill(0, count($productIds), '?'));
            $pStmt = $pdo->prepare("SELECT id, hs_code FROM products WHERE id IN ({$placeholders})");
            $pStmt->execute($productIds);
            foreach ($pStmt->fetchAll() as $pRow) {
                if (!empty($pRow['hs_code'])) {
                    $pctCodesByProductId[(int)$pRow['id']] = (string)$pRow['hs_code'];
                }
            }
        }
    } catch (Throwable $e) {}

    $payload = build_fbr_invoice_payload(
        $detail,
        $detail['items'],
        (string)$terminal['fbr_pos_id'],
        (string)($customer['phone'] ?? ''),
        (string)($customer['cnic'] ?? ''),
        (string)($customer['ntn'] ?? ''),
        $refUsin ? (string)$refUsin : null,
        $pctCodesByProductId
    );

    $res = dispatch_to_fbr((string)$terminal['fbr_mode'], (string)$terminal['fbr_token'], $payload, $simulateOffline);
    $now = date('Y-m-d H:i:s');

    $pdo->beginTransaction();
    try {
        $pdo->prepare(
            'INSERT INTO fbr_sync_logs (
               invoice_id, invoice_no, usin, fbr_pos_id, mode, http_status, success,
               fbr_invoice_no, error_message, request_payload, response_payload, created_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $detail['id'],
            $detail['invoice_no'],
            $detail['usin'],
            (string)$terminal['fbr_pos_id'],
            (string)$terminal['fbr_mode'],
            $res['httpStatus'],
            $res['success'] ? 1 : 0,
            $res['fbrInvoiceNo'],
            $res['errorMessage'],
            json_encode($res['requestPayload']),
            (string)$res['responsePayload'],
            $now,
        ]);

        if ($res['success']) {
            $pdo->prepare(
                "UPDATE invoices
                 SET fbr_status = 'SUBMITTED', fbr_invoice_no = ?, fbr_pos_id = ?, fbr_error = NULL, fbr_submitted_at = ?
                 WHERE id = ?"
            )->execute([$res['fbrInvoiceNo'], (string)$terminal['fbr_pos_id'], $now, $detail['id']]);
        } else {
            $nextStatus = ($res['httpStatus'] === null || $res['httpStatus'] >= 500) ? 'PENDING' : 'FAILED';
            $pdo->prepare(
                'UPDATE invoices SET fbr_status = ?, fbr_pos_id = ?, fbr_error = ? WHERE id = ?'
            )->execute([$nextStatus, (string)$terminal['fbr_pos_id'], $res['errorMessage'], $detail['id']]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }

    return mysql_get_invoice_detail($pdo, $invoiceId);
}

function mysql_sync_pending_fbr_invoices(PDO $pdo, ?int $branchId = null): array
{
    if ($branchId) {
        $stmt = $pdo->prepare("SELECT id FROM invoices WHERE branch_id = ? AND fbr_status IN ('PENDING', 'FAILED') ORDER BY id ASC");
        $stmt->execute([$branchId]);
    } else {
        $stmt = $pdo->query("SELECT id FROM invoices WHERE fbr_status IN ('PENDING', 'FAILED') ORDER BY id ASC");
    }
    $ids = $stmt->fetchAll(PDO::FETCH_COLUMN);

    $succeeded = 0;
    $failed = 0;
    foreach ($ids as $id) {
        $updated = mysql_submit_invoice_to_fbr($pdo, (int)$id, false);
        if ($updated['fbr_status'] === 'SUBMITTED') {
            $succeeded++;
        } else {
            $failed++;
        }
    }

    return ['attempted' => count($ids), 'succeeded' => $succeeded, 'failed' => $failed];
}

function mysql_create_sale(PDO $pdo, array $input): array
{
    if (empty($input['items']) || !is_array($input['items'])) {
        throw new RuntimeException('At least one item is required to create a sale');
    }

    $branchId = (int)($input['branchId'] ?? 0);
    $invoiceDate = date('Y-m-d');
    $createdAt = date('Y-m-d H:i:s');

    $isSqlite = is_sqlite_pdo($pdo);
    $forUpdate = $isSqlite ? '' : ' FOR UPDATE';
    $pdo->beginTransaction();
    try {
        if (!empty($input['terminalId'])) {
            $tStmt = $pdo->prepare("SELECT * FROM pos_terminals WHERE id = ? AND branch_id = ? AND is_active = 1{$forUpdate}");
            $tStmt->execute([(int)$input['terminalId'], $branchId]);
        } else {
            $tStmt = $pdo->prepare("SELECT * FROM pos_terminals WHERE branch_id = ? AND is_active = 1 ORDER BY id ASC LIMIT 1{$forUpdate}");
            $tStmt->execute([$branchId]);
        }
        $terminal = $tStmt->fetch();
        if (!$terminal) {
            throw new RuntimeException('Active POS terminal not found for selected branch');
        }

        $bStmt = $pdo->prepare('SELECT * FROM branches WHERE id = ? AND is_active = 1');
        $bStmt->execute([$branchId]);
        $branch = $bStmt->fetch();
        if (!$branch) {
            throw new RuntimeException('Selected branch not found');
        }

        $customerId = !empty($input['customerId']) ? (int)$input['customerId'] : null;
        $customerName = trim((string)($input['customerName'] ?? ''));
        if ($customerId) {
            $cStmt = $pdo->prepare('SELECT id, name FROM customers WHERE id = ?');
            $cStmt->execute([$customerId]);
            $cust = $cStmt->fetch();
            if ($cust) {
                $customerName = (string)$cust['name'];
            }
        } else {
            $wStmt = $pdo->prepare('SELECT id, name FROM customers WHERE branch_id = ? AND is_walk_in = 1 LIMIT 1');
            $wStmt->execute([$branchId]);
            $walkIn = $wStmt->fetch();
            if ($walkIn) {
                $customerId = (int)$walkIn['id'];
                if ($customerName === '') $customerName = (string)$walkIn['name'];
            }
        }
        if ($customerName === '') {
            $customerName = "Walk-in (Cash) Customer ( {$branch['name']} )";
        }

        $seq = (int)$terminal['next_sequence'];
        $pdo->prepare('UPDATE pos_terminals SET next_sequence = next_sequence + 1 WHERE id = ?')->execute([(int)$terminal['id']]);

        $invoiceNo = "{$terminal['invoice_prefix']}-{$seq}";
        $usin = "{$terminal['invoice_prefix']}-" . str_replace('-', '', $invoiceDate) . '-' . str_pad((string)$seq, 4, '0', STR_PAD_LEFT);

        $prodStmt = $pdo->prepare('SELECT * FROM products WHERE id = ? AND is_active = 1');
        $computedItems = [];
        $subtotal = 0.0;
        $itemDiscountSum = 0.0;
        $taxTotal = 0.0;

        foreach ($input['items'] as $reqItem) {
            $qty = (float)($reqItem['quantity'] ?? 0);
            if ($qty <= 0) {
                throw new RuntimeException('Item quantity must be greater than zero');
            }
            $prodStmt->execute([(int)$reqItem['productId']]);
            $product = $prodStmt->fetch();
            if (!$product) {
                throw new RuntimeException("Product {$reqItem['productId']} not found");
            }

            $unitPrice = round_money(isset($reqItem['unitPrice']) ? (float)$reqItem['unitPrice'] : (float)$product['sale_price']);
            $gross = round_money($unitPrice * $qty);
            $discountAmt = round_money(max(0.0, min($gross, (float)($reqItem['discountAmount'] ?? 0))));
            $netSale = round_money($gross - $discountAmt);
            $taxRate = isset($reqItem['taxRate']) ? (float)$reqItem['taxRate'] : (float)$product['tax_rate'];
            $taxCharged = round_money(($netSale * $taxRate) / 100);
            $lineTotal = round_money($netSale + $taxCharged);

            $subtotal = round_money($subtotal + $gross);
            $itemDiscountSum = round_money($itemDiscountSum + $discountAmt);
            $taxTotal = round_money($taxTotal + $taxCharged);

            $computedItems[] = [
                'productId' => (int)$product['id'],
                'sku' => (string)$product['sku'],
                'name' => (string)$product['name'],
                'quantity' => $qty,
                'unitPrice' => $unitPrice,
                'discountAmount' => $discountAmt,
                'taxRate' => $taxRate,
                'taxCharged' => $taxCharged,
                'lineTotal' => $lineTotal,
            ];
        }

        $extraDiscount = round_money(max(0.0, (float)($input['invoiceDiscount'] ?? $input['discountTotal'] ?? 0)));
        $discountTotal = round_money($itemDiscountSum + $extraDiscount);
        $totalAmount = round_money(max(0.0, $subtotal - $discountTotal + $taxTotal));

        $paymentMode = (string)($input['paymentMode'] ?? 'CASH');
        $cashAmount = 0.0;
        $cardAmount = 0.0;
        $bankAmount = 0.0;
        $tenderedAmount = round_money((float)($input['tenderedAmount'] ?? $totalAmount));
        $changeAmount = 0.0;

        if ($paymentMode === 'CASH') {
            $cashAmount = $totalAmount;
            if ($tenderedAmount < $totalAmount) $tenderedAmount = $totalAmount;
            $changeAmount = round_money(max(0.0, $tenderedAmount - $totalAmount));
        } elseif ($paymentMode === 'CARD') {
            $cardAmount = $totalAmount;
            $tenderedAmount = $totalAmount;
        } elseif ($paymentMode === 'BANK') {
            $bankAmount = $totalAmount;
            $tenderedAmount = $totalAmount;
        } else {
            $cashAmount = round_money(max(0.0, (float)($input['cashAmount'] ?? $input['splitCash'] ?? 0)));
            $cardAmount = round_money(max(0.0, (float)($input['cardAmount'] ?? $input['splitCard'] ?? 0)));
            $bankAmount = round_money(max(0.0, (float)($input['bankAmount'] ?? $input['splitBank'] ?? 0)));
            $paid = round_money($cashAmount + $cardAmount + $bankAmount);
            if ($paid < $totalAmount) {
                $cashAmount = round_money($cashAmount + ($totalAmount - $paid));
            }
            $tenderedAmount = round_money($cashAmount + $cardAmount + $bankAmount);
        }

        $pdo->prepare(
            "INSERT INTO invoices (
               invoice_no, usin, invoice_type, original_invoice_id, branch_id, terminal_id,
               customer_id, customer_name, user_id, cashier_name, invoice_date, created_at,
               subtotal, discount_total, tax_total, total_amount, payment_mode,
               cash_amount, card_amount, bank_amount, tendered_amount, change_amount,
               fbr_status, fbr_invoice_no, fbr_pos_id, fbr_error, fbr_submitted_at, notes
             ) VALUES (?, ?, 'SALE', NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', NULL, ?, NULL, NULL, ?)"
        )->execute([
            $invoiceNo,
            $usin,
            $branchId,
            (int)$terminal['id'],
            $customerId,
            $customerName,
            !empty($input['userId']) ? (int)$input['userId'] : null,
            trim((string)($input['cashierName'] ?? 'POS Cashier')) ?: 'POS Cashier',
            $invoiceDate,
            $createdAt,
            $subtotal,
            $discountTotal,
            $taxTotal,
            $totalAmount,
            $paymentMode,
            $cashAmount,
            $cardAmount,
            $bankAmount,
            $tenderedAmount,
            $changeAmount,
            (string)$terminal['fbr_pos_id'],
            trim((string)($input['notes'] ?? '')),
        ]);

        $newInvoiceId = (int)$pdo->lastInsertId();

        $itemStmt = $pdo->prepare(
            'INSERT INTO invoice_items (
               invoice_id, product_id, sku, item_name, quantity, unit_price, discount_amount,
               tax_rate, tax_charged, line_total
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $invUpdateSql = $isSqlite
            ? 'INSERT INTO branch_inventory (branch_id, product_id, stock_qty)
               VALUES (?, ?, ?)
               ON CONFLICT(branch_id, product_id) DO UPDATE SET stock_qty = branch_inventory.stock_qty + excluded.stock_qty'
            : 'INSERT INTO branch_inventory (branch_id, product_id, stock_qty)
               VALUES (?, ?, ?)
               ON DUPLICATE KEY UPDATE stock_qty = stock_qty + VALUES(stock_qty)';
        $invUpdateStmt = $pdo->prepare($invUpdateSql);

        foreach ($computedItems as $ci) {
            $itemStmt->execute([
                $newInvoiceId,
                $ci['productId'],
                $ci['sku'],
                $ci['name'],
                $ci['quantity'],
                $ci['unitPrice'],
                $ci['discountAmount'],
                $ci['taxRate'],
                $ci['taxCharged'],
                $ci['lineTotal'],
            ]);
            $invUpdateStmt->execute([$branchId, $ci['productId'], -$ci['quantity']]);
        }

        if (!empty($input['heldCartId'])) {
            $pdo->prepare('DELETE FROM held_carts WHERE id = ?')->execute([(int)$input['heldCartId']]);
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }

    return mysql_submit_invoice_to_fbr($pdo, $newInvoiceId, !empty($input['simulateFbrOffline']));
}

function mysql_create_sales_return(PDO $pdo, array $input): array
{
    if (empty($input['items']) || !is_array($input['items'])) {
        throw new RuntimeException('Select at least one item to return');
    }

    $orig = mysql_get_invoice_detail($pdo, (int)($input['originalInvoiceId'] ?? 0));
    if (!$orig) {
        throw new RuntimeException('Original invoice not found');
    }
    if ($orig['invoice_type'] !== 'SALE') {
        throw new RuntimeException('Returns can only be processed against a SALE invoice');
    }

    $invoiceDate = date('Y-m-d');
    $createdAt = date('Y-m-d H:i:s');

    $isSqlite = is_sqlite_pdo($pdo);
    $forUpdate = $isSqlite ? '' : ' FOR UPDATE';
    $pdo->beginTransaction();
    try {
        $tStmt = $pdo->prepare("SELECT * FROM pos_terminals WHERE id = ?{$forUpdate}");
        $tStmt->execute([$orig['terminal_id']]);
        $terminal = $tStmt->fetch();
        if (!$terminal) {
            throw new RuntimeException('POS terminal not found');
        }

        $seq = (int)$terminal['next_sequence'];
        $pdo->prepare('UPDATE pos_terminals SET next_sequence = next_sequence + 1 WHERE id = ?')->execute([(int)$terminal['id']]);

        $invoiceNo = "{$terminal['invoice_prefix']}-{$seq}-RET";
        $usin = "{$terminal['invoice_prefix']}-" . str_replace('-', '', $invoiceDate) . '-' . str_pad((string)$seq, 4, '0', STR_PAD_LEFT) . '-R';

        $origItemsByProd = [];
        foreach ($orig['items'] as $oi) {
            $origItemsByProd[(int)$oi['product_id']] = $oi;
        }
        $returnedMap = (array)$orig['returned_quantities'];

        $subtotal = 0.0;
        $discountTotal = 0.0;
        $taxTotal = 0.0;
        $totalAmount = 0.0;
        $lineRecords = [];

        foreach ($input['items'] as $reqItem) {
            $pid = (int)$reqItem['productId'];
            $qty = (float)($reqItem['quantity'] ?? 0);
            if ($qty <= 0) {
                throw new RuntimeException('Return quantity must be greater than zero');
            }
            if (!isset($origItemsByProd[$pid])) {
                throw new RuntimeException("Product {$pid} is not part of original invoice");
            }
            $origItem = $origItemsByProd[$pid];
            $alreadyReturned = (float)($returnedMap[(string)$pid] ?? 0);
            $maxReturnable = round_money((float)$origItem['quantity'] - $alreadyReturned);
            if ($qty > $maxReturnable) {
                throw new RuntimeException(
                    "Cannot return {$qty} of \"{$origItem['item_name']}\". Remaining returnable qty: {$maxReturnable}"
                );
            }

            $ratio = $qty / (float)$origItem['quantity'];
            $lineGross = round_money((float)$origItem['unit_price'] * $qty);
            $lineDiscount = round_money((float)$origItem['discount_amount'] * $ratio);
            $lineTax = round_money((float)$origItem['tax_charged'] * $ratio);
            $lineTotal = round_money($lineGross - $lineDiscount + $lineTax);

            $subtotal = round_money($subtotal + $lineGross);
            $discountTotal = round_money($discountTotal + $lineDiscount);
            $taxTotal = round_money($taxTotal + $lineTax);
            $totalAmount = round_money($totalAmount + $lineTotal);

            $lineRecords[] = [
                'productId' => $pid,
                'sku' => (string)$origItem['sku'],
                'itemName' => (string)$origItem['item_name'],
                'quantity' => $qty,
                'unitPrice' => (float)$origItem['unit_price'],
                'discountAmount' => $lineDiscount,
                'taxRate' => (float)$origItem['tax_rate'],
                'taxCharged' => $lineTax,
                'lineTotal' => $lineTotal,
            ];
        }

        $refundMode = (string)($input['refundMode'] ?? 'CASH');
        $cashAmount = $refundMode === 'CASH' ? $totalAmount : 0.0;
        $cardAmount = $refundMode === 'CARD' ? $totalAmount : 0.0;
        $bankAmount = $refundMode === 'BANK' ? $totalAmount : 0.0;

        $pdo->prepare(
            "INSERT INTO invoices (
               invoice_no, usin, invoice_type, original_invoice_id, branch_id, terminal_id,
               customer_id, customer_name, user_id, cashier_name, invoice_date, created_at,
               subtotal, discount_total, tax_total, total_amount, payment_mode,
               cash_amount, card_amount, bank_amount, tendered_amount, change_amount,
               fbr_status, fbr_invoice_no, fbr_pos_id, fbr_error, fbr_submitted_at, notes
             ) VALUES (?, ?, 'RETURN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'PENDING', NULL, ?, NULL, NULL, ?)"
        )->execute([
            $invoiceNo,
            $usin,
            $orig['id'],
            $orig['branch_id'],
            (int)$terminal['id'],
            $orig['customer_id'],
            $orig['customer_name'],
            !empty($input['userId']) ? (int)$input['userId'] : null,
            trim((string)($input['cashierName'] ?? 'POS Cashier')) ?: 'POS Cashier',
            $invoiceDate,
            $createdAt,
            $subtotal,
            $discountTotal,
            $taxTotal,
            $totalAmount,
            $refundMode,
            $cashAmount,
            $cardAmount,
            $bankAmount,
            $totalAmount,
            (string)$terminal['fbr_pos_id'],
            trim((string)($input['reason'] ?? 'Customer Return')),
        ]);

        $newReturnId = (int)$pdo->lastInsertId();

        $itemStmt = $pdo->prepare(
            'INSERT INTO invoice_items (
               invoice_id, product_id, sku, item_name, quantity, unit_price, discount_amount,
               tax_rate, tax_charged, line_total
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $invRestoreSql = $isSqlite
            ? 'INSERT INTO branch_inventory (branch_id, product_id, stock_qty)
               VALUES (?, ?, ?)
               ON CONFLICT(branch_id, product_id) DO UPDATE SET stock_qty = branch_inventory.stock_qty + excluded.stock_qty'
            : 'INSERT INTO branch_inventory (branch_id, product_id, stock_qty)
               VALUES (?, ?, ?)
               ON DUPLICATE KEY UPDATE stock_qty = stock_qty + VALUES(stock_qty)';
        $invRestoreStmt = $pdo->prepare($invRestoreSql);

        foreach ($lineRecords as $line) {
            $itemStmt->execute([
                $newReturnId,
                $line['productId'],
                $line['sku'],
                $line['itemName'],
                $line['quantity'],
                $line['unitPrice'],
                $line['discountAmount'],
                $line['taxRate'],
                $line['taxCharged'],
                $line['lineTotal'],
            ]);
            $invRestoreStmt->execute([$orig['branch_id'], $line['productId'], $line['quantity']]);
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }

    return mysql_submit_invoice_to_fbr($pdo, $newReturnId, !empty($input['simulateFbrOffline']));
}

function mysql_hold_cart(PDO $pdo, array $input): array
{
    if (empty($input['items']) || !is_array($input['items'])) {
        throw new RuntimeException('Cannot hold an empty cart');
    }

    $now = date('Y-m-d H:i:s');
    $holdCode = 'HOLD-' . substr((string)(int)(microtime(true) * 1000), -6);
    $itemCount = 0;
    $itemsTotal = 0.0;
    foreach ($input['items'] as $i) {
        $q = (float)$i['quantity'];
        $itemCount += (int)$q;
        $net = max(0.0, (float)$i['unitPrice'] * $q - (float)($i['discountAmount'] ?? 0));
        $itemsTotal += $net * (1 + ((float)$i['taxRate']) / 100);
    }
    $discountTotal = round_money((float)($input['discountTotal'] ?? 0));
    $totalAmount = round_money(max(0.0, $itemsTotal - $discountTotal));

    $customerName = trim((string)($input['customerName'] ?? '')) ?: 'Walk-in Customer';
    $pdo->prepare(
        'INSERT INTO held_carts (
           hold_code, branch_id, customer_id, customer_name, user_id, cashier_name,
           items_json, discount_total, notes, total_amount, item_count, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )->execute([
        $holdCode,
        (int)$input['branchId'],
        !empty($input['customerId']) ? (int)$input['customerId'] : null,
        $customerName,
        !empty($input['userId']) ? (int)$input['userId'] : null,
        (string)($input['cashierName'] ?? 'Cashier'),
        json_encode($input['items']),
        $discountTotal,
        trim((string)($input['notes'] ?? '')),
        $totalAmount,
        $itemCount,
        $now,
    ]);

    $id = (int)$pdo->lastInsertId();
    $stmt = $pdo->prepare(
        'SELECT h.*, b.display_name AS branch_display_name
         FROM held_carts h
         JOIN branches b ON b.id = h.branch_id
         WHERE h.id = ?'
    );
    $stmt->execute([$id]);
    return cast_held_cart($stmt->fetch());
}

function mysql_get_held_cart(PDO $pdo, int $id): ?array
{
    $stmt = $pdo->prepare(
        'SELECT h.*, b.display_name AS branch_display_name
         FROM held_carts h
         JOIN branches b ON b.id = h.branch_id
         WHERE h.id = ?'
    );
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    return $row ? cast_held_cart($row) : null;
}

function mysql_list_held_carts(PDO $pdo, ?int $branchId = null, ?string $companyCode = null): array
{
    ensure_branches_company_column($pdo);
    if ($branchId) {
        $stmt = $pdo->prepare(
            'SELECT h.*, b.display_name AS branch_display_name
             FROM held_carts h
             JOIN branches b ON b.id = h.branch_id
             WHERE h.branch_id = ?
             ORDER BY h.created_at DESC, h.id DESC'
        );
        $stmt->execute([$branchId]);
        return array_map('cast_held_cart', $stmt->fetchAll());
    }
    $cleanCompany = $companyCode ? strtoupper(trim($companyCode)) : '';
    if ($cleanCompany !== '') {
        $stmt = $pdo->prepare(
            'SELECT h.*, b.display_name AS branch_display_name
             FROM held_carts h
             JOIN branches b ON b.id = h.branch_id
             WHERE UPPER(b.company_code) = ?
             ORDER BY h.created_at DESC, h.id DESC'
        );
        $stmt->execute([$cleanCompany]);
        return array_map('cast_held_cart', $stmt->fetchAll());
    }
    $rows = $pdo->query(
        'SELECT h.*, b.display_name AS branch_display_name
         FROM held_carts h
         JOIN branches b ON b.id = h.branch_id
         ORDER BY h.created_at DESC, h.id DESC'
    )->fetchAll();
    return array_map('cast_held_cart', $rows);
}

function mysql_delete_held_cart(PDO $pdo, int $id): void
{
    $pdo->prepare('DELETE FROM held_carts WHERE id = ?')->execute([$id]);
}

function mysql_get_day_closing_preview(PDO $pdo, int $branchId, string $closingDate, float $openingCash = 0.0): array
{
    $bStmt = $pdo->prepare('SELECT id, display_name FROM branches WHERE id = ?');
    $bStmt->execute([$branchId]);
    $branch = $bStmt->fetch();
    if (!$branch) {
        throw new RuntimeException('Branch not found');
    }

    $aggStmt = $pdo->prepare(
        "SELECT
           COALESCE(SUM(CASE WHEN invoice_type = 'SALE' THEN total_amount ELSE 0 END), 0) AS gross_sales,
           COUNT(CASE WHEN invoice_type = 'SALE' THEN 1 END) AS sales_count,
           COALESCE(SUM(CASE WHEN invoice_type = 'RETURN' THEN total_amount ELSE 0 END), 0) AS returns_total,
           COUNT(CASE WHEN invoice_type = 'RETURN' THEN 1 END) AS returns_count,
           COALESCE(SUM(CASE WHEN invoice_type = 'SALE' THEN cash_amount ELSE 0 END), 0) AS cash_sales,
           COALESCE(SUM(CASE WHEN invoice_type = 'RETURN' THEN cash_amount ELSE 0 END), 0) AS cash_refunds,
           COALESCE(SUM(CASE WHEN invoice_type = 'SALE' THEN card_amount ELSE -card_amount END), 0) AS card_sales,
           COALESCE(SUM(CASE WHEN invoice_type = 'SALE' THEN bank_amount ELSE -bank_amount END), 0) AS bank_sales
         FROM invoices
         WHERE branch_id = ? AND invoice_date = ?"
    );
    $aggStmt->execute([$branchId, $closingDate]);
    $agg = $aggStmt->fetch();

    $exStmt = $pdo->prepare(
        'SELECT dc.*, b.display_name AS branch_display_name
         FROM day_closings dc
         JOIN branches b ON b.id = dc.branch_id
         WHERE dc.branch_id = ? AND dc.closing_date = ?'
    );
    $exStmt->execute([$branchId, $closingDate]);
    $existing = $exStmt->fetch();

    $grossSales = round_money((float)$agg['gross_sales']);
    $returnsTotal = round_money((float)$agg['returns_total']);
    $netSales = round_money($grossSales - $returnsTotal);
    $cashSales = round_money((float)$agg['cash_sales']);
    $cashRefunds = round_money((float)$agg['cash_refunds']);
    $effectiveOpening = $existing ? (float)$existing['opening_cash'] : round_money($openingCash);
    $expectedCash = round_money($effectiveOpening + $cashSales - $cashRefunds);

    return [
        'branch_id' => (int)$branch['id'],
        'branch_display_name' => (string)$branch['display_name'],
        'closing_date' => $closingDate,
        'opening_cash' => $effectiveOpening,
        'gross_sales' => $grossSales,
        'sales_count' => (int)$agg['sales_count'],
        'returns_total' => $returnsTotal,
        'returns_count' => (int)$agg['returns_count'],
        'net_sales' => $netSales,
        'cash_sales' => $cashSales,
        'cash_refunds' => $cashRefunds,
        'card_sales' => round_money((float)$agg['card_sales']),
        'bank_sales' => round_money((float)$agg['bank_sales']),
        'expected_cash' => $expectedCash,
        'already_closed' => $existing ? cast_day_closing($existing) : null,
    ];
}

function mysql_submit_day_closing(PDO $pdo, array $input): array
{
    $branchId = (int)$input['branchId'];
    $closingDate = (string)$input['closingDate'];
    $openingCash = (float)($input['openingCash'] ?? 0);
    $preview = mysql_get_day_closing_preview($pdo, $branchId, $closingDate, $openingCash);
    if ($preview['already_closed'] !== null) {
        throw new RuntimeException("Day closing for {$closingDate} is already finalized.");
    }

    $now = date('Y-m-d H:i:s');
    $netCash = round_money($preview['cash_sales'] - $preview['cash_refunds']);
    $counted = round_money((float)$input['countedCash']);
    $variance = round_money($counted - $preview['expected_cash']);

    $pdo->prepare(
        'INSERT INTO day_closings (
           branch_id, closing_date, user_id, closed_by_name, opening_cash,
           gross_sales, returns_total, net_sales, cash_received, card_received, bank_received,
           expected_cash, counted_cash, variance, notes, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )->execute([
        $branchId,
        $closingDate,
        !empty($input['userId']) ? (int)$input['userId'] : null,
        trim((string)($input['closedByName'] ?? 'Manager')) ?: 'Manager',
        round_money($openingCash),
        $preview['gross_sales'],
        $preview['returns_total'],
        $preview['net_sales'],
        $netCash,
        $preview['card_sales'],
        $preview['bank_sales'],
        $preview['expected_cash'],
        $counted,
        $variance,
        trim((string)($input['notes'] ?? '')),
        $now,
    ]);

    $id = (int)$pdo->lastInsertId();
    $stmt = $pdo->prepare(
        'SELECT dc.*, b.display_name AS branch_display_name
         FROM day_closings dc
         JOIN branches b ON b.id = dc.branch_id
         WHERE dc.id = ?'
    );
    $stmt->execute([$id]);
    return cast_day_closing($stmt->fetch());
}

function mysql_list_day_closings(PDO $pdo, ?int $branchId = null): array
{
    if ($branchId) {
        $stmt = $pdo->prepare(
            'SELECT dc.*, b.display_name AS branch_display_name
             FROM day_closings dc
             JOIN branches b ON b.id = dc.branch_id
             WHERE dc.branch_id = ?
             ORDER BY dc.closing_date DESC, dc.id DESC'
        );
        $stmt->execute([$branchId]);
        return array_map('cast_day_closing', $stmt->fetchAll());
    }
    $rows = $pdo->query(
        'SELECT dc.*, b.display_name AS branch_display_name
         FROM day_closings dc
         JOIN branches b ON b.id = dc.branch_id
         ORDER BY dc.closing_date DESC, dc.id DESC'
    )->fetchAll();
    return array_map('cast_day_closing', $rows);
}

function mysql_get_reports_data(PDO $pdo, ?int $branchId, string $fromDate, string $toDate, ?string $companyCode = null): array
{
    $branchSql = $branchId
        ? 'AND i.branch_id = ?'
        : ($companyCode ? 'AND i.branch_id IN (SELECT id FROM branches WHERE company_code = ?)' : '');
    $baseParams = $branchId
        ? [$fromDate, $toDate, $branchId]
        : ($companyCode ? [$fromDate, $toDate, trim(strtoupper($companyCode))] : [$fromDate, $toDate]);

    $bWhere = $branchId
        ? 'AND b.id = ?'
        : ($companyCode ? 'AND b.company_code = ?' : '');
    $bStmt = $pdo->prepare(
        "SELECT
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
         WHERE b.is_active = 1 {$bWhere}
         GROUP BY b.id, b.display_name
         ORDER BY net_sales DESC"
    );
    $bStmt->execute($baseParams);
    $branchComparison = array_map(function (array $r): array {
        return [
            'branch_id' => (int)$r['branch_id'],
            'display_name' => (string)$r['display_name'],
            'invoice_count' => (int)$r['invoice_count'],
            'gross_sales' => round_money((float)$r['gross_sales']),
            'returns_total' => round_money((float)$r['returns_total']),
            'net_sales' => round_money((float)$r['net_sales']),
            'net_tax' => round_money((float)$r['net_tax']),
        ];
    }, $bStmt->fetchAll());

    $pStmt = $pdo->prepare(
        "SELECT
           ii.product_id,
           ii.sku,
           ii.item_name,
           SUM(CASE WHEN i.invoice_type = 'SALE' THEN ii.quantity ELSE -ii.quantity END) AS net_qty,
           SUM(CASE WHEN i.invoice_type = 'SALE' THEN ii.line_total ELSE -ii.line_total END) AS net_revenue,
           SUM(CASE WHEN i.invoice_type = 'SALE' THEN ii.tax_charged ELSE -ii.tax_charged END) AS net_tax
         FROM invoice_items ii
         JOIN invoices i ON i.id = ii.invoice_id
         WHERE i.invoice_date >= ? AND i.invoice_date <= ? {$branchSql}
         GROUP BY ii.product_id, ii.sku, ii.item_name
         ORDER BY net_revenue DESC
         LIMIT 20"
    );
    $pStmt->execute($baseParams);
    $topProducts = array_map(function (array $r): array {
        return [
            'product_id' => (int)$r['product_id'],
            'sku' => (string)$r['sku'],
            'item_name' => (string)$r['item_name'],
            'net_qty' => (float)$r['net_qty'],
            'net_revenue' => round_money((float)$r['net_revenue']),
            'net_tax' => round_money((float)$r['net_tax']),
        ];
    }, $pStmt->fetchAll());

    $tStmt = $pdo->prepare(
        "SELECT
           COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN (i.subtotal - i.discount_total) ELSE 0 END), 0) AS taxable_sales,
           COALESCE(SUM(CASE WHEN i.invoice_type = 'SALE' THEN i.tax_total ELSE 0 END), 0) AS output_tax,
           COALESCE(SUM(CASE WHEN i.invoice_type = 'RETURN' THEN (i.subtotal - i.discount_total) ELSE 0 END), 0) AS return_taxable,
           COALESCE(SUM(CASE WHEN i.invoice_type = 'RETURN' THEN i.tax_total ELSE 0 END), 0) AS return_tax
         FROM invoices i
         WHERE i.invoice_date >= ? AND i.invoice_date <= ? {$branchSql}"
    );
    $tStmt->execute($baseParams);
    $tax = $tStmt->fetch();

    if ($branchId) {
        $lStmt = $pdo->prepare(
            'SELECT l.* FROM fbr_sync_logs l JOIN invoices i ON i.id = l.invoice_id
             WHERE i.branch_id = ? ORDER BY l.created_at DESC, l.id DESC LIMIT 50'
        );
        $lStmt->execute([$branchId]);
    } else {
        $lStmt = $pdo->query('SELECT * FROM fbr_sync_logs ORDER BY created_at DESC, id DESC LIMIT 50');
    }
    $fbrLogs = array_map(function (array $r): array {
        $r['id'] = (int)$r['id'];
        $r['invoice_id'] = (int)$r['invoice_id'];
        $r['http_status'] = $r['http_status'] !== null ? (int)$r['http_status'] : null;
        $r['success'] = (int)$r['success'];
        return $r;
    }, $lStmt->fetchAll());

    $outputTax = round_money((float)$tax['output_tax']);
    $returnTax = round_money((float)$tax['return_tax']);

    return [
        'branchComparison' => $branchComparison,
        'topProducts' => $topProducts,
        'taxSummary' => [
            'taxable_sales' => round_money((float)$tax['taxable_sales']),
            'output_tax' => $outputTax,
            'return_taxable' => round_money((float)$tax['return_taxable']),
            'return_tax' => $returnTax,
            'net_tax_payable' => round_money($outputTax - $returnTax),
        ],
        'fbrLogs' => $fbrLogs,
    ];
}

function mysql_save_branch_and_terminal(PDO $pdo, array $input): array
{
    ensure_branches_company_column($pdo);
    $now = date('Y-m-d H:i:s');
    $branchId = !empty($input['branchId']) ? (int)$input['branchId'] : null;
    $terminalId = !empty($input['terminalId']) ? (int)$input['terminalId'] : null;

    $reqRole = strtoupper(trim((string)($input['requestingRole'] ?? '')));
    $reqUser = strtolower(trim((string)($input['requestingUser'] ?? '')));
    if (!$branchId && $reqRole !== '' && $reqRole !== 'SUPER_ADMIN' && $reqUser !== 'faisal' && $reqUser !== 'admin') {
        throw new RuntimeException('Unauthorized: Only Platform Super Admin (Faisal) is authorized to provision new branches.');
    }

    $branchCode = strtoupper(trim((string)($input['code'] ?? '')));
    $name = trim((string)($input['name'] ?? ''));
    if ($branchCode === '' || $name === '') {
        throw new RuntimeException('Branch code and outlet short name are required.');
    }

    $terminalCode = strtoupper(trim((string)($input['terminalCode'] ?? '')));
    if ($terminalCode === '') {
        $terminalCode = "TERM-{$branchCode}";
    }
    $invoicePrefix = strtoupper(trim((string)($input['invoicePrefix'] ?? '')));
    if ($invoicePrefix === '') {
        $invoicePrefix = "{$branchCode}-POS";
    }
    $fbrPosId = trim((string)($input['fbrPosId'] ?? ''));
    if ($fbrPosId === '') {
        $fbrPosId = '104521';
    }

    if ($branchId) {
        $dupB = $pdo->prepare('SELECT id FROM branches WHERE UPPER(code) = ? AND id != ?');
        $dupB->execute([$branchCode, $branchId]);
    } else {
        $dupB = $pdo->prepare('SELECT id FROM branches WHERE UPPER(code) = ?');
        $dupB->execute([$branchCode]);
    }
    if ($dupB->fetchColumn()) {
        throw new RuntimeException("Branch code \"{$branchCode}\" already exists. Please use a unique branch code.");
    }

    if ($terminalId) {
        $dupT = $pdo->prepare('SELECT id FROM pos_terminals WHERE UPPER(terminal_code) = ? AND id != ?');
        $dupT->execute([$terminalCode, $terminalId]);
    } else {
        $dupT = $pdo->prepare('SELECT id FROM pos_terminals WHERE UPPER(terminal_code) = ?');
        $dupT->execute([$terminalCode]);
    }
    if ($dupT->fetchColumn()) {
        throw new RuntimeException("Counter code \"{$terminalCode}\" already exists. Please enter a unique Counter Code.");
    }

    $companyCode = !empty($input['company_code']) ? trim((string)$input['company_code']) : 'SEASTONE';
    
    // Lookup company name for display_name
    $compName = 'SEASTONE RETAIL OUTLET';
    try {
        $cStmt = $pdo->prepare('SELECT business_name FROM companies WHERE company_code = ?');
        $cStmt->execute([$companyCode]);
        $fetched = $cStmt->fetchColumn();
        if ($fetched) {
            $compName = strtoupper(trim((string)$fetched));
        }
    } catch (Throwable $e) {}

    $displayName = $compName . ' ( ' . strtoupper($name) . ' )';

    $pdo->beginTransaction();
    try {
        if ($branchId) {
            $pdo->prepare(
                'UPDATE branches SET code = ?, name = ?, display_name = ?, address = ?, phone = ?, company_code = ? WHERE id = ?'
            )->execute([
                $branchCode,
                $name,
                $displayName,
                trim((string)($input['address'] ?? '')),
                trim((string)($input['phone'] ?? '')),
                $companyCode,
                $branchId,
            ]);
        } else {
            $pdo->prepare(
                'INSERT INTO branches (code, name, display_name, address, phone, company_code, is_active, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
            )->execute([
                $branchCode,
                $name,
                $displayName,
                trim((string)($input['address'] ?? '')),
                trim((string)($input['phone'] ?? '')),
                $companyCode,
                $now,
            ]);
            $branchId = (int)$pdo->lastInsertId();

            $pdo->prepare(
                'INSERT INTO customers (branch_id, name, phone, cnic, ntn, is_walk_in, created_at)
                 VALUES (?, ?, "", "", "", 1, ?)'
            )->execute([$branchId, "Walk-in (Cash) Customer ( {$name} )", $now]);

            $prodIds = $pdo->query('SELECT id FROM products')->fetchAll(PDO::FETCH_COLUMN);
            $invIgnoreSql = is_sqlite_pdo($pdo)
                ? 'INSERT OR IGNORE INTO branch_inventory (branch_id, product_id, stock_qty) VALUES (?, ?, 0)'
                : 'INSERT IGNORE INTO branch_inventory (branch_id, product_id, stock_qty) VALUES (?, ?, 0)';
            $invStmt = $pdo->prepare($invIgnoreSql);
            foreach ($prodIds as $pid) {
                $invStmt->execute([$branchId, (int)$pid]);
            }
        }

        if ($terminalId) {
            $pdo->prepare(
                'UPDATE pos_terminals
                 SET terminal_code = ?, invoice_prefix = ?, fbr_pos_id = ?, fbr_token = ?, fbr_mode = ?
                 WHERE id = ?'
            )->execute([
                $terminalCode,
                $invoicePrefix,
                $fbrPosId,
                trim((string)($input['fbrToken'] ?? '')),
                (string)($input['fbrMode'] ?? 'MOCK'),
                $terminalId,
            ]);
        } else {
            $pdo->prepare(
                'INSERT INTO pos_terminals (branch_id, terminal_code, invoice_prefix, next_sequence, fbr_pos_id, fbr_token, fbr_mode, is_active)
                 VALUES (?, ?, ?, 1, ?, ?, ?, 1)'
            )->execute([
                $branchId,
                $terminalCode,
                $invoicePrefix,
                $fbrPosId,
                trim((string)($input['fbrToken'] ?? '')),
                (string)($input['fbrMode'] ?? 'MOCK'),
            ]);
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }

    return mysql_get_branches_with_terminals($pdo);
}

function mysql_update_terminal_fbr(PDO $pdo, array $input): array
{
    ensure_branches_company_column($pdo);
    $terminalId = (int)($input['terminalId'] ?? 0);
    if ($terminalId <= 0) {
        throw new RuntimeException('Valid POS terminal ID is required.');
    }

    $stmt = $pdo->prepare(
        'SELECT t.id, b.company_code
         FROM pos_terminals t
         JOIN branches b ON b.id = t.branch_id
         WHERE t.id = ?'
    );
    $stmt->execute([$terminalId]);
    $row = $stmt->fetch();
    if (!$row) {
        throw new RuntimeException('POS Terminal not found.');
    }

    $reqRole = strtoupper(trim((string)($input['requestingRole'] ?? '')));
    $reqUser = strtolower(trim((string)($input['requestingUser'] ?? '')));
    $reqCompany = strtoupper(trim((string)($input['requestingCompany'] ?? '')));
    $isSuperAdmin = ($reqRole === 'SUPER_ADMIN' || $reqUser === 'faisal' || $reqUser === 'admin');
    if (!$isSuperAdmin && $reqCompany !== '') {
        $targetCompany = strtoupper(trim((string)($row['company_code'] ?? 'SEASTONE')));
        if ($targetCompany !== $reqCompany) {
            throw new RuntimeException('Unauthorized: You can only configure FBR credentials for your own company terminals.');
        }
    }

    $cleanPosId = trim((string)($input['fbrPosId'] ?? ''));
    if ($cleanPosId === '') {
        throw new RuntimeException('FBR POS ID is required.');
    }
    $cleanToken = trim((string)($input['fbrToken'] ?? ''));
    $mode = strtoupper(trim((string)($input['fbrMode'] ?? 'MOCK')));
    if (!in_array($mode, ['MOCK', 'SANDBOX', 'PRODUCTION'], true)) {
        $mode = 'MOCK';
    }

    $pdo->prepare(
        'UPDATE pos_terminals SET fbr_pos_id = ?, fbr_token = ?, fbr_mode = ? WHERE id = ?'
    )->execute([$cleanPosId, $cleanToken, $mode, $terminalId]);

    return mysql_get_branches_with_terminals($pdo);
}

function mysql_delete_branch(PDO $pdo, int $branchId, string $reqRole = '', string $reqUser = ''): array
{
    if ($branchId <= 1) {
        throw new RuntimeException('Cannot delete the primary main headquarters outlet.');
    }

    $reqRoleClean = strtoupper(trim($reqRole));
    $reqUserClean = strtolower(trim($reqUser));
    if ($reqRoleClean !== 'SUPER_ADMIN' && $reqUserClean !== 'faisal') {
        throw new RuntimeException('Unauthorized: Only Platform Super Admin (Faisal) is authorized to delete branches.');
    }

    try {
        $chk = $pdo->prepare('SELECT COUNT(*) FROM invoices WHERE branch_id = ?');
        $chk->execute([$branchId]);
        $salesCount = (int)$chk->fetchColumn();
        if ($salesCount > 0) {
            throw new RuntimeException('Cannot delete branch because it has ' . $salesCount . ' recorded sales invoices in the ledger. Please disable it instead to protect financial audit history.');
        }
    } catch (Throwable $e) {
        if (strpos($e->getMessage(), 'Cannot delete branch because it has') !== false) {
            throw $e;
        }
    }

    $pdo->beginTransaction();
    try {
        $pdo->prepare('DELETE FROM pos_terminals WHERE branch_id = ?')->execute([$branchId]);
        $pdo->prepare('DELETE FROM customers WHERE branch_id = ?')->execute([$branchId]);
        $pdo->prepare('DELETE FROM branch_inventory WHERE branch_id = ?')->execute([$branchId]);
        $pdo->prepare('UPDATE users SET branch_id = 1 WHERE branch_id = ?')->execute([$branchId]);
        $pdo->prepare('DELETE FROM branches WHERE id = ?')->execute([$branchId]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }

    return mysql_get_branches_with_terminals($pdo);
}
