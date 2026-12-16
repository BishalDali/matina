import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import sharp from 'sharp';

/**
 * Safe image upload handling (audit F-03).
 *
 * - Files are buffered in memory; the client's file name and Content-Type are never trusted.
 * - The real format is detected from the bytes with sharp, and only allow-listed formats pass.
 * - Every image is re-encoded to WebP (drops EXIF and anything appended to the file) and saved
 *   under a random UUID name, so an uploaded file can never be served as HTML/JS.
 */

export const PUBLIC_UPLOAD_DIR = path.resolve(process.cwd(), process.env.UPLOAD_DIR || 'uploads');

/** Private files (payment proofs) live outside the publicly served folder. */
export const PRIVATE_UPLOAD_DIR = path.resolve(
  process.cwd(),
  process.env.PRIVATE_UPLOAD_DIR || 'private-uploads'
);

export type ImageFormat = 'jpeg' | 'png' | 'webp' | 'svg';

const MAX_INPUT_PIXELS = 50_000_000; // ~7000 x 7000

export function imageUpload(maxBytes: number) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1, fields: 10 },
  });
}

export class UploadRejectedError extends Error {
  status = 400;
}

interface StoreOptions {
  buffer: Buffer;
  allowed: ImageFormat[];
  /** Absolute directory to write into. */
  dir: string;
  /** Downscale wider images to this width. Omit to keep the original size. */
  maxWidth?: number;
  quality?: number;
}

/** Detects the real image format, re-encodes to WebP and returns the generated file name. */
export async function storeImageAsWebp({
  buffer,
  allowed,
  dir,
  maxWidth,
  quality = 85,
}: StoreOptions): Promise<string> {
  let format: string | undefined;
  try {
    format = (await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS }).metadata()).format;
  } catch {
    throw new UploadRejectedError('The uploaded file is not a valid image.');
  }

  if (!format || !(allowed as string[]).includes(format)) {
    throw new UploadRejectedError(
      `Only ${allowed.map((f) => f.toUpperCase()).join(', ')} images are allowed.`
    );
  }

  fs.mkdirSync(dir, { recursive: true });
  const filename = `${crypto.randomUUID()}.webp`;

  let pipeline = sharp(buffer, {
    limitInputPixels: MAX_INPUT_PIXELS,
    // SVGs (admin only) are rasterised; give them a sensible resolution.
    ...(format === 'svg' ? { density: 300 } : {}),
  }).rotate();
  if (maxWidth) pipeline = pipeline.resize({ width: maxWidth, withoutEnlargement: true });

  try {
    await pipeline.webp({ quality }).toFile(path.join(dir, filename));
  } catch {
    throw new UploadRejectedError('The uploaded image could not be processed.');
  }
  return filename;
}

/** Turns multer size errors into a clear 400/413 instead of a 500. */
export function handleUploadErrors(err: unknown, _req: Request, res: Response, next: NextFunction) {
  if (err instanceof multer.MulterError) {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(status).json({
      error: err.code === 'LIMIT_FILE_SIZE' ? 'The file is too large.' : 'Invalid upload.',
    });
  }
  if (err instanceof UploadRejectedError) {
    return res.status(400).json({ error: err.message });
  }
  return next(err);
}

const SERVABLE_IMAGE_EXT = new Set(['.webp', '.jpg', '.jpeg', '.png', '.svg']);

/**
 * Serves the public uploads folder with headers that stop any file from running script,
 * and refuses anything that is not an image extension.
 */
export function publicUploadsStatic() {
  const router = express.Router();
  router.use((req, res, next) => {
    const ext = path.extname(req.path).toLowerCase();
    // Payment proofs are private (audit F-13); old copies here must never be served.
    if (req.path.startsWith('/payment-proofs/') || !SERVABLE_IMAGE_EXT.has(ext)) {
      return res.status(404).end();
    }
    return next();
  });
  router.use(
    express.static(PUBLIC_UPLOAD_DIR, {
      dotfiles: 'deny',
      index: false,
      redirect: false,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader(
          'Content-Security-Policy',
          "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox"
        );
        res.setHeader('Content-Disposition', 'inline');
      },
    })
  );
  return router;
}
