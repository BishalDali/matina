import { Router } from 'express';
import path from 'path';
import rateLimit from 'express-rate-limit';
import { prisma } from '../lib/prisma';
import { resolveProductPrice } from '../lib/pricing';
import { resolveVariantStock } from '../lib/blank-stock';
import { imageUpload, PUBLIC_UPLOAD_DIR, storeImageAsWebp } from '../lib/uploads';
import {
  fetchPathaoAreas,
  fetchPathaoCities,
  fetchPathaoZones,
} from '../lib/pathao';

export const storefrontRouter = Router();

const reviewUpload = imageUpload(5 * 1024 * 1024);
const REVIEW_UPLOAD_DIR = path.join(PUBLIC_UPLOAD_DIR, 'reviews');

const reviewRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many review submissions, please try again later.' },
});

function formatProductCard(product: {
  id: string;
  name: string;
  slug: string;
  basePriceNpr: number;
  badges: string[];
  isFeatured: boolean;
  category: { id: string; name: string; slug: string };
  images: Array<{ url: string; altText: string | null; imageType?: string; colourName?: string | null }>;
  offers: Array<{
    variantId: string | null;
    offerPriceNpr: number;
    startsAt: Date;
    endsAt: Date | null;
    isActive: boolean;
  }>;
  variants: Array<{
    id: string;
    colourName: string;
    colourHex: string;
    size: string;
    priceOverrideNpr: number | null;
    isActive: boolean;
    blankStock?: { availableQty: number; lowStockThreshold: number; isActive?: boolean } | null;
    inventory: { availableQty: number; lowStockThreshold: number } | null;
  }>;
  productTypes?: Array<{
    priceNpr: number;
    productType?: { isActive: boolean } | null;
  }>;
}) {
  const activeTypePrices = (product.productTypes || [])
    .filter((pt) => pt.productType?.isActive !== false)
    .map((pt) => pt.priceNpr);
  const cardBasePrice =
    activeTypePrices.length > 0 ? Math.min(...activeTypePrices) : product.basePriceNpr;
  const pricing = resolveProductPrice(cardBasePrice, null, product.offers);
  const activeVariants = product.variants.filter((v) => v.isActive);
  const totalStock = activeVariants.reduce(
    (sum, v) => sum + resolveVariantStock(v).availableQty,
    0
  );
  const imageColourSet = new Set(
    product.images
      .map((i) => i.colourName?.trim().toLowerCase())
      .filter((c): c is string => Boolean(c))
  );
  const coloursMap = new Map<string, string>();
  for (const v of activeVariants) {
    if (imageColourSet.size > 0 && !imageColourSet.has(v.colourName.trim().toLowerCase())) {
      continue;
    }
    coloursMap.set(v.colourName, v.colourHex);
  }

  const nonSideImages = product.images.filter((i) => i.imageType !== 'side');
  const displayImg =
    nonSideImages.find((i) => i.imageType === 'front') ?? nonSideImages[0] ?? null;
  const hoverImg =
    nonSideImages.find((i) => i.imageType === 'back' && i.url !== displayImg?.url) ??
    nonSideImages.find((i) => i.url !== displayImg?.url) ??
    null;
  const sideImg = product.images.find((i) => i.imageType === 'side') ?? null;

  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    category: product.category,
    imageUrl: displayImg?.url ?? null,
    imageAlt: displayImg?.altText ?? product.name,
    hoverImageUrl: hoverImg?.url ?? null,
    hoverImageAlt: hoverImg?.altText ?? product.name,
    sideImageUrl: sideImg?.url ?? null,
    badges: product.badges,
    isFeatured: product.isFeatured,
    inStock: totalStock > 0,
    totalStock,
    colours: Array.from(coloursMap.entries()).map(([name, hex]) => ({
      name,
      hex,
    })),
    ...pricing,
  };
}

storefrontRouter.get('/navigation', async (_req, res, next) => {
  try {
    const [categories, collections, announcementSetting, brandSetting] =
      await Promise.all([
        prisma.category.findMany({
          where: { isPublished: true, parentId: null },
          orderBy: { displayOrder: 'asc' },
          select: {
            id: true,
            name: true,
            slug: true,
            imageUrl: true,
            children: {
              where: { isPublished: true },
              orderBy: { displayOrder: 'asc' },
              select: { id: true, name: true, slug: true },
            },
          },
        }),
        prisma.collection.findMany({
          where: { isPublished: true },
          orderBy: { displayOrder: 'asc' },
          select: { id: true, name: true, slug: true, isFeatured: true, imageUrl: true },
        }),
        prisma.siteSetting.findUnique({ where: { key: 'announcement_bar' } }),
        prisma.siteSetting.findUnique({ where: { key: 'brand_info' } }),
      ]);

    res.json({
      categories,
      collections,
      announcement: announcementSetting?.valueJson ?? null,
      brand: brandSetting?.valueJson ?? null,
    });
  } catch (err) {
    next(err);
  }
});

storefrontRouter.get('/home', async (_req, res, next) => {
  try {
    const now = new Date();
    const [
      sections,
      banners,
      categories,
      collections,
      featuredOnly,
      instagramPosts,
      announcementSetting,
      heroRailSetting,
      reviews,
      railProductsRaw,
    ] = await Promise.all([
      prisma.homepageSection.findMany({
        where: { isVisible: true },
        orderBy: { displayOrder: 'asc' },
      }),
      prisma.banner.findMany({
        where: {
          isActive: true,
          startsAt: { lte: now },
          OR: [{ endsAt: null }, { endsAt: { gte: now } }],
        },
        orderBy: { displayOrder: 'asc' },
      }),
      prisma.category.findMany({
        where: { isPublished: true, parentId: null },
        orderBy: { displayOrder: 'asc' },
      }),
      prisma.collection.findMany({
        where: { isPublished: true, isFeatured: true },
        orderBy: { displayOrder: 'asc' },
      }),
      prisma.product.findMany({
        where: { status: 'published', isFeatured: true },
        orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
        take: 12,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          images: { orderBy: { displayOrder: 'asc' }, take: 4 },
          offers: true,
          productTypes: { include: { productType: { select: { isActive: true } } } },
          variants: { include: { blankStock: true, inventory: true } },
        },
      }),
      prisma.instagramPost.findMany({
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' },
        take: 6,
      }),
      prisma.siteSetting.findUnique({ where: { key: 'announcement_bar' } }),
      prisma.siteSetting.findUnique({ where: { key: 'hero_rail' } }),
      prisma.customerReview.findMany({
        where: { isActive: true },
        orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
        take: 20,
      }),
      prisma.product.findMany({
        where: { status: 'published', isFeatured: true },
        orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
        take: 48,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          images: { orderBy: { displayOrder: 'asc' }, take: 4 },
          offers: true,
          productTypes: { include: { productType: { select: { isActive: true } } } },
          variants: { include: { blankStock: true, inventory: true } },
        },
      }),
    ]);

    const featuredProducts =
      featuredOnly.length > 0
        ? featuredOnly
        : await prisma.product.findMany({
            where: { status: 'published' },
            orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
            take: 8,
            include: {
              category: { select: { id: true, name: true, slug: true } },
              images: { orderBy: { displayOrder: 'asc' }, take: 4 },
              offers: true,
              productTypes: { include: { productType: { select: { isActive: true } } } },
              variants: { include: { blankStock: true, inventory: true } },
            },
          });

    res.json({
      announcement: announcementSetting?.valueJson ?? null,
      heroRail: heroRailSetting?.valueJson ?? null,
      sections,
      heroBanners: banners.filter((b) => b.placement === 'hero'),
      promoBanners: banners.filter((b) => b.placement === 'promotion'),
      categories,
      collections,
      featuredProducts: featuredProducts.map(formatProductCard),
      railProducts: railProductsRaw.map(formatProductCard),
      instagramPosts,
      reviews,
    });
  } catch (err) {
    next(err);
  }
});

storefrontRouter.get('/products', async (req, res, next) => {
  try {
    const {
      category,
      collection,
      size,
      colour,
      minPrice,
      maxPrice,
      inStock,
      onSale,
      q,
      sort = 'newest',
      page = '1',
      limit = '12',
    } = req.query as Record<string, string | undefined>;

    const pageNum = Math.max(1, parseInt(page || '1', 10));
    const limitNum = Math.min(48, Math.max(1, parseInt(limit || '12', 10)));

    const where: any = { status: 'published' };

    if (category) {
      where.category = { slug: category };
    }
    if (collection) {
      where.collections = { some: { collection: { slug: collection } } };
    }
    if (q) {
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { shortDescription: { contains: q, mode: 'insensitive' } },
        { category: { name: { contains: q, mode: 'insensitive' } } },
        { collections: { some: { collection: { name: { contains: q, mode: 'insensitive' } } } } },
      ];
    }
    if (size || colour || inStock === 'true') {
      where.variants = {
        some: {
          isActive: true,
          ...(size ? { size } : {}),
          ...(colour ? { colourName: { equals: colour, mode: 'insensitive' } } : {}),
          ...(inStock === 'true'
            ? {
                OR: [
                  { blankStock: { availableQty: { gt: 0 }, isActive: true } },
                  { blankStockId: null, inventory: { availableQty: { gt: 0 } } },
                ],
              }
            : {}),
        },
      };
    }

    let orderBy: any = { createdAt: 'desc' };
    if (sort === 'price_asc') orderBy = { basePriceNpr: 'asc' };
    else if (sort === 'price_desc') orderBy = { basePriceNpr: 'desc' };
    else if (sort === 'bestselling') orderBy = { salesCount: 'desc' };

    const allMatching = await prisma.product.findMany({
      where,
      orderBy,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        images: { orderBy: { displayOrder: 'asc' }, take: 4 },
        offers: true,
        productTypes: { include: { productType: { select: { isActive: true } } } },
        variants: { include: { blankStock: true, inventory: true } },
      },
    });

    let cards = allMatching.map(formatProductCard);

    if (onSale === 'true') {
      cards = cards.filter((p) => p.hasActiveOffer);
    }
    if (minPrice) {
      const min = parseInt(minPrice, 10);
      if (!isNaN(min)) cards = cards.filter((p) => p.effectivePriceNpr >= min);
    }
    if (maxPrice) {
      const max = parseInt(maxPrice, 10);
      if (!isNaN(max)) cards = cards.filter((p) => p.effectivePriceNpr <= max);
    }

    const total = cards.length;
    const paginated = cards.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    // Dynamic filter facets from published inventory
    const [availableCategories, availableCollections, variantFacets] =
      await Promise.all([
        prisma.category.findMany({
          where: { isPublished: true },
          orderBy: { displayOrder: 'asc' },
          select: { name: true, slug: true },
        }),
        prisma.collection.findMany({
          where: { isPublished: true },
          orderBy: { displayOrder: 'asc' },
          select: { name: true, slug: true },
        }),
        prisma.productVariant.findMany({
          where: { isActive: true, product: { status: 'published' } },
          select: { size: true, colourName: true, colourHex: true },
        }),
      ]);

    const sizes = Array.from(new Set(variantFacets.map((v) => v.size)));
    const coloursMap = new Map<string, string>();
    for (const v of variantFacets) {
      coloursMap.set(v.colourName, v.colourHex);
    }

    res.json({
      items: paginated,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
      facets: {
        categories: availableCategories,
        collections: availableCollections,
        sizes,
        colours: Array.from(coloursMap.entries()).map(([name, hex]) => ({
          name,
          hex,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

storefrontRouter.get('/products/:slug', async (req, res, next) => {
  try {
    const product = await prisma.product.findUnique({
      where: { slug: req.params.slug },
      include: {
        category: true,
        collections: { include: { collection: true } },
        images: {
          where: { imageType: { not: 'side' } },
          orderBy: { displayOrder: 'asc' },
        },
        offers: true,
        productTypes: {
          include: { productType: true },
          orderBy: [{ productType: { displayOrder: 'asc' } }, { displayOrder: 'asc' }, { priceNpr: 'asc' }],
        },
        variants: {
          where: { isActive: true },
          include: { blankStock: true, inventory: true },
          orderBy: [{ colourName: 'asc' }, { size: 'asc' }],
        },
        reviews: {
          where: { isActive: true },
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
      },
    });

    if (!product || product.status !== 'published') {
      return res.status(404).json({ error: 'Product not found' });
    }

    const basePricing = resolveProductPrice(product.basePriceNpr, null, product.offers);

    const activeProductTypes = (product.productTypes || [])
      .filter((pt) => pt.productType.isActive)
      .sort((a, b) => a.productType.displayOrder - b.productType.displayOrder || a.displayOrder - b.displayOrder)
      .map((pt) => ({
        id: pt.productTypeId,
        name: pt.productType.name,
        slug: pt.productType.slug,
        priceNpr: pt.priceNpr,
        displayOrder: pt.productType.displayOrder,
        fabricCare: pt.fabricCare || pt.productType.fabricCare || null,
        sizeChartImageUrl: pt.productType.sizeChartImageUrl || null,
        sizeChartJson: pt.productType.sizeChartJson ?? null,
      }));

    const categoryBlanks =
      activeProductTypes.length > 0
        ? await prisma.blankStock.findMany({
            where: { categoryId: product.categoryId, isActive: true },
            select: {
              productTypeId: true,
              colourName: true,
              size: true,
              availableQty: true,
              lowStockThreshold: true,
            },
          })
        : [];

    const typedPoolIds = new Set(
      categoryBlanks.filter((b) => b.productTypeId).map((b) => b.productTypeId as string)
    );
    const blankLookup = new Map<string, { availableQty: number; lowStockThreshold: number }>();
    for (const b of categoryBlanks) {
      blankLookup.set(`${b.productTypeId || '__default__'}::${b.colourName}::${b.size}`, {
        availableQty: b.availableQty,
        lowStockThreshold: b.lowStockThreshold,
      });
    }

    const imageColourSet = new Set(
      product.images
        .map((img) => img.colourName?.trim().toLowerCase())
        .filter((c): c is string => Boolean(c))
    );
    const visibleVariants =
      imageColourSet.size > 0
        ? product.variants.filter((v) => imageColourSet.has(v.colourName.trim().toLowerCase()))
        : product.variants;

    const variants = visibleVariants.map((v) => {
      const defaultStock = resolveVariantStock(v);
      let stockByType: Record<
        string,
        { availableQty: number; stockState: 'in_stock' | 'low_stock' | 'out_of_stock' }
      > | undefined;

      let qty = defaultStock.availableQty;
      let threshold = defaultStock.lowStockThreshold;

      if (activeProductTypes.length > 0) {
        stockByType = {};
        let maxQty = 0;
        let maxThreshold = threshold;
        for (const pt of activeProductTypes) {
          const entry = typedPoolIds.has(pt.id)
            ? blankLookup.get(`${pt.id}::${v.colourName}::${v.size}`) ?? {
                availableQty: 0,
                lowStockThreshold: defaultStock.lowStockThreshold,
              }
            : blankLookup.get(`__default__::${v.colourName}::${v.size}`) ?? defaultStock;
          const ptState: 'in_stock' | 'low_stock' | 'out_of_stock' =
            entry.availableQty <= 0
              ? 'out_of_stock'
              : entry.availableQty <= entry.lowStockThreshold
              ? 'low_stock'
              : 'in_stock';
          stockByType[pt.id] = { availableQty: entry.availableQty, stockState: ptState };
          if (entry.availableQty >= maxQty) {
            maxQty = entry.availableQty;
            maxThreshold = entry.lowStockThreshold;
          }
        }
        qty = maxQty;
        threshold = maxThreshold;
      }

      const stockState =
        qty <= 0 ? 'out_of_stock' : qty <= threshold ? 'low_stock' : 'in_stock';
      const pricing = resolveProductPrice(
        product.basePriceNpr,
        v.priceOverrideNpr,
        product.offers,
        v.id
      );

      return {
        id: v.id,
        colourName: v.colourName,
        colourHex: v.colourHex,
        size: v.size,
        sku: v.sku,
        availableQty: qty,
        stockState,
        ...(stockByType ? { stockByType } : {}),
        ...pricing,
      };
    });

    const relatedRaw = await prisma.product.findMany({
      where: {
        status: 'published',
        categoryId: product.categoryId,
        id: { not: product.id },
      },
      take: 4,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        images: { orderBy: { displayOrder: 'asc' }, take: 4 },
        offers: true,
        productTypes: { include: { productType: { select: { isActive: true } } } },
        variants: { include: { blankStock: true, inventory: true } },
      },
    });

    res.json({
      id: product.id,
      name: product.name,
      slug: product.slug,
      skuPrefix: product.skuPrefix,
      shortDescription: product.shortDescription,
      fullDescription: product.fullDescription,
      fabricCare: product.fabricCare,
      sizeGuide: product.sizeGuideJson,
      badges: product.badges,
      seoTitle: product.seoTitle,
      seoDescription: product.seoDescription,
      category: product.category,
      collections: product.collections.map((c) => c.collection),
      images: product.images,
      productTypes: activeProductTypes,
      ...basePricing,
      variants,
      reviews: (product.reviews || []).map((r) => ({
        id: r.id,
        authorName: r.authorName,
        rating: r.rating,
        quote: r.quote,
        proofImageUrl: r.proofImageUrl,
        imageUrls: Array.isArray(r.imageUrlsJson)
          ? (r.imageUrlsJson as string[])
          : r.proofImageUrl
          ? [r.proofImageUrl]
          : [],
        createdAt: r.createdAt,
      })),
      relatedProducts: relatedRaw.map(formatProductCard),
    });
  } catch (err) {
    next(err);
  }
});

storefrontRouter.get('/categories/:slug', async (req, res, next) => {
  try {
    const category = await prisma.category.findUnique({
      where: { slug: req.params.slug },
    });
    if (!category || !category.isPublished) {
      return res.status(404).json({ error: 'Category not found' });
    }
    res.json(category);
  } catch (err) {
    next(err);
  }
});

storefrontRouter.get('/collections/:slug', async (req, res, next) => {
  try {
    const collection = await prisma.collection.findUnique({
      where: { slug: req.params.slug },
    });
    if (!collection || !collection.isPublished) {
      return res.status(404).json({ error: 'Collection not found' });
    }
    res.json(collection);
  } catch (err) {
    next(err);
  }
});

storefrontRouter.get('/pages/:slug', async (req, res, next) => {
  try {
    const page = await prisma.contentPage.findUnique({
      where: { slug: req.params.slug },
    });
    if (!page || !page.isPublished) {
      return res.status(404).json({ error: 'Page not found' });
    }
    res.json(page);
  } catch (err) {
    next(err);
  }
});

storefrontRouter.get('/journal', async (_req, res, next) => {
  try {
    const posts = await prisma.contentPage.findMany({
      where: { pageType: 'journal', isPublished: true },
      orderBy: { publishedAt: 'desc' },
    });
    res.json(posts);
  } catch (err) {
    next(err);
  }
});

// Pathao Courier Location Lookups (cached)
storefrontRouter.get('/pathao/cities', async (_req, res, next) => {
  try {
    res.json(await fetchPathaoCities());
  } catch (err) {
    next(err);
  }
});

storefrontRouter.get('/pathao/cities/:cityId/zones', async (req, res, next) => {
  try {
    const cityId = Number(req.params.cityId);
    if (!Number.isInteger(cityId) || cityId <= 0) {
      return res.status(400).json({ error: 'Valid cityId required' });
    }
    res.json(await fetchPathaoZones(cityId));
  } catch (err) {
    next(err);
  }
});

storefrontRouter.get('/pathao/zones/:zoneId/areas', async (req, res, next) => {
  try {
    const zoneId = Number(req.params.zoneId);
    if (!Number.isInteger(zoneId) || zoneId <= 0) {
      return res.status(400).json({ error: 'Valid zoneId required' });
    }
    res.json(await fetchPathaoAreas(zoneId));
  } catch (err) {
    next(err);
  }
});

// Customer Product Reviews
storefrontRouter.post(
  '/reviews/upload',
  reviewRateLimit,
  reviewUpload.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No image file provided' });
      }
      const filename = await storeImageAsWebp({
        buffer: req.file.buffer,
        allowed: ['jpeg', 'png', 'webp'],
        dir: REVIEW_UPLOAD_DIR,
        maxWidth: 1600,
        quality: 82,
      });
      res.status(201).json({ url: `/uploads/reviews/${filename}` });
    } catch (err) {
      next(err);
    }
  }
);

storefrontRouter.post('/products/:slug/reviews', reviewRateLimit, async (req, res, next) => {
  try {
    const product = await prisma.product.findUnique({
      where: { slug: req.params.slug },
      select: { id: true, name: true, status: true },
    });
    if (!product || product.status !== 'published') {
      return res.status(404).json({ error: 'Product not found' });
    }

    const { authorName, rating, quote, imageUrls } = req.body as {
      authorName?: string;
      rating?: number;
      quote?: string;
      imageUrls?: string[];
    };

    const cleanQuote = String(quote || '').trim();
    const numRating = Number(rating);
    const cleanImages = Array.isArray(imageUrls)
      ? imageUrls.map((u) => String(u || '').trim()).filter((u) => u.startsWith('/uploads/reviews/'))
      : [];

    if (cleanImages.length === 0) {
      return res.status(400).json({ error: 'At least one product image is required.' });
    }
    if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
      return res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });
    }
    if (cleanQuote.length < 3) {
      return res.status(400).json({ error: 'Please write a review description.' });
    }

    const cleanAuthor = String(authorName || '').trim() || 'Matina Customer';
    const created = await prisma.customerReview.create({
      data: {
        productId: product.id,
        authorName: cleanAuthor.slice(0, 80),
        itemLabel: product.name,
        proofImageUrl: cleanImages[0],
        imageUrlsJson: cleanImages,
        rating: numRating,
        quote: cleanQuote.slice(0, 2000),
        isActive: true,
      },
    });

    res.status(201).json({
      id: created.id,
      authorName: created.authorName,
      rating: created.rating,
      quote: created.quote,
      proofImageUrl: created.proofImageUrl,
      imageUrls: cleanImages,
      createdAt: created.createdAt,
    });
  } catch (err) {
    next(err);
  }
});
