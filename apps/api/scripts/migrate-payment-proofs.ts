/**
 * Audit F-13 one-time migration: moves payment proofs referenced by orders from the public
 * uploads/payment-proofs folder into private storage, re-encoding them to WebP, and updates
 * each order's paymentProofUrl. Unreferenced files are listed (and removed with --delete-orphans).
 *
 *   pnpm --filter @matina/api exec tsx scripts/migrate-payment-proofs.ts
 */
import dotenv from 'dotenv';
import path from 'path';
dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

import fs from 'fs';
import { prisma } from '../src/lib/prisma';
import { PUBLIC_UPLOAD_DIR, storeImageAsWebp } from '../src/lib/uploads';
import {
  PAYMENT_PROOF_DIR,
  paymentProofFileName,
  paymentProofUrl,
} from '../src/routes/payment-proofs';

const legacyDir = path.join(PUBLIC_UPLOAD_DIR, 'payment-proofs');

async function main() {
  const orders = await prisma.order.findMany({
    where: { paymentProofUrl: { contains: '/uploads/payment-proofs/' } },
    select: { id: true, orderNumber: true, customerId: true, paymentProofUrl: true },
  });
  const migrated = new Set<string>();

  for (const order of orders) {
    const name = path.basename(new URL(order.paymentProofUrl!).pathname);
    const src = path.join(legacyDir, name);
    if (!fs.existsSync(src)) {
      console.warn(`${order.orderNumber}: file ${name} not found, clearing URL`);
      await prisma.order.update({ where: { id: order.id }, data: { paymentProofUrl: null } });
      continue;
    }
    try {
      const uuidName = await storeImageAsWebp({
        buffer: fs.readFileSync(src),
        allowed: ['jpeg', 'png', 'webp'],
        dir: PAYMENT_PROOF_DIR,
        maxWidth: 2000,
      });
      const fileName = paymentProofFileName(order.customerId || 'legacy', uuidName);
      fs.renameSync(path.join(PAYMENT_PROOF_DIR, uuidName), path.join(PAYMENT_PROOF_DIR, fileName));
      await prisma.order.update({
        where: { id: order.id },
        data: { paymentProofUrl: paymentProofUrl(fileName) },
      });
      migrated.add(name);
      console.log(`${order.orderNumber}: migrated ${name}`);
    } catch (err) {
      console.warn(`${order.orderNumber}: ${name} is not a valid image (${(err as Error).message}); clearing URL`);
      await prisma.order.update({ where: { id: order.id }, data: { paymentProofUrl: null } });
    }
  }

  const leftovers = fs.existsSync(legacyDir) ? fs.readdirSync(legacyDir) : [];
  for (const f of leftovers) {
    const p = path.join(legacyDir, f);
    if (migrated.has(f) || process.argv.includes('--delete-orphans')) {
      fs.unlinkSync(p);
      if (!migrated.has(f)) console.log(`deleted orphan ${f}`);
    } else {
      console.log(`orphan (not referenced by any order): ${f}`);
    }
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
