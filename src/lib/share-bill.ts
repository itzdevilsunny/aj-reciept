import { generatePdfFile, generatePdfBase64, exportElementToPdf } from './pdf-export';
import { formatDateDDMMYYYY, getItemMakingPercent, isSilverItem } from './number-to-words';
import {
  calculateBillTotals,
  formatReceiptItemLabel,
  getLineDisplayAmount,
  isRowReturnItem,
} from './billing-math';

/**
 * Structured bill sharing utility for WhatsApp & Email (Resend + mailto fallback)
 * Clean ASCII/Unicode formatting with zero emoji surrogate artifacts.
 */

export function normalizeIndianPhone(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (/^(\d)\1{9}$/.test(digits)) {
    return null;
  }
  if (digits.length === 10) {
    return `91${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return `91${digits.slice(1)}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return digits;
  }
  return null;
}

export function formatBillShareText(
  receipt: any,
  items: any[] = [],
  shop: any = null
): string {
  const shopName = shop?.name_en || shop?.name || 'ANANYA JEWELLERS';
  const proprietor = shop?.proprietor_name || shop?.proprietor || 'Arun Kumar';
  const shopAddress =
    shop?.address || 'Ram Charan Chhatni, Naubatpur, Patna, Bihar - 801109';
  const shopPhone = shop?.phone || '+91 7488545091';

  const custName = receipt.customer_name ? receipt.customer_name.trim() : 'Customer';
  const custCodeStr = receipt.customer_code ? ` [${receipt.customer_code}]` : '';
  const custPhone =
    receipt.customer_phone && receipt.customer_phone !== '9999999999'
      ? receipt.customer_phone.trim()
      : '';

  const memoType = receipt.memo_type || 'CASH MEMO';
  const dateStr = receipt.issued_date
    ? formatDateDDMMYYYY(receipt.issued_date)
    : receipt.created_at
    ? formatDateDDMMYYYY(receipt.created_at)
    : formatDateDDMMYYYY(new Date());
  const timeStr = receipt.issued_time ? ` ${receipt.issued_time}` : '';

  const appBaseUrl =
    (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_APP_URL) ||
    (typeof window !== 'undefined' && window.location?.origin) ||
    '';

  const token = receipt.public_token || receipt.id;
  const receiptUrl = appBaseUrl && token ? `${appBaseUrl.replace(/\/$/, '')}/r/${token}` : '';

  const effectiveItems =
    items && items.length > 0
      ? items
      : Array.isArray(receipt?.items) && receipt.items.length > 0
      ? receipt.items
      : [];

  const discountAmt = Number(receipt.discount_amount ?? receipt.discount ?? 0);
  const oldDues = Number(receipt.old_dues ?? 0);
  const amountReceived = Number(receipt.amount_received ?? receipt.paid_amount ?? 0);
  const computed = calculateBillTotals({
    items: effectiveItems,
    discountAmount: discountAmt,
    applyGst: Boolean(receipt.apply_gst) || Number(receipt.gst_amount ?? 0) > 0,
    requestedRoundOff:
      receipt.round_off !== undefined && receipt.round_off !== null
        ? Number(receipt.round_off)
        : undefined,
    oldDues,
    amountReceived,
    manualDuesOverride: Boolean(receipt.manual_dues_override),
    requestedFinalDues:
      receipt.final_dues !== undefined && receipt.final_dues !== null
        ? Number(receipt.final_dues)
        : receipt.due_balance !== undefined && receipt.due_balance !== null
        ? Number(receipt.due_balance)
        : undefined,
  });

  const isReturnOnly =
    effectiveItems.length > 0 ? computed.isReturnOnly : Boolean(receipt.is_return_only);
  const isNetReturnPayout =
    effectiveItems.length > 0 ? computed.isNetReturnPayout : Boolean(receipt.is_net_return_payout);
  const hasRemainingCustomerDue =
    effectiveItems.length > 0
      ? computed.hasRemainingCustomerDue
      : receipt.has_remaining_customer_due !== undefined
      ? Boolean(receipt.has_remaining_customer_due)
      : true;

  let itemsFormatted = '';
  if (effectiveItems.length > 0) {
    itemsFormatted = effectiveItems
      .map((it: any, idx: number) => {
        const { description: desc, purityTag: purityStr } = formatReceiptItemLabel(it);
        const huidStr = it.huid ? ` [HUID: ${it.huid}]` : '';
        const pcs = Number(it.pcs ?? 1);
        const gross = Math.abs(Number(it.gross_wt ?? it.gross_weight ?? 0)).toFixed(3);
        const less = Math.abs(Number(it.less_wt ?? 0));
        const lessStr = less > 0 ? ` | Less: ${less.toFixed(3)}g` : '';
        const net = Math.abs(Number(it.net_wt ?? it.net_weight ?? 0)).toFixed(3);
        const rate = Number(it.rate ?? it.metal_rate ?? 0).toLocaleString('en-IN');
        const silver = isSilverItem(it.purity, desc) || it.making_charge_type === 'per_gram';
        const makingAmt = Number(it.making_charge ?? it.making_charge_total ?? 0);
        const makingRate = Number(it.making_charge_rate ?? 0);
        const netNum = Math.abs(Number(it.net_wt ?? it.net_weight ?? 0));
        const effectiveSilverRate =
          makingRate > 0
            ? makingRate
            : netNum > 0 && makingAmt > 0
            ? Number((makingAmt / netNum).toFixed(2))
            : 0;
        const isRet = isRowReturnItem(it);
        const lineAmt = getLineDisplayAmount(it, isReturnOnly);
        const makingStr = isRet
          ? '-'
          : silver
          ? `Rs ${effectiveSilverRate}/g`
          : `${getItemMakingPercent(it)}%`;
        const amtStr =
          lineAmt < 0
            ? `-Rs ${Math.abs(lineAmt).toLocaleString('en-IN')}`
            : `Rs ${lineAmt.toLocaleString('en-IN')}`;
        return `${idx + 1}. *${desc}${purityStr}*${huidStr}\n   Pcs: ${pcs} | Gross: ${gross}g${lessStr} | Net: ${net}g @ Rs ${rate}/g\n   Making: ${makingStr} | Amount: ${amtStr}`;
      })
      .join('\n\n');
  } else if (receipt.first_item_name) {
    const { description, purityTag } = formatReceiptItemLabel({
      description: receipt.first_item_name,
      purity: receipt.first_item_purity,
    });
    itemsFormatted = `*${description}${purityTag}*`;
  } else {
    itemsFormatted = '*Jewellery Ornament Items*';
  }

  const totalGrossWt =
    effectiveItems.length > 0 ? computed.totalGrossWt : Math.abs(Number(receipt.total_gross_wt ?? 0));
  const totalNetWt =
    effectiveItems.length > 0 ? computed.totalNetWt : Math.abs(Number(receipt.total_net_wt ?? 0));
  const weightsLine =
    totalGrossWt !== 0 || totalNetWt !== 0
      ? `\n- Total Wt: Gross ${totalGrossWt.toFixed(3)}g | Net ${totalNetWt.toFixed(3)}g`
      : '';

  const currentBillTotal =
    effectiveItems.length > 0
      ? computed.currentBillTotal
      : Math.abs(Number(receipt.current_bill_total ?? receipt.grand_total ?? 0));
  const combinedTotal =
    effectiveItems.length > 0
      ? computed.combinedTotal
      : Math.abs(Number(receipt.combined_total ?? currentBillTotal + oldDues));
  const finalDues =
    effectiveItems.length > 0
      ? computed.finalDues
      : Math.abs(
          Number(receipt.final_dues ?? receipt.due_balance ?? Math.max(0, combinedTotal - amountReceived))
        );
  const ldtStr = receipt.last_deposit_date
    ? formatDateDDMMYYYY(receipt.last_deposit_date)
    : '-';
  const roundOff =
    effectiveItems.length > 0 ? computed.roundOff : Number(receipt.round_off ?? 0);
  const gstAmt =
    effectiveItems.length > 0 ? computed.gstAmount : Number(receipt.gst_amount ?? 0);
  const paymentMode = receipt.payment_mode || 'CASH';

  const billSummaryLines =
    isNetReturnPayout && !hasRemainingCustomerDue
      ? `- Return Value / Payout: Rs ${currentBillTotal.toLocaleString('en-IN')}\n- Old Dues: Rs ${oldDues.toLocaleString('en-IN')}\n- *Total Return Value: Rs ${combinedTotal.toLocaleString('en-IN')}*\n- *Payout Paid (${paymentMode}): Rs ${amountReceived.toLocaleString('en-IN')}* (LDT: ${ldtStr})\n- *Return Payout Balance: Rs ${finalDues.toLocaleString('en-IN')}*`
      : `- Current Bill Total: Rs ${currentBillTotal.toLocaleString('en-IN')}\n- Old Dues: Rs ${oldDues.toLocaleString('en-IN')}\n- *Total (Bill + Old Dues): Rs ${combinedTotal.toLocaleString('en-IN')}*\n- *Amount Received (${paymentMode}): Rs ${amountReceived.toLocaleString('en-IN')}* (LDT: ${ldtStr})\n- *Final Dues: Rs ${finalDues.toLocaleString('en-IN')}*`;

  const discountLine =
    discountAmt > 0 ? `\n- Discount: -Rs ${discountAmt.toLocaleString('en-IN')}` : '';
  const gstLine =
    gstAmt > 0 ? `\n- GST (3%): Rs ${gstAmt.toLocaleString('en-IN')}` : '';
  const roundLine =
    roundOff !== 0
      ? `\n- R.Off: ${roundOff > 0 ? '+' : ''}Rs ${roundOff.toFixed(2)}`
      : '';

  const publicUrlSection = receiptUrl
    ? `\nView / Download Official Receipt PDF:\n${receiptUrl}\n`
    : '';

  return `Namaste ${custName} ji, Welcome to *${shopName}*!

*${String(shopName).toUpperCase()}*
Prop: ${proprietor}
${shopAddress}
Phone: ${shopPhone}
-------------------------------------------
${memoType} | Sr. No: ${receipt.receipt_number}
Date: ${dateStr}${timeStr}
Customer: ${custName}${custCodeStr}${custPhone ? ` | ${custPhone}` : ''}
-------------------------------------------
ITEMIZED DETAILS:

${itemsFormatted}
-------------------------------------------
BILL & KHATA SUMMARY:${weightsLine}${discountLine}${gstLine}${roundLine}
${billSummaryLines}
-------------------------------------------${publicUrlSection}
Thank you for shopping with Ananya Jewellers! Visit again.`;
}

export function getWhatsAppShareUrl(
  receipt: any,
  items: any[] = [],
  shop: any = null,
  overridePhone?: string
): string {
  const targetPhone = overridePhone || receipt.customer_phone;
  const normalizedPhone = normalizeIndianPhone(targetPhone);
  const text = formatBillShareText(receipt, items, shop);

  if (normalizedPhone) {
    return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(text)}`;
  }
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function getEmailShareUrl(
  receipt: any,
  items: any[] = [],
  shop: any = null,
  recipientEmail?: string
): string {
  const shopName = shop?.name_en || shop?.name || 'Ananya Jewellers';
  const memoType = receipt.memo_type || 'Cash Memo';
  const subject = `${memoType} #${receipt.receipt_number} - ${shopName}`;
  const body = formatBillShareText(receipt, items, shop);

  const emailParam = recipientEmail?.trim() ? encodeURIComponent(recipientEmail.trim()) : '';
  return `mailto:${emailParam}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export interface ShareBillOptions {
  receipt: any;
  items?: any[];
  shop?: any;
  elementId?: string;
  overridePhone?: string;
  recipientEmail?: string;
  onToast?: (message: string) => void;
}

export async function shareBillOnWhatsApp(options: ShareBillOptions): Promise<void> {
  const { receipt, items = [], shop, elementId = 'jewelleryMemo', overridePhone, onToast } = options;
  const waUrl = getWhatsAppShareUrl(receipt, items, shop, overridePhone);
  const isMobileShare =
    typeof navigator !== 'undefined' && typeof navigator.canShare === 'function';

  let waWindow: Window | null = null;
  if (!isMobileShare && typeof window !== 'undefined') {
    waWindow = window.open(waUrl, '_blank');
  }

  const text = formatBillShareText(receipt, items, shop);
  const rawFilename = `${receipt.receipt_number || 'CashMemo'}_${receipt.customer_name || 'Customer'}`;
  const filename = rawFilename.replace(/\s+/g, '_');

  let pdfFile: File | null = null;
  if (typeof document !== 'undefined' && elementId && document.getElementById(elementId)) {
    try {
      pdfFile = await generatePdfFile(elementId, filename);
    } catch (err) {
      console.warn('PDF file creation failed prior to share:', err);
    }
  }

  if (pdfFile && isMobileShare && navigator.canShare({ files: [pdfFile] })) {
    try {
      await navigator.share({
        title: `${receipt.memo_type || 'Cash Memo'} #${receipt.receipt_number} - Ananya Jewellers`,
        text,
        files: [pdfFile],
      });
      return;
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
    }
  }

  if (pdfFile) {
    const url = URL.createObjectURL(pdfFile);
    const a = document.createElement('a');
    a.href = url;
    a.download = pdfFile.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  if (!waWindow && typeof window !== 'undefined') {
    window.open(waUrl, '_blank');
  }

  const msg = 'WhatsApp opened with private /r/[token] link & PDF downloaded!';
  if (onToast) onToast(msg);
}

/**
 * Enhanced Email share:
 * 1. If recipientEmail is provided, attempts automated Resend delivery via POST /api/receipts/[id]/email with PDF attachment.
 * 2. If Resend is not configured or fails, downloads PDF & opens mailto: with full summary + private /r/[token] link.
 */
export async function shareBillViaEmail(options: ShareBillOptions): Promise<void> {
  const {
    receipt,
    items = [],
    shop,
    elementId = 'jewelleryMemo',
    recipientEmail,
    onToast,
  } = options;

  const targetEmail = (recipientEmail || receipt?.customer_email || '').trim();
  let pdfBase64: string | undefined;

  if (typeof document !== 'undefined' && elementId && document.getElementById(elementId)) {
    try {
      pdfBase64 = await generatePdfBase64(elementId);
    } catch (err) {
      console.warn('Failed to generate base64 PDF for email:', err);
    }
  }

  // Attempt server-side Resend delivery if recipientEmail is provided
  if (targetEmail && receipt?.id) {
    try {
      const res = await fetch(`/api/receipts/${encodeURIComponent(receipt.id)}/email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientEmail: targetEmail,
          pdfBase64,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.sent) {
        const okMsg = `ईमेल सफलतापूर्वक ${targetEmail} पर PDF सहित भेजा गया!`;
        if (onToast) onToast(okMsg);
        else if (typeof window !== 'undefined') alert(okMsg);
        return;
      }
    } catch (err) {
      console.warn('Server email dispatch failed, using mailto fallback:', err);
    }
  }

  // Fallback: Download PDF + open mailto:
  const rawFilename = `${receipt.receipt_number || 'CashMemo'}_${receipt.customer_name || 'Customer'}`;
  const filename = rawFilename.replace(/\s+/g, '_');

  if (typeof document !== 'undefined' && elementId && document.getElementById(elementId)) {
    try {
      await exportElementToPdf(elementId, filename);
    } catch (err) {
      console.warn('PDF export failed:', err);
    }
  }

  const emailUrl = getEmailShareUrl(receipt, items, shop, targetEmail);
  if (typeof window !== 'undefined') {
    window.location.href = emailUrl;
  }
  if (onToast) {
    onToast('PDF downloaded — attach it to the pre-filled email!');
  }
}
