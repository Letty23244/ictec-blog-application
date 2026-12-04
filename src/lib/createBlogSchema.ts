import { z } from "zod";
import type { JSONContent } from "@tiptap/react";

export const CATEGORIES = ["Architecture", "Technology"] as const; // must match convex/schema.ts
export const PRICE_PRESETS = [2500, 5000, 10000] as const;
export const COVER_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const MAX_COVER_BYTES = 5 * 1024 * 1024; // 5 MB
export const MIN_CONTENT_CHARS = 100;

/** Plain text of a Tiptap document, used for validation, word count and read time. */
export function jsonToText(node?: JSONContent): string {
  if (!node) return "";
  const own = node.text ?? "";
  const children = (node.content ?? []).map(jsonToText).join(" ");
  return `${own} ${children}`.replace(/\s+/g, " ").trim();
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/[\s-]+/g, "-")
    .slice(0, 100);
}

export const createBlogSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(5, "Title must be at least 5 characters")
      .max(100, "Title must be 100 characters or fewer"),
    subtitle: z
      .string()
      .trim()
      .min(20, "Subtitle must be at least 20 characters")
      .max(250, "Subtitle must be 250 characters or fewer"),
    category: z.enum(CATEGORIES, { message: "Choose a category" }),
    isPaid: z.boolean(),
    // kept as text in the form, converted to a number on submit
    amount: z.string(),
    coverImage: z
      .custom<File>((f) => f instanceof File, { message: "Upload a cover image" })
      .refine((f) => !(f instanceof File) || COVER_TYPES.includes(f.type), "Only WebP, JPG or PNG images are allowed")
      .refine((f) => !(f instanceof File) || f.size <= MAX_COVER_BYTES, "The image must be 5 MB or smaller"),
    content: z.custom<JSONContent>(
      (v) => jsonToText(v as JSONContent | undefined).length >= MIN_CONTENT_CHARS,
      { message: `Write at least ${MIN_CONTENT_CHARS} characters of body text` },
    ),
  })
  .superRefine((data, ctx) => {
    if (!data.isPaid) return;
    const price = Number(data.amount);
    if (!data.amount.trim() || !Number.isFinite(price) || price < 500) {
      ctx.addIssue({ code: "custom", path: ["amount"], message: "Enter a price of at least 500" });
    }
  });

export type CreateBlogValues = z.infer<typeof createBlogSchema>;