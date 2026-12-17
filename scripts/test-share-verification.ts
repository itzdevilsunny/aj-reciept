import {
  normalizeIndianPhone,
  formatBillShareText,
  getWhatsAppShareUrl,
  getEmailShareUrl,
} from '../src/lib/share-bill';
import {
  amountInWordsIndian,
  computeAutoRoundOff,
  formatDateDDMMYYYY,
  isReturnItem,
} from '../src/lib/number-to-words';
import {
  calculateBillTotals,
  getLineDisplayAmount,
  normalizeItemWeights,
  processBillLineItems,
} from '../src/lib/billing-math';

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
  current_bill_total: 130692,
  old_dues: 5000,
  combined_total: 135692,
  amount_received: 50000,
  last_deposit_date: '2026-12-01',
  final_dues: 85692,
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
    making_charge_type: 'flat',
    making_charge: 5500,
    amount: 104765,
  },
  {
    sr_no: 2,
    description: '14K Gold Pendant',
    purity: '14K (585)',
    pcs: 1,
    gross_wt: 8.2,
    less_wt: 0,
    net_wt: 8.2,
    rate: 4238,
    making_charge_type: 'percent',
    making_charge_rate: 10,
    making_charge: 3475.16,
    amount: 38226.76,
  },
  {
    sr_no: 3,
    description: 'Silver Payal',
    purity: '925 Silver',
    pcs: 1,
    gross_wt: 20.0,
    less_wt: 0,
    net_wt: 20.0,
    rate: 90,
    making_charge_type: 'per_gram',
    making_charge_rate: 15,
    making_charge: 300,
    amount: 2100,
  },
  {
    sr_no: 4,
    description: 'Old Gold Return',
    purity: 'Old Metal',
    pcs: 1,
    gross_wt: 2.5,
    less_wt: 0.5,
    net_wt: 2.0,
    rate: 7200,
    making_charge_type: 'flat',
    making_charge: 0,
    amount: -14400,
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
assert(text.includes('1. *22K Gold Ring (916)'), 'Contains 1st product');
assert(text.includes('2. *14K Gold Pendant (14K (585))'), 'Contains 2nd product (14K Gold)');
assert(text.includes('Making: 10% | Amount: Rs 38,226.76'), 'Gold shows Making % without making rupee amount');
assert(text.includes('3. *Silver Payal*'), 'Contains 3rd product (Silver without 925)');
assert(!text.includes('925'), 'Zero 925 in silver receipt text');
assert(text.includes('Making: Rs 15/g | Amount: Rs 2,100'), 'Silver shows ONLY per-gram making rate without rupee making total');
assert(!text.includes('Rs 300'), 'Silver making rupee total 300 hidden');
assert(text.includes('4. *Old Gold Return'), 'Contains 4th product');
assert(text.includes('Gross: 2.500g | Less: 0.500g | Net: 2.000g @ Rs 7,200/g'), 'Return row keeps positive weights');
assert(text.includes('Making: - | Amount: -Rs 14,400'), 'Return row shows negative Amount only');
assert(text.includes('Old Dues: Rs 5,000'), 'Contains Old Dues');
assert(text.includes('*Total (Bill + Old Dues): Rs 1,35,692*'), 'Contains Combined Total');
assert(text.includes('*Amount Received (CASH): Rs 50,000* (LDT: 01/12/2026)'), 'Contains Amount Received & LDT');
assert(text.includes('*Final Dues: Rs 85,692*'), 'Contains Final Dues');
assert(!text.includes('\uFFFD'), 'Zero replacement chars');

// Verify fallback to receipt.items when explicit items array is empty, plus WhatsApp & Email URLs
const receiptWithEmbeddedItems = { ...sampleReceipt, items: sampleItems };
const waUrl = getWhatsAppShareUrl(receiptWithEmbeddedItems, [], sampleShop);
const mailUrl = getEmailShareUrl(receiptWithEmbeddedItems, [], sampleShop, 'test@example.com');
assert(waUrl.includes(encodeURIComponent('2. *14K Gold Pendant')), 'WhatsApp URL includes 14K item from receipt.items fallback');
assert(waUrl.includes(encodeURIComponent('3. *Silver Payal')), 'WhatsApp URL includes Silver Payal item');
assert(mailUrl.includes(encodeURIComponent('2. *14K Gold Pendant')), 'Email mailto URL includes all items');
assert(mailUrl.includes(encodeURIComponent('3. *Silver Payal')), 'Email mailto URL includes Silver Payal');
assert(isReturnItem('Old Metal', 'Old Gold Ring Return') === true, 'Old Metal return detected');
assert(isReturnItem('22K (916)', 'Gold Ring') === false, 'Normal Gold Ring is sale item');

// Case B: Return-Only Mode (newItemsSubtotal === 0, returnValue = 1375 -> POSITIVE, NO Minus!)
const returnOnlyItems = [
  {
    sr_no: 1,
    description: 'Old Silver Payal Return',
    purity: 'Old Metal',
    pcs: 1,
    gross_wt: 2.5,
    less_wt: 0.5,
    net_wt: 2.0,
    rate: 687.5,
    amount: 1375,
  },
];
const returnOnlyTotals = calculateBillTotals({
  items: returnOnlyItems,
  discountAmount: 0,
  applyGst: false,
  oldDues: 0,
  amountReceived: 0,
});
assert(returnOnlyTotals.isReturnOnly === true, 'Case B detects return-only mode');
assert(returnOnlyTotals.newItemsSubtotal === 0 && returnOnlyTotals.returnValue === 1375, 'Case B separates newItemsSubtotal=0 and returnValue=1375');
assert(getLineDisplayAmount(returnOnlyItems[0], returnOnlyTotals.isReturnOnly) === 1375, 'Case B line display amount stays positive 1375');
assert(returnOnlyTotals.currentBillTotal === 1375 && returnOnlyTotals.finalDues === 1375, 'Case B totals stay positive without minus');
assert(
  returnOnlyTotals.amountInWords === 'Rs. One Thousand Three Hundred Seventy Five Only',
  `Case B words must have zero Minus prefix: got ${returnOnlyTotals.amountInWords}`
);
const returnOnlyShare = formatBillShareText(
  { receipt_number: '999', customer_name: 'TEST USER', items_subtotal: 1375, current_bill_total: 1375, old_dues: 0, amount_received: 0, final_dues: 1375 },
  returnOnlyItems,
  sampleShop
);
assert(returnOnlyShare.includes('Return Value / Payout: Rs 1,375'), 'Case B share uses Return Value / Payout label');
assert(!returnOnlyShare.includes('-Rs 1,375'), 'Case B share never has minus sign on return-only item');

// Case A: Mixed bill (New > Return -> subtracts; Return > New -> clean positive Net Return Payout)
const mixedExcessReturn = processBillLineItems(
  [
    { description: 'Gold Ring', purity: '22K (916)', gross_wt: 2, less_wt: 0, net_wt: 2, rate: 10000, making_charge_type: 'percent', making_charge_rate: 0 },
    { description: 'Old Gold Chain Return', purity: 'Old Metal', gross_wt: 5, less_wt: 0, net_wt: 5, rate: 10000 },
  ],
  () => 'id'
);
const excessTotals = calculateBillTotals({ items: mixedExcessReturn.processedItems, discountAmount: 0, applyGst: false, oldDues: 0, amountReceived: 0 });
assert(excessTotals.isReturnOnly === false && excessTotals.isNetReturnPayout === true, 'Case A detects Return > New net payout');
assert(excessTotals.currentBillTotal === 30000 && !excessTotals.amountInWords.includes('Minus'), `Case A excess return avoids double negative/Minus: ${excessTotals.amountInWords}`);

// Weight consistency invariant: Net Wt > Gross Wt promotes Gross Wt cleanly
const wtCheck = normalizeItemWeights({ gross_wt: 10, less_wt: 0, net_wt: 20 }, { net: true });
assert(wtCheck.gross_wt === 20 && wtCheck.less_wt === 0 && wtCheck.net_wt === 20, 'Weight invariant prevents Net Wt exceeding Gross Wt');

// Silver 80g @ 125/g + 5/g making = 10400, partial payment 4000 -> finalDues = 6400 (never Full Paid)
const silverPartial = processBillLineItems(
  [
    {
      description: 'Silver Payal (925 Silver)',
      purity: '925 Silver',
      gross_wt: 80,
      net_wt: 80,
      rate: 125,
      making_charge_type: 'per_gram',
      making_charge_rate: 5,
    },
  ],
  () => 'id'
);
assert(silverPartial.processedItems[0].description === 'Silver Payal', 'Sanitizes (925 Silver) from description');
assert(silverPartial.processedItems[0].purity === 'Silver', 'Normalizes 925 Silver purity to Silver');
assert(silverPartial.processedItems[0].amount === 10400, '80g * 125 + 80 * 5 = 10400');
const partialTotals = calculateBillTotals({
  items: silverPartial.processedItems,
  discountAmount: 0,
  applyGst: false,
  oldDues: 0,
  amountReceived: 4000,
  manualDuesOverride: true,
  requestedFinalDues: 0,
});
assert(partialTotals.currentBillTotal === 10400 && partialTotals.finalDues === 6400, 'Partial payment preserves exact finalDues=6400 even if stale override=0 passed');
const silverCoinLabel = formatBillShareText(
  { receipt_number: '100', customer_name: 'SILVER TEST', current_bill_total: 1000, final_dues: 1000 },
  [{ description: 'Silver Coin', purity: '999 Fine', gross_wt: 5, net_wt: 5, rate: 180, making_charge_type: 'per_gram', making_charge_rate: 20, making_charge: 100, amount: 1000 }],
  sampleShop
);
assert(silverCoinLabel.includes('*Silver Coin*') && !silverCoinLabel.includes('(999 Fine)'), 'Never shows purity tag on any silver item in receipt text');
console.log('✅ Case A / Case B return math, silver formatting, partial dues, & weight invariant tests passed.');
console.log('✅ Share formatting (multi-item WhatsApp & Email) tests passed.');
