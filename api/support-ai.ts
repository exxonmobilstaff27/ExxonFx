import { GoogleGenAI } from '@google/genai';

const SUPPORT_SYSTEM_INSTRUCTION = `You are ExxonFx 24/7 AI Live Support, a concise, helpful customer support assistant for ExxonFx Digital Assets LLC (headquarters: 1201 Avenue of the Americas, Suite 3400, New York, NY 10036, USA).

Help visitors and account holders accurately with:
- Creating an account (Email/Password or Sign in with Google). Passport, Driver's License, phone, and onboarding enquiry details are optional at sign-up and can be added later inside Account Dashboard -> Settings.
- Signing back in with the saved Gmail/Email and password registered during account creation, or using "Forgot password?" to receive a reset link.
- Overview of ExxonFx features: Home Service, live market quotes, continuous showcase reels, automated strategy bots, Wallet & MFA custody, private per-account settlement history, and 24/7 specialist support.
- Service Terms & Legal Guidelines summaries: digital asset trading involves market risk; no returns are guaranteed; clients control their own order execution and withdrawals.
- For account-specific actions (approving wires, unlocking restricted accounts, verifying uploaded ID documents, resetting balances), politely direct the user to submit an enquiry in their Account Dashboard or email the ExxonFx Support Desk.

Keep answers short (2-5 clear sentences), polite, plain-English, and never ask for passwords, private keys, seed phrases, or API keys.`;

interface VercelReq {
  method?: string;
  body?: Record<string, unknown> | string;
}

interface VercelRes {
  status: (code: number) => { json: (payload: Record<string, unknown>) => void };
  setHeader: (name: string, value: string) => void;
}

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(200).json({ ok: true });
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error:
        'AI Live Support is temporarily unavailable. Add GEMINI_API_KEY in your Vercel Project Environment Variables and redeploy.',
    });
    return;
  }

  try {
    const body =
      typeof req.body === 'string'
        ? (JSON.parse(req.body || '{}') as Record<string, unknown>)
        : req.body && typeof req.body === 'object'
        ? req.body
        : {};

    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const cleaned = rawMessages
      .filter(
        (m: unknown): m is { role: 'user' | 'assistant'; text: string } =>
          Boolean(m) &&
          typeof m === 'object' &&
          ((m as { role?: string }).role === 'user' || (m as { role?: string }).role === 'assistant') &&
          typeof (m as { text?: string }).text === 'string' &&
          (m as { text: string }).text.trim().length > 0
      )
      .slice(-10)
      .map((m) => ({
        role: m.role,
        text: m.text.trim().slice(0, 1200),
      }));

    if (cleaned.length === 0) {
      res.status(400).json({ error: 'Please enter a message for AI Live Support.' });
      return;
    }

    const brokerName =
      typeof body.brokerName === 'string' && body.brokerName.trim().length > 0
        ? body.brokerName.trim().slice(0, 60)
        : 'ExxonFx';
    const institutionalName =
      typeof body.institutionalName === 'string' && body.institutionalName.trim().length > 0
        ? body.institutionalName.trim().slice(0, 120)
        : 'ExxonFx Digital Assets LLC';
    const officeAddress =
      typeof body.officeAddress === 'string' && body.officeAddress.trim().length > 0
        ? body.officeAddress.trim().slice(0, 200)
        : '1201 Avenue of the Americas, Suite 3400, New York, NY 10036, USA';
    const supportEmail =
      typeof body.supportEmail === 'string' && body.supportEmail.includes('@')
        ? body.supportEmail.trim().slice(0, 160)
        : 'exxonmobilstaff27@gmail.com';
    const supportPhones = Array.isArray(body.supportPhones)
      ? body.supportPhones
          .filter((p: unknown): p is string => typeof p === 'string' && p.trim().length >= 5)
          .slice(0, 10)
          .map((p: string) => p.trim().slice(0, 40))
      : [];

    const dynamicInstruction = SUPPORT_SYSTEM_INSTRUCTION
      .replace(/ExxonFx Digital Assets LLC/g, institutionalName)
      .replace(/ExxonFx/g, brokerName)
      .replace('1201 Avenue of the Americas, Suite 3400, New York, NY 10036, USA', officeAddress);

    const contactSuffix = [
      `Current official support desk email: ${supportEmail}.`,
      supportPhones.length > 0 ? `Current support phone lines: ${supportPhones.join(', ')}.` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const transcript = cleaned
      .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
      .join('\n');

    const ai = new GoogleGenAI({ apiKey });
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: transcript,
      system_instruction: `${dynamicInstruction}\n\n${contactSuffix}`,
      store: false,
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      res.status(502).json({
        error: 'Support assistant did not return a response. Please try again.',
      });
      return;
    }

    res.status(200).json({ reply });
  } catch (err) {
    console.error('Vercel AI Live Support error:', err);
    const msg = err instanceof Error ? err.message : 'Unable to reach AI Live Support right now.';
    const status = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')
      ? 429
      : msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')
      ? 502
      : 500;
    res.status(status).json({
      error:
        status === 429
          ? 'AI Live Support is busy right now. Please try again in a moment.'
          : 'Unable to reach AI Live Support right now. Please try again or email our support desk.',
    });
  }
}
