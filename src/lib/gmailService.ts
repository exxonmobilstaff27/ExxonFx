import { clearGmailAccessToken, getGmailAccessToken } from './firebase';
import { loadSupportSettings } from './supportSettings';
import defaultLogoMark from '../assets/images/exxonfx_logo_mark_1798584547601.jpg';

export interface CustomerGmailPayload {
  to: string;
  recipientName: string;
  subject: string;
  body: string;
  categoryLabel: string;
  brokerName?: string;
  institutionalName?: string;
  logoSrc?: string;
}

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeMimeHeader(value: string): string {
  const clean = value.replace(/[\r\n]+/g, ' ').trim();
  const hasNonAscii = /[^\x20-\x7E]/.test(clean);
  if (!hasNonAscii) return clean;
  const bytes = new TextEncoder().encode(clean);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl.trim());
  if (!match) return null;
  return { mimeType: match[1], base64: match[2].replace(/\s+/g, '') };
}

function chunkBase64(b64: string): string {
  const chunks: string[] = [];
  for (let i = 0; i < b64.length; i += 76) {
    chunks.push(b64.slice(i, i + 76));
  }
  return chunks.join('\r\n');
}

async function resolveLogoAsDataUrlOrHttp(preferredSrc: string): Promise<{
  httpUrl?: string;
  inlineImage?: { mimeType: string; base64: string };
}> {
  const src = preferredSrc.trim();
  if (src.startsWith('https://') || src.startsWith('http://')) {
    return { httpUrl: src };
  }
  if (src.startsWith('data:image/')) {
    const parsed = parseDataUrl(src);
    if (parsed) return { inlineImage: parsed };
  }
  // Try converting bundled default logo mark into an inline CID attachment for Gmail clients
  try {
    const targetUrl = src || defaultLogoMark;
    const res = await fetch(targetUrl);
    if (res.ok) {
      const blob = await res.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => reject(new Error('read failed'));
        reader.readAsDataURL(blob);
      });
      const parsed = parseDataUrl(dataUrl);
      if (parsed) return { inlineImage: parsed };
    }
  } catch {
    // Non-blocking fallback to monogram badge in email header
  }
  return {};
}

export function buildCustomerUpdateEmail(params: {
  recipientEmail: string;
  recipientName: string;
  headline: string;
  details: string;
  statusLabel?: string;
  amountLabel?: string;
  adminEmail: string;
  categoryLabel: string;
}): CustomerGmailPayload {
  const settings = loadSupportSettings();
  const brokerName = settings.brokerName || 'ExxonFx';
  const institutionalName = settings.institutionalName || 'ExxonFx Digital Assets LLC';
  const timestamp = new Date().toUTCString();
  const lines = [
    `Hello ${params.recipientName || 'Valued Client'},`,
    '',
    `Your ${brokerName} (${institutionalName}) brokerage account has a new update:`,
    '',
    `Summary: ${params.headline}`,
  ];
  if (params.statusLabel) {
    lines.push(`Status: ${params.statusLabel.toUpperCase()}`);
  }
  if (params.amountLabel) {
    lines.push(`Amount: ${params.amountLabel}`);
  }
  lines.push(`Details: ${params.details}`);
  lines.push(`Processed By: ${params.adminEmail}`);
  lines.push(`Timestamp: ${timestamp}`);
  lines.push('');
  lines.push(
    `Please sign in to your ${brokerName} Account Holders portal to review your live balance, pending items, and transaction history.`
  );
  lines.push('');
  lines.push(`If you did not expect this update, contact ${brokerName} Support at ${settings.supportEmail}.`);
  if (settings.supportPhones.length > 0) {
    lines.push(`Support Phone: ${settings.supportPhones.join(' · ')}`);
  }
  lines.push('');
  lines.push('Regards,');
  lines.push(`${brokerName} — ${institutionalName}`);
  lines.push(settings.officeAddress);

  return {
    to: params.recipientEmail.trim(),
    recipientName: params.recipientName || params.recipientEmail,
    subject: `${brokerName} Account Update: ${params.headline}`.slice(0, 180),
    body: lines.join('\n'),
    categoryLabel: params.categoryLabel,
    brokerName,
    institutionalName,
    logoSrc: settings.logoDataUrl || defaultLogoMark,
  };
}

function buildBrandedHtmlBody(params: {
  brokerName: string;
  institutionalName: string;
  officeAddress: string;
  supportEmail: string;
  supportPhones: string[];
  categoryLabel: string;
  subject: string;
  bodyText: string;
  logoImgSrc: string | null;
}): string {
  const monogram = escapeHtml((params.brokerName || 'E').charAt(0).toUpperCase());
  const logoHtml = params.logoImgSrc
    ? `<img src="${escapeHtml(params.logoImgSrc)}" alt="${escapeHtml(params.brokerName)} logo" width="42" height="42" style="width:42px;height:42px;border-radius:8px;object-fit:cover;border:1px solid rgba(245,158,11,0.45);display:block;" />`
    : `<div style="width:42px;height:42px;border-radius:8px;background:#1a1f29;border:1px solid #f59e0b;color:#f59e0b;font-weight:700;font-size:20px;line-height:42px;text-align:center;">${monogram}</div>`;

  const formattedParagraphs = params.bodyText
    .split(/\n{2,}/)
    .map(
      (block) =>
        `<p style="margin:0 0 14px 0;color:#1e293b;font-size:14px;line-height:1.6;">${escapeHtml(block).replace(
          /\n/g,
          '<br/>'
        )}</p>`
    )
    .join('');

  const phoneRow =
    params.supportPhones.length > 0
      ? `<br/>Phone: ${escapeHtml(params.supportPhones.join(' · '))}`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background:#090b0e;padding:22px 28px;border-bottom:2px solid #f59e0b;">
              <table role="presentation" cellspacing="0" cellpadding="0" width="100%">
                <tr>
                  <td width="54" valign="middle">${logoHtml}</td>
                  <td valign="middle" style="padding-left:10px;">
                    <div style="font-size:20px;font-weight:700;color:#ffffff;letter-spacing:-0.02em;line-height:1.2;">${escapeHtml(
                      params.brokerName
                    )}</div>
                    <div style="font-size:12px;color:#fbbf24;margin-top:2px;">${escapeHtml(
                      params.institutionalName
                    )}</div>
                  </td>
                  <td align="right" valign="middle" style="font-size:11px;color:#94a3b8;text-transform:uppercase;letter-spacing:0.06em;">
                    ${escapeHtml(params.categoryLabel)}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 18px 0;font-size:18px;color:#0f172a;font-weight:700;">${escapeHtml(
                params.subject
              )}</h1>
              ${formattedParagraphs}
            </td>
          </tr>
          <tr>
            <td style="background:#f8fafc;padding:18px 28px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;line-height:1.5;">
              <strong style="color:#0f172a;">${escapeHtml(params.brokerName)}</strong> · ${escapeHtml(
                params.institutionalName
              )}<br/>
              ${escapeHtml(params.officeAddress)}<br/>
              Support: <a href="mailto:${escapeHtml(
                params.supportEmail
              )}" style="color:#d97706;text-decoration:none;">${escapeHtml(
                params.supportEmail
              )}</a>${phoneRow}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendCustomerGmail(
  payload: CustomerGmailPayload
): Promise<{ id: string }> {
  const token = getGmailAccessToken();
  if (!token) {
    const err = new Error('Gmail is not connected yet. Connect Gmail first to send customer emails.');
    (err as Error & { code?: string }).code = 'MISSING_TOKEN';
    throw err;
  }

  const settings = loadSupportSettings();
  const brokerName = payload.brokerName || settings.brokerName || 'ExxonFx';
  const institutionalName = payload.institutionalName || settings.institutionalName || 'ExxonFx Digital Assets LLC';
  const safeTo = payload.to.replace(/[\r\n]+/g, '').trim();

  const resolvedLogo = await resolveLogoAsDataUrlOrHttp(payload.logoSrc || settings.logoDataUrl || defaultLogoMark);
  const logoImgSrc = resolvedLogo.inlineImage
    ? 'cid:broker-logo'
    : resolvedLogo.httpUrl ?? null;

  const htmlBody = buildBrandedHtmlBody({
    brokerName,
    institutionalName,
    officeAddress: settings.officeAddress,
    supportEmail: settings.supportEmail,
    supportPhones: settings.supportPhones,
    categoryLabel: payload.categoryLabel,
    subject: payload.subject,
    bodyText: payload.body,
    logoImgSrc,
  });

  const altBoundary = `alt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const relBoundary = `rel_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const alternativePart = [
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
    '',
    `--${altBoundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    payload.body,
    '',
    `--${altBoundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    htmlBody,
    '',
    `--${altBoundary}--`,
  ].join('\r\n');

  let mime: string;
  if (resolvedLogo.inlineImage) {
    mime = [
      `To: ${safeTo}`,
      `Subject: ${encodeMimeHeader(payload.subject)}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/related; boundary="${relBoundary}"`,
      '',
      `--${relBoundary}`,
      alternativePart,
      '',
      `--${relBoundary}`,
      `Content-Type: ${resolvedLogo.inlineImage.mimeType}; name="broker-logo"`,
      'Content-Transfer-Encoding: base64',
      'Content-ID: <broker-logo>',
      'Content-Disposition: inline; filename="broker-logo"',
      '',
      chunkBase64(resolvedLogo.inlineImage.base64),
      '',
      `--${relBoundary}--`,
    ].join('\r\n');
  } else {
    mime = [
      `To: ${safeTo}`,
      `Subject: ${encodeMimeHeader(payload.subject)}`,
      'MIME-Version: 1.0',
      alternativePart,
    ].join('\r\n');
  }

  const raw = encodeBase64Url(mime);

  const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });

  if (response.status === 401) {
    clearGmailAccessToken();
    const err = new Error('Your Gmail session expired. Please reconnect Gmail and send again.');
    (err as Error & { code?: string }).code = 'TOKEN_EXPIRED';
    throw err;
  }

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw new Error(
      `Gmail API returned ${response.status}. ${errorText ? errorText.slice(0, 180) : 'Check Gmail permission and try again.'}`
    );
  }

  const data = (await response.json()) as { id?: string };
  return { id: data.id ?? 'sent' };
}
