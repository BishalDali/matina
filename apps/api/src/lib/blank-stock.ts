import type { Prisma } from '@prisma/client';

type TxClient = Prisma.TransactionClient;

/**
 * Generates a deterministic SKU from product prefix, colour name, and size.
 */
export function buildVariantSku(skuPrefix: string, colourName: string, size: string): string {
  const cleanColour = colourName
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 8) || 'CLR';
  const cleanSize = size
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '') || 'SZ';
  return `${skuPrefix.toUpperCase()}-${cleanColour}-${cleanSize}`;
}

/**
 * Resolves available quantity and low-stock threshold from a variant's shared blank stock
 * pool, falling back to legacy per-variant inventory if present.
 */
export function resolveVariantStock(variant: {
  blankStock?: { availableQty: number; lowStockThreshold: number; isActive?: boolean } | null;
  inventory?: { availableQty: number; lowStockThreshold: number } | null;
}): { availableQty: number; lowStockThreshold: number } {
  if (variant.blankStock) {
    return {
      availableQty: variant.blankStock.isActive === false ? 0 : variant.blankStock.availableQty,
      lowStockThreshold: variant.blankStock.lowStockThreshold,
    };
  }
  return {
    availableQty: variant.inventory?.availableQty ?? 0,
    lowStockThreshold: variant.inventory?.lowStockThreshold ?? 5,
  };
}

/**
 * Ensures all products in a category have a ProductVariant linked to the given BlankStock.
 */
export async function syncCategoryVariantsForBlankStock(
  tx: TxClient,
  blank: {
    id: string;
    categoryId: string;
    colourName: string;
    colourHex: string;
    size: string;
    isActive: boolean;
  }
) {
  const products = await tx.product.findMany({
    where: { categoryId: blank.categoryId },
    select: { id: true, skuPrefix: true },
  });

  for (const product of products) {
    const sku = buildVariantSku(product.skuPrefix, blank.colourName, blank.size);
    await tx.productVariant.upsert({
      where: {
        productId_colourName_size: {
          productId: product.id,
          colourName: blank.colourName,
          size: blank.size,
        },
      },
      create: {
        productId: product.id,
        blankStockId: blank.id,
        colourName: blank.colourName,
        colourHex: blank.colourHex,
        size: blank.size,
        sku,
        isActive: blank.isActive,
      },
      update: {
        blankStockId: blank.id,
        colourHex: blank.colourHex,
        isActive: blank.isActive,
      },
    });
  }
}

/**
 * Ensures a product has ProductVariant rows synced from all active BlankStock entries
 * in its category.
 */
export async function syncProductVariantsFromBlankStock(
  tx: TxClient,
  product: { id: string; categoryId: string; skuPrefix: string }
) {
  const blanks = await tx.blankStock.findMany({
    where: { categoryId: product.categoryId, isActive: true },
  });

  const activeBlankIds = new Set(blanks.map((b) => b.id));

  for (const blank of blanks) {
    const sku = buildVariantSku(product.skuPrefix, blank.colourName, blank.size);
    await tx.productVariant.upsert({
      where: {
        productId_colourName_size: {
          productId: product.id,
          colourName: blank.colourName,
          size: blank.size,
        },
      },
      create: {
        productId: product.id,
        blankStockId: blank.id,
        colourName: blank.colourName,
        colourHex: blank.colourHex,
        size: blank.size,
        sku,
        isActive: true,
      },
      update: {
        blankStockId: blank.id,
        colourHex: blank.colourHex,
        isActive: true,
      },
    });
  }

  // Deactivate variants for this product whose blank stock no longer exists or is inactive
  const existingVariants = await tx.productVariant.findMany({
    where: { productId: product.id },
    select: { id: true, blankStockId: true },
  });
  const staleIds = existingVariants
    .filter((v) => !v.blankStockId || !activeBlankIds.has(v.blankStockId))
    .map((v) => v.id);

  if (staleIds.length > 0) {
    await tx.productVariant.updateMany({
      where: { id: { in: staleIds } },
      data: { isActive: false },
    });
  }
}
