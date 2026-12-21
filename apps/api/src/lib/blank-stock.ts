import type { Prisma } from '@prisma/client';

type DbClient = Prisma.TransactionClient | Omit<Prisma.TransactionClient, never>;

/**
 * Finds a BlankStock row matching category, optional productTypeId, colour, and size.
 */
export async function findBlankStockEntry(
  db: any,
  params: {
    categoryId: string;
    productTypeId?: string | null;
    colourName: string;
    size: string;
  }
) {
  return db.blankStock.findFirst({
    where: {
      categoryId: params.categoryId,
      productTypeId: params.productTypeId ?? null,
      colourName: params.colourName,
      size: params.size,
    },
  });
}

/**
 * Resolves the active BlankStock row for an order or cart item, respecting productTypeId
 * when that product type maintains its own blank pool in the category.
 */
export async function resolveBlankStockForSelection(
  db: any,
  params: {
    categoryId: string;
    productTypeId?: string | null;
    colourName: string;
    size: string;
    fallbackBlankStockId?: string | null;
  }
): Promise<{ id: string; availableQty: number; lowStockThreshold: number; isActive: boolean } | null> {
  if (params.productTypeId) {
    const exact = await db.blankStock.findFirst({
      where: {
        categoryId: params.categoryId,
        productTypeId: params.productTypeId,
        colourName: params.colourName,
        size: params.size,
        isActive: true,
      },
      select: { id: true, availableQty: true, lowStockThreshold: true, isActive: true },
    });
    if (exact) return exact;

    const hasTypePool = await db.blankStock.count({
      where: {
        categoryId: params.categoryId,
        productTypeId: params.productTypeId,
        isActive: true,
      },
    });
    if (hasTypePool > 0) {
      return null;
    }
  }

  const untyped = await db.blankStock.findFirst({
    where: {
      categoryId: params.categoryId,
      productTypeId: null,
      colourName: params.colourName,
      size: params.size,
      isActive: true,
    },
    select: { id: true, availableQty: true, lowStockThreshold: true, isActive: true },
  });
  if (untyped) return untyped;

  if (params.fallbackBlankStockId) {
    const fallback = await db.blankStock.findFirst({
      where: { id: params.fallbackBlankStockId, isActive: true },
      select: { id: true, availableQty: true, lowStockThreshold: true, isActive: true },
    });
    if (fallback && (!params.productTypeId || fallback.id === params.fallbackBlankStockId)) {
      return fallback;
    }
  }

  return null;
}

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
  tx: Prisma.TransactionClient,
  blank: {
    id: string;
    categoryId: string;
    productTypeId?: string | null;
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
    const existing = await tx.productVariant.findUnique({
      where: {
        productId_colourName_size: {
          productId: product.id,
          colourName: blank.colourName,
          size: blank.size,
        },
      },
      select: { id: true, blankStockId: true },
    });

    if (existing) {
      await tx.productVariant.update({
        where: { id: existing.id },
        data: {
          // Prefer untyped blank as default link, or set if none is linked yet
          ...(!existing.blankStockId || !blank.productTypeId
            ? { blankStockId: blank.id }
            : {}),
          colourHex: blank.colourHex,
          ...(blank.isActive ? { isActive: true } : {}),
        },
      });
    } else {
      const sku = buildVariantSku(product.skuPrefix, blank.colourName, blank.size);
      await tx.productVariant.create({
        data: {
          productId: product.id,
          blankStockId: blank.id,
          colourName: blank.colourName,
          colourHex: blank.colourHex,
          size: blank.size,
          sku,
          isActive: blank.isActive,
        },
      });
    }
  }
}

/**
 * Ensures a product has ProductVariant rows synced from all active BlankStock entries
 * in its category.
 */
export async function syncProductVariantsFromBlankStock(
  tx: Prisma.TransactionClient,
  product: { id: string; categoryId: string; skuPrefix: string }
) {
  const blanks = await tx.blankStock.findMany({
    where: { categoryId: product.categoryId, isActive: true },
    orderBy: [{ productTypeId: 'asc' }],
  });

  // Deduplicate by (colourName, size), preferring untyped blank (productTypeId === null) as default
  const byCombo = new Map<string, (typeof blanks)[number]>();
  for (const b of blanks) {
    const key = `${b.colourName}::${b.size}`;
    if (!byCombo.has(key) || b.productTypeId === null) {
      byCombo.set(key, b);
    }
  }

  for (const blank of byCombo.values()) {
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

  // Deactivate variants for this product whose (colourName, size) has no active blank stock
  const existingVariants = await tx.productVariant.findMany({
    where: { productId: product.id },
    select: { id: true, colourName: true, size: true },
  });
  const staleIds = existingVariants
    .filter((v) => !byCombo.has(`${v.colourName}::${v.size}`))
    .map((v) => v.id);

  if (staleIds.length > 0) {
    await tx.productVariant.updateMany({
      where: { id: { in: staleIds } },
      data: { isActive: false },
    });
  }
}
