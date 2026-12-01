CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Shop Profile & Defaults (Ananya Jewellers)
CREATE TABLE IF NOT EXISTS shops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name_hi TEXT NOT NULL DEFAULT 'अनन्या ज्वेलर्स',
  name_en TEXT NOT NULL DEFAULT 'ANANYA JEWELLERS',
  proprietor_name TEXT NOT NULL DEFAULT 'Arun Kumar (अरुण कुमार)',
  address TEXT NOT NULL DEFAULT 'Ram Charan Chhatni, Naubatpur, Patna, Bihar - 801109',
  phone TEXT NOT NULL DEFAULT '+91 7488545091',
  hallmark_note TEXT NOT NULL DEFAULT '750.18K, 916.22K • Govt BIS Hallmark & HUID Accredited Retailer • Gold, Silver & Gemstones',
  default_terms TEXT NOT NULL DEFAULT 'No Credit | (NO EXCHANGE) | GST will be charged after confirmation this bill.',
  gstin TEXT DEFAULT '10AABCA1234F1Z8',
  pos_id TEXT DEFAULT '08-PAT',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Live Bullion Rates
CREATE TABLE IF NOT EXISTS bullion_rates (
  id INTEGER PRIMARY KEY,
  gold_24k_10g NUMERIC(12, 2) NOT NULL DEFAULT 72450,
  gold_22k_10g NUMERIC(12, 2) NOT NULL DEFAULT 66800,
  gold_18k_10g NUMERIC(12, 2) NOT NULL DEFAULT 54650,
  silver_1kg NUMERIC(12, 2) NOT NULL DEFAULT 88500,
  silver_1g NUMERIC(12, 2) NOT NULL DEFAULT 88.5,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Customers & Running Khata Balance
CREATE TABLE IF NOT EXISTS customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_code SERIAL UNIQUE NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  address TEXT,
  running_due_balance NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  last_deposit_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers (phone);
CREATE INDEX IF NOT EXISTS idx_customers_name ON customers (name);

-- 4. Receipts / Memos
CREATE TABLE IF NOT EXISTS receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE RESTRICT,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  receipt_number TEXT UNIQUE NOT NULL,
  public_token TEXT UNIQUE NOT NULL,
  memo_type TEXT NOT NULL DEFAULT 'CREDIT MEMO', -- 'ROUGH ESTIMATE' | 'CREDIT MEMO' | 'CASH MEMO'
  issued_date DATE NOT NULL DEFAULT CURRENT_DATE,
  issued_time TEXT NOT NULL,

  -- Weight & item totals
  total_gross_wt NUMERIC(12, 3) NOT NULL DEFAULT 0.000,
  total_net_wt NUMERIC(12, 3) NOT NULL DEFAULT 0.000,
  items_subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0.00,

  -- Adjustments & current bill total
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  round_off NUMERIC(8, 2) NOT NULL DEFAULT 0.00,
  current_bill_total NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  apply_gst BOOLEAN NOT NULL DEFAULT FALSE,
  gst_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,

  -- 4-Metric Khata / Dues Settlement Block
  old_dues NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  combined_total NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  amount_received NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  last_deposit_date DATE,
  final_dues NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  manual_dues_override BOOLEAN NOT NULL DEFAULT FALSE,

  -- Words, payment & notes
  amount_in_words TEXT NOT NULL,
  payment_mode TEXT NOT NULL DEFAULT 'CASH', -- 'CASH' | 'UPI' | 'CARD' | 'BANK' | 'MIXED'
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_receipts_customer ON receipts (customer_id);
CREATE INDEX IF NOT EXISTS idx_receipts_issued_date ON receipts (issued_date);

-- 5. Line Items (8-Column Ornament Table)
CREATE TABLE IF NOT EXISTS receipt_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id UUID NOT NULL REFERENCES receipts(id) ON DELETE CASCADE,
  sr_no INTEGER NOT NULL,
  description TEXT NOT NULL,
  purity TEXT,
  huid TEXT,
  pcs INTEGER NOT NULL DEFAULT 1,
  gross_wt NUMERIC(12, 3) NOT NULL DEFAULT 0.000,
  less_wt NUMERIC(12, 3) NOT NULL DEFAULT 0.000,
  net_wt NUMERIC(12, 3) NOT NULL DEFAULT 0.000,
  rate NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  making_charge_type TEXT NOT NULL DEFAULT 'flat',
  making_charge_rate NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  making_charge NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00
);

CREATE INDEX IF NOT EXISTS idx_receipt_items_receipt ON receipt_items (receipt_id);

-- 6. Dues / Payment Ledger Entries
CREATE TABLE IF NOT EXISTS dues_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id UUID REFERENCES receipts(id) ON DELETE SET NULL,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  amount_paid NUMERIC(12, 2) NOT NULL,
  payment_mode TEXT NOT NULL DEFAULT 'CASH',
  paid_date DATE NOT NULL DEFAULT CURRENT_DATE,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dues_payments_customer ON dues_payments (customer_id);
