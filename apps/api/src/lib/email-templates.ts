/**
 * HTML emails for Matina Clothing: table layout with inline styles so they render in
 * Gmail, Outlook and Apple Mail, plus a plain-text version of each.
 * Every value that comes from data is HTML-escaped.
 */

const C = {
  page: '#F7F6F2',
  card: '#FFFFFF',
  text: '#171717',
  muted: '#777777',
  accent: '#B69B72',
  line: '#ECE9E2',
  otpBg: '#F3F1EC',
};
const FONT = "Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif";
const SITE = 'https://matina.com.np';
const INSTAGRAM = 'https://instagram.com/matina.clo';
const SUPPORT = 'hello@matina.com.np';
const TAGLINE = 'Made of Stories, Worn with Love.';

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface Brand {
  /** Absolute https URL of the brand logo uploaded in the admin, or null for the wordmark. */
  logoUrl: string | null;
  name: string;
}

function logoBlock(brand: Brand, height: number): string {
  if (brand.logoUrl) {
    return `<img src="${escapeHtml(brand.logoUrl)}" alt="${escapeHtml(brand.name)}" height="${height}" style="display:block;margin:0 auto;height:${height}px;width:auto;max-width:220px;border:0;outline:none;text-decoration:none;">`;
  }
  // The site's own text wordmark, used when no logo image is configured.
  return `<span style="font-family:Georgia,'Times New Roman',serif;font-size:${Math.round(height * 0.62)}px;font-weight:600;letter-spacing:0.2em;color:${C.text};">MATINA</span>`;
}

function shell(opts: { title: string; preheader: string; brand: Brand; body: string }): string {
  const { title, preheader, brand, body } = opts;
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${escapeHtml(title)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  :root, html, body { color-scheme: light only; supported-color-schemes: light only; }
  body { margin:0; padding:0; width:100% !important; background-color:${C.page} !important; color:${C.text} !important; -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
  table, td { mso-table-lspace:0pt; mso-table-rspace:0pt; }
  img { -ms-interpolation-mode:bicubic; }
  a { color:${C.text}; }
  @media (prefers-color-scheme: dark) {
    html, body, .email-page { background-color:${C.page} !important; background-image:linear-gradient(${C.page},${C.page}) !important; color:${C.text} !important; }
    .email-card { background-color:${C.card} !important; background-image:linear-gradient(${C.card},${C.card}) !important; color:${C.text} !important; }
    .email-otp { background-color:${C.otpBg} !important; background-image:linear-gradient(${C.otpBg},${C.otpBg}) !important; color:${C.text} !important; }
    .email-btn { background-color:#171717 !important; background-image:linear-gradient(#171717,#171717) !important; color:#FFFFFF !important; }
    .email-text, h1, p, span, strong, td, a { color:inherit; }
  }
  [data-ogsb] .email-page { background-color:${C.page} !important; }
  [data-ogsb] .email-card { background-color:${C.card} !important; }
  [data-ogsb] .email-otp { background-color:${C.otpBg} !important; }
  [data-ogsb] .email-btn { background-color:#171717 !important; color:#FFFFFF !important; }
  [data-ogsc] h1, [data-ogsc] p, [data-ogsc] strong, [data-ogsc] span { color:${C.text} !important; }
  @media only screen and (max-width:620px) {
    .container { width:100% !important; }
    .px { padding-left:24px !important; padding-right:24px !important; }
    .stack { display:block !important; width:100% !important; }
    .stack-gap { padding-top:16px !important; }
    .hero-title { font-size:22px !important; }
    .otp { font-size:30px !important; letter-spacing:8px !important; }
  }
</style>
</head>
<body class="email-page" style="margin:0;padding:0;background-color:${C.page};background-image:linear-gradient(${C.page},${C.page});color:${C.text};">
<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${escapeHtml(preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" class="email-page" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${C.page};background-image:linear-gradient(${C.page},${C.page});">
<tr><td align="center" style="padding:32px 12px;">
  <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
  <table role="presentation" class="container email-card" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;background-color:${C.card};background-image:linear-gradient(${C.card},${C.card});color:${C.text};">
    <tr><td class="px" align="center" style="padding:44px 48px 28px 48px;">
      <a href="${SITE}" style="text-decoration:none;">${logoBlock(brand, 44)}</a>
    </td></tr>
    <tr><td class="px" style="padding:0 48px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-top:1px solid ${C.line};font-size:0;line-height:0;height:1px;">&nbsp;</td></tr></table>
    </td></tr>
    ${body}
    <tr><td class="px" style="padding:0 48px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-top:1px solid ${C.line};font-size:0;line-height:0;height:1px;">&nbsp;</td></tr></table>
    </td></tr>
    <tr><td class="px" align="center" style="padding:32px 48px 40px 48px;font-family:${FONT};">
      ${logoBlock(brand, 28)}
      <p style="margin:14px 0 0 0;font-family:${FONT};font-size:13px;line-height:20px;font-style:italic;color:${C.accent};">${TAGLINE}</p>
      <p style="margin:16px 0 0 0;font-family:${FONT};font-size:12px;line-height:20px;color:${C.muted};">
        <a href="${SITE}" style="color:${C.muted};text-decoration:none;">matina.com.np</a>
        &nbsp;&middot;&nbsp;
        <a href="${INSTAGRAM}" style="color:${C.muted};text-decoration:none;">Instagram @matina.clo</a>
        &nbsp;&middot;&nbsp;
        <a href="mailto:${SUPPORT}" style="color:${C.muted};text-decoration:none;">${SUPPORT}</a>
      </p>
      <p style="margin:12px 0 0 0;font-family:${FONT};font-size:11px;line-height:18px;color:#A3A3A3;">&copy; ${new Date().getFullYear()} Matina Clothing. Kathmandu, Nepal.</p>
    </td></tr>
  </table>
  <!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;
}

const TEXT_FOOTER = `--
Matina Clothing
${TAGLINE}
${SITE}
Instagram: @matina.clo (${INSTAGRAM})
Support: ${SUPPORT}`;

/* ------------------------------------------------------------------ */
/* Verification / password reset code (sent from noreply@)            */
/* ------------------------------------------------------------------ */

export type CodePurpose = 'verify_email' | 'reset_password';

export function codeEmail(opts: {
  purpose: CodePurpose;
  code: string;
  expiryMinutes: number;
  fullName: string;
  brand: Brand;
}): { subject: string; html: string; text: string } {
  const { purpose, code, expiryMinutes, brand } = opts;
  const firstName = opts.fullName.trim().split(/\s+/)[0] || 'there';
  const verify = purpose === 'verify_email';
  const subject = verify
    ? 'Verify Your Email Address | Matina Clothing'
    : 'Reset Your Password | Matina Clothing';
  const heading = verify ? 'VERIFY YOUR EMAIL ADDRESS' : 'RESET YOUR PASSWORD';
  const intro = verify
    ? `Welcome to Matina Clothing! We're happy to have you here.`
    : `We received a request to reset the password for your Matina Clothing account.`;
  const ask = verify
    ? 'To complete your registration, please verify your email address using the code below.'
    : 'Use the code below to choose a new password.';

  const body = `
    <tr><td class="px" align="center" style="padding:40px 48px 8px 48px;font-family:${FONT};">
      <h1 class="hero-title" style="margin:0;font-family:${FONT};font-size:24px;line-height:32px;font-weight:600;letter-spacing:0.12em;color:${C.text};">${heading}</h1>
      <p style="margin:20px 0 0 0;font-family:${FONT};font-size:15px;line-height:24px;color:${C.text};">Hi ${escapeHtml(firstName)},</p>
      <p style="margin:8px 0 0 0;font-family:${FONT};font-size:15px;line-height:24px;color:${C.muted};">${escapeHtml(intro)}</p>
      <p style="margin:8px 0 0 0;font-family:${FONT};font-size:15px;line-height:24px;color:${C.muted};">${escapeHtml(ask)}</p>
    </td></tr>
    <tr><td class="px" align="center" style="padding:28px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;">
        <tr><td align="center" class="email-otp" style="background-color:${C.otpBg};background-image:linear-gradient(${C.otpBg},${C.otpBg});border:1px solid ${C.line};padding:22px 36px;">
          <span class="otp" style="font-family:${FONT};font-size:34px;line-height:40px;font-weight:700;letter-spacing:10px;color:${C.text};mso-line-height-rule:exactly;">${escapeHtml(code)}</span>
        </td></tr>
      </table>
      <p style="margin:16px 0 0 0;font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted};">This code is valid for <strong style="color:${C.text};font-weight:600;">${expiryMinutes} minutes</strong>.</p>
    </td></tr>
    <tr><td class="px" style="padding:28px 48px 40px 48px;font-family:${FONT};">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-left:2px solid ${C.accent};">
        <tr><td style="padding:2px 0 2px 16px;font-family:${FONT};font-size:13px;line-height:21px;color:${C.muted};">
          <strong style="color:${C.text};font-weight:600;">Keep your account safe</strong><br>
          Never share this code with anyone.<br>
          Matina Clothing will never ask for your code.<br>
          If you did not request this code, you can safely ignore this email.
        </td></tr>
      </table>
    </td></tr>`;

  const html = shell({
    title: subject,
    preheader: `${code} is your Matina Clothing ${verify ? 'verification' : 'password reset'} code. Valid for ${expiryMinutes} minutes.`,
    brand,
    body,
  });

  const text = `${heading}

Hi ${firstName},

${intro}
${ask}

Your code: ${code}

This code is valid for ${expiryMinutes} minutes.

Never share this code with anyone. Matina Clothing will never ask for your code.
If you did not request this code, you can safely ignore this email.

${TEXT_FOOTER}
`;
  return { subject, html, text };
}

/* ------------------------------------------------------------------ */
/* Order confirmation (sent from orders@)                             */
/* ------------------------------------------------------------------ */

export interface OrderEmailItem {
  name: string;
  size: string;
  colour: string;
  quantity: number;
  lineTotal: string;
  imageUrl: string | null;
}

export interface OrderEmailData {
  orderNumber: string;
  orderDate: string;
  customerName: string;
  phone: string;
  addressLines: string[];
  paymentMethod: string;
  paymentStatus: string;
  items: OrderEmailItem[];
  subtotal: string;
  delivery: string;
  discount: string | null;
  couponCode: string | null;
  total: string;
  orderUrl: string;
}

function summaryRow(label: string, value: string, opts: { strong?: boolean } = {}): string {
  const size = opts.strong ? 16 : 14;
  const weight = opts.strong ? 600 : 400;
  const color = opts.strong ? C.text : C.muted;
  return `<tr>
    <td style="padding:6px 0;font-family:${FONT};font-size:${size}px;line-height:22px;font-weight:${weight};color:${color};">${label}</td>
    <td align="right" style="padding:6px 0;font-family:${FONT};font-size:${size}px;line-height:22px;font-weight:${weight};color:${C.text};white-space:nowrap;">${value}</td>
  </tr>`;
}

export function orderConfirmationEmail(order: OrderEmailData, brand: Brand) {
  const subject = `Your order ${order.orderNumber} is confirmed | Matina Clothing`;

  const itemsHtml = order.items
    .map((item, i) => {
      const thumb = item.imageUrl
        ? `<img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.name)}" width="88" height="110" style="display:block;width:88px;height:110px;object-fit:contain;border:0;background-color:transparent;">`
        : `<div style="width:88px;height:110px;background-color:${C.otpBg};"></div>`;
      const border = i === 0 ? '' : `border-top:1px solid ${C.line};`;
      const details = [item.size && `Size ${item.size}`, item.colour].filter(Boolean).map(escapeHtml).join(' &nbsp;/&nbsp; ');
      return `<tr><td style="${border}padding:18px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
          <td width="88" valign="top" style="width:88px;">${thumb}</td>
          <td valign="top" style="padding-left:18px;font-family:${FONT};">
            <p style="margin:0;font-family:${FONT};font-size:14px;line-height:21px;font-weight:600;color:${C.text};">${escapeHtml(item.name)}</p>
            <p style="margin:6px 0 0 0;font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted};">${details}</p>
            <p style="margin:2px 0 0 0;font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted};">Qty ${item.quantity}</p>
          </td>
          <td valign="top" align="right" style="font-family:${FONT};font-size:14px;line-height:21px;font-weight:600;color:${C.text};white-space:nowrap;">${escapeHtml(item.lineTotal)}</td>
        </tr></table>
      </td></tr>`;
    })
    .join('');

  const label = (t: string) =>
    `<p style="margin:0 0 10px 0;font-family:${FONT};font-size:11px;line-height:16px;font-weight:600;letter-spacing:0.18em;text-transform:uppercase;color:${C.accent};">${t}</p>`;

  const body = `
    <tr><td class="px" align="center" style="padding:44px 48px 8px 48px;font-family:${FONT};">
      <h1 class="hero-title" style="margin:0;font-family:${FONT};font-size:26px;line-height:34px;font-weight:600;letter-spacing:0.1em;color:${C.text};">YOUR ORDER IS CONFIRMED!</h1>
      <p style="margin:16px auto 0 auto;max-width:440px;font-family:${FONT};font-size:15px;line-height:24px;color:${C.muted};">Thank you for choosing Matina. We're excited to be part of your style journey.</p>
    </td></tr>
    <tr><td class="px" align="center" style="padding:28px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;"><tr>
        <td align="center" style="border:1px solid ${C.line};padding:16px 32px;font-family:${FONT};">
          <p style="margin:0;font-family:${FONT};font-size:11px;line-height:16px;letter-spacing:0.18em;text-transform:uppercase;color:${C.muted};">Order number</p>
          <p style="margin:6px 0 0 0;font-family:${FONT};font-size:22px;line-height:28px;font-weight:700;letter-spacing:0.06em;color:${C.text};">${escapeHtml(order.orderNumber)}</p>
          <p style="margin:6px 0 0 0;font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted};">${escapeHtml(order.orderDate)}</p>
        </td>
      </tr></table>
    </td></tr>

    <tr><td class="px" style="padding:36px 48px 0 48px;">
      ${label('Order summary')}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${C.line};border-bottom:1px solid ${C.line};">
        ${itemsHtml}
      </table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px;">
        ${summaryRow('Subtotal', escapeHtml(order.subtotal))}
        ${summaryRow('Delivery', escapeHtml(order.delivery))}
        ${order.discount ? summaryRow(`Discount${order.couponCode ? ` (${escapeHtml(order.couponCode)})` : ''}`, `&minus;${escapeHtml(order.discount)}`) : ''}
        <tr><td colspan="2" style="padding-top:8px;border-bottom:1px solid ${C.line};font-size:0;line-height:0;">&nbsp;</td></tr>
        ${summaryRow('Total', escapeHtml(order.total), { strong: true })}
      </table>
    </td></tr>

    <tr><td class="px" style="padding:36px 48px 0 48px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td class="stack" width="50%" valign="top" style="padding-right:12px;font-family:${FONT};">
          ${label('Delivery to')}
          <p style="margin:0;font-family:${FONT};font-size:14px;line-height:22px;font-weight:600;color:${C.text};">${escapeHtml(order.customerName)}</p>
          <p style="margin:4px 0 0 0;font-family:${FONT};font-size:14px;line-height:22px;color:${C.muted};">${order.addressLines.map(escapeHtml).join('<br>')}</p>
          <p style="margin:4px 0 0 0;font-family:${FONT};font-size:14px;line-height:22px;color:${C.muted};">${escapeHtml(order.phone)}</p>
        </td>
        <td class="stack stack-gap" width="50%" valign="top" style="padding-left:12px;font-family:${FONT};">
          ${label('Payment')}
          <p style="margin:0;font-family:${FONT};font-size:14px;line-height:22px;font-weight:600;color:${C.text};">${escapeHtml(order.paymentMethod)}</p>
          <p style="margin:4px 0 0 0;font-family:${FONT};font-size:14px;line-height:22px;color:${C.muted};">${escapeHtml(order.paymentStatus)}</p>
        </td>
      </tr></table>
    </td></tr>

    <tr><td class="px" align="center" style="padding:40px 48px 44px 48px;">
      <!--[if mso]>
      <v:rect xmlns:v="urn:schemas-microsoft-com:vml" href="${escapeHtml(order.orderUrl)}" style="height:48px;v-text-anchor:middle;width:240px;" stroke="f" fillcolor="#171717">
        <center style="color:#ffffff;font-family:Arial,sans-serif;font-size:13px;font-weight:bold;letter-spacing:2px;">VIEW YOUR ORDER</center>
      </v:rect>
      <![endif]-->
      <!--[if !mso]><!-->
      <a class="email-btn" href="${escapeHtml(order.orderUrl)}" style="display:inline-block;background-color:#171717;background-image:linear-gradient(#171717,#171717);color:#FFFFFF;font-family:${FONT};font-size:13px;line-height:48px;font-weight:600;letter-spacing:0.18em;text-decoration:none;padding:0 40px;">VIEW YOUR ORDER</a>
      <!--<![endif]-->
      <p style="margin:18px 0 0 0;font-family:${FONT};font-size:12px;line-height:19px;color:${C.muted};">Questions about your order? Reply to this email or write to <a href="mailto:${SUPPORT}" style="color:${C.text};">${SUPPORT}</a>.</p>
    </td></tr>`;

  const html = shell({
    title: subject,
    preheader: `Order ${order.orderNumber} confirmed. Total ${order.total}.`,
    brand,
    body,
  });

  const lines = order.items
    .map(
      (i) =>
        `- ${i.name}${i.size ? ` | Size ${i.size}` : ''}${i.colour ? ` | ${i.colour}` : ''} | Qty ${i.quantity} | ${i.lineTotal}`
    )
    .join('\n');
  const text = `YOUR ORDER IS CONFIRMED!

Thank you for choosing Matina. We're excited to be part of your style journey.

Order number: ${order.orderNumber}
Order date: ${order.orderDate}

ORDER SUMMARY
${lines}

Subtotal: ${order.subtotal}
Delivery: ${order.delivery}${order.discount ? `\nDiscount${order.couponCode ? ` (${order.couponCode})` : ''}: -${order.discount}` : ''}
Total: ${order.total}

DELIVERY TO
${order.customerName}
${order.addressLines.join('\n')}
${order.phone}

PAYMENT
${order.paymentMethod} (${order.paymentStatus})

View your order: ${order.orderUrl}

Questions? Reply to this email or write to ${SUPPORT}.

${TEXT_FOOTER}
`;
  return { subject, html, text };
}
