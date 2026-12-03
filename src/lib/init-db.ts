import crypto from 'crypto';
import { query, getDatabaseType } from './db';

let initPromise: Promise<void> | null = null;

async function ensurePostgresColumns() {
  // Shops columns (preserve legacy columns + new computerized layout columns)
  await query(`
    ALTER TABLE bullion_rates
      ADD COLUMN IF NOT EXISTS gold_14k_10g NUMERIC(12, 2) DEFAULT 42380;
  `).catch(() => {});

  await query(`
    ALTER TABLE shops
      ADD COLUMN IF NOT EXISTS name_hi TEXT DEFAULT 'अनन्या ज्वेलर्स',
      ADD COLUMN IF NOT EXISTS name_en TEXT DEFAULT 'ANANYA JEWELLERS',
      ADD COLUMN IF NOT EXISTS proprietor_name TEXT DEFAULT 'Arun Kumar (अरुण कुमार)',
      ADD COLUMN IF NOT EXISTS hallmark_note TEXT DEFAULT '750.18K, 916.22K • Govt BIS Hallmark & HUID Accredited Retailer • Gold, Silver & Gemstones',
      ADD COLUMN IF NOT EXISTS default_terms TEXT DEFAULT 'No Credit | (NO EXCHANGE) | GST will be charged after confirmation this bill.',
      ADD COLUMN IF NOT EXISTS updated_at TEXT;
  `);

  // Customers columns
  await query(`
    ALTER TABLE customers
      ADD COLUMN IF NOT EXISTS customer_code INTEGER,
      ADD COLUMN IF NOT EXISTS email TEXT,
      ADD COLUMN IF NOT EXISTS address TEXT,
      ADD COLUMN IF NOT EXISTS running_due_balance NUMERIC(12, 2) DEFAULT 0.00,
      ADD COLUMN IF NOT EXISTS last_deposit_date TEXT,
      ADD COLUMN IF NOT EXISTS updated_at TEXT;
  `);

  // Receipts columns
  await query(`
    ALTER TABLE receipts
      ADD COLUMN IF NOT EXISTS shop_id TEXT,
      ADD COLUMN IF NOT EXISTS customer_code INTEGER,
      ADD COLUMN IF NOT EXISTS memo_type TEXT DEFAULT 'CASH MEMO',
      ADD COLUMN IF NOT EXISTS issued_date TEXT,
      ADD COLUMN IF NOT EXISTS issued_time TEXT,
      ADD COLUMN IF NOT EXISTS total_gross_wt NUMERIC(12, 3) DEFAULT 0.000,
      ADD COLUMN IF NOT EXISTS total_net_wt NUMERIC(12, 3) DEFAULT 0.000,
      ADD COLUMN IF NOT EXISTS items_subtotal NUMERIC(12, 2) DEFAULT 0.00,
      ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(12, 2) DEFAULT 0.00,
      ADD COLUMN IF NOT EXISTS round_off NUMERIC(8, 2) DEFAULT 0.00,
      ADD COLUMN IF NOT EXISTS current_bill_total NUMERIC(12, 2) DEFAULT 0.00,
      ADD COLUMN IF NOT EXISTS apply_gst BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS old_dues NUMERIC(12, 2) DEFAULT 0.00,
      ADD COLUMN IF NOT EXISTS combined_total NUMERIC(12, 2) DEFAULT 0.00,
      ADD COLUMN IF NOT EXISTS amount_received NUMERIC(12, 2) DEFAULT 0.00,
      ADD COLUMN IF NOT EXISTS last_deposit_date TEXT,
      ADD COLUMN IF NOT EXISTS final_dues NUMERIC(12, 2) DEFAULT 0.00,
      ADD COLUMN IF NOT EXISTS manual_dues_override BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS amount_in_words TEXT DEFAULT 'Rs. Zero Only';
  `);

  // Receipt items columns (8-column table)
  await query(`
    ALTER TABLE receipt_items
      ADD COLUMN IF NOT EXISTS sr_no INTEGER DEFAULT 1,
      ADD COLUMN IF NOT EXISTS description TEXT,
      ADD COLUMN IF NOT EXISTS pcs INTEGER DEFAULT 1,
      ADD COLUMN IF NOT EXISTS gross_wt NUMERIC(12, 3) DEFAULT 0.000,
      ADD COLUMN IF NOT EXISTS less_wt NUMERIC(12, 3) DEFAULT 0.000,
      ADD COLUMN IF NOT EXISTS net_wt NUMERIC(12, 3) DEFAULT 0.000,
      ADD COLUMN IF NOT EXISTS rate NUMERIC(12, 2) DEFAULT 0.00,
      ADD COLUMN IF NOT EXISTS making_charge NUMERIC(12, 2) DEFAULT 0.00,
      ADD COLUMN IF NOT EXISTS amount NUMERIC(12, 2) DEFAULT 0.00,
      ADD COLUMN IF NOT EXISTS manual_amount_override BOOLEAN DEFAULT FALSE;
  `);

  // Backfill legacy rows safely (idempotent)
  await query(`
    UPDATE shops SET
      name_hi = COALESCE(NULLIF(name_hi, ''), hindi_name, 'अनन्या ज्वेलर्स'),
      name_en = COALESCE(NULLIF(name_en, ''), UPPER(name), 'ANANYA JEWELLERS'),
      proprietor_name = COALESCE(NULLIF(proprietor_name, ''), proprietor, 'Arun Kumar (अरुण कुमार)')
    WHERE name_hi IS NULL OR name_en IS NULL OR proprietor_name IS NULL;
  `).catch(() => {});

  // Assign sequential customer_code for any existing customer rows lacking one
  const missingCodes = await query(
    `SELECT id FROM customers WHERE customer_code IS NULL ORDER BY created_at ASC`
  );
  if (missingCodes.rows.length > 0) {
    const maxRes = await query(`SELECT COALESCE(MAX(customer_code), 1000) AS max_code FROM customers`);
    let nextCode = Math.max(1000, Number(maxRes.rows[0]?.max_code || 1000)) + 1;
    for (const row of missingCodes.rows) {
      await query(`UPDATE customers SET customer_code = $1 WHERE id = $2`, [nextCode++, row.id]);
    }
  }

  await query(`
    UPDATE customers SET
      address = COALESCE(address, village_address),
      running_due_balance = COALESCE(running_due_balance, khata_balance, 0)
    WHERE address IS NULL OR running_due_balance IS NULL;
  `).catch(() => {});

  await query(`
    UPDATE receipts SET
      current_bill_total = CASE WHEN COALESCE(current_bill_total, 0) = 0 AND COALESCE(grand_total, 0) > 0 THEN grand_total ELSE current_bill_total END,
      items_subtotal = CASE WHEN COALESCE(items_subtotal, 0) = 0 AND COALESCE(metal_value, 0) + COALESCE(making_charges, 0) > 0 THEN COALESCE(metal_value, 0) + COALESCE(making_charges, 0) ELSE items_subtotal END,
      discount_amount = CASE WHEN COALESCE(discount_amount, 0) = 0 AND COALESCE(discount, 0) > 0 THEN discount ELSE discount_amount END,
      combined_total = CASE WHEN COALESCE(combined_total, 0) = 0 AND COALESCE(grand_total, 0) > 0 THEN grand_total ELSE combined_total END,
      amount_received = CASE WHEN COALESCE(amount_received, 0) = 0 AND COALESCE(paid_amount, 0) > 0 THEN paid_amount ELSE amount_received END,
      final_dues = CASE WHEN COALESCE(final_dues, 0) = 0 AND COALESCE(due_balance, 0) > 0 THEN due_balance ELSE final_dues END,
      issued_date = COALESCE(issued_date, SUBSTRING(created_at::text, 1, 10)),
      issued_time = COALESCE(issued_time, '12:00:00')
    WHERE current_bill_total IS NULL OR current_bill_total = 0 OR issued_date IS NULL;
  `).catch(() => {});

  await query(`
    UPDATE receipt_items SET
      description = COALESCE(description, name),
      gross_wt = CASE WHEN COALESCE(gross_wt, 0) = 0 THEN COALESCE(gross_weight, 0) ELSE gross_wt END,
      net_wt = CASE WHEN COALESCE(net_wt, 0) = 0 THEN COALESCE(net_weight, 0) ELSE net_wt END,
      rate = CASE WHEN COALESCE(rate, 0) = 0 THEN COALESCE(metal_rate, 0) ELSE rate END,
      making_charge = CASE WHEN COALESCE(making_charge, 0) = 0 THEN COALESCE(making_charge_total, 0) ELSE making_charge END,
      amount = CASE WHEN COALESCE(amount, 0) = 0 THEN COALESCE(total_price, 0) ELSE amount END
    WHERE description IS NULL OR amount = 0;
  `).catch(() => {});
}

async function ensureSqliteColumns() {
  const addCol = async (table: string, col: string, def: string) => {
    const info = await query(`PRAGMA table_info(${table})`);
    const exists = info.rows.some((r: any) => r.name === col);
    if (!exists) {
      await query(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
    }
  };

  await addCol('shops', 'name_hi', "TEXT DEFAULT 'अनन्या ज्वेलर्स'");
  await addCol('shops', 'name_en', "TEXT DEFAULT 'ANANYA JEWELLERS'");
  await addCol('shops', 'proprietor_name', "TEXT DEFAULT 'Arun Kumar (अरुण कुमार)'");
  await addCol('shops', 'hallmark_note', "TEXT DEFAULT '750.18K, 916.22K • Govt BIS Hallmark & HUID Accredited Retailer • Gold, Silver & Gemstones'");
  await addCol('shops', 'default_terms', "TEXT DEFAULT 'No Credit | (NO EXCHANGE) | GST will be charged after confirmation this bill.'");
  await addCol('shops', 'updated_at', 'TEXT');
  await addCol('bullion_rates', 'gold_14k_10g', 'REAL DEFAULT 42380');

  await addCol('customers', 'customer_code', 'INTEGER');
  await addCol('customers', 'email', 'TEXT');
  await addCol('customers', 'address', 'TEXT');
  await addCol('customers', 'running_due_balance', 'REAL DEFAULT 0');
  await addCol('customers', 'last_deposit_date', 'TEXT');
  await addCol('customers', 'updated_at', 'TEXT');

  await addCol('receipts', 'shop_id', 'TEXT');
  await addCol('receipts', 'customer_code', 'INTEGER');
  await addCol('receipts', 'memo_type', "TEXT DEFAULT 'CASH MEMO'");
  await addCol('receipts', 'issued_date', 'TEXT');
  await addCol('receipts', 'issued_time', 'TEXT');
  await addCol('receipts', 'total_gross_wt', 'REAL DEFAULT 0');
  await addCol('receipts', 'total_net_wt', 'REAL DEFAULT 0');
  await addCol('receipts', 'items_subtotal', 'REAL DEFAULT 0');
  await addCol('receipts', 'discount_amount', 'REAL DEFAULT 0');
  await addCol('receipts', 'round_off', 'REAL DEFAULT 0');
  await addCol('receipts', 'current_bill_total', 'REAL DEFAULT 0');
  await addCol('receipts', 'apply_gst', 'INTEGER DEFAULT 0');
  await addCol('receipts', 'old_dues', 'REAL DEFAULT 0');
  await addCol('receipts', 'combined_total', 'REAL DEFAULT 0');
  await addCol('receipts', 'amount_received', 'REAL DEFAULT 0');
  await addCol('receipts', 'last_deposit_date', 'TEXT');
  await addCol('receipts', 'final_dues', 'REAL DEFAULT 0');
  await addCol('receipts', 'manual_dues_override', 'INTEGER DEFAULT 0');
  await addCol('receipts', 'amount_in_words', "TEXT DEFAULT 'Rs. Zero Only'");

  await addCol('receipt_items', 'sr_no', 'INTEGER DEFAULT 1');
  await addCol('receipt_items', 'description', 'TEXT');
  await addCol('receipt_items', 'pcs', 'INTEGER DEFAULT 1');
  await addCol('receipt_items', 'gross_wt', 'REAL DEFAULT 0');
  await addCol('receipt_items', 'less_wt', 'REAL DEFAULT 0');
  await addCol('receipt_items', 'net_wt', 'REAL DEFAULT 0');
  await addCol('receipt_items', 'rate', 'REAL DEFAULT 0');
  await addCol('receipt_items', 'making_charge', 'REAL DEFAULT 0');
  await addCol('receipt_items', 'amount', 'REAL DEFAULT 0');
  await addCol('receipt_items', 'manual_amount_override', 'INTEGER DEFAULT 0');
}

async function runInitialization() {
  const dbType = getDatabaseType();

  // Create tables if fresh DB
  await query(`
    CREATE TABLE IF NOT EXISTS shops (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL DEFAULT 'Ananya Jewellers',
      hindi_name TEXT NOT NULL DEFAULT 'अनन्या ज्वेलर्स',
      name_hi TEXT NOT NULL DEFAULT 'अनन्या ज्वेलर्स',
      name_en TEXT NOT NULL DEFAULT 'ANANYA JEWELLERS',
      branch TEXT NOT NULL DEFAULT 'नौबतपुर',
      proprietor TEXT NOT NULL DEFAULT 'Arun Kumar (अरुण कुमार)',
      proprietor_name TEXT NOT NULL DEFAULT 'Arun Kumar (अरुण कुमार)',
      address TEXT NOT NULL DEFAULT 'Ram Charan Chhatni, Naubatpur, Patna, Bihar - 801109',
      phone TEXT NOT NULL DEFAULT '+91 7488545091',
      gstin TEXT NOT NULL DEFAULT '10AABCA1234F1Z8',
      pos_id TEXT NOT NULL DEFAULT '08-PAT',
      hallmark_note TEXT NOT NULL DEFAULT '750.18K, 916.22K • Govt BIS Hallmark & HUID Accredited Retailer • Gold, Silver & Gemstones',
      default_terms TEXT NOT NULL DEFAULT 'No Credit | (NO EXCHANGE) | GST will be charged after confirmation this bill.',
      huid_certified INTEGER DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT '',
      updated_at TEXT
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS bullion_rates (
      id INTEGER PRIMARY KEY,
      gold_24k_10g REAL NOT NULL,
      gold_22k_10g REAL NOT NULL,
      gold_18k_10g REAL NOT NULL,
      silver_1kg REAL NOT NULL,
      silver_1g REAL NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      customer_code INTEGER,
      name TEXT NOT NULL,
      hindi_name TEXT,
      phone TEXT NOT NULL,
      email TEXT,
      village_address TEXT NOT NULL DEFAULT 'Naubatpur',
      address TEXT,
      is_regular INTEGER DEFAULT 0,
      total_purchases REAL DEFAULT 0,
      khata_balance REAL DEFAULT 0,
      running_due_balance REAL DEFAULT 0,
      last_deposit_date TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS receipts (
      id TEXT PRIMARY KEY,
      shop_id TEXT,
      receipt_number TEXT UNIQUE NOT NULL,
      public_token TEXT UNIQUE NOT NULL,
      memo_type TEXT DEFAULT 'CREDIT MEMO',
      issued_date TEXT,
      issued_time TEXT,
      customer_id TEXT NOT NULL,
      customer_code INTEGER,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_address TEXT NOT NULL DEFAULT '',
      total_gross_wt REAL DEFAULT 0,
      total_net_wt REAL DEFAULT 0,
      items_subtotal REAL DEFAULT 0,
      metal_value REAL DEFAULT 0,
      making_charges REAL DEFAULT 0,
      exchange_deduction REAL DEFAULT 0,
      discount REAL DEFAULT 0,
      discount_amount REAL DEFAULT 0,
      round_off REAL DEFAULT 0,
      taxable_amount REAL DEFAULT 0,
      apply_gst INTEGER DEFAULT 0,
      gst_amount REAL DEFAULT 0,
      current_bill_total REAL DEFAULT 0,
      grand_total REAL DEFAULT 0,
      old_dues REAL DEFAULT 0,
      combined_total REAL DEFAULT 0,
      paid_amount REAL DEFAULT 0,
      amount_received REAL DEFAULT 0,
      last_deposit_date TEXT,
      due_balance REAL DEFAULT 0,
      final_dues REAL DEFAULT 0,
      manual_dues_override INTEGER DEFAULT 0,
      amount_in_words TEXT DEFAULT 'Rs. Zero Only',
      payment_mode TEXT NOT NULL DEFAULT 'CASH',
      payment_status TEXT NOT NULL DEFAULT 'PAID',
      due_date TEXT,
      notes TEXT,
      created_at TEXT NOT NULL
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS receipt_items (
      id TEXT PRIMARY KEY,
      receipt_id TEXT NOT NULL,
      sr_no INTEGER DEFAULT 1,
      item_type TEXT NOT NULL DEFAULT 'gold',
      name TEXT NOT NULL DEFAULT '',
      description TEXT,
      hindi_name TEXT,
      purity TEXT NOT NULL DEFAULT '22K (916)',
      huid TEXT,
      tag_number TEXT,
      pcs INTEGER DEFAULT 1,
      gross_weight REAL NOT NULL DEFAULT 0,
      gross_wt REAL DEFAULT 0,
      less_wt REAL DEFAULT 0,
      net_weight REAL NOT NULL DEFAULT 0,
      net_wt REAL DEFAULT 0,
      metal_rate REAL NOT NULL DEFAULT 0,
      rate REAL DEFAULT 0,
      metal_value REAL NOT NULL DEFAULT 0,
      making_charge_type TEXT NOT NULL DEFAULT 'flat',
      making_charge_rate REAL NOT NULL DEFAULT 0,
      making_charge_total REAL NOT NULL DEFAULT 0,
      making_charge REAL DEFAULT 0,
      total_price REAL NOT NULL DEFAULT 0,
      amount REAL DEFAULT 0,
      manual_amount_override INTEGER DEFAULT 0
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS receipt_adjustments (
      id TEXT PRIMARY KEY,
      receipt_id TEXT NOT NULL,
      description TEXT NOT NULL,
      gross_weight REAL NOT NULL,
      melting_purity_percent REAL NOT NULL,
      rate_per_gram REAL NOT NULL,
      credit_amount REAL NOT NULL
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      receipt_id TEXT,
      customer_id TEXT NOT NULL,
      amount REAL NOT NULL,
      payment_mode TEXT NOT NULL,
      reference_note TEXT,
      payment_type TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS dues_payments (
      id TEXT PRIMARY KEY,
      receipt_id TEXT,
      customer_id TEXT NOT NULL,
      amount_paid REAL NOT NULL,
      payment_mode TEXT NOT NULL DEFAULT 'CASH',
      paid_date TEXT NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS customer_ledger (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL,
      receipt_id TEXT,
      payment_id TEXT,
      entry_type TEXT NOT NULL,
      amount REAL NOT NULL,
      balance_after REAL NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS admin_credentials (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL DEFAULT 'ananya',
      password_hash TEXT,
      auth_version INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT
    );
  `);

  if (dbType === 'postgres') {
    await query(`
      CREATE TABLE IF NOT EXISTS admin_recovery_codes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        code_hash TEXT UNIQUE NOT NULL,
        used_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  } else {
    await query(`
      CREATE TABLE IF NOT EXISTS admin_recovery_codes (
        id TEXT PRIMARY KEY,
        code_hash TEXT UNIQUE NOT NULL,
        used_at TEXT,
        created_at TEXT NOT NULL
      );
    `);
  }

  // Apply non-destructive additive migrations for existing installations
  if (dbType === 'postgres') {
    await ensurePostgresColumns();
  } else {
    await ensureSqliteColumns();
  }

  // Seed default Ananya Jewellers Shop profile ONLY if empty
  const shopCheck = await query('SELECT id FROM shops LIMIT 1');
  if (shopCheck.rows.length === 0) {
    const shopId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    await query(
      `INSERT INTO shops (
        id, name, hindi_name, name_hi, name_en, branch, proprietor, proprietor_name,
        address, phone, gstin, pos_id, hallmark_note, default_terms, huid_certified, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
      [
        shopId,
        'Ananya Jewellers',
        'अनन्या ज्वेलर्स',
        'अनन्या ज्वेलर्स',
        'ANANYA JEWELLERS',
        'नौबतपुर',
        'Arun Kumar (अरुण कुमार)',
        'Arun Kumar (अरुण कुमार)',
        'Ram Charan Chhatni, Naubatpur, Patna, Bihar - 801109',
        '+91 7488545091',
        '10AABCA1234F1Z8',
        '08-PAT',
        '750.18K, 916.22K • Govt BIS Hallmark & HUID Accredited Retailer • Gold, Silver & Gemstones',
        'No Credit | (NO EXCHANGE) | GST will be charged after confirmation this bill.',
        1,
        nowIso,
        nowIso,
      ]
    ).catch(async () => {
      // Fallback if running strictly against schema.sql UUID table (no legacy columns)
      await query(
        `INSERT INTO shops (id, name_hi, name_en, proprietor_name, address, phone, hallmark_note, default_terms)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          shopId,
          'अनन्या ज्वेलर्स',
          'ANANYA JEWELLERS',
          'Arun Kumar (अरुण कुमार)',
          'Ram Charan Chhatni, Naubatpur, Patna, Bihar - 801109',
          '+91 7488545091',
          '750.18K, 916.22K • Govt BIS Hallmark & HUID Accredited Retailer • Gold, Silver & Gemstones',
          'No Credit | (NO EXCHANGE) | GST will be charged after confirmation this bill.',
        ]
      );
    });
  }

  // Seed bullion rates baseline ONLY if empty
  const ratesCheck = await query('SELECT id FROM bullion_rates WHERE id = 1');
  if (ratesCheck.rows.length === 0) {
    await query(
      `INSERT INTO bullion_rates (id, gold_24k_10g, gold_22k_10g, gold_18k_10g, gold_14k_10g, silver_1kg, silver_1g, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [1, 72450, 66800, 54650, 42380, 88500, 88.5, new Date().toISOString()]
    );
  }

  // Seed admin_credentials on first boot from ADMIN_USERNAME / ADMIN_PASSWORD if empty or unhashed
  const adminCheck = await query('SELECT id, username, password_hash FROM admin_credentials WHERE id = $1 LIMIT 1', ['primary']);
  const envUser = (process.env.ADMIN_USERNAME || 'ananya').trim();
  const envPass = (process.env.ADMIN_PASSWORD || 'ananya@2026').trim();
  const makeScryptHash = (plain: string) => {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  };
  const nowIso = new Date().toISOString();

  if (adminCheck.rows.length === 0) {
    await query(
      `INSERT INTO admin_credentials (id, username, password_hash, auth_version, updated_at)
       VALUES ($1, $2, $3, 1, $4)`,
      ['primary', envUser, makeScryptHash(envPass), nowIso]
    );
  } else if (!adminCheck.rows[0].password_hash) {
    await query(
      `UPDATE admin_credentials SET password_hash = $1, updated_at = $2 WHERE id = $3`,
      [makeScryptHash(envPass), nowIso, 'primary']
    );
  }
}

export async function initializeDatabase() {
  if (!initPromise) {
    initPromise = runInitialization().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}
