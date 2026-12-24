import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const ADMIN_EMAIL = 'ajsm1276@gmail.com';

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

const firebaseConfig: FirebaseAppletConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8')
);

interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

const rateBuckets = new Map<string, number[]>();

function allowRateLimit(key: string, maxPerMinute: number): boolean {
  const now = Date.now();
  const windowStart = now - 60_000;
  const recent = (rateBuckets.get(key) || []).filter((ts) => ts > windowStart);
  if (recent.length >= maxPerMinute) {
    rateBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(key, recent);
  return true;
}

async function verifyFirebaseIdToken(
  authHeader: string | undefined
): Promise<VerifiedUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
      }>;
    };
    const u = data.users?.[0];
    if (!u || !u.localId || !u.email) return null;
    return {
      uid: u.localId,
      email: u.email,
      emailVerified: Boolean(u.emailVerified),
    };
  } catch {
    return null;
  }
}

function getBaseUrl(req: express.Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl) return envUrl.replace(/\/$/, '');
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`.replace(/\/$/, '');
}

function stripWrappingQuotes(val: string): string {
  const t = val.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1).trim();
  }
  return t;
}

function normalizeNtfyServer(raw: string | undefined): string {
  const cleaned = stripWrappingQuotes(raw || '');
  if (!cleaned) return 'https://ntfy.sh';
  const withScheme = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
  try {
    const parsed = new URL(withScheme);
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return 'https://ntfy.sh';
    }
    return parsed.origin;
  } catch {
    return 'https://ntfy.sh';
  }
}

function normalizeNtfyConfig(): {
  server: string;
  topic: string;
  invalidReason?: string;
} | null {
  let rawTopic = stripWrappingQuotes(process.env.NTFY_TOPIC || '');
  if (!rawTopic) return null;

  // Strip accidental "NTFY_TOPIC=" prefix if pasted directly from .env.example
  if (/^ntfy_topic\s*=/i.test(rawTopic)) {
    rawTopic = stripWrappingQuotes(rawTopic.replace(/^ntfy_topic\s*=/i, ''));
  }

  let server = normalizeNtfyServer(process.env.NTFY_SERVER);
  let topic = rawTopic;

  if (/^https?:\/\//i.test(rawTopic)) {
    try {
      const parsed = new URL(rawTopic);
      server = parsed.hostname.includes('.') ? parsed.origin : 'https://ntfy.sh';
      topic = parsed.pathname.replace(/^\/+|\/+$/g, '');
    } catch {
      topic = rawTopic;
    }
  } else if (rawTopic.includes('/')) {
    const parts = rawTopic.split('/').filter(Boolean);
    if (parts.length >= 2 && parts[0].includes('.')) {
      server = normalizeNtfyServer(parts[0]);
      topic = parts[parts.length - 1];
    } else {
      topic = parts[parts.length - 1];
    }
  }

  topic = topic.replace(/^\/+|\/+$/g, '').trim();
  if (!topic) return null;

  if (!/^[-_A-Za-z0-9]{1,64}$/.test(topic)) {
    const issues: string[] = [];
    if (topic.length > 64) issues.push(`too long (${topic.length} chars, max 64)`);
    if (/\s/.test(topic)) issues.push('contains spaces');
    if (topic.includes('.')) issues.push('contains a dot (.)');
    if (topic.includes('/')) issues.push('contains a slash (/)');
    if (topic.includes(':')) issues.push('contains a colon (:)');
    if (topic.includes('@')) issues.push('contains @');
    if (issues.length === 0) issues.push('contains unsupported characters');
    return {
      server,
      topic,
      invalidReason: `NTFY_TOPIC format invalid (${issues.join(', ')}). Use only letters, numbers, hyphens, or underscores (1–64 chars) — no URL, spaces, or extra symbols.`,
    };
  }

  return { server, topic };
}

interface ChannelDiagnostic {
  configured: boolean;
  ok: boolean;
  status?: number;
  error?: string;
}

async function dispatchPhoneAlerts(params: {
  title: string;
  body: string;
  clickUrl: string;
}): Promise<{
  sent: boolean;
  channels: string[];
  configured: boolean;
  details: { ntfy: ChannelDiagnostic; discord: ChannelDiagnostic };
}> {
  const ntfyCfg = normalizeNtfyConfig();
  const discordWebhook = stripWrappingQuotes(process.env.DISCORD_WEBHOOK_URL || '');
  const discordValid = discordWebhook.startsWith('https://discord.com/api/webhooks/')
    || discordWebhook.startsWith('https://discordapp.com/api/webhooks/')
    || discordWebhook.startsWith('https://');

  const configured = Boolean(ntfyCfg || (discordWebhook && discordValid));
  const channels: string[] = [];
  const details: { ntfy: ChannelDiagnostic; discord: ChannelDiagnostic } = {
    ntfy: { configured: Boolean(ntfyCfg), ok: false },
    discord: { configured: Boolean(discordWebhook), ok: false },
  };

  if (ntfyCfg) {
    if (ntfyCfg.invalidReason) {
      details.ntfy.error = ntfyCfg.invalidReason;
      console.error(ntfyCfg.invalidReason);
    } else try {
      const ntfyResp = await fetch(ntfyCfg.server, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
        },
        body: JSON.stringify({
          topic: ntfyCfg.topic,
          title: params.title,
          message: params.body,
          priority: 4,
          tags: ['speech_balloon'],
          click: params.clickUrl,
        }),
      });
      details.ntfy.status = ntfyResp.status;
      if (ntfyResp.ok) {
        details.ntfy.ok = true;
        channels.push('ntfy');
      } else {
        const errText = (await ntfyResp.text()).slice(0, 160);
        details.ntfy.error = `${ntfyCfg.server} HTTP ${ntfyResp.status}${errText ? `: ${errText}` : ''}`;
        console.error('ntfy push returned status:', ntfyResp.status, ntfyCfg.server, errText);
      }
    } catch (err) {
      const causeMsg =
        err && typeof err === 'object' && 'cause' in err && err.cause instanceof Error
          ? ` (${err.cause.message})`
          : '';
      const msg = (err instanceof Error ? err.message : String(err)) + causeMsg;
      details.ntfy.error = `${ntfyCfg.server}: ${msg}`.slice(0, 180);
      console.error('ntfy push failed:', ntfyCfg.server, err);
    }
  }

  if (discordWebhook) {
    if (!discordValid) {
      details.discord.error = 'Webhook URL must start with https://';
    } else {
      try {
        const discResp = await fetch(discordWebhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: `**${params.title}**\n${params.body}\n${params.clickUrl}`,
          }),
        });
        details.discord.status = discResp.status;
        if (discResp.ok) {
          details.discord.ok = true;
          channels.push('discord');
        } else {
          details.discord.error = `HTTP ${discResp.status}`;
          console.error('Discord webhook returned status:', discResp.status);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        details.discord.error = msg.slice(0, 160);
        console.error('Discord webhook failed:', err);
      }
    }
  }

  return {
    sent: channels.length > 0,
    channels,
    configured,
    details,
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function fetchPublishedPostsForSitemap(): Promise<
  Array<{ slug: string; updatedAt?: string }>
> {
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents:runQuery`;
  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'posts' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'status' },
              op: 'EQUAL',
              value: { stringValue: 'published' },
            },
          },
          select: {
            fields: [{ fieldPath: 'slug' }, { fieldPath: 'updatedAt' }],
          },
          limit: 100,
        },
      }),
    });
    if (!resp.ok) return [];
    const rows = (await resp.json()) as Array<{
      document?: {
        fields?: {
          slug?: { stringValue?: string };
          updatedAt?: { timestampValue?: string };
        };
      };
    }>;
    const out: Array<{ slug: string; updatedAt?: string }> = [];
    for (const row of rows) {
      const slug = row.document?.fields?.slug?.stringValue;
      if (slug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
        out.push({
          slug,
          updatedAt: row.document?.fields?.updatedAt?.timestampValue,
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/notify-status', (_req, res) => {
    const ntfyCfg = normalizeNtfyConfig();
    res.json({
      ntfyConfigured: Boolean(ntfyCfg),
      ntfyIssue: ntfyCfg?.invalidReason || null,
      discordConfigured: Boolean(process.env.DISCORD_WEBHOOK_URL?.trim()),
    });
  });

  app.post('/api/notify-chat', async (req, res) => {
    const user = await verifyFirebaseIdToken(req.headers.authorization);
    if (!user || !user.emailVerified) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!allowRateLimit(user.uid, 5)) {
      res.status(429).json({ error: 'Too many alerts sent. Please wait a moment.' });
      return;
    }

    const body = (req.body || {}) as {
      visitorName?: unknown;
      messagePreview?: unknown;
    };
    const visitorName =
      typeof body.visitorName === 'string'
        ? body.visitorName.trim().slice(0, 80)
        : user.email;
    const messagePreview =
      typeof body.messagePreview === 'string'
        ? body.messagePreview.trim().slice(0, 300)
        : '';

    if (!messagePreview) {
      res.status(400).json({ error: 'Message preview is required.' });
      return;
    }

    const baseUrl = getBaseUrl(req);
    const result = await dispatchPhoneAlerts({
      title: `New chat from ${visitorName}`,
      body: `${messagePreview}\n(${user.email})`,
      clickUrl: `${baseUrl}/?admin=inbox`,
    });
    res.json(result);
  });

  app.post('/api/notify-test', async (req, res) => {
    const user = await verifyFirebaseIdToken(req.headers.authorization);
    if (
      !user ||
      !user.emailVerified ||
      user.email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()
    ) {
      res.status(403).json({ error: 'Owner authentication required.' });
      return;
    }

    if (!allowRateLimit(`test:${user.uid}`, 4)) {
      res.status(429).json({ error: 'Please wait a moment before sending another test.' });
      return;
    }

    const baseUrl = getBaseUrl(req);
    const result = await dispatchPhoneAlerts({
      title: 'Test alert — aldrichmagpali.com',
      body: 'Phone notifications are connected. New visitor chats will arrive here.',
      clickUrl: `${baseUrl}/?admin=inbox`,
    });
    res.json(result);
  });

  const EMAIL_RE = /^[^\s@<>,"']+@[^\s@<>,"']+\.[^\s@<>,"']+$/;
  const NAMED_EMAIL_RE = /^([^<>\r\n]+?)\s*<([^\s@<>,"']+@[^\s@<>,"']+\.[^\s@<>,"']+)>$/;
  const CONSUMER_MAIL_DOMAINS = new Set([
    'gmail.com',
    'googlemail.com',
    'yahoo.com',
    'outlook.com',
    'hotmail.com',
    'icloud.com',
  ]);
  const DEFAULT_CONTACT_TO = 'aldrichmagpali1276@gmail.com';
  const DEFAULT_CONTACT_FROM = 'Aldrich Magpali Website <onboarding@resend.dev>';

  function normalizeEnvValue(raw: string | undefined, keyName: string): string {
    let value = stripWrappingQuotes(raw || '');
    const prefixRe = new RegExp(`^${keyName}\\s*=\\s*`, 'i');
    if (prefixRe.test(value)) {
      value = stripWrappingQuotes(value.replace(prefixRe, ''));
    }
    return value.replace(/[\r\n]+/g, ' ').trim();
  }

  function normalizeRecipientEmail(raw: string | undefined): {
    email: string;
    usedFallback: boolean;
  } {
    const cleaned = normalizeEnvValue(raw, 'CONTACT_TO_EMAIL');
    if (!cleaned) return { email: DEFAULT_CONTACT_TO, usedFallback: false };
    if (EMAIL_RE.test(cleaned)) return { email: cleaned, usedFallback: false };
    const namedMatch = cleaned.match(NAMED_EMAIL_RE);
    if (namedMatch && EMAIL_RE.test(namedMatch[2])) {
      return { email: namedMatch[2], usedFallback: false };
    }
    return { email: DEFAULT_CONTACT_TO, usedFallback: true };
  }

  function normalizeSenderEmail(raw: string | undefined): {
    from: string;
    usedFallback: boolean;
  } {
    const cleaned = normalizeEnvValue(raw, 'CONTACT_FROM_EMAIL');
    if (!cleaned) return { from: DEFAULT_CONTACT_FROM, usedFallback: false };

    let displayName = '';
    let addr = '';
    if (EMAIL_RE.test(cleaned)) {
      addr = cleaned;
    } else {
      const namedMatch = cleaned.match(NAMED_EMAIL_RE);
      if (!namedMatch || !EMAIL_RE.test(namedMatch[2])) {
        return { from: DEFAULT_CONTACT_FROM, usedFallback: true };
      }
      displayName = namedMatch[1].replace(/["<>]/g, '').trim();
      addr = namedMatch[2];
    }

    const domain = addr.split('@')[1]?.toLowerCase() || '';
    if (CONSUMER_MAIL_DOMAINS.has(domain)) {
      return { from: DEFAULT_CONTACT_FROM, usedFallback: true };
    }
    return {
      from: displayName ? `${displayName} <${addr}>` : addr,
      usedFallback: false,
    };
  }

  async function sendResendEmail(params: {
    apiKey: string;
    from: string;
    to: string;
    replyTo: string;
    subject: string;
    text: string;
  }): Promise<{
    ok: boolean;
    status: number;
    errorName?: string;
    errorMessage?: string;
  }> {
    const emailResp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.apiKey}`,
      },
      body: JSON.stringify({
        from: params.from,
        to: [params.to],
        reply_to: params.replyTo,
        subject: params.subject,
        text: params.text,
      }),
    });
    if (emailResp.ok) {
      return { ok: true, status: emailResp.status };
    }
    let errorName = '';
    let errorMessage = '';
    try {
      const errBody = (await emailResp.json()) as {
        name?: unknown;
        message?: unknown;
      };
      if (typeof errBody.name === 'string') {
        errorName = errBody.name.replace(/[\r\n]+/g, ' ').slice(0, 80);
      }
      if (typeof errBody.message === 'string') {
        errorMessage = errBody.message.replace(/[\r\n]+/g, ' ').slice(0, 240);
      }
    } catch {
      // Ignore non-JSON error bodies
    }
    return { ok: false, status: emailResp.status, errorName, errorMessage };
  }

  app.post('/api/contact', async (req, res) => {
    const clientIp = req.ip || 'unknown';

    if (!allowRateLimit(`contact:${clientIp}`, 5)) {
      res.status(429).json({
        ok: false,
        emailed: false,
        alerted: false,
        error: 'Too many inquiries sent recently. Please wait a minute and try again.',
      });
      return;
    }

    const raw = (req.body || {}) as {
      inquiryType?: unknown;
      name?: unknown;
      email?: unknown;
      grade?: unknown;
      tier?: unknown;
      applicationType?: unknown;
      draftStage?: unknown;
      deadline?: unknown;
      parentEmail?: unknown;
      help?: unknown;
    };

    const inquiryType =
      raw.inquiryType === 'general' ? 'general' : 'tier';
    const name =
      typeof raw.name === 'string'
        ? raw.name.replace(/[\r\n]+/g, ' ').trim().slice(0, 100)
        : '';
    const email =
      typeof raw.email === 'string'
        ? raw.email.replace(/[\r\n]+/g, '').trim().slice(0, 160)
        : '';
    const grade =
      typeof raw.grade === 'string'
        ? raw.grade.replace(/[\r\n]+/g, ' ').trim().slice(0, 80)
        : '';
    const tier =
      typeof raw.tier === 'string'
        ? raw.tier.replace(/[\r\n]+/g, ' ').trim().slice(0, 80) || 'Not specified'
        : 'Not specified';
    const applicationType =
      typeof raw.applicationType === 'string'
        ? raw.applicationType.replace(/[\r\n]+/g, ' ').trim().slice(0, 60)
        : '';
    const draftStage =
      typeof raw.draftStage === 'string'
        ? raw.draftStage.replace(/[\r\n]+/g, ' ').trim().slice(0, 80)
        : '';
    const deadlineRaw =
      typeof raw.deadline === 'string'
        ? raw.deadline.replace(/[\r\n]+/g, '').trim().slice(0, 20)
        : '';
    const deadline = /^\d{4}-\d{2}-\d{2}$/.test(deadlineRaw) ? deadlineRaw : '';
    const parentEmail =
      typeof raw.parentEmail === 'string'
        ? raw.parentEmail.replace(/[\r\n]+/g, '').trim().slice(0, 160)
        : '';
    const help = typeof raw.help === 'string' ? raw.help.trim().slice(0, 3000) : '';

    if (name.length < 2) {
      res.status(400).json({ ok: false, error: 'Please enter your name.' });
      return;
    }
    if (!EMAIL_RE.test(email)) {
      res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
      return;
    }
    if (parentEmail && !EMAIL_RE.test(parentEmail)) {
      res.status(400).json({ ok: false, error: 'Please enter a valid parent or guardian email address (or leave it blank).' });
      return;
    }
    if (deadlineRaw && !deadline) {
      res.status(400).json({ ok: false, error: 'Please choose a valid deadline date (or leave it blank).' });
      return;
    }
    if (inquiryType === 'tier' && !grade) {
      res.status(400).json({ ok: false, error: 'Please select a grade level.' });
      return;
    }
    if (help.length < 10) {
      res.status(400).json({ ok: false, error: 'Please write a brief message so I know how to help.' });
      return;
    }

    const recipient = normalizeRecipientEmail(process.env.CONTACT_TO_EMAIL);
    const sender = normalizeSenderEmail(process.env.CONTACT_FROM_EMAIL);
    const resendKey = normalizeEnvValue(
      process.env.RESEND_API_KEY,
      'RESEND_API_KEY'
    ).replace(/\s+/g, '');

    if (recipient.usedFallback) {
      console.warn(
        'CONTACT_TO_EMAIL format was invalid; falling back to default recipient email.'
      );
    }
    if (sender.usedFallback) {
      console.warn(
        'CONTACT_FROM_EMAIL must be onboarding@resend.dev or a verified custom domain; falling back to onboarding@resend.dev.'
      );
    }

    const isGeneral = inquiryType === 'general';
    const subject = (
      isGeneral
        ? `General question — ${name}`
        : `Personal statement inquiry (${tier}) — ${name}`
    ).slice(0, 200);
    const textBody = [
      `Inquiry type: ${isGeneral ? 'General question / note' : 'Editing tier inquiry'}`,
      `Name: ${name}`,
      `Email: ${email}`,
      ...(parentEmail ? [`Parent/guardian email (to CC): ${parentEmail}`] : []),
      ...(!isGeneral && grade ? [`Grade level: ${grade}`] : []),
      ...(!isGeneral ? [`Preferred tier: ${tier}`] : []),
      ...(!isGeneral && applicationType ? [`Application track: ${applicationType}`] : []),
      ...(!isGeneral && draftStage ? [`Draft stage: ${draftStage}`] : []),
      ...(!isGeneral && deadline ? [`Next deadline: ${deadline}`] : []),
      '',
      isGeneral ? 'Message:' : 'About their personal statement:',
      help,
    ].join('\n');

    let emailed = false;
    const emailConfigured = Boolean(resendKey);
    if (resendKey) {
      if (!resendKey.startsWith('re_')) {
        console.warn(
          'RESEND_API_KEY format looks invalid (Resend keys start with "re_"); skipping email delivery.'
        );
      } else {
        try {
          let emailResult = await sendResendEmail({
            apiKey: resendKey,
            from: sender.from,
            to: recipient.email,
            replyTo: email,
            subject,
            text: textBody,
          });

          if (
            !emailResult.ok &&
            (emailResult.status === 422 || emailResult.status === 403) &&
            sender.from !== DEFAULT_CONTACT_FROM
          ) {
            console.warn(
              `Resend rejected custom sender (HTTP ${emailResult.status}: ${emailResult.errorName || 'error'}); retrying with onboarding@resend.dev.`
            );
            emailResult = await sendResendEmail({
              apiKey: resendKey,
              from: DEFAULT_CONTACT_FROM,
              to: recipient.email,
              replyTo: email,
              subject,
              text: textBody,
            });
          }

          if (emailResult.ok) {
            emailed = true;
          } else {
            const detail = [emailResult.errorName, emailResult.errorMessage]
              .filter(Boolean)
              .join(' — ');
            console.error(
              `Resend contact email failed with status: ${emailResult.status}${detail ? ` (${detail})` : ''}`
            );
          }
        } catch (err) {
          console.error('Resend contact email request failed:', err);
        }
      }
    }

    const metaParts = [
      email,
      !isGeneral ? grade : '',
      !isGeneral ? applicationType : '',
      !isGeneral ? draftStage : '',
      !isGeneral && deadline ? `Due ${deadline}` : '',
      parentEmail ? `CC ${parentEmail}` : '',
    ].filter(Boolean);

    const baseUrl = getBaseUrl(req);
    const alertResult = await dispatchPhoneAlerts({
      title: isGeneral
        ? `Question from ${name}`
        : `Inquiry (${tier}) from ${name}`,
      body: `${metaParts.join(' · ')}\n${help.slice(0, 220)}`,
      clickUrl: `${baseUrl}/?admin=inbox`,
    });

    const delivered = emailed || alertResult.sent;
    if (!delivered) {
      res.status(503).json({
        ok: false,
        emailed: false,
        alerted: false,
        emailConfigured,
        error: 'Direct delivery is not available right now. Please use the email client button below.',
      });
      return;
    }

    res.json({
      ok: true,
      emailed,
      alerted: alertResult.sent,
      emailConfigured,
    });
  });

  app.get('/robots.txt', (req, res) => {
    const baseUrl = getBaseUrl(req);
    res
      .type('text/plain')
      .send(`User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', async (req, res) => {
    const baseUrl = getBaseUrl(req);
    const posts = await fetchPublishedPostsForSitemap();
    const urls = [
      `  <url>\n    <loc>${escapeXml(`${baseUrl}/`)}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>`,
      ...posts.map((post) => {
        const lastmod = post.updatedAt
          ? `\n    <lastmod>${escapeXml(post.updatedAt.slice(0, 10))}</lastmod>`
          : '';
        return `  <url>\n    <loc>${escapeXml(`${baseUrl}/?post=${post.slug}`)}</loc>${lastmod}\n    <changefreq>monthly</changefreq>\n    <priority>0.8</priority>\n  </url>`;
      }),
    ];
    res
      .type('application/xml')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`
      );
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

void startServer();
