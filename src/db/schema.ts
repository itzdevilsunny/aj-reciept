import {
  pgTable,
  uuid,
  text,
  serial,
  integer,
  numeric,
  date,
  boolean,
  timestamp,
} from 'drizzle-orm/pg-core';

export const shops = pgTable('shops', {
  id: uuid('id').defaultRandom().primaryKey(),
  nameHi: text('name_hi').notNull().default('अनन्या ज्वेलर्स'),
  nameEn: text('name_en').notNull().default('ANANYA JEWELLERS'),
  proprietorName: text('proprietor_name')
    .notNull()
    .default('Arun Kumar (अरुण कुमार)'),
  address: text('address')
    .notNull()
    .default('Ram Charan Chhatni, Naubatpur, Patna, Bihar - 801109'),
  phone: text('phone').notNull().default('+91 7488545091'),
  hallmarkNote: text('hallmark_note')
    .notNull()
    .default(
      '750.18K, 916.22K • Govt BIS Hallmark & HUID Accredited Retailer • Gold, Silver & Gemstones'
    ),
  defaultTerms: text('default_terms')
    .notNull()
    .default(
      'No Credit | (NO EXCHANGE) | GST will be charged after confirmation this bill.'
    ),
  gstin: text('gstin').default('10AABCA1234F1Z8'),
  posId: text('pos_id').default('08-PAT'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const bullionRates = pgTable('bullion_rates', {
  id: integer('id').primaryKey(),
  gold24k10g: numeric('gold_24k_10g', { precision: 12, scale: 2 }).notNull().default('72450'),
  gold22k10g: numeric('gold_22k_10g', { precision: 12, scale: 2 }).notNull().default('66800'),
  gold18k10g: numeric('gold_18k_10g', { precision: 12, scale: 2 }).notNull().default('54650'),
  silver1kg: numeric('silver_1kg', { precision: 12, scale: 2 }).notNull().default('88500'),
  silver1g: numeric('silver_1g', { precision: 12, scale: 2 }).notNull().default('88.50'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const customers = pgTable('customers', {
  id: uuid('id').defaultRandom().primaryKey(),
  customerCode: serial('customer_code').unique().notNull(),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  email: text('email'),
  address: text('address'),
  runningDueBalance: numeric('running_due_balance', { precision: 12, scale: 2 })
    .notNull()
    .default('0.00'),
  lastDepositDate: date('last_deposit_date'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const receipts = pgTable('receipts', {
  id: uuid('id').defaultRandom().primaryKey(),
  shopId: uuid('shop_id')
    .notNull()
    .references(() => shops.id, { onDelete: 'restrict' }),
  customerId: uuid('customer_id')
    .notNull()
    .references(() => customers.id, { onDelete: 'restrict' }),
  receiptNumber: text('receipt_number').unique().notNull(),
  publicToken: text('public_token').unique().notNull(),
  memoType: text('memo_type').notNull().default('CREDIT MEMO'),
  issuedDate: date('issued_date').defaultNow().notNull(),
  issuedTime: text('issued_time').notNull(),

  totalGrossWt: numeric('total_gross_wt', { precision: 12, scale: 3 })
    .notNull()
    .default('0.000'),
  totalNetWt: numeric('total_net_wt', { precision: 12, scale: 3 })
    .notNull()
    .default('0.000'),
  itemsSubtotal: numeric('items_subtotal', { precision: 12, scale: 2 })
    .notNull()
    .default('0.00'),

  discountAmount: numeric('discount_amount', { precision: 12, scale: 2 })
    .notNull()
    .default('0.00'),
  roundOff: numeric('round_off', { precision: 8, scale: 2 })
    .notNull()
    .default('0.00'),
  currentBillTotal: numeric('current_bill_total', { precision: 12, scale: 2 })
    .notNull()
    .default('0.00'),
  applyGst: boolean('apply_gst').notNull().default(false),
  gstAmount: numeric('gst_amount', { precision: 12, scale: 2 })
    .notNull()
    .default('0.00'),

  oldDues: numeric('old_dues', { precision: 12, scale: 2 })
    .notNull()
    .default('0.00'),
  combinedTotal: numeric('combined_total', { precision: 12, scale: 2 })
    .notNull()
    .default('0.00'),
  amountReceived: numeric('amount_received', { precision: 12, scale: 2 })
    .notNull()
    .default('0.00'),
  lastDepositDate: date('last_deposit_date'),
  finalDues: numeric('final_dues', { precision: 12, scale: 2 })
    .notNull()
    .default('0.00'),
  manualDuesOverride: boolean('manual_dues_override').notNull().default(false),

  amountInWords: text('amount_in_words').notNull(),
  paymentMode: text('payment_mode').notNull().default('CASH'),
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const receiptItems = pgTable('receipt_items', {
  id: uuid('id').defaultRandom().primaryKey(),
  receiptId: uuid('receipt_id')
    .notNull()
    .references(() => receipts.id, { onDelete: 'cascade' }),
  srNo: integer('sr_no').notNull(),
  description: text('description').notNull(),
  purity: text('purity'),
  huid: text('huid'),
  pcs: integer('pcs').notNull().default(1),
  grossWt: numeric('gross_wt', { precision: 12, scale: 3 })
    .notNull()
    .default('0.000'),
  lessWt: numeric('less_wt', { precision: 12, scale: 3 })
    .notNull()
    .default('0.000'),
  netWt: numeric('net_wt', { precision: 12, scale: 3 })
    .notNull()
    .default('0.000'),
  rate: numeric('rate', { precision: 12, scale: 2 }).notNull().default('0.00'),
  makingChargeType: text('making_charge_type').notNull().default('flat'),
  makingChargeRate: numeric('making_charge_rate', { precision: 12, scale: 2 })
    .notNull()
    .default('0.00'),
  makingCharge: numeric('making_charge', { precision: 12, scale: 2 })
    .notNull()
    .default('0.00'),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull().default('0.00'),
});

export const duesPayments = pgTable('dues_payments', {
  id: uuid('id').defaultRandom().primaryKey(),
  receiptId: uuid('receipt_id').references(() => receipts.id, {
    onDelete: 'set null',
  }),
  customerId: uuid('customer_id')
    .notNull()
    .references(() => customers.id, { onDelete: 'cascade' }),
  amountPaid: numeric('amount_paid', { precision: 12, scale: 2 }).notNull(),
  paymentMode: text('payment_mode').notNull().default('CASH'),
  paidDate: date('paid_date').defaultNow().notNull(),
  note: text('note'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});
