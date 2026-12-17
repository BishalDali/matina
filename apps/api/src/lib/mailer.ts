import fs from 'fs';
import path from 'path';
import nodemailer, { Transporter } from 'nodemailer';

/**
 * Outgoing email over SMTP (Zoho Mail by default).
 *
 * Two senders:
 *  - orders:  orders@matina.com.np  (order confirmations)
 *  - noreply: noreply@matina.com.np (verification codes and password resets)
 *
 * Each sender signs in with its own mailbox and app password. If the noreply mailbox has
 * no password of its own, the orders login is used with noreply as the From address,
 * which works when noreply is configured as a send-as alias of that mailbox.
 *
 * Without SMTP settings outside production, emails are written to apps/api/.dev-mail/
 * so codes can be read locally. In production the API refuses to start without them.
 */

export type Sender = 'orders' | 'noreply';

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

interface SenderConfig {
  from: string;
  user: string;
  pass: string;
}

const DEFAULT_ADDRESSES: Record<Sender, string> = {
  orders: 'orders@matina.com.np',
  noreply: 'noreply@matina.com.np',
};

function senderConfig(sender: Sender): SenderConfig | null {
  const ordersUser = process.env.MAIL_ORDERS_USER || DEFAULT_ADDRESSES.orders;
  const ordersPass = process.env.MAIL_ORDERS_PASS || '';
  if (sender === 'orders') {
    return ordersPass ? { from: ordersUser, user: ordersUser, pass: ordersPass } : null;
  }
  const noreplyUser = process.env.MAIL_NOREPLY_USER || DEFAULT_ADDRESSES.noreply;
  const noreplyPass = process.env.MAIL_NOREPLY_PASS || '';
  if (noreplyPass) return { from: noreplyUser, user: noreplyUser, pass: noreplyPass };
  if (ordersPass) return { from: noreplyUser, user: ordersUser, pass: ordersPass };
  return null;
}

export function isMailConfigured(): boolean {
  return Boolean(senderConfig('orders') && senderConfig('noreply'));
}

/** Production must be able to send verification codes, or nobody can register. */
export function assertMailConfigured(): void {
  if (process.env.NODE_ENV === 'production' && !senderConfig('noreply')) {
    throw new Error(
      'Email is not configured. Set MAIL_NOREPLY_PASS (and MAIL_ORDERS_PASS) with the Zoho app passwords.'
    );
  }
}

const transports = new Map<string, Transporter>();

function transportFor(cfg: SenderConfig): Transporter {
  const key = cfg.user;
  let t = transports.get(key);
  if (!t) {
    const port = Number(process.env.SMTP_PORT || 465);
    t = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.zoho.com',
      port,
      secure: (process.env.SMTP_SECURE ?? (port === 465 ? 'true' : 'false')) === 'true',
      auth: { user: cfg.user, pass: cfg.pass },
      pool: true,
      maxConnections: 2,
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000,
    });
    transports.set(key, t);
  }
  return t;
}

function displayFrom(address: string): string {
  return `"Matina Clothing" <${address}>`;
}

const DEV_MAIL_DIR = path.resolve(__dirname, '../../.dev-mail');

/** Sends an email. Throws if the SMTP server rejects it. */
export async function sendMail(sender: Sender, msg: MailMessage): Promise<void> {
  const cfg = senderConfig(sender);
  if (!cfg) {
    if (process.env.NODE_ENV === 'production') throw new Error('Email is not configured');
    fs.mkdirSync(DEV_MAIL_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const base = path.join(DEV_MAIL_DIR, `${stamp}-${sender}`);
    fs.writeFileSync(`${base}.html`, msg.html);
    fs.writeFileSync(`${base}.txt`, `To: ${msg.to}\nSubject: ${msg.subject}\n\n${msg.text}`);
    console.log(`[mail] SMTP not configured; wrote "${msg.subject}" for ${msg.to} to ${base}.txt`);
    return;
  }
  await transportFor(cfg).sendMail({
    from: displayFrom(cfg.from),
    to: msg.to,
    subject: msg.subject,
    html: msg.html,
    text: msg.text,
    ...(sender === 'orders' ? { replyTo: process.env.MAIL_SUPPORT_ADDRESS || 'hello@matina.com.np' } : {}),
  });
}

/** Checks the SMTP login for each configured sender. Used by the mail:check script. */
export async function verifyMailLogins(): Promise<Record<Sender, string>> {
  const out = {} as Record<Sender, string>;
  for (const sender of ['orders', 'noreply'] as Sender[]) {
    const cfg = senderConfig(sender);
    if (!cfg) {
      out[sender] = 'not configured';
      continue;
    }
    try {
      await transportFor(cfg).verify();
      out[sender] = `ok (${cfg.user} as ${cfg.from})`;
    } catch (err) {
      out[sender] = `failed: ${(err as Error).message}`;
    }
  }
  return out;
}
