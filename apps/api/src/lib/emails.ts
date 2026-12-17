import { formatNPR } from '@matina/shared';
import { prisma } from './prisma';
import { getApiPublicUrl } from './env';
import { Brand, orderConfirmationEmail, OrderEmailItem } from './email-templates';
import { sendMail } from './mailer';

export function getSiteUrl(): string {
  return (process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://matina.com.np').replace(/\/+$/, '');
}

/**
 * Makes an image URL usable in an email: absolute, not SVG (Gmail and Outlook drop SVG),
 * and https in production. Returns null when the image cannot be used.
 */
function emailImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  let url: URL;
  try {
    url = new URL(raw.trim(), `${getApiPublicUrl()}/`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && process.env.NODE_ENV !== 'production')) {
    return null;
  }
  if (/\.svg$/i.test(url.pathname)) return null;
  const apiOrigin = new URL(getApiPublicUrl()).origin;
  const webpMatch = url.pathname.match(/^\/uploads\/([a-zA-Z0-9._-]+)\.webp$/i);
  if (url.origin === apiOrigin && webpMatch) {
    return `${getApiPublicUrl()}/email-assets/${webpMatch[1]}.png`;
  }
  return url.toString();
}

/** The logo uploaded in Admin → Settings → Brand, used as-is. Falls back to the MATINA wordmark. */
export async function getEmailBrand(): Promise<Brand> {
  try {
    const setting = await prisma.siteSetting.findUnique({ where: { key: 'brand_info' } });
    const value = (setting?.valueJson ?? {}) as Record<string, unknown>;
    return {
      logoUrl: emailImageUrl(value.desktopLogoUrl) ?? emailImageUrl(value.mobileLogoUrl),
      name: typeof value.name === 'string' && value.name.trim() ? value.name.trim() : 'Matina Clothing',
    };
  } catch {
    return { logoUrl: null, name: 'Matina Clothing' };
  }
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  COD: 'Cash on Delivery',
  FONEPAY: 'Checkout by Fonepay',
};

function paymentStatusLabel(method: string, status: string): string {
  if (status === 'paid') return 'Paid';
  if (status === 'failed') return 'Payment failed';
  return method === 'COD' ? 'Pay when your order arrives' : 'Awaiting payment';
}

function formatOrderDate(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kathmandu',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

/**
 * Emails the order confirmation from orders@ to the address on the order, or the
 * customer's account email. Never throws: a mail failure must not affect the order.
 */
export async function sendOrderConfirmation(orderId: string): Promise<void> {
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true, customer: { select: { email: true } } },
    });
    if (!order) return;
    const to = order.email || order.customer?.email;
    if (!to) return;

    const productIds = [...new Set(order.items.map((i) => i.productId).filter((id): id is string => Boolean(id)))];
    const images = productIds.length
      ? await prisma.productImage.findMany({
          where: { productId: { in: productIds } },
          orderBy: [{ displayOrder: 'asc' }],
          select: { productId: true, url: true, colourName: true, imageType: true },
        })
      : [];

    const pickImage = (productId: string | null, colour: string): string | null => {
      if (!productId) return null;
      const own = images.filter((img) => img.productId === productId);
      const sameColour = own.filter((img) => img.colourName && img.colourName.toLowerCase() === colour.toLowerCase());
      const ordered = [
        ...sameColour.filter((img) => img.imageType === 'front'),
        ...sameColour,
        ...own.filter((img) => img.imageType === 'front'),
        ...own,
      ];
      for (const img of ordered) {
        const url = emailImageUrl(img.url);
        if (url) return url;
      }
      return null;
    };

    const items: OrderEmailItem[] = order.items.map((item) => ({
      name: item.productNameSnapshot,
      size: item.sizeSnapshot,
      colour: item.colourSnapshot,
      quantity: item.quantity,
      lineTotal: formatNPR(item.lineTotalNpr),
      imageUrl: pickImage(item.productId, item.colourSnapshot),
    }));

    const area = [order.pathaoAreaName, order.pathaoZoneName, order.pathaoCityName].filter(Boolean).join(', ');
    const addressLines = [
      [order.streetTole, order.wardNo && `Ward ${order.wardNo}`].filter(Boolean).join(', '),
      area,
      [...new Set([order.municipality, order.district].filter(Boolean))].join(', '),
      order.province,
    ].filter((line): line is string => Boolean(line && line.trim()));

    const mail = orderConfirmationEmail(
      {
        orderNumber: order.orderNumber,
        orderDate: formatOrderDate(order.createdAt),
        customerName: order.customerName,
        phone: order.phone,
        addressLines,
        paymentMethod: PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod,
        paymentStatus: paymentStatusLabel(order.paymentMethod, order.paymentStatus),
        items,
        subtotal: formatNPR(order.subtotalNpr),
        delivery: order.deliveryFeeNpr > 0 ? formatNPR(order.deliveryFeeNpr) : 'Free',
        discount: order.discountNpr > 0 ? formatNPR(order.discountNpr) : null,
        couponCode: order.couponCode,
        total: formatNPR(order.totalNpr),
        orderUrl: `${getSiteUrl()}/account?order=${encodeURIComponent(order.orderNumber)}#order-${encodeURIComponent(order.orderNumber)}`,
      },
      await getEmailBrand()
    );
    await sendMail('orders', { to, ...mail });
  } catch (err) {
    console.error(`[mail] order confirmation for ${orderId} failed:`, (err as Error).message);
  }
}
