import {
  normalizeIndianPhone,
  formatBillShareText,
} from '../src/lib/share-bill';
import {
  amountInWordsIndian,
  computeAutoRoundOff,
  formatDateDDMMYYYY,
} from '../src/lib/number-to-words';

function assert(condition: boolean, msg: string) {
  if (!condition) {
    console.error(`❌ Assertion Failed: ${msg}`);
    process.exit(1);
  }
}

console.log('🧪 Starting Computerized Receipt & Share Verification Tests...');

// 1. Phone Normalization tests
assert(normalizeIndianPhone('6202912850') === '916202912850', '10-digit number normalizes with 91');
assert(normalizeIndianPhone('+91 62029-12850') === '916202912850', '+91 with formatting normalizes with 91');
assert(normalizeIndianPhone('06202912850') === '916202912850', '0-prefixed 11-digit normalizes with 91');
assert(normalizeIndianPhone('9999999999') === null, 'Repeated 9s returns null');
assert(normalizeIndianPhone('0000000000') === null, 'Repeated 0s returns null');
console.log('✅ Phone normalization tests passed.');

// 2. Amount in words & Round-off tests
assert(amountInWordsIndian(262) === 'Rs. Two Hundred Sixty Two Only', '262 -> Rs. Two Hundred Sixty Two Only');
assert(
  amountInWordsIndian(124560) === 'Rs. One Lakh Twenty Four Thousand Five Hundred Sixty Only',
  '124560 Indian Lakh wording'
);
assert(amountInWordsIndian(0) === 'Rs. Zero Only', '0 -> Rs. Zero Only');
const ro = computeAutoRoundOff(261.65);
assert(ro.roundedTotal === 262 && ro.roundOff === 0.35, 'Auto round-off 261.65 -> +0.35 / 262');
assert(formatDateDDMMYYYY('2026-12-01') === '01/12/2026', 'Date formats to DD/MM/YYYY');
console.log('✅ Amount in words, round-off, and date tests passed.');

// 3. Receipt share format with 4-Metric Khata Dues & /r/[token] link
const sampleReceipt = {
  id: '00000000-0000-0000-0000-000000000001',
  receipt_number: '1374',
  public_token: 'abcDEF123456_token',
  memo_type: 'CREDIT MEMO',
  issued_date: '2026-12-01',
  issued_time: '16:40:12',
  customer_code: 1114,
  customer_name: 'MANISH JI',
  customer_phone: '6202912850',
  customer_address: 'Naubatpur, Patna',
  current_bill_total: 92458,
  old_dues: 5000,
  combined_total: 97458,
  amount_received: 50000,
  last_deposit_date: '2026-12-01',
  final_dues: 47458,
  payment_mode: 'CASH',
};

const sampleItems = [
  {
    sr_no: 1,
    description: '22K Gold Ring (916)',
    purity: '22K (916)',
    pcs: 1,
    gross_wt: 15.46,
    less_wt: 0.6,
    net_wt: 14.86,
    rate: 6680,
    making_charge: 5500,
    amount: 104765,
  },
];

const sampleShop = {
  name_en: 'ANANYA JEWELLERS',
  proprietor_name: 'Arun Kumar (अरुण कुमार)',
  address: 'Ram Charan Chhatni, Naubatpur, Patna, Bihar - 801109',
  phone: '+91 7488545091',
};

const text = formatBillShareText(sampleReceipt, sampleItems, sampleShop);
assert(text.includes('CREDIT MEMO | Sr. No: 1374'), 'Contains memo type and Sr. No.');
assert(text.includes('Customer: MANISH JI [1114]'), 'Contains customer name + code');
assert(text.includes('Old Dues: Rs 5,000'), 'Contains Old Dues');
assert(text.includes('*Total (Bill + Old Dues): Rs 97,458*'), 'Contains Combined Total');
assert(text.includes('*Amount Received (CASH): Rs 50,000* (LDT: 01/12/2026)'), 'Contains Amount Received & LDT');
assert(text.includes('*Final Dues: Rs 47,458*'), 'Contains Final Dues');
assert(!text.includes('\uFFFD'), 'Zero replacement chars');
console.log('✅ Share formatting tests passed.');
