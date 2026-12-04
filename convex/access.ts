import { query, type QueryCtx } from "./_generated/server";
import { v } from "convex/values";

export const hasAccess = query({
  args: { email: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const purchase = await ctx.db
      .query("purchases")
      .withIndex("by_email", (q) => q.eq("email", args.email.trim().toLowerCase()))
      .first();

    return purchase !== null;
  },
});

export async function checkAccess(ctx: QueryCtx, email: string): Promise<boolean> {
  const purchase = await ctx.db
    .query("purchases")
    .withIndex("by_email", (q) => q.eq("email", email.trim().toLowerCase()))
    .first();
  return purchase !== null;
}
