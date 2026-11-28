import { generatePdfFile, exportElementToPdf } from './pdf-export';

/**
 * Structured bill sharing utility for WhatsApp & Email
 * Clean English formatting with zero emoji/surrogate characters to prevent encoding artifacts.
 */

export function normalizeIndianPhone(phone?: string | null): string | null {
  if (!phone) return null;

  // Remove all non-numeric characters
  const digits = phone.replace(/\D/g, '');

  // Ignore dummy/walk-in phone numbers like 9999999999 or 0000000000
  if (/^(\d)\1{9}$/.test(digits)) {
    return null;
  }

  // 10-digit Indian mobile number
  if (digits.length === 10) {
    return `91${digits}`;
  }

  // 11-digit starting with 0 (e.g., 09835214789)
  if (digits.length === 11 && digits.startsWith('0')) {
    return `91${digits.slice(1)}`;
  }

  // 12-digit starting with 91 (e.g., 919835214789)
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits;
  }

  // If already international (e.g. 10 to 15 digits)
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
  const shopName = shop?.name || 'Ananya Jewellers';
  const proprietor = shop?.proprietor || 'Arun Kumar';
  const branch = shop?.branch || 'Naubatpur';
  const shopAddress = shop?.address || `Ram Charan Chhatni, ${branch}, Patna, Bihar - 801109`;
  const shopPhone = shop?.phone || '+91 7488545091';
  const gstin = shop?.gstin || '10AABCA1234F1Z8';

  const custName = receipt.customer_name ? receipt.customer_name.trim() : 'Customer';
  const custPhone = receipt.customer_phone && receipt.customer_phone !== '9999999999' ? receipt.customer_phone.trim() : '';

  const dateStr = receipt.created_at
    ? new Date(receipt.created_at).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

  // Private Customer-Only Receipt Link: /r/[token] (Strict Isolation)
  const appBaseUrl =
    (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_APP_URL) ||
    (typeof window !== 'undefined' && window.location?.origin) ||
    '';

  const token = receipt.public_token || receipt.id;
  let receiptUrl = '';
  if (appBaseUrl && token) {
    receiptUrl = `${appBaseUrl}/r/${token}`;
  }

  // Format Itemized List
  let itemsFormatted = '';
  if (items && items.length > 0) {
    itemsFormatted = items
      .map((it: any, idx: number) => {
        const purityStr = it.purity ? ` (${it.purity})` : '';
        const wt = it.net_weight || it.gross_weight || 0;
        const rate = Number(it.metal_rate || 0).toLocaleString('en-IN');
        const making = Number(it.making_charge_total || 0).toLocaleString('en-IN');
        const price = Number(it.total_price || 0).toLocaleString('en-IN');
        const huidStr = it.huid ? ` | HUID: ${it.huid}` : '';
        return `${idx + 1}. *${it.name}${purityStr}*\n   • Net Wt: ${wt}g @ Rs ${rate}/g\n   • Making Charges: Rs ${making}${huidStr}\n   • Item Total: Rs ${price}`;
      })
      .join('\n\n');
  } else if (receipt.first_item_name) {
    const purity = receipt.first_item_purity ? ` (${receipt.first_item_purity})` : '';
    itemsFormatted = `• *${receipt.first_item_name}${purity}*`;
  } else {
    itemsFormatted = '• *Jewellery Ornament Items*';
  }

  // Metal & Making totals
  const metalValue = Number(receipt.metal_value || 0).toLocaleString('en-IN');
  const makingCharges = Number(receipt.making_charges || 0).toLocaleString('en-IN');
  const gstAmount = Number(receipt.gst_amount || 0).toLocaleString('en-IN');
  const grandTotal = Number(receipt.grand_total || 0).toLocaleString('en-IN');
  const paidAmount = Number(receipt.paid_amount || 0).toLocaleString('en-IN');
  const dueBalance = Number(receipt.due_balance || 0);
  const paymentMode = receipt.payment_mode || 'Cash';

  let exchangeSection = '';
  if (Number(receipt.exchange_deduction || 0) > 0) {
    exchangeSection = `\n• Old Gold Exchange: -Rs ${Number(receipt.exchange_deduction).toLocaleString('en-IN')}`;
  }

  let discountSection = '';
  if (Number(receipt.discount || 0) > 0) {
    discountSection = `\n• Special Discount: -Rs ${Number(receipt.discount).toLocaleString('en-IN')}`;
  }

  const paymentStatusLine =
    dueBalance > 0
      ? `*Balance Due: Rs ${dueBalance.toLocaleString('en-IN')}*`
      : `*Payment Status: Fully Paid*`;

  const publicUrlSection = receiptUrl
    ? `\nView Digital Receipt:\n${receiptUrl}\n`
    : '';

  return `Namaste ${custName} ji, Welcome to *${shopName}*!

*${shopName.toUpperCase()}*
Prop: ${proprietor}
${shopAddress}
Phone: ${shopPhone} | GSTIN: ${gstin}
-------------------------------------------
Cash Memo No: ${receipt.receipt_number}
Date: ${dateStr}
Customer: ${custName}${custPhone ? ` (${custPhone})` : ''}
-------------------------------------------
ITEMIZED ORNAMENT DETAILS:

${itemsFormatted}
-------------------------------------------
BILL SUMMARY:
• Total Metal Value: Rs ${metalValue}
• Total Making Charges: Rs ${makingCharges}${exchangeSection}${discountSection}
• GST (3%): Rs ${gstAmount}
• *Grand Total: Rs ${grandTotal}*
• *Amount Paid (${paymentMode}): Rs ${paidAmount}*
• ${paymentStatusLine}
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
  const shopName = shop?.name || 'Ananya Jewellers';
  const subject = `Cash Memo #${receipt.receipt_number} - ${shopName}`;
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

/**
 * Enhanced WhatsApp share: Uses Web Share API with attached PDF when supported.
 * On desktop, immediately opens WhatsApp tab (unblocked) and concurrently triggers PDF download.
 */
export async function shareBillOnWhatsApp(options: ShareBillOptions): Promise<void> {
  const { receipt, items = [], shop, elementId = 'jewelleryMemo', overridePhone, onToast } = options;
  const waUrl = getWhatsAppShareUrl(receipt, items, shop, overridePhone);

  const isMobileShare = typeof navigator !== 'undefined' && typeof navigator.canShare === 'function';

  // Desktop: open window handle immediately synchronously so popup blockers NEVER block it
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

  // 1. Try native Web Share API with attached PDF file (Android/iOS Chrome/Safari)
  if (
    pdfFile &&
    isMobileShare &&
    navigator.canShare({ files: [pdfFile] })
  ) {
    try {
      await navigator.share({
        title: `Cash Memo #${receipt.receipt_number} - ${shop?.name || 'Ananya Jewellers'}`,
        text: text,
        files: [pdfFile],
      });
      return;
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return;
      }
      console.warn('Native share failed or dismissed, using fallback:', err);
    }
  }

  // 2. Concurrently download PDF so the user has the file ready to attach
  if (pdfFile) {
    const url = URL.createObjectURL(pdfFile);
    const a = document.createElement('a');
    a.href = url;
    a.download = pdfFile.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } else if (typeof document !== 'undefined' && elementId && document.getElementById(elementId)) {
    await exportElementToPdf(elementId, filename);
  }

  // If window was not opened yet (e.g. mobile fallback)
  if (!waWindow && typeof window !== 'undefined') {
    window.open(waUrl, '_blank');
  }

  const alertMsg = 'PDF bill downloaded — please attach it to your WhatsApp chat';
  if (onToast) {
    onToast(alertMsg);
  } else if (typeof window !== 'undefined') {
    alert(alertMsg);
  }
}

/**
 * Enhanced Email share: Generates and downloads the PDF receipt, then opens mailto: with full itemized details.
 */
export async function shareBillViaEmail(options: ShareBillOptions): Promise<void> {
  const { receipt, items = [], shop, elementId = 'jewelleryMemo', recipientEmail, onToast } = options;
  const rawFilename = `${receipt.receipt_number || 'CashMemo'}_${receipt.customer_name || 'Customer'}`;
  const filename = rawFilename.replace(/\s+/g, '_');

  if (typeof document !== 'undefined' && elementId && document.getElementById(elementId)) {
    try {
      await exportElementToPdf(elementId, filename);
      const msg = 'PDF bill downloaded — please attach it to your email';
      if (onToast) {
        onToast(msg);
      }
    } catch (err) {
      console.warn('PDF export failed:', err);
    }
  }

  const emailUrl = getEmailShareUrl(receipt, items, shop, recipientEmail);
  window.location.href = emailUrl;
}
