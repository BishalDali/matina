import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAdminAuth, requirePermission } from '../middleware/auth';
import {
  findBlankStockEntry,
  syncCategoryVariantsForBlankStock,
  syncProductVariantsFromBlankStock,
} from '../lib/blank-stock';

export const adminCatalogueRouter = Router();
adminCatalogueRouter.use(requireAdminAuth);

// Dashboard KPIs
adminCatalogueRouter.get(
  '/dashboard',
  requirePermission('dashboard:read'),
  async (req, res, next) => {
    try {
      const range = (req.query.range as string) || 'month';
      const now = new Date();
      let since = new Date(now.getFullYear(), now.getMonth(), 1);
      if (range === 'today') {
        since = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      } else if (range === 'week') {
        since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      } else if (range === 'all') {
        since = new Date(0);
      }

      const [
        totalOrders,
        pendingOrders,
        revenueAgg,
        costAgg,
        deliveredRevenueAgg,
        recentOrders,
        bestsellers,
        inventoryRows,
      ] = await Promise.all([
        prisma.order.count({ where: { createdAt: { gte: since } } }),
        prisma.order.count({
          where: { status: { in: ['confirmed', 'processing', 'packed'] } },
        }),
        prisma.order.aggregate({
          where: {
            createdAt: { gte: since },
            status: { notIn: ['cancelled', 'returned'] },
          },
          _sum: { totalNpr: true },
        }),
        prisma.order.aggregate({
          where: {
            createdAt: { gte: since },
            status: { notIn: ['cancelled', 'returned'] },
            actualCostNpr: { not: null },
          },
          _sum: { actualCostNpr: true },
          _count: { actualCostNpr: true },
        }),
        prisma.order.aggregate({
          where: {
            createdAt: { gte: since },
            status: 'delivered',
            actualCostNpr: { not: null },
          },
          _sum: { totalNpr: true, actualCostNpr: true },
        }),
        prisma.order.findMany({
          take: 8,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            orderNumber: true,
            customerName: true,
            phone: true,
            totalNpr: true,
            status: true,
            createdAt: true,
          },
        }),
        prisma.product.findMany({
          where: { status: 'published' },
          orderBy: { salesCount: 'desc' },
          take: 5,
          select: { id: true, name: true, slug: true, salesCount: true, basePriceNpr: true },
        }),
        prisma.blankStock.findMany({
          where: { isActive: true },
          include: {
            category: { select: { name: true, slug: true } },
          },
        }),
      ]);

      const shapedRows = inventoryRows.map((r) => ({
        ...r,
        variant: {
          sku: `${r.category.name} • ${r.colourName} / ${r.size}`,
          colourName: r.colourName,
          size: r.size,
          product: { name: r.category.name, slug: r.category.slug },
        },
      }));
      const outOfStock = shapedRows.filter((r) => r.availableQty <= 0);
      const lowStock = shapedRows.filter(
        (r) => r.availableQty > 0 && r.availableQty <= r.lowStockThreshold
      );

      const totalActualCostNpr = costAgg._sum.actualCostNpr ?? 0;
      const costTrackedOrdersCount = costAgg._count.actualCostNpr ?? 0;
      const deliveredNetProfitNpr =
        (deliveredRevenueAgg._sum.totalNpr ?? 0) -
        (deliveredRevenueAgg._sum.actualCostNpr ?? 0);

      res.json({
        totalOrders,
        pendingOrders,
        totalRevenueNpr: revenueAgg._sum.totalNpr ?? 0,
        totalActualCostNpr,
        costTrackedOrdersCount,
        deliveredNetProfitNpr,
        lowStockCount: lowStock.length,
        outOfStockCount: outOfStock.length,
        lowStockVariants: lowStock.slice(0, 10),
        outOfStockVariants: outOfStock.slice(0, 10),
        bestsellers,
        recentOrders,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Categories CRUD
adminCatalogueRouter.get(
  '/categories',
  requirePermission('categories:read'),
  async (_req, res, next) => {
    try {
      const items = await prisma.category.findMany({
        orderBy: { displayOrder: 'asc' },
        include: { _count: { select: { products: true } } },
      });
      res.json(items);
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.post(
  '/categories',
  requirePermission('categories:write'),
  async (req, res, next) => {
    try {
      const item = await prisma.category.create({ data: req.body });
      res.status(201).json(item);
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.patch(
  '/categories/:id',
  requirePermission('categories:write'),
  async (req, res, next) => {
    try {
      const item = await prisma.category.update({
        where: { id: req.params.id },
        data: req.body,
      });
      res.json(item);
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.delete(
  '/categories/:id',
  requirePermission('categories:write'),
  async (req, res, next) => {
    try {
      await prisma.category.delete({ where: { id: req.params.id } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

// Collections CRUD
adminCatalogueRouter.get(
  '/collections',
  requirePermission('collections:read'),
  async (_req, res, next) => {
    try {
      const items = await prisma.collection.findMany({
        orderBy: { displayOrder: 'asc' },
        include: { _count: { select: { products: true } } },
      });
      res.json(items);
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.post(
  '/collections',
  requirePermission('collections:write'),
  async (req, res, next) => {
    try {
      const item = await prisma.collection.create({ data: req.body });
      res.status(201).json(item);
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.patch(
  '/collections/:id',
  requirePermission('collections:write'),
  async (req, res, next) => {
    try {
      const item = await prisma.collection.update({
        where: { id: req.params.id },
        data: req.body,
      });
      res.json(item);
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.delete(
  '/collections/:id',
  requirePermission('collections:write'),
  async (req, res, next) => {
    try {
      await prisma.collection.delete({ where: { id: req.params.id } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

// Products CRUD
adminCatalogueRouter.get(
  '/products',
  requirePermission('products:read'),
  async (req, res, next) => {
    try {
      const q = (req.query.q as string) || '';
      const items = await prisma.product.findMany({
        where: q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { skuPrefix: { contains: q, mode: 'insensitive' } },
              ],
            }
          : undefined,
        orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
        include: {
          category: { select: { id: true, name: true } },
          collections: { include: { collection: { select: { id: true, name: true } } } },
          images: { orderBy: { displayOrder: 'asc' } },
          variants: {
            where: { isActive: true },
            include: { blankStock: true, inventory: true },
          },
          productTypes: {
            include: { productType: true },
            orderBy: { displayOrder: 'asc' },
          },
          offers: true,
        },
      });
      res.json(items);
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.post(
  '/products',
  requirePermission('products:write'),
  async (req, res, next) => {
    try {
      const {
        collectionIds = [],
        images = [],
        variants = [],
        productTypes = [],
        ...productData
      } = req.body;

      const created = await prisma.$transaction(async (tx) => {
        const product = await tx.product.create({
          data: {
            ...productData,
            collections: {
              create: (collectionIds as string[]).map((cid) => ({
                collectionId: cid,
              })),
            },
            ...(Array.isArray(productTypes) && productTypes.length > 0
              ? {
                  productTypes: {
                    create: productTypes.map((pt: any, idx: number) => ({
                      productTypeId: pt.productTypeId,
                      priceNpr: Number(pt.priceNpr) || 0,
                      fabricCare: pt.fabricCare ? String(pt.fabricCare).trim() : null,
                      displayOrder: pt.displayOrder ?? idx,
                    })),
                  },
                }
              : {}),
            images: {
              create: (images as any[]).map((img: any, idx: number) => ({
                url: img.url,
                altText: img.altText || productData.name || '',
                colourName: img.colourName || null,
                imageType: img.imageType || (idx === 0 ? 'front' : 'lifestyle'),
                displayOrder: img.displayOrder ?? idx,
              })),
            },
          },
        });

        await syncProductVariantsFromBlankStock(tx, product);

        for (const v of variants) {
          const { initialQty = 0, lowStockThreshold = 5, ...variantData } = v;
          const existingBlank = await findBlankStockEntry(tx, {
            categoryId: product.categoryId,
            productTypeId: null,
            colourName: variantData.colourName,
            size: variantData.size,
          });
          const blank =
            existingBlank ??
            (await tx.blankStock.create({
              data: {
                categoryId: product.categoryId,
                productTypeId: null,
                colourName: variantData.colourName,
                colourHex: variantData.colourHex || '#1C1917',
                size: variantData.size,
                availableQty: initialQty,
                lowStockThreshold,
                isActive: true,
              },
            }));
          await syncCategoryVariantsForBlankStock(tx, blank);
        }

        return product;
      });

      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.delete(
  '/variants/:variantId',
  requirePermission('products:write'),
  async (req, res, next) => {
    try {
      await prisma.productVariant.delete({ where: { id: req.params.variantId } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.patch(
  '/products/:id',
  requirePermission('products:write'),
  async (req, res, next) => {
    try {
      const { collectionIds, images, productTypes, ...productData } = req.body;
      const updated = await prisma.$transaction(async (tx) => {
        if (Array.isArray(productTypes)) {
          await tx.productProductType.deleteMany({
            where: { productId: req.params.id },
          });
          if (productTypes.length > 0) {
            await tx.productProductType.createMany({
              data: productTypes.map((pt: any, idx: number) => ({
                productId: req.params.id,
                productTypeId: pt.productTypeId,
                priceNpr: Number(pt.priceNpr) || 0,
                fabricCare: pt.fabricCare ? String(pt.fabricCare).trim() : null,
                displayOrder: pt.displayOrder ?? idx,
              })),
            });
          }
        }
        if (Array.isArray(collectionIds)) {
          await tx.productCollection.deleteMany({
            where: { productId: req.params.id },
          });
          await tx.productCollection.createMany({
            data: collectionIds.map((cid: string) => ({
              productId: req.params.id,
              collectionId: cid,
            })),
          });
        }
        if (Array.isArray(images)) {
          await tx.productImage.deleteMany({
            where: { productId: req.params.id },
          });
          if (images.length > 0) {
            await tx.productImage.createMany({
              data: images.map((img: any, idx: number) => ({
                productId: req.params.id,
                url: img.url,
                altText: img.altText || productData.name || '',
                colourName: img.colourName || null,
                imageType: img.imageType || (idx === 0 ? 'front' : 'lifestyle'),
                displayOrder: idx,
              })),
            });
          }
        }
        const nextProduct = await tx.product.update({
          where: { id: req.params.id },
          data: productData,
        });
        await syncProductVariantsFromBlankStock(tx, nextProduct);
        return nextProduct;
      });
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.delete(
  '/products/:id',
  requirePermission('products:write'),
  async (req, res, next) => {
    try {
      await prisma.product.delete({ where: { id: req.params.id } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.post(
  '/products/:id/variants',
  requirePermission('products:write'),
  async (req, res, next) => {
    try {
      const { initialQty = 0, lowStockThreshold = 5, ...variantData } = req.body;
      const created = await prisma.$transaction(async (tx) => {
        const variant = await tx.productVariant.create({
          data: { ...variantData, productId: req.params.id },
        });
        await tx.inventory.create({
          data: { variantId: variant.id, availableQty: initialQty, lowStockThreshold },
        });
        await tx.inventoryMovement.create({
          data: {
            variantId: variant.id,
            delta: initialQty,
            reason: 'opening_stock',
            adminUserId: req.admin?.sub,
          },
        });
        return variant;
      });
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.delete(
  '/variants/:variantId',
  requirePermission('products:write'),
  async (req, res, next) => {
    try {
      await prisma.productVariant.delete({ where: { id: req.params.variantId } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.get(
  '/product-types',
  requirePermission('products:read'),
  async (_req, res, next) => {
    try {
      const items = await prisma.productType.findMany({
        orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
        include: { _count: { select: { products: true } } },
      });
      res.json(items);
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.post(
  '/product-types',
  requirePermission('products:write'),
  async (req, res, next) => {
    try {
      const {
        name,
        slug,
        description,
        sizeChartImageUrl,
        sizeChartJson,
        fabricCare,
        displayOrder = 0,
        isActive = true,
      } = req.body;
      const item = await prisma.productType.create({
        data: {
          name: String(name).trim(),
          slug: String(slug || name)
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-'),
          description: description ? String(description).trim() : null,
          sizeChartImageUrl: sizeChartImageUrl ? String(sizeChartImageUrl).trim() : null,
          sizeChartJson: sizeChartJson ?? undefined,
          fabricCare: fabricCare ? String(fabricCare).trim() : null,
          displayOrder: Number(displayOrder) || 0,
          isActive: Boolean(isActive),
        },
      });
      res.status(201).json(item);
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.patch(
  '/product-types/:id',
  requirePermission('products:write'),
  async (req, res, next) => {
    try {
      const data: Record<string, unknown> = {};
      if (req.body.name !== undefined) data.name = String(req.body.name).trim();
      if (req.body.slug !== undefined) {
        data.slug = String(req.body.slug)
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-');
      }
      if (req.body.description !== undefined) {
        data.description = req.body.description ? String(req.body.description).trim() : null;
      }
      if (req.body.sizeChartImageUrl !== undefined) {
        data.sizeChartImageUrl = req.body.sizeChartImageUrl
          ? String(req.body.sizeChartImageUrl).trim()
          : null;
      }
      if (req.body.sizeChartJson !== undefined) {
        data.sizeChartJson = req.body.sizeChartJson;
      }
      if (req.body.fabricCare !== undefined) {
        data.fabricCare = req.body.fabricCare ? String(req.body.fabricCare).trim() : null;
      }
      if (req.body.displayOrder !== undefined) {
        data.displayOrder = Number(req.body.displayOrder) || 0;
      }
      if (req.body.isActive !== undefined) {
        data.isActive = Boolean(req.body.isActive);
      }
      const item = await prisma.productType.update({
        where: { id: req.params.id },
        data,
      });
      res.json(item);
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.delete(
  '/product-types/:id',
  requirePermission('products:write'),
  async (req, res, next) => {
    try {
      await prisma.productType.delete({ where: { id: req.params.id } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.post(
  '/products/:id/images',
  requirePermission('products:write'),
  async (req, res, next) => {
    try {
      const image = await prisma.productImage.create({
        data: { ...req.body, productId: req.params.id },
      });
      res.status(201).json(image);
    } catch (err) {
      next(err);
    }
  }
);

// Shared Blank Stock & Inventory Management (Category + Colour + Size)
adminCatalogueRouter.get(
  '/inventory',
  requirePermission('inventory:read'),
  async (req, res, next) => {
    try {
      const filter = req.query.filter as string | undefined;
      const categoryId = req.query.categoryId as string | undefined;
      const productTypeId = req.query.productTypeId as string | undefined;
      const rows = await prisma.blankStock.findMany({
        where: {
          isActive: true,
          ...(categoryId ? { categoryId } : {}),
          ...(productTypeId === 'none'
            ? { productTypeId: null }
            : productTypeId
            ? { productTypeId }
            : {}),
        },
        include: {
          category: { select: { id: true, name: true, slug: true } },
          productType: { select: { id: true, name: true, slug: true } },
          _count: { select: { variants: true } },
        },
        orderBy: [
          { category: { name: 'asc' } },
          { productType: { name: 'asc' } },
          { colourName: 'asc' },
          { size: 'asc' },
        ],
      });

      const filtered =
        filter === 'low'
          ? rows.filter((r) => r.availableQty > 0 && r.availableQty <= r.lowStockThreshold)
          : filter === 'out'
          ? rows.filter((r) => r.availableQty <= 0)
          : rows;

      res.json(filtered);
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.post(
  '/inventory',
  requirePermission('inventory:write'),
  async (req, res, next) => {
    try {
      const {
        categoryId,
        productTypeId,
        colourName,
        colourHex = '#1C1917',
        size,
        availableQty = 0,
        lowStockThreshold = 5,
      } = req.body as {
        categoryId: string;
        productTypeId?: string | null;
        colourName: string;
        colourHex?: string;
        size: string;
        availableQty?: number;
        lowStockThreshold?: number;
      };

      const cleanColour = colourName?.trim();
      const cleanSize = size?.trim().toUpperCase();
      const resolvedProductTypeId = productTypeId?.trim() || null;
      if (!categoryId || !cleanColour || !cleanSize) {
        return res.status(400).json({ error: 'Category, colour name, and size are required' });
      }
      if (availableQty < 0) {
        return res.status(400).json({ error: 'Quantity cannot be negative' });
      }

      const result = await prisma.$transaction(async (tx) => {
        const existing = await findBlankStockEntry(tx, {
          categoryId,
          productTypeId: resolvedProductTypeId,
          colourName: cleanColour,
          size: cleanSize,
        });

        const blank = existing
          ? await tx.blankStock.update({
              where: { id: existing.id },
              data: {
                colourHex,
                availableQty: existing.isActive ? existing.availableQty + availableQty : availableQty,
                lowStockThreshold,
                isActive: true,
              },
              include: {
                category: { select: { id: true, name: true, slug: true } },
                productType: { select: { id: true, name: true, slug: true } },
              },
            })
          : await tx.blankStock.create({
              data: {
                categoryId,
                productTypeId: resolvedProductTypeId,
                colourName: cleanColour,
                colourHex,
                size: cleanSize,
                availableQty,
                lowStockThreshold,
                isActive: true,
              },
              include: {
                category: { select: { id: true, name: true, slug: true } },
                productType: { select: { id: true, name: true, slug: true } },
              },
            });

        if (availableQty !== 0 || !existing) {
          await tx.blankStockMovement.create({
            data: {
              blankStockId: blank.id,
              delta: availableQty,
              reason: existing ? 'restock' : 'opening_stock',
              note: existing ? 'Added stock to existing blank pool' : 'Blank pool created',
              adminUserId: req.admin?.sub,
            },
          });
        }

        await syncCategoryVariantsForBlankStock(tx, blank);
        return blank;
      });

      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.post(
  '/inventory/adjust',
  requirePermission('inventory:write'),
  async (req, res, next) => {
    try {
      const {
        blankStockId,
        delta,
        reason = 'manual_adjustment',
        note = '',
        lowStockThreshold,
      } = req.body as {
        blankStockId: string;
        delta: number;
        reason?: 'restock' | 'manual_adjustment' | 'opening_stock';
        note?: string;
        lowStockThreshold?: number;
      };

      const result = await prisma.$transaction(async (tx) => {
        const inv = await tx.blankStock.findUniqueOrThrow({ where: { id: blankStockId } });
        const nextQty = inv.availableQty + delta;
        if (nextQty < 0) {
          throw Object.assign(new Error('Stock cannot be negative'), { status: 400 });
        }
        const updated = await tx.blankStock.update({
          where: { id: blankStockId },
          data: {
            availableQty: nextQty,
            ...(typeof lowStockThreshold === 'number' ? { lowStockThreshold } : {}),
          },
        });
        if (delta !== 0) {
          await tx.blankStockMovement.create({
            data: {
              blankStockId,
              delta,
              reason,
              note,
              adminUserId: req.admin?.sub,
            },
          });
        }
        return updated;
      });

      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.delete(
  '/inventory/:id',
  requirePermission('inventory:write'),
  async (req, res, next) => {
    try {
      await prisma.$transaction(async (tx) => {
        const blank = await tx.blankStock.findUnique({
          where: { id: req.params.id },
          include: {
            variants: {
              include: { _count: { select: { orderItems: true } } },
            },
          },
        });
        if (!blank) return;

        const referencedIds = blank.variants
          .filter((v) => v._count.orderItems > 0)
          .map((v) => v.id);
        const deletableIds = blank.variants
          .filter((v) => v._count.orderItems === 0)
          .map((v) => v.id);

        if (referencedIds.length > 0) {
          await tx.productVariant.updateMany({
            where: { id: { in: referencedIds } },
            data: { isActive: false, blankStockId: null },
          });
        }
        if (deletableIds.length > 0) {
          await tx.productVariant.deleteMany({
            where: { id: { in: deletableIds } },
          });
        }
        await tx.blankStock.delete({ where: { id: blank.id } });
      });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.get(
  '/inventory/movements',
  requirePermission('inventory:read'),
  async (_req, res, next) => {
    try {
      const movements = await prisma.blankStockMovement.findMany({
        take: 100,
        orderBy: { createdAt: 'desc' },
        include: {
          blankStock: {
            include: {
              category: { select: { name: true } },
              productType: { select: { name: true } },
            },
          },
          adminUser: { select: { name: true, email: true } },
        },
      });
      res.json(movements);
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.get(
  '/inventory/export',
  requirePermission('inventory:read'),
  async (_req, res, next) => {
    try {
      const rows = await prisma.blankStock.findMany({
        where: { isActive: true },
        include: { category: true, productType: true },
        orderBy: [
          { category: { name: 'asc' } },
          { productType: { name: 'asc' } },
          { colourName: 'asc' },
          { size: 'asc' },
        ],
      });
      const header = 'Category,ProductType,Colour,ColourHex,Size,AvailableQty,LowStockThreshold\n';
      const csv =
        header +
        rows
          .map(
            (r) =>
              `"${r.category.name.replace(/"/g, '""')}","${(r.productType?.name || 'All / Default').replace(/"/g, '""')}","${r.colourName}","${r.colourHex}","${r.size}",${r.availableQty},${r.lowStockThreshold}`
          )
          .join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="matina-blank-inventory.csv"');
      res.send(csv);
    } catch (err) {
      next(err);
    }
  }
);

// Color Presets CRUD
adminCatalogueRouter.get(
  '/color-presets',
  requirePermission('products:read'),
  async (_req, res, next) => {
    try {
      res.json(
        await prisma.colorPreset.findMany({ orderBy: { name: 'asc' } })
      );
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.post(
  '/color-presets',
  requirePermission('products:write'),
  async (req, res, next) => {
    try {
      const { name, hex } = req.body as { name: string; hex: string };
      const created = await prisma.colorPreset.create({
        data: { name: name.trim(), hex },
      });
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.delete(
  '/variants/:variantId',
  requirePermission('products:write'),
  async (req, res, next) => {
    try {
      await prisma.productVariant.delete({ where: { id: req.params.variantId } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.patch(
  '/color-presets/:id',
  requirePermission('products:write'),
  async (req, res, next) => {
    try {
      const { name, hex } = req.body as { name?: string; hex?: string };
      const updated = await prisma.colorPreset.update({
        where: { id: req.params.id },
        data: {
          ...(name !== undefined ? { name: name.trim() } : {}),
          ...(hex !== undefined ? { hex } : {}),
        },
      });
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

adminCatalogueRouter.delete(
  '/color-presets/:id',
  requirePermission('products:write'),
  async (req, res, next) => {
    try {
      await prisma.colorPreset.delete({ where: { id: req.params.id } });
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);
