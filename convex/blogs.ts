import { ConvexError, v } from "convex/values";
import {
  env,
  mutation,
  query,
  type QueryCtx,
} from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import {
  blogCategoryValidator,
  blogStatusValidator,
  subscriptionModeValidator,
} from "./validators";

const priceValidator = v.object({
  amount: v.number(),
  currency: v.string(),
});

const coverImageDataValidator = v.object({
  alt: v.string(),
  caption: v.string(),
  fileName: v.optional(v.string()),
  fileSize: v.optional(v.number()),
  dimensions: v.optional(v.string()),
});

const authorValidator = v.object({
  id: v.string(),
  name: v.string(),
  role: v.string(),
});

const publicBlogItemValidator = v.object({
  _id: v.id("blogs"),
  _creationTime: v.number(),
  slug: v.string(),
  title: v.string(),
  subtitle: v.string(),
  excerpt: v.string(),
  category: blogCategoryValidator,
  tags: v.optional(v.array(v.string())),
  badgeLabel: v.string(),
  date: v.string(),
  readTime: v.string(),
  wordCount: v.number(),
  status: blogStatusValidator,
  subscriptionMode: subscriptionModeValidator,
  isPaid: v.boolean(),
  price: priceValidator,
  paymentCurrency: v.union(v.literal("ITX"), v.literal("UGX"), v.null()),
  priceLabel: v.string(),
  priceAmount: v.string(),
  coverImageStorageId: v.optional(v.id("_storage")),
  coverImageUrl: v.string(),
  coverImageData: coverImageDataValidator,
  imageUrl: v.string(),
  imageAlt: v.string(),
  imageCaption: v.string(),
  author: authorValidator,
  updatedAt: v.number(),
});

const blogDetailsResponseValidator = v.union(
  v.null(),
  publicBlogItemValidator.extend({
    authorizedHtml: v.string(),
    hasAccess: v.boolean(),
  }),
);

const DEFAULT_AUTHOR = {
  id: "author-anne-ssubbi",
  name: "Anne Ssubbi",
  role: "Architect & Systems Engineer · The Tech Report",
} as const;

async function resolveCoverImageUrl(ctx: QueryCtx, doc: Doc<"blogs">): Promise<string> {
  if (doc.coverImageStorageId) {
    const url = await ctx.storage.getUrl(doc.coverImageStorageId);
    if (url) return url;
  }
  return doc.coverImageUrl ??
    "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=1200&q=85";
}

async function toPublicBlogItem(ctx: QueryCtx, doc: Doc<"blogs">) {
  const imageUrl = await resolveCoverImageUrl(ctx, doc);
  const isPaid = doc.subscriptionMode === "paid";
  const paymentCurrency = env.IOTEC_PAY_CURRENCY ?? null;
  const currency = paymentCurrency ?? doc.price.currency;
  const formattedPrice = `${currency} ${doc.price.amount.toLocaleString("en-US")}`;
  return {
    _id: doc._id,
    _creationTime: doc._creationTime,
    slug: doc.slug,
    title: doc.title,
    subtitle: doc.subtitle,
    excerpt: doc.excerpt,
    category: doc.category,
    tags: doc.tags,
    badgeLabel: doc.tags?.[0] ?? (doc.category === "Architecture"
      ? "SYSTEMS & ARCHITECTURE"
      : "TECHNOLOGY & CRAFT"),
    date: new Date(doc.updatedAt || doc._creationTime).toLocaleDateString("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric",
    }),
    readTime: doc.readTime,
    wordCount: doc.wordCount,
    status: doc.status,
    subscriptionMode: doc.subscriptionMode,
    isPaid,
    price: { ...doc.price, currency },
    paymentCurrency,
    priceLabel: isPaid ? `Paid · ${formattedPrice}` : "Free",
    priceAmount: isPaid ? formattedPrice : "Free",
    coverImageStorageId: doc.coverImageStorageId,
    coverImageUrl: imageUrl,
    coverImageData: doc.coverImageData,
    imageUrl,
    imageAlt: doc.coverImageData.alt,
    imageCaption: doc.coverImageData.caption,
    author: doc.author ?? DEFAULT_AUTHOR,
    updatedAt: doc.updatedAt,
  };
}

export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => ctx.storage.generateUploadUrl(),
});

export const list = query({
  args: {},
  returns: v.array(publicBlogItemValidator),
  handler: async (ctx) => {
    const docs = await ctx.db
      .query("blogs")
      .withIndex("by_status", (q) => q.eq("status", "published"))
      .order("desc")
      .take(50);
    return Promise.all(docs.map((doc) => toPublicBlogItem(ctx, doc)));
  },
});

export const listPublished = query({
  args: { category: v.optional(blogCategoryValidator) },
  returns: v.array(publicBlogItemValidator),
  handler: async (ctx, args) => {
    const docs = args.category
      ? await ctx.db.query("blogs").withIndex("by_status_and_category", (q) =>
          q.eq("status", "published").eq("category", args.category!),
        ).order("desc").take(50)
      : await ctx.db.query("blogs").withIndex("by_status", (q) =>
          q.eq("status", "published"),
        ).order("desc").take(50);
    return Promise.all(docs.map((doc) => toPublicBlogItem(ctx, doc)));
  },
});

export const listAdminTable = query({
  args: {
    searchQuery: v.optional(v.string()),
    categories: v.optional(v.array(blogCategoryValidator)),
    subscriptionModes: v.optional(v.array(subscriptionModeValidator)),
    statuses: v.optional(v.array(blogStatusValidator)),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  returns: v.object({
    items: v.array(publicBlogItemValidator),
    totalFiltered: v.number(),
    page: v.number(),
    pageSize: v.number(),
    totalPages: v.number(),
    counts: v.object({
      published: v.number(),
      draft: v.number(),
      archived: v.number(),
      total: v.number(),
    }),
  }),
  handler: async (ctx, args) => {
    const allDocs = await ctx.db.query("blogs").order("desc").take(200);
    const search = args.searchQuery?.trim().toLowerCase() ?? "";
    const categories = args.categories?.length ? new Set(args.categories) : null;
    const modes = args.subscriptionModes?.length ? new Set(args.subscriptionModes) : null;
    const statuses = args.statuses?.length ? new Set(args.statuses) : null;
    const filtered = allDocs.filter((doc) => {
      if (categories && !categories.has(doc.category)) return false;
      if (modes && !modes.has(doc.subscriptionMode)) return false;
      if (statuses && !statuses.has(doc.status)) return false;
      if (search && ![
        doc.title,
        doc.subtitle,
        doc.category,
        ...(doc.tags ?? []),
      ].some((value) => value.toLowerCase().includes(search))) return false;
      return true;
    });
    const pageSize = Math.max(1, Math.min(args.pageSize ?? 7, 50));
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const page = Math.min(Math.max(1, args.page ?? 1), totalPages);
    const pageDocs = filtered.slice((page - 1) * pageSize, page * pageSize);
    return {
      items: await Promise.all(pageDocs.map((doc) => toPublicBlogItem(ctx, doc))),
      totalFiltered: filtered.length,
      page,
      pageSize,
      totalPages,
      counts: {
        published: allDocs.filter((doc) => doc.status === "published").length,
        draft: allDocs.filter((doc) => doc.status === "draft").length,
        archived: allDocs.filter((doc) => doc.status === "archived").length,
        total: allDocs.length,
      },
    };
  },
});

export const getByIdOrSlug = query({
  args: {
    identifier: v.optional(v.string()),
    accessKey: v.optional(v.string()),
  },
  returns: blogDetailsResponseValidator,
  handler: async (ctx, args) => {
    let doc: Doc<"blogs"> | null = null;
    if (args.identifier) {
      const id = ctx.db.normalizeId("blogs", args.identifier);
      if (id) doc = await ctx.db.get(id);
      if (!doc) {
        doc = await ctx.db.query("blogs").withIndex("by_slug", (q) =>
          q.eq("slug", args.identifier!),
        ).unique();
      }
    }
    if (!doc) return null;
    const base = await toPublicBlogItem(ctx, doc);
    let hasAccess = doc.subscriptionMode !== "paid";
    if (!hasAccess && args.accessKey) {
      const transactionId = ctx.db.normalizeId("transactions", args.accessKey);
      if (transactionId) {
        const transaction = await ctx.db.get(transactionId);
        hasAccess = transaction?.blogId === doc._id &&
          transaction.status === "completed";
      }
    }
    return {
      ...base,
      hasAccess,
      authorizedHtml: hasAccess ? doc.fullContentHtml : doc.previewContentHtml,
    };
  },
});

export const getBySlug = query({
  args: { slug: v.string(), email: v.optional(v.string()) },
  returns: v.union(v.null(), publicBlogItemValidator),
  handler: async (ctx, args) => {
    const doc = await ctx.db.query("blogs").withIndex("by_slug", (q) =>
      q.eq("slug", args.slug),
    ).unique();
    return doc?.status === "published" ? toPublicBlogItem(ctx, doc) : null;
  },
});

export const saveBlog = mutation({
  args: {
    blogId: v.optional(v.id("blogs")),
    title: v.string(),
    subtitle: v.string(),
    category: blogCategoryValidator,
    tags: v.optional(v.array(v.string())),
    subscriptionMode: subscriptionModeValidator,
    price: priceValidator,
    status: blogStatusValidator,
    fullContentHtml: v.string(),
    coverImageStorageId: v.optional(v.id("_storage")),
    coverImageUrl: v.optional(v.string()),
    coverImageData: coverImageDataValidator,
  },
  returns: v.object({
    blogId: v.id("blogs"),
    slug: v.string(),
    status: blogStatusValidator,
  }),
  handler: async (ctx, args) => {
    const title = args.title.trim();
    const subtitle = args.subtitle.trim();
    if (title.length < 5 || title.length > 100) {
      throw new ConvexError("Title must be between 5 and 100 characters.");
    }
    if (subtitle.length < 20 || subtitle.length > 250) {
      throw new ConvexError("Subtitle must be between 20 and 250 characters.");
    }
    const plainText = args.fullContentHtml.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    if (!plainText) throw new ConvexError("Body text is required.");
    const preview = args.fullContentHtml
      .match(/<(p|h2|h3|blockquote|ul|ol)[^>]*>[\s\S]*?<\/(?:p|h2|h3|blockquote|ul|ol)>/gi)
      ?.slice(0, 3)
      .join("\n") ?? `<p>${plainText.slice(0, 420)}</p>`;
    const excerpt = subtitle.length > 160 ? `${subtitle.slice(0, 157)}...` : subtitle;
    const words = plainText.split(" ").filter(Boolean).length;
    const readTime = `${Math.max(1, Math.ceil(words / 200))} min read`;
    const normalizedPrice = {
      amount: args.subscriptionMode === "paid" ? Math.max(500, args.price.amount) : 0,
      currency: args.price.currency || "UGX",
    };

    if (args.blogId) {
      const existing = await ctx.db.get(args.blogId);
      if (!existing) throw new ConvexError("Blog not found.");
      const storageId = args.coverImageStorageId ?? existing.coverImageStorageId;
      const imageUrl = args.coverImageUrl ?? existing.coverImageUrl;
      if (!storageId && !imageUrl) throw new ConvexError("A cover image is required.");
      await ctx.db.patch(args.blogId, {
        title,
        subtitle,
        excerpt,
        previewContentHtml: preview,
        fullContentHtml: args.fullContentHtml,
        category: args.category,
        tags: args.tags?.length ? args.tags : [args.category === "Architecture"
          ? "SYSTEMS & ARCHITECTURE"
          : "TECHNOLOGY & CRAFT"],
        readTime,
        wordCount: words,
        status: args.status,
        subscriptionMode: args.subscriptionMode,
        price: normalizedPrice,
        coverImageStorageId: storageId,
        coverImageUrl: imageUrl,
        coverImageData: {
          ...args.coverImageData,
          alt: args.coverImageData.alt.trim() || title,
          caption: args.coverImageData.caption.trim() || `${title} — The Tech Report`,
        },
        updatedAt: Date.now(),
      });
      return { blogId: args.blogId, slug: existing.slug, status: args.status };
    }

    if (!args.coverImageStorageId && !args.coverImageUrl) {
      throw new ConvexError("A cover image is required.");
    }
    const baseSlug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
    const taken = await ctx.db.query("blogs").withIndex("by_slug", (q) => q.eq("slug", baseSlug)).unique();
    const slug = taken ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;
    const blogId: Id<"blogs"> = await ctx.db.insert("blogs", {
      slug,
      title,
      subtitle,
      excerpt,
      previewContentHtml: preview,
      fullContentHtml: args.fullContentHtml,
      category: args.category,
      tags: args.tags?.length ? args.tags : [args.category === "Architecture"
        ? "SYSTEMS & ARCHITECTURE"
        : "TECHNOLOGY & CRAFT"],
      readTime,
      wordCount: words,
      status: args.status,
      subscriptionMode: args.subscriptionMode,
      price: normalizedPrice,
      coverImageStorageId: args.coverImageStorageId,
      coverImageUrl: args.coverImageUrl,
      coverImageData: {
        ...args.coverImageData,
        alt: args.coverImageData.alt.trim() || title,
        caption: args.coverImageData.caption.trim() || `${title} — The Tech Report`,
      },
      updatedAt: Date.now(),
    });
    return { blogId, slug, status: args.status };
  },
});
