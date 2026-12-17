import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import sharp from 'sharp';
import { storefrontRouter } from './routes/storefront';
import { cartCheckoutRouter } from './routes/cart-checkout';
import { adminAuthRouter } from './routes/admin-auth';
import { adminCatalogueRouter } from './routes/admin-catalogue';
import { adminOperationsRouter } from './routes/admin-operations';
import { customWearRouter } from './routes/custom-wear';
import { customerAuthRouter } from './routes/customer-auth';
import { fonepayRouter } from './routes/fonepay';
import { paymentProofsRouter } from './routes/payment-proofs';
import { errorHandler } from './middleware/error';
import { adminCsrfGuard } from './middleware/auth';
import { assertRequiredSecrets } from './lib/env';
import { assertMailConfigured } from './lib/mailer';
import { startPendingPaymentExpiryJob } from './lib/order-expiry';
import { handleUploadErrors, PUBLIC_UPLOAD_DIR, publicUploadsStatic } from './lib/uploads';

// Refuse to start with missing or weak secrets rather than falling back to a known value.
assertRequiredSecrets();
assertMailConfigured();

const app = express();
app.set('trust proxy', 1);
const PORT = parseInt(process.env.PORT || '4000', 10);

const allowedOrigins = (
  process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:5173'
)
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);
// Admin content (rich pages, sections) may be larger; everything public stays small (audit F-12).
app.use('/api/v1/admin', express.json({ limit: '2mb' }));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

// Static uploaded images
app.use('/uploads', publicUploadsStatic());

// Serve transparent PNG versions of WebP uploads for email clients (Gmail proxy strips WebP alpha)
app.get('/email-assets/:filename', async (req, res) => {
  const filename = req.params.filename;
  if (!/^[a-zA-Z0-9._-]+\.png$/i.test(filename)) {
    return res.status(400).end();
  }
  const webpName = filename.replace(/\.png$/i, '.webp');
  const candidateWebp = path.resolve(PUBLIC_UPLOAD_DIR, webpName);
  const candidatePng = path.resolve(PUBLIC_UPLOAD_DIR, filename);
  const rootWithSep = PUBLIC_UPLOAD_DIR.endsWith(path.sep)
    ? PUBLIC_UPLOAD_DIR
    : `${PUBLIC_UPLOAD_DIR}${path.sep}`;
  if (!candidateWebp.startsWith(rootWithSep) || !candidatePng.startsWith(rootWithSep)) {
    return res.status(403).end();
  }
  const srcPath = fs.existsSync(candidateWebp)
    ? candidateWebp
    : fs.existsSync(candidatePng)
    ? candidatePng
    : null;
  if (!srcPath) {
    return res.status(404).end();
  }
  try {
    const pngBuffer = await sharp(srcPath).png().toBuffer();
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    return res.send(pngBuffer);
  } catch {
    return res.status(500).end();
  }
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'matina-api' });
});

app.use('/api/v1/admin', adminCsrfGuard);
app.use('/api/v1/storefront', storefrontRouter);
app.use('/api/v1', customerAuthRouter);
app.use('/api/v1', cartCheckoutRouter);
app.use('/api/v1', fonepayRouter);
app.use('/api/v1', paymentProofsRouter);
app.use('/api/v1', customWearRouter);
app.use('/api/v1/admin', adminAuthRouter);
app.use('/api/v1/admin', adminCatalogueRouter);
app.use('/api/v1/admin', adminOperationsRouter);

app.use(handleUploadErrors);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Matina API running on http://localhost:${PORT}`);
  startPendingPaymentExpiryJob();
});
