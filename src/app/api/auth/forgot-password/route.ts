import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { Resend } from 'resend';
import {
  getAdminCredentialRecord,
  getEffectiveRecoveryEmail,
  hashOtp,
  maskEmail,
  safeStringEquals,
  upsertPrimaryAdminCredentials,
} from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const username = String(body?.username || '').trim();
    const record = await getAdminCredentialRecord();
    const expectedUsername = (record?.username || process.env.ADMIN_USERNAME || 'admin').trim();

    if (!username || !safeStringEquals(username.toLowerCase(), expectedUsername.toLowerCase())) {
      return NextResponse.json(
        { error: 'अमान्य एडमिन आईडी (Admin username does not match).' },
        { status: 400 }
      );
    }

    const recoveryEmail = getEffectiveRecoveryEmail(record);
    const resendApiKey = process.env.RESEND_API_KEY?.trim();

    if (!recoveryEmail) {
      return NextResponse.json(
        {
          error:
            'रिकवरी ईमेल सेट नहीं है। कृपया "Recovery PIN / Key" विकल्प का उपयोग करें या सेटिंग्स में Recovery Email जोड़ें।',
        },
        { status: 400 }
      );
    }

    if (!resendApiKey || resendApiKey.includes('xxxx')) {
      return NextResponse.json(
        {
          error:
            'ईमेल OTP सेवा (RESEND_API_KEY) सक्रिय नहीं है। कृपया "Recovery PIN / Key" से पासवर्ड रीसेट करें।',
        },
        { status: 400 }
      );
    }

    const otp = String(crypto.randomInt(100000, 999999));
    const expiresIso = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    await upsertPrimaryAdminCredentials({
      resetOtpHash: hashOtp(otp),
      resetOtpExpires: expiresIso,
    });

    const fromEmail =
      process.env.RESEND_FROM_EMAIL?.trim() || 'Ananya Jewellers <onboarding@resend.dev>';
    const resend = new Resend(resendApiKey);

    const sendRes = await resend.emails.send({
      from: fromEmail,
      to: [recoveryEmail],
      subject: 'Ananya Jewellers Admin Password Reset OTP',
      text: `Ananya Jewellers Admin Portal Password Reset\n\nYour 6-digit OTP is: ${otp}\nValid for 15 minutes.\n\nIf you did not request this, please ignore this email.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
          <div style="background: #7c5800; color: #fff; padding: 16px 20px;">
            <h2 style="margin: 0; font-size: 18px;">ANANYA JEWELLERS • Security Alert</h2>
          </div>
          <div style="padding: 20px; color: #1e293b;">
            <p>Namaste Admin,</p>
            <p>Use this one-time verification code to restore your Cash Memo portal password:</p>
            <div style="margin: 18px 0; text-align: center;">
              <span style="display: inline-block; font-size: 28px; font-weight: bold; letter-spacing: 6px; padding: 10px 22px; background: #fef3c7; border: 1px solid #f59e0b; border-radius: 8px; color: #78350f;">${otp}</span>
            </div>
            <p style="font-size: 12px; color: #64748b;">This OTP expires in 15 minutes. Never share it with anyone.</p>
          </div>
        </div>
      `,
    });

    if ((sendRes as any)?.error) {
      throw new Error((sendRes as any).error.message || 'Failed to deliver OTP email');
    }

    return NextResponse.json({
      success: true,
      maskedEmail: maskEmail(recoveryEmail),
      message: `6-अंकीय OTP आपके ईमेल (${maskEmail(recoveryEmail)}) पर भेजा गया है।`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || 'OTP भेजने में त्रुटि हुई (Failed to send OTP)' },
      { status: 500 }
    );
  }
}
