/**
 * Audit F-03 clean-up: lists (and with --delete removes) files in the public uploads
 * folder that are not plain raster images. Run on each environment after deploying:
 *
 *   pnpm --filter @matina/api exec tsx scripts/cleanup-uploads.ts            # dry run
 *   pnpm --filter @matina/api exec tsx scripts/cleanup-uploads.ts --delete   # remove
 */
import fs from 'fs';
import path from 'path';

const ALLOWED = new Set(['.webp', '.jpg', '.jpeg', '.png']);
const root = path.resolve(process.cwd(), process.env.UPLOAD_DIR || 'uploads');
const doDelete = process.argv.includes('--delete');

function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

const suspicious = walk(root).filter((f) => !ALLOWED.has(path.extname(f).toLowerCase()));
if (suspicious.length === 0) {
  console.log(`No non-image files found in ${root}`);
}
for (const f of suspicious) {
  if (doDelete) {
    fs.unlinkSync(f);
    console.log('deleted', path.relative(root, f));
  } else {
    console.log('would delete', path.relative(root, f));
  }
}
if (!doDelete && suspicious.length) console.log('\nRe-run with --delete to remove these files.');
