import { normalizeIndianPhone, formatBillShareText, getWhatsAppShareUrl, getEmailShareUrl } from '../src/lib/share-bill';
import * as fs from 'fs';
import * as path from 'path';

function assert(condition: boolean, msg: string) {
  if (!condition) {
    console.error(`❌ Assertion Failed: ${msg}`);
    process.exit(1);
  }
}

console.log('🧪 Starting Clean English Share & PDF Verification Tests...');

// 1. Phone Normalization tests
assert(normalizeIndianPhone('6202912850') === '916202912850', '10-digit number normalizes with 91');
assert(normalizeIndianPhone('+91 62029-12850') === '916202912850', '+91 with formatting normalizes with 91');
assert(normalizeIndianPhone('06202912850') === '916202912850', '0-prefixed 11-digit normalizes with 91');

// Dummy numbers
assert(normalizeIndianPhone('9999999999') === null, 'Repeated 9s returns null');
assert(normalizeIndianPhone('0000000000') === null, 'Repeated 0s returns null');
console.log('✅ Phone normalization tests passed.');

// 2. Receipt share format for Sunny Prasad (AJ-2026-001)
const mockReceipt = {
  id: 'rec_sunny_001',
  receipt_number: 'AJ-2026-001',
  customer_name: 'Sunny Prasad',
  customer_phone: '6202912850',
  customer_address: 'Hauz Khas, New Delhi',
  metal_value: 83166,
  making_charges: 6599,
  gst_amount: 2693,
  grand_total: 92458,
  paid_amount: 50000,
  due_balance: 42458,
  payment_mode: 'Cash',
  payment_status: 'PARTIAL',
  created_at: '2026-11-27T10:30:00.000Z',
};

const mockItems = [
  {
    name: '22K Gold Chain (स्वर्ण चेन)',
    purity: '22K (916)',
    huid: '8K2M9P',
    net_weight: 12.45,
    metal_rate: 6680,
    making_charge_total: 6599,
    total_price: 89765,
  },
];

const mockShop = {
  name: 'Ananya Jewellers',
  proprietor: 'Arun Kumar',
  branch: 'Naubatpur',
  address: 'Ram Charan Chhatni, Naubatpur, Patna, Bihar - 801109',
  phone: '+91 7488545091',
  gstin: '10AABCA1234F1Z8',
};

const text = formatBillShareText(mockReceipt, mockItems, mockShop);

// Warm greeting test
assert(text.startsWith('Namaste Sunny Prasad ji, Welcome to *Ananya Jewellers*!'), 'Warm English greeting at top');

// Shop details tests
assert(text.includes('*ANANYA JEWELLERS*'), 'Contains capitalized shop banner');
assert(text.includes('Prop: Arun Kumar'), 'Contains proprietor name in English');
assert(text.includes('Phone: +91 7488545091 | GSTIN: 10AABCA1234F1Z8'), 'Contains clean phone and GSTIN without corruptible emojis');

// Receipt meta tests
assert(text.includes('Cash Memo No: AJ-2026-001'), 'Contains Cash Memo No without emoji');
assert(text.includes('Date:'), 'Contains Date without emoji');
assert(text.includes('Customer: Sunny Prasad (6202912850)'), 'Contains customer name and phone');

// Complete itemized breakdown tests
assert(text.includes('ITEMIZED ORNAMENT DETAILS:'), 'Contains English header for ornament details');
assert(text.includes('22K Gold Chain (स्वर्ण चेन) (22K (916))'), 'Contains item name and purity');
assert(text.includes('Net Wt: 12.45g @ Rs 6,680/g'), 'Contains net weight and rate per gram in Rs');
assert(text.includes('Making Charges: Rs 6,599'), 'Contains making charges');
assert(text.includes('HUID: 8K2M9P'), 'Contains HUID');
assert(text.includes('Item Total: Rs 89,765'), 'Contains item line total');

// Summary breakdown tests
assert(text.includes('BILL SUMMARY:'), 'Contains English Bill Summary header');
assert(text.includes('Total Metal Value: Rs 83,166'), 'Contains metal value total');
assert(text.includes('Total Making Charges: Rs 6,599'), 'Contains making charges total');
assert(text.includes('GST (3%): Rs 2,693'), 'Contains GST amount');
assert(text.includes('*Grand Total: Rs 92,458*'), 'Contains grand total');
assert(text.includes('*Amount Paid (Cash): Rs 50,000*'), 'Contains paid amount and mode');
assert(text.includes('*Balance Due: Rs 42,458*'), 'Contains balance due');

// Zero corrupted replacement characters (\uFFFD or emojis that become )
assert(!text.includes('\uFFFD'), 'Zero corrupted replacement characters in share text');
assert(!text.includes('📞') && !text.includes('📄') && !text.includes('📅') && !text.includes('👤') && !text.includes('🏷️') && !text.includes('📊'), 'Zero emojis that can turn into ');

// Polite closing test
assert(text.includes('Thank you for shopping with Ananya Jewellers! Visit again.'), 'Polite English closing');
console.log('✅ Clean English bill text formatting & encoding tests passed.');

// 3. WhatsApp URL generation
const waUrl = getWhatsAppShareUrl(mockReceipt, mockItems, mockShop);
assert(waUrl.startsWith('https://wa.me/916202912850?text='), 'WhatsApp URL targets normalized phone');
console.log('✅ WhatsApp URL tests passed.');

// 4. Email URL generation
const mailUrl = getEmailShareUrl(mockReceipt, mockItems, mockShop, 'sunny@example.com');
assert(mailUrl.startsWith('mailto:sunny%40example.com?subject='), 'Email URL includes recipient');
assert(mailUrl.includes('Cash%20Memo%20%23AJ-2026-001'), 'Email subject contains receipt number');
console.log('✅ Email URL tests passed.');

console.log('🎉 All English share verification tests passed successfully!');
