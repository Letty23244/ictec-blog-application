import { useDeferredValue, useRef, useState, type ReactNode } from "react";
import { useQuery } from "convex/react";
import { ChevronDown, ChevronLeft, ChevronRight, Eye, Pencil, RotateCcw, Search, Star } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Link } from "../../navigation/RouterContext";
import { PATHS } from "../../navigation/paths";

type StatusFilter = "all" | "published" | "draft" | "archived";
type TierFilter = "all" | "free" | "paid";
type CategoryFilter = "all" | "Architecture" | "Technology";

const PAGE_SIZES = [5, 10, 20] as const;

const CATEGORY_STYLE: Record<string, string> = {
  Technology: "bg-blue-50 text-blue-700",
  Architecture: "bg-violet-50 text-violet-700",
};

const STATUS_STYLE = {
  published: { pill: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500", label: "Published" },
  draft: { pill: "bg-orange-50 text-orange-700", dot: "bg-orange-500", label: "Draft" },
  archived: { pill: "bg-stone-100 text-stone-600", dot: "bg-stone-400", label: "Archived" },
} as const;

const th = "px-5 py-3 text-left text-[10px] font-semibold uppercase tracking-wider text-stone-500";
const td = "px-5 py-3.5 align-middle";

/** 1 … 4 5 6 … 12 */
function pageList(current: number, total: number): (number | "…")[] {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1);
  const wanted = new Set([1, total, current - 1, current, current + 1].filter((p) => p >= 1 && p <= total));
  const sorted = [...wanted].sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  let prev = 0;
  for (const p of sorted) {
    if (p - prev > 1) out.push("…");
    out.push(p);
    prev = p;
  }
  return out;
}

function FilterSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <div className="relative">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 appearance-none rounded-lg border border-stone-200 bg-white pl-3 pr-8 text-xs text-stone-700 outline-none focus:border-blue-500"
      >
        {children}
      </select>
      <ChevronDown size={13} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400" />
    </div>
  );
}

function SummaryCard({
  label,
  badge,
  badgeClass,
  value,
  caption,
  tone,
  active,
  onClick,
}: {
  label: string;
  badge: string;
  badgeClass: string;
  value: number;
  caption: string;
  tone: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-2xl border p-5 text-left transition ${tone} ${active ? "ring-2 ring-blue-500/30" : ""}`}
    >
      <div className="flex items-start justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500">{label}</span>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${badgeClass}`}>{badge}</span>
      </div>
      <p className="mt-3 flex items-baseline gap-2">
        <span className="font-serif text-4xl leading-none text-stone-900">{value}</span>
        <span className="text-[11px] text-stone-500">{caption}</span>
      </p>
    </button>
  );
}

export default function BlogsTable({ onEdit }: { onEdit?: (blogId: Id<"blogs">) => void }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [tier, setTier] = useState<TierFilter>("all");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(5);

  const deferredSearch = useDeferredValue(search);

  // The server does the searching, filtering and paging (blogs.listAdminTable)
  const result = useQuery(api.blogs.listAdminTable, {
    searchQuery: deferredSearch.trim() || undefined,
    statuses: status === "all" ? undefined : [status],
    subscriptionModes: tier === "all" ? undefined : [tier],
    categories: category === "all" ? undefined : [category],
    page,
    pageSize,
  });

  // keep the previous rows on screen while new results load, so the table doesn't flash
  const lastResult = useRef(result);
  if (result !== undefined) lastResult.current = result;
  const data = lastResult.current;

  const filtersActive = search !== "" || status !== "all" || tier !== "all" || category !== "all";
  const reset = () => {
    setSearch("");
    setStatus("all");
    setTier("all");
    setCategory("all");
    setPage(1);
  };
  const toggleStatus = (next: Exclude<StatusFilter, "all">) => {
    setStatus((current) => (current === next ? "all" : next));
    setPage(1);
  };

  if (data === undefined) return <p className="py-8 text-sm text-stone-500">Loading blogs…</p>;

  const from = data.totalFiltered === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const to = Math.min(data.page * data.pageSize, data.totalFiltered);

  return (
    <div className="space-y-6">
      {/* summary cards (click one to filter by that status) */}
      <div className="grid gap-4 md:grid-cols-3">
        <SummaryCard
          label="Published"
          badge="Live & Dispatched"
          badgeClass="bg-emerald-50 text-emerald-700"
          value={data.counts.published}
          caption="blogs in circulation"
          tone="border-emerald-100 bg-gradient-to-br from-emerald-50/60 to-white"
          active={status === "published"}
          onClick={() => toggleStatus("published")}
        />
        <SummaryCard
          label="Drafts"
          badge="In Editorial Review"
          badgeClass="bg-orange-50 text-orange-700"
          value={data.counts.draft}
          caption="awaiting lead peer sign-off"
          tone="border-amber-300 bg-gradient-to-br from-amber-50/60 to-white"
          active={status === "draft"}
          onClick={() => toggleStatus("draft")}
        />
        <SummaryCard
          label="Archived"
          badge="Deprecating / Retired"
          badgeClass="bg-stone-100 text-stone-600"
          value={data.counts.archived}
          caption="retracted to permanent cold vault"
          tone="border-stone-200 bg-white"
          active={status === "archived"}
          onClick={() => toggleStatus("archived")}
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        {/* toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-stone-200 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search blogs by title…"
              className="h-9 w-full rounded-lg border border-stone-200 bg-stone-50 pl-9 pr-3 text-xs outline-none focus:border-blue-500 focus:bg-white"
            />
          </div>
          <FilterSelect
            label="Filter by category"
            value={category}
            onChange={(v) => {
              setCategory(v as CategoryFilter);
              setPage(1);
            }}
          >
            <option value="all">All Categories</option>
            <option value="Architecture">Architecture</option>
            <option value="Technology">Technology</option>
          </FilterSelect>
          <FilterSelect
            label="Filter by tier"
            value={tier}
            onChange={(v) => {
              setTier(v as TierFilter);
              setPage(1);
            }}
          >
            <option value="all">All Tiers</option>
            <option value="free">Free</option>
            <option value="paid">Paid</option>
          </FilterSelect>
          <FilterSelect
            label="Filter by status"
            value={status}
            onChange={(v) => {
              setStatus(v as StatusFilter);
              setPage(1);
            }}
          >
            <option value="all">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </FilterSelect>
          <button
            type="button"
            onClick={reset}
            disabled={!filtersActive}
            aria-label="Reset filters"
            title="Reset filters"
            className="grid h-9 w-9 place-items-center rounded-lg border border-stone-200 bg-white text-stone-500 hover:text-stone-900 disabled:opacity-50"
          >
            <RotateCcw size={14} />
          </button>
        </div>

        {/* table */}
        {data.items.length === 0 ? (
          <p className="py-14 text-center text-sm text-stone-500">
            No blogs match your search or filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse">
              <thead className="border-b border-stone-200">
                <tr>
                  <th className={th}>Date</th>
                  <th className={th}>Title</th>
                  <th className={th}>Category</th>
                  <th className={th}>Subscription</th>
                  <th className={th}>Status</th>
                  <th className={`${th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.items.map((blog) => {
                  const st = STATUS_STYLE[blog.status];
                  return (
                    <tr key={blog._id} className="hover:bg-stone-50/60">
                      <td className={`${td} whitespace-nowrap text-xs text-stone-500`}>{blog.date}</td>
                      <td className={`${td} max-w-[320px]`}>
                        <p className="truncate font-serif text-[15px] text-stone-900">{blog.title}</p>
                      </td>
                      <td className={td}>
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium ${CATEGORY_STYLE[blog.category] ?? "bg-stone-100 text-stone-600"}`}
                        >
                          {blog.category}
                        </span>
                      </td>
                      <td className={td}>
                        {blog.isPaid ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700">
                            <Star size={10} aria-hidden="true" /> Paid
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-500">
                            Free
                          </span>
                        )}
                      </td>
                      <td className={td}>
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${st.pill}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                          {st.label}
                        </span>
                      </td>
                      <td className={td}>
                        <div className="flex items-center justify-end gap-3 text-stone-500">
                          <button
                            type="button"
                            aria-label={`Edit ${blog.title}`}
                            title={onEdit ? "Edit" : "Editing is not set up yet"}
                            disabled={!onEdit}
                            onClick={() => onEdit?.(blog._id)}
                            className="hover:text-stone-900 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Pencil size={15} />
                          </button>
                          <Link
                            to={PATHS.BLOG_DETAILS}
                            search={`?id=${blog.slug}`}
                            aria-label={`View ${blog.title}`}
                            className="hover:text-stone-900"
                          >
                            <Eye size={15} />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* footer: count, page size, page numbers */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 px-5 py-3 text-[11px] text-stone-500">
          <div className="flex items-center gap-4">
            <span>
              Showing <strong className="font-semibold text-stone-800">{from}</strong> to{" "}
              <strong className="font-semibold text-stone-800">{to}</strong> of{" "}
              <strong className="font-semibold text-stone-800">{data.totalFiltered}</strong> written blogs
            </span>
            <label className="flex items-center gap-2">
              Per page:
              <FilterSelect
                label="Blogs per page"
                value={String(pageSize)}
                onChange={(v) => {
                  setPageSize(Number(v));
                  setPage(1);
                }}
              >
                {PAGE_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </FilterSelect>
            </label>
          </div>

          <nav aria-label="Pagination" className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Previous page"
              disabled={data.page <= 1}
              onClick={() => setPage(data.page - 1)}
              className="grid h-7 w-7 place-items-center rounded-md text-stone-500 hover:bg-stone-100 disabled:opacity-40"
            >
              <ChevronLeft size={14} />
            </button>
            {pageList(data.page, data.totalPages).map((p, i) =>
              p === "…" ? (
                <span key={`gap-${i}`} className="px-1">
                  …
                </span>
              ) : (
                <button
                  key={p}
                  type="button"
                  aria-current={p === data.page ? "page" : undefined}
                  onClick={() => setPage(p)}
                  className={`h-7 min-w-7 rounded-md px-2 text-xs font-medium ${
                    p === data.page ? "bg-blue-600 text-white" : "text-stone-600 hover:bg-stone-100"
                  }`}
                >
                  {p}
                </button>
              ),
            )}
            <button
              type="button"
              aria-label="Next page"
              disabled={data.page >= data.totalPages}
              onClick={() => setPage(data.page + 1)}
              className="grid h-7 w-7 place-items-center rounded-md text-stone-500 hover:bg-stone-100 disabled:opacity-40"
            >
              <ChevronRight size={14} />
            </button>
          </nav>
        </div>
      </div>
    </div>
  );
}