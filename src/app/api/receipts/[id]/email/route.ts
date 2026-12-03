import { NextResponse } from 'next/server';
import { Resend } from 'resend';
import { query } from '@/lib/db';
import { initializeDatabase } from '@/lib/init-db';
import { getAdminSession } from '@/lib/auth';
import { formatBillShareText } from '@/lib/share-bill';
import { getItemMakingPercent, isSilverItem } from '@/lib/number-to-words';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail =
    process.env.RESEND_FROM_EMAIL?.trim() || 'Ananya Jewellers <onboarding@resend.dev>';

  if (!resendApiKey || resendApiKey.includes('xxxx')) {
    return NextResponse.json(
      {
        sent: false,
        configured: false,
        error: 'RESEND_API_KEY is not configured. Using client mailto fallback.',
      },
      { status: 200 }
    );
  }

  await initializeDatabase();
  const body = await request.json();
  const { recipientEmail, pdfBase64 } = body;

  if (!recipientEmail || !String(recipientEmail).includes('@')) {
    return NextResponse.json(
      { error: 'कृपया मान्य ईमेल पता दर्ज करें (Valid recipient email is required)' },
      { status: 400 }
    );
  }

  const receiptRes = await query(
    `SELECT r.*, c.customer_code as joined_customer_code
     FROM receipts r
     LEFT JOIN customers c ON c.id = r.customer_id
     WHERE r.id = $1 OR r.receipt_number = $1 LIMIT 1`,
    [params.id]
  );

  if (receiptRes.rows.length === 0) {
    return NextResponse.json({ error: 'Receipt not found' }, { status: 404 });
  }

  const receipt = {
    ...receiptRes.rows[0],
    customer_code: receiptRes.rows[0].customer_code ?? receiptRes.rows[0].joined_customer_code,
  };

  const itemsRes = await query(
    'SELECT * FROM receipt_items WHERE receipt_id = $1 ORDER BY COALESCE(sr_no, 1) ASC',
    [receipt.id]
  );
  const shopRes = await query('SELECT * FROM shops LIMIT 1');
  const shop = shopRes.rows[0] || null;

  const escapeHtml = (v: any) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const summaryText = formatBillShareText(receipt, itemsRes.rows, shop);
  const appBase =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '') || 'https://aj-reciept.vercel.app';
  const publicUrl = `${appBase}/r/${receipt.public_token}`;

  const itemRowsHtml = itemsRes.rows
    .map((it: any, idx: number) => {
      const desc = escapeHtml(it.description || it.name || 'Jewellery Item');
      const purity = it.purity ? ` <span style="color:#64748b;font-size:11px;">(${escapeHtml(it.purity)})</span>` : '';
      const pcs = Number(it.pcs ?? 1);
      const gross = Number(it.gross_wt ?? it.gross_weight ?? 0).toFixed(3);
      const net = Number(it.net_wt ?? it.net_weight ?? 0).toFixed(3);
      const rate = Number(it.rate ?? it.metal_rate ?? 0).toLocaleString('en-IN');
      const silver = isSilverItem(it.purity, it.description || it.name) || it.making_charge_type === 'per_gram';
      const makingAmt = Number(it.making_charge ?? it.making_charge_total ?? 0);
      const makingRate = Number(it.making_charge_rate ?? 0);
      const makingCellHtml = silver
        ? `${makingAmt > 0 ? `₹${makingAmt.toLocaleString('en-IN')}` : '0'}${makingRate > 0 ? `<div style="font-size:10px;color:#64748b;">₹${makingRate}/g</div>` : ''}`
        : `${getItemMakingPercent(it)}%`;
      const amt = Number(it.amount ?? it.total_price ?? 0).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      return `
        <tr style="border-bottom:1px solid #e2e8f0;">
          <td style="padding:7px 6px;text-align:center;font-family:monospace;">${it.sr_no ?? idx + 1}</td>
          <td style="padding:7px 8px;"><strong>${desc}</strong>${purity}</td>
          <td style="padding:7px 6px;text-align:center;font-family:monospace;">${pcs}</td>
          <td style="padding:7px 6px;text-align:right;font-family:monospace;">${gross}</td>
          <td style="padding:7px 6px;text-align:right;font-family:monospace;font-weight:bold;">${net}</td>
          <td style="padding:7px 6px;text-align:right;font-family:monospace;">${rate}</td>
          <td style="padding:7px 6px;text-align:right;font-family:monospace;">${makingCellHtml}</td>
          <td style="padding:7px 8px;text-align:right;font-family:monospace;font-weight:bold;">₹${amt}</td>
        </tr>`;
    })
    .join('');

  const resend = new Resend(resendApiKey);

  const attachments = pdfBase64
    ? [
        {
          filename: `Ananya_Jewellers_Memo_${receipt.receipt_number}.pdf`,
          content: Buffer.from(pdfBase64, 'base64'),
        },
      ]
    : undefined;

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 720px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
      <div style="background: #7c5800; color: #ffffff; padding: 18px 24px;">
        <h2 style="margin: 0; font-size: 20px;">अनन्या ज्वेलर्स / ANANYA JEWELLERS</h2>
        <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.9;">Prop: Arun Kumar | Ram Charan Chhatni, Naubatpur, Patna - 801109 | +91 7488545091</p>
      </div>
      <div style="padding: 20px 24px; background: #ffffff; color: #1e293b;">
        <p style="margin-top: 0;">Namaste <strong>${escapeHtml(receipt.customer_name)}</strong> ji,</p>
        <p>Please find your official <strong>${escapeHtml(receipt.memo_type || 'CASH MEMO')} #${escapeHtml(receipt.receipt_number)}</strong> (${itemsRes.rows.length} item${itemsRes.rows.length === 1 ? '' : 's'}).</p>
        <table style="width:100%;border-collapse:collapse;font-size:12px;margin:14px 0;border:1px solid #cbd5e1;">
          <thead>
            <tr style="background:#f8f5ec;border-bottom:2px solid #94a3b8;color:#7f1d1d;">
              <th style="padding:7px 6px;text-align:center;">Sr</th>
              <th style="padding:7px 8px;text-align:left;">Description</th>
              <th style="padding:7px 6px;text-align:center;">Pcs</th>
              <th style="padding:7px 6px;text-align:right;">Gross Wt</th>
              <th style="padding:7px 6px;text-align:right;">Net Wt</th>
              <th style="padding:7px 6px;text-align:right;">Rate</th>
              <th style="padding:7px 6px;text-align:right;">Making</th>
              <th style="padding:7px 8px;text-align:right;">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${itemRowsHtml}
          </tbody>
        </table>
        <pre style="background: #f8fafc; padding: 14px; border-radius: 8px; font-family: monospace; font-size: 12px; white-space: pre-wrap; border: 1px solid #e2e8f0;">${escapeHtml(summaryText)}</pre>
        <div style="margin: 22px 0; text-align: center;">
          <a href="${publicUrl}" style="display: inline-block; background: #7c5800; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: bold; font-size: 14px;">
            View & Download Digital Receipt PDF
          </a>
        </div>
        <p style="font-size: 11px; color: #64748b; margin-bottom: 0;">Private Link: ${publicUrl}</p>
      </div>
    </div>
  `;

  try {
    const sendRes = await resend.emails.send({
      from: fromEmail,
      to: [String(recipientEmail).trim()],
      subject: `${receipt.memo_type || 'Cash Memo'} #${receipt.receipt_number} - Ananya Jewellers`,
      text: summaryText,
      html,
      attachments,
    });

    if ((sendRes as any)?.error) {
      throw new Error((sendRes as any).error.message || 'Resend API rejected email');
    }

    return NextResponse.json({
      sent: true,
      configured: true,
      id: (sendRes as any)?.data?.id || null,
    });
  } catch (err: any) {
    console.error('Resend email error:', err);
    return NextResponse.json(
      {
        sent: false,
        configured: true,
        error: err.message || 'Failed to send email via Resend',
      },
      { status: 500 }
    );
  }
}
