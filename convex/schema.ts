import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  blogCategoryValidator,
  blogStatusValidator,
  subscriptionModeValidator,
  currencyValidator,
  transactionStatusValidator,
} from "./validators";

export default defineSchema({
  blogs: defineTable({
    slug: v.string(),
    title: v.string(),
    subtitle: v.string(),
    excerpt: v.string(),
    previewContentHtml: v.string(),
    fullContentHtml: v.string(),
    category: blogCategoryValidator,
    tags: v.optional(v.array(v.string())),
    readTime: v.string(),
    wordCount: v.number(),
    status: blogStatusValidator,
    subscriptionMode: subscriptionModeValidator,
    price: v.object({
      amount: v.number(),
      currency: v.string(),
    }),
    coverImageStorageId: v.optional(v.id("_storage")),
    coverImageUrl: v.optional(v.string()),
    coverImageData: v.object({
      alt: v.string(),
      caption: v.string(),
      fileName: v.optional(v.string()),
      fileSize: v.optional(v.number()),
      dimensions: v.optional(v.string()),
    }),
    author: v.optional(
      v.object({
        id: v.string(),
        name: v.string(),
        role: v.string(),
      }),
    ),
    publishedAt: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_slug", ["slug"])
    .index("by_status", ["status"])
    .index("by_status_and_category", ["status", "category"]),
  purchases: defineTable({
    email: v.string(),
    blogSlug: v.optional(v.string()),
  }).index("by_email", ["email"]),
  transactions: defineTable({
    blogId: v.id("blogs"),
    amount: v.number(),
    currency: currencyValidator,
    payerEmail: v.string(),
    payerPhoneNumber: v.string(),
    transactionType: v.literal("subscription"),
    status: transactionStatusValidator,
    statusMessage: v.optional(v.string()),
    externalId: v.optional(v.string()),
  }).index(
    "by_blogId_and_payerEmail_and_status_and_transactionType",
    ["blogId", "payerEmail", "status", "transactionType"],
  ),
});