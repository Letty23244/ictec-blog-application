import { v } from "convex/values";

export const blogCategoryValidator = v.union(
  v.literal("Architecture"),
  v.literal("Technology"),
);

export const blogStatusValidator = v.union(
  v.literal("draft"),
  v.literal("published"),
  v.literal("archived"),
);

export const subscriptionModeValidator = v.union(
  v.literal("free"),
  v.literal("paid"),
);

export const currencyValidator = v.union(
  v.literal("ITX"),
  v.literal("UGX"),
);

export const transactionStatusValidator = v.union(
  v.literal("pending"),
  v.literal("processing"),
  v.literal("completed"),
  v.literal("failed"),
);
