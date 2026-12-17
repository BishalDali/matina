import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { hasPermission } from '@matina/shared';
import { prisma } from '../lib/prisma';
import { getApiPublicUrl } from '../lib/env';
import { PRIVATE_UPLOAD_DIR } from '../lib/uploads';
import { getAdminFromRequest } from '../middleware/auth';
import { getActiveCustomerFromRequest } from '../middleware/customerAuth';

/**
 * Payment proofs (bank/QR screenshots) are stored outside the public uploads folder and
 * served only to the customer who uploaded them or to staff with orders:read (audit F-13).
 */
export const PAYMENT_PROOF_DIR = path.join(PRIVATE_UPLOAD_DIR, 'payment-proofs');
export const PAYMENT_PROOF_PATH = '/api/v1/payment-proofs/';

const FILE_RE = /^([A-Za-z0-9]+|legacy)_[0-9a-f-]{36}\.webp$/;

export function paymentProofFileName(ownerId: string, uuidName: string): string {
  return `${ownerId}_${uuidName}`;
}

export function paymentProofUrl(fileName: string): string {
  return `${getApiPublicUrl()}${PAYMENT_PROOF_PATH}${fileName}`;
}

export const paymentProofsRouter = Router();

paymentProofsRouter.get('/payment-proofs/:file', async (req, res, next) => {
  try {
    const file = req.params.file;
    const match = FILE_RE.exec(file);
    if (!match) return res.status(404).end();

    let allowed = false;
    const admin = await getAdminFromRequest(req);
    if (admin && hasPermission(admin.role, 'orders:read')) {
      allowed = true;
    } else {
      const customer = await getActiveCustomerFromRequest(req);
      if (customer) {
        allowed =
          match[1] === customer.sub ||
          (await prisma.order.count({
            where: { customerId: customer.sub, paymentProofUrl: paymentProofUrl(file) },
          })) > 0;
      }
    }
    if (!allowed) return res.status(404).end();

    const fullPath = path.join(PAYMENT_PROOF_DIR, file);
    if (!fs.existsSync(fullPath)) return res.status(404).end();

    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.type('image/webp');
    return res.sendFile(fullPath);
  } catch (err) {
    return next(err);
  }
});
