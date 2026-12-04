import { PrismaClient } from '@prisma/client';
import { syncCategoryVariantsForBlankStock } from '../src/lib/blank-stock';

const prisma = new PrismaClient();

async function main() {
  const existingCount = await prisma.blankStock.count();
  if (existingCount > 0) {
    console.log(`BlankStock already populated (${existingCount} rows). Skipping backfill.`);
    return;
  }

  const variants = await prisma.productVariant.findMany({
    where: { isActive: true },
    include: {
      product: { select: { id: true, categoryId: true } },
      inventory: true,
    },
  });

  const poolMap = new Map<
    string,
    {
      categoryId: string;
      colourName: string;
      colourHex: string;
      size: string;
      availableQty: number;
      lowStockThreshold: number;
    }
  >();

  for (const v of variants) {
    const key = `${v.product.categoryId}::${v.colourName.trim()}::${v.size.trim().toUpperCase()}`;
    const qty = v.inventory?.availableQty ?? 0;
    const threshold = v.inventory?.lowStockThreshold ?? 5;
    const current = poolMap.get(key);
    if (!current) {
      poolMap.set(key, {
        categoryId: v.product.categoryId,
        colourName: v.colourName.trim(),
        colourHex: v.colourHex || '#1C1917',
        size: v.size.trim().toUpperCase(),
        availableQty: qty,
        lowStockThreshold: threshold,
      });
    } else if (qty > current.availableQty) {
      current.availableQty = qty;
    }
  }

  await prisma.$transaction(async (tx) => {
    for (const pool of poolMap.values()) {
      const blank = await tx.blankStock.create({
        data: {
          categoryId: pool.categoryId,
          colourName: pool.colourName,
          colourHex: pool.colourHex,
          size: pool.size,
          availableQty: pool.availableQty,
          lowStockThreshold: pool.lowStockThreshold,
          isActive: true,
        },
      });
      await tx.blankStockMovement.create({
        data: {
          blankStockId: blank.id,
          delta: pool.availableQty,
          reason: 'opening_stock',
          note: 'Migrated from per-variant inventory to shared blank stock',
        },
      });
      await syncCategoryVariantsForBlankStock(tx, blank);
    }
  });

  console.log(`Backfilled ${poolMap.size} BlankStock pool(s) and synced product variants.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
