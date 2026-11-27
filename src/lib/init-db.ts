import { query } from './db';

export async function initializeDatabase() {
  // Create tables using standard SQL syntax compatible with both PostgreSQL & SQLite
  await query(`
    CREATE TABLE IF NOT EXISTS shops (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      hindi_name TEXT NOT NULL,
      branch TEXT NOT NULL,
      proprietor TEXT NOT NULL,
      address TEXT NOT NULL,
      phone TEXT NOT NULL,
      gstin TEXT NOT NULL,
      pos_id TEXT NOT NULL,
      huid_certified INTEGER DEFAULT 1,
      created_at TEXT NOT NULL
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
      name TEXT NOT NULL,
      hindi_name TEXT,
      phone TEXT NOT NULL UNIQUE,
      village_address TEXT NOT NULL,
      is_regular INTEGER DEFAULT 0,
      total_purchases REAL DEFAULT 0,
      khata_balance REAL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS receipts (
      id TEXT PRIMARY KEY,
      receipt_number TEXT UNIQUE NOT NULL,
      public_token TEXT UNIQUE NOT NULL,
      customer_id TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_address TEXT NOT NULL,
      metal_value REAL DEFAULT 0,
      making_charges REAL DEFAULT 0,
      exchange_deduction REAL DEFAULT 0,
      discount REAL DEFAULT 0,
      taxable_amount REAL DEFAULT 0,
      gst_amount REAL DEFAULT 0,
      grand_total REAL DEFAULT 0,
      paid_amount REAL DEFAULT 0,
      due_balance REAL DEFAULT 0,
      payment_mode TEXT NOT NULL,
      payment_status TEXT NOT NULL,
      due_date TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (customer_id) REFERENCES customers(id)
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS receipt_items (
      id TEXT PRIMARY KEY,
      receipt_id TEXT NOT NULL,
      item_type TEXT NOT NULL,
      name TEXT NOT NULL,
      hindi_name TEXT,
      purity TEXT NOT NULL,
      huid TEXT,
      tag_number TEXT,
      gross_weight REAL NOT NULL,
      net_weight REAL NOT NULL,
      metal_rate REAL NOT NULL,
      metal_value REAL NOT NULL,
      making_charge_type TEXT NOT NULL,
      making_charge_rate REAL NOT NULL,
      making_charge_total REAL NOT NULL,
      total_price REAL NOT NULL,
      FOREIGN KEY (receipt_id) REFERENCES receipts(id)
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
      credit_amount REAL NOT NULL,
      FOREIGN KEY (receipt_id) REFERENCES receipts(id)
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
      created_at TEXT NOT NULL,
      FOREIGN KEY (customer_id) REFERENCES customers(id),
      FOREIGN KEY (receipt_id) REFERENCES receipts(id)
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
      created_at TEXT NOT NULL,
      FOREIGN KEY (customer_id) REFERENCES customers(id),
      FOREIGN KEY (receipt_id) REFERENCES receipts(id),
      FOREIGN KEY (payment_id) REFERENCES payments(id)
    );
  `);

  // Seed default Shop profile if empty
  const shopCheck = await query('SELECT id FROM shops LIMIT 1');
  if (shopCheck.rows.length === 0) {
    await query(
      `INSERT INTO shops (id, name, hindi_name, branch, proprietor, address, phone, gstin, pos_id, huid_certified, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        'shop_1',
        'Ananya Jewellers',
        'अनन्या ज्वेलर्स',
        'नौबतपुर',
        'Arun Kumar (अरुण कुमार)',
        'Ram Charan Chhatni, Naubatpur, Patna, Bihar - 801109',
        '+91 7488545091',
        '10AABCA1234F1Z8',
        '08-PAT',
        1,
        new Date().toISOString()
      ]
    );
  }

  // Seed bullion rates baseline if empty
  const ratesCheck = await query('SELECT id FROM bullion_rates WHERE id = 1');
  if (ratesCheck.rows.length === 0) {
    await query(
      `INSERT INTO bullion_rates (id, gold_24k_10g, gold_22k_10g, gold_18k_10g, silver_1kg, silver_1g, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [1, 72450, 66800, 54650, 88500, 88.5, new Date().toISOString()]
    );
  }
}
