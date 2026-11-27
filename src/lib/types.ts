export interface Shop {
  id: string;
  name: string;
  hindi_name: string;
  branch: string;
  proprietor: string;
  address: string;
  phone: string;
  gstin: string;
  pos_id: string;
  huid_certified: boolean;
  created_at?: string;
}

export interface BullionRates {
  id?: number;
  gold_24k_10g: number;
  gold_22k_10g: number;
  gold_18k_10g: number;
  silver_1kg: number;
  silver_1g: number;
  updated_at?: string;
}

export interface Customer {
  id: string;
  name: string;
  hindi_name?: string;
  phone: string;
  village_address: string;
  is_regular: boolean;
  total_purchases: number;
  khata_balance: number;
  created_at: string;
}

export interface ReceiptItemInput {
  item_type: 'gold' | 'silver' | 'diamond' | 'gems';
  name: string;
  hindi_name?: string;
  purity: string;
  huid?: string;
  tag_number?: string;
  gross_weight: number;
  net_weight: number;
  metal_rate: number;
  metal_value: number;
  making_charge_type: 'per_gram' | 'flat';
  making_charge_rate: number;
  making_charge_total: number;
  total_price: number;
}

export interface ReceiptExchangeInput {
  description: string;
  gross_weight: number;
  melting_purity_percent: number;
  rate_per_gram: number;
  credit_amount: number;
}

export interface ReceiptItem extends ReceiptItemInput {
  id: string;
  receipt_id: string;
}

export interface ReceiptExchange extends ReceiptExchangeInput {
  id: string;
  receipt_id: string;
}

export interface Receipt {
  id: string;
  receipt_number: string;
  public_token: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  metal_value: number;
  making_charges: number;
  exchange_deduction: number;
  discount: number;
  taxable_amount: number;
  gst_amount: number;
  grand_total: number;
  paid_amount: number;
  due_balance: number;
  payment_mode: string;
  payment_status: 'PAID' | 'PARTIAL' | 'DUE';
  due_date?: string | null;
  notes?: string | null;
  created_at: string;
  items?: ReceiptItem[];
  exchanges?: ReceiptExchange[];
}

export interface Payment {
  id: string;
  receipt_id?: string | null;
  customer_id: string;
  customer_name?: string;
  amount: number;
  payment_mode: string;
  reference_note?: string | null;
  payment_type: 'BILL_PAYMENT' | 'KHATA_SETTLEMENT';
  created_at: string;
}

export interface CustomerLedgerEntry {
  id: string;
  customer_id: string;
  receipt_id?: string | null;
  payment_id?: string | null;
  entry_type: 'DEBIT' | 'CREDIT';
  amount: number;
  balance_after: number;
  description: string;
  created_at: string;
}

export interface DashboardStats {
  period: 'today' | 'yesterday' | '7days' | 'month';
  today_sales: number;
  bills_count: number;
  sales_growth_pct: number;
  realized_amount: number;
  cash_amount: number;
  upi_amount: number;
  card_amount: number;
  pending_dues: number;
  active_khata_count: number;
  realized_percentage: number;
  urgent_dues: Array<{
    customer_id: string;
    customer_name: string;
    hindi_name?: string;
    village_address: string;
    phone: string;
    due_amount: number;
    days_overdue: number;
  }>;
  recent_receipts: Array<Receipt & { first_item_name?: string; first_item_purity?: string }>;
}
