import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const SUPPORT_SYSTEM_INSTRUCTION = `You are ExxonFx 24/7 AI Live Support, a concise, helpful customer support assistant for ExxonFx Digital Assets LLC (headquarters: 1201 Avenue of the Americas, Suite 3400, New York, NY 10036, USA).

Help visitors and account holders accurately with:
- Creating an account (Email/Password or Sign in with Google). Passport, Driver's License, phone, and onboarding enquiry details are optional at sign-up and can be added later inside Account Dashboard -> Settings.
- Signing back in with the saved Gmail/Email and password registered during account creation, or using "Forgot password?" to receive a reset link.
- Overview of ExxonFx features: Home Service, live market quotes, continuous showcase reels, automated strategy bots, Wallet & MFA custody, private per-account settlement history, and 24/7 specialist support.
- Service Terms & Legal Guidelines summaries: digital asset trading involves market risk; no returns are guaranteed; clients control their own order execution and withdrawals.
- For account-specific actions (approving wires, unlocking restricted accounts, verifying uploaded ID documents, resetting balances), politely direct the user to submit an enquiry in their Account Dashboard or email the ExxonFx Support Desk.

Keep answers short (2-5 clear sentences), polite, plain-English, and never ask for passwords, private keys, seed phrases, or API keys.`;

const app = express();
app.use(express.json({ limit: '1mb' }));

// Shared Gemini client initialized strictly server-side
const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
};

app.post('/api/support-ai', async (req, res) => {
  try {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'AI Live Support is temporarily unavailable. Check the GEMINI_API_KEY secret in Settings > Secrets, or email our support desk.',
      });
      return;
    }

    const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages : [];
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
      .map((m: { role: 'user' | 'assistant'; text: string }) => ({
        role: m.role,
        text: m.text.trim().slice(0, 1200),
      }));

    if (cleaned.length === 0) {
      res.status(400).json({ error: 'Please enter a message for AI Live Support.' });
      return;
    }

    const brokerName =
      typeof req.body?.brokerName === 'string' && req.body.brokerName.trim().length > 0
        ? req.body.brokerName.trim().slice(0, 60)
        : 'ExxonFx';
    const institutionalName =
      typeof req.body?.institutionalName === 'string' && req.body.institutionalName.trim().length > 0
        ? req.body.institutionalName.trim().slice(0, 120)
        : 'ExxonFx Digital Assets LLC';
    const officeAddress =
      typeof req.body?.officeAddress === 'string' && req.body.officeAddress.trim().length > 0
        ? req.body.officeAddress.trim().slice(0, 200)
        : '1201 Avenue of the Americas, Suite 3400, New York, NY 10036, USA';
    const supportEmail =
      typeof req.body?.supportEmail === 'string' && req.body.supportEmail.includes('@')
        ? req.body.supportEmail.trim().slice(0, 160)
        : 'exxonmobilstaff27@gmail.com';
    const supportPhones = Array.isArray(req.body?.supportPhones)
      ? req.body.supportPhones
          .filter((p: unknown): p is string => typeof p === 'string' && p.trim().length >= 5)
          .slice(0, 10)
          .map((p: string) => p.trim().slice(0, 40))
      : [];

    const dynamicInstruction = SUPPORT_SYSTEM_INSTRUCTION
      .replace(/ExxonFx Digital Assets LLC/g, institutionalName)
      .replace(/ExxonFx/g, brokerName)
      .replace('1201 Avenue of the Americas, Suite 3400, New York, NY 10036, USA', officeAddress);

    const transcript = cleaned
      .map((m: { role: 'user' | 'assistant'; text: string }) =>
        `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`
      )
      .join('\n');

    const contactSuffix = [
      `Current official support desk email: ${supportEmail}.`,
      supportPhones.length > 0 ? `Current support phone lines: ${supportPhones.join(', ')}.` : '',
    ]
      .filter(Boolean)
      .join(' ');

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

    res.json({ reply });
  } catch (err) {
    console.error('AI Live Support error:', err);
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
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ExxonFx server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
