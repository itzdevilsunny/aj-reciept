export type MemoType = 'ROUGH ESTIMATE' | 'CREDIT MEMO' | 'CASH MEMO';

export interface Shop {
  id: string;
  name: string;
  hindi_name: string;
  name_hi?: string;
  name_en?: string;
  branch: string;
  proprietor: string;
  proprietor_name?: string;
  address: string;
  phone: string;
  gstin: string;
  pos_id: string;
  hallmark_note?: string;
  default_terms?: string;
  huid_certified: boolean;
  created_at?: string;
}

export interface BullionRates {
  id?: number;
  gold_24k_10g: number;
  gold_22k_10g: number;
  gold_18k_10g: number;
  gold_14k_10g?: number;
  silver_1kg: number;
  silver_1g: number;
  updated_at?: string;
}

export interface Customer {
  id: string;
  customer_code?: number;
  name: string;
  hindi_name?: string;
  phone: string;
  email?: string | null;
  village_address: string;
  address?: string | null;
  is_regular: boolean;
  total_purchases: number;
  khata_balance: number;
  running_due_balance?: number;
  last_deposit_date?: string | null;
  created_at: string;
}

export interface ReceiptExchangeInput {
  description: string;
  gross_weight: number;
  melting_purity_percent: number;
  rate_per_gram: number;
  credit_amount: number;
}

export interface ReceiptItemInput {
  id?: string;
  sr_no?: number;
  item_type?: 'gold' | 'silver' | 'diamond' | 'gems';
  description?: string;
  name?: string;
  hindi_name?: string;
  purity: string;
  huid?: string;
  tag_number?: string;
  pcs?: number;
  gross_wt?: number;
  less_wt?: number;
  net_wt?: number;
  rate?: number;
  making_charge_type: 'per_gram' | 'flat' | 'percent';
  making_charge_rate: number;
  making_charge?: number;
  amount?: number;
  manual_amount_override?: boolean;
  // Legacy compatibility aliases
  gross_weight?: number;
  net_weight?: number;
  metal_rate?: number;
  metal_value?: number;
  making_charge_total?: number;
  total_price?: number;
}

export interface Receipt {
  id: string;
  shop_id?: string;
  receipt_number: string;
  public_token: string;
  memo_type: MemoType;
  issued_date: string;
  issued_time: string;
  customer_id: string;
  customer_code?: number;
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  customer_address: string;

  total_gross_wt: number;
  total_net_wt: number;
  items_subtotal: number;

  discount_amount: number;
  round_off: number;
  apply_gst?: boolean;
  gst_amount: number;
  current_bill_total: number;

  old_dues: number;
  combined_total: number;
  amount_received: number;
  last_deposit_date?: string | null;
  final_dues: number;
  manual_dues_override?: boolean;

  amount_in_words: string;
  payment_mode: string;
  payment_status: 'PAID' | 'PARTIAL' | 'DUE';
  notes?: string | null;
  created_at: string;

  // Legacy compatibility
  metal_value?: number;
  making_charges?: number;
  exchange_deduction?: number;
  discount?: number;
  grand_total?: number;
  paid_amount?: number;
  due_balance?: number;

  items?: ReceiptItemInput[];
}

export interface DuesPayment {
  id: string;
  receipt_id?: string | null;
  customer_id: string;
  amount_paid: number;
  payment_mode: string;
  paid_date: string;
  note?: string | null;
  created_at: string;
}
