/**
 * Checks the SMTP logins and, with --to, sends a test of each email to that address.
 * Usage: pnpm --filter @matina/api mail:check [--to you@example.com]
 */
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

async function main() {
  const { verifyMailLogins, sendMail } = await import('../src/lib/mailer');
  const { codeEmail } = await import('../src/lib/email-templates');
  const { getEmailBrand } = await import('../src/lib/emails');
  console.log('SMTP logins:', await verifyMailLogins());

  const i = process.argv.indexOf('--to');
  const to = i > 0 ? process.argv[i + 1] : undefined;
  if (!to) return;
  const brand = await getEmailBrand();
  // A sample code for the test message only; real codes come from lib/otp.ts.
  const sample = codeEmail({ purpose: 'verify_email', code: '000000', expiryMinutes: 10, fullName: 'Test User', brand });
  await sendMail('noreply', { to, ...sample, subject: `[TEST] ${sample.subject}` });
  console.log(`Sent a test verification email from noreply to ${to}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
