import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { Placeholder } from "@tiptap/extension-placeholder";
import { useEditor } from "@tiptap/react";
import { Eye, ImagePlus, Loader2, Lock, Maximize2, Minimize2, Save, Send, Unlock, X } from "lucide-react";

import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { RichTextEditor } from "@/components/editor";
import SafeHtml, { sanitizeHtml } from "@/components/SafeHtml";
import "@/components/editor/style.css";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getImageDimensions } from "@/lib/blogContent";
import { contentExtensions } from "@/lib/editorExtensions";
import {
  CATEGORIES,
  COVER_TYPES,
  PRICE_PRESETS,
  createBlogSchema,
  jsonToText,
  type CreateBlogValues,
} from "@/lib/createBlogSchema";

const inputClass = "h-8 border-stone-200 bg-stone-100/70 text-xs md:text-xs focus-visible:bg-white";
const areaClass = "border-stone-200 bg-stone-100/70 text-xs md:text-xs focus-visible:bg-white";

function Field({
  label,
  htmlFor,
  counter,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  counter?: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <label htmlFor={htmlFor} className="text-xs font-semibold text-stone-800">
          {label} <span className="text-red-500">*</span>
        </label>
        {counter && <span className="text-[11px] text-stone-400">{counter}</span>}
      </div>
      {children}
      {hint && !error && <p className="text-[11px] text-stone-500">{hint}</p>}
      {error && (
        <p role="alert" className="text-[11px] text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

export default function CreateBlogForm({ onCreated }: { onCreated?: () => void }) {
  const generateUploadUrl = useMutation(api.blogs.generateUploadUrl);
  const saveBlog = useMutation(api.blogs.saveBlog);

  const [saving, setSaving] = useState<"draft" | "publish" | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [zen, setZen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const form = useForm<CreateBlogValues>({
    resolver: zodResolver(createBlogSchema),
    mode: "onTouched",
    defaultValues: { title: "", subtitle: "", category: CATEGORIES[0], isPaid: false, amount: "" },
  });
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    trigger,
    clearErrors,
    formState: { errors, submitCount, isDirty },
  } = form;

  /* ---------- live values ---------- */
  const title = watch("title") ?? "";
  const subtitle = watch("subtitle") ?? "";
  const isPaid = watch("isPaid");
  const amount = watch("amount");
  const cover = watch("coverImage");
  const content = watch("content");

  const words = useMemo(() => {
    const text = jsonToText(content);
    return text ? text.split(" ").length : 0;
  }, [content]);
  const readLabel = `~${Math.max(0.5, Math.round(words / 100) / 2)} min read`;

  const previewUrl = useMemo(() => (cover instanceof File ? URL.createObjectURL(cover) : null), [cover]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  /* ---------- rich text editor ---------- */
  const submitCountRef = useRef(0);
  submitCountRef.current = submitCount;
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    extensions: [
      ...contentExtensions,
      Placeholder.configure({
        placeholder:
          "Begin drafting here. Use headings, blockquotes and lists to structure your article…",
      }),
    ],
    onUpdate: ({ editor }) => {
      setValue("content", editor.getJSON(), {
        shouldDirty: true,
        shouldValidate: submitCountRef.current > 0,
      });
    },
    onBlur: () => void trigger("content"),
  });

  /* Zen mode: full-screen writing, Esc to leave */
  useEffect(() => {
    if (!zen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setZen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zen]);

  /* ---------- cover image ---------- */
  const pickFile = (file?: File) => {
    if (!file) return;
    setValue("coverImage", file, { shouldValidate: true, shouldDirty: true });
  };

  /* ---------- saving ---------- */
  const save = async (values: CreateBlogValues, publish: boolean) => {
    setServerError(null);
    setNotice(null);
    setSaving(publish ? "publish" : "draft");
    try {
      // 1. upload the cover image to Convex storage
      const uploadUrl = await generateUploadUrl();
      const upload = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": values.coverImage.type },
        body: values.coverImage,
      });
      if (!upload.ok) throw new Error("The cover image could not be uploaded. Try again.");
      const { storageId } = (await upload.json()) as { storageId: Id<"_storage"> };

      // 2. save the blog. The server makes the slug, excerpt, preview, read time and word count.
      const fullContentHtml = sanitizeHtml(editor?.getHTML() ?? "");
      const dimensions = await getImageDimensions(values.coverImage);

      await saveBlog({
        title: values.title,
        subtitle: values.subtitle,
        category: values.category,
        subscriptionMode: values.isPaid ? "paid" : "free",
        price: { amount: values.isPaid ? Number(values.amount) : 0, currency: "UGX" },
        status: publish ? "published" : "draft",
        fullContentHtml,
        coverImageStorageId: storageId,
        coverImageData: {
          alt: values.title, // used as the image description until the form has its own field
          caption: "",
          fileName: values.coverImage.name,
          fileSize: values.coverImage.size,
          dimensions,
        },
      });

      reset();
      editor?.commands.clearContent();
      setNotice(publish ? "Blog published." : "Draft saved.");
      onCreated?.();
    } catch (err) {
      setServerError(
        err instanceof ConvexError
          ? String(err.data)
          : err instanceof Error
            ? err.message
            : "Something went wrong. Please try again.",
      );
    } finally {
      setSaving(null);
    }
  };

  const submitAs = (publish: boolean) => void handleSubmit((values) => save(values, publish))();
  const busy = saving !== null;

  return (
    <form onSubmit={(e) => e.preventDefault()} noValidate>
      {/* ---------- header ---------- */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-6">
        <div>
          <h1 className="font-serif text-4xl leading-none text-stone-900">Create Blog</h1>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-700">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> Draft mode
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => submitAs(false)}>
            {saving === "draft" ? <Loader2 className="animate-spin" /> : <Save />}
            Save as Draft
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setPreviewOpen(true)}>
            <Eye /> Preview
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={busy}
            className="bg-blue-600 text-white hover:bg-blue-700"
            onClick={() => submitAs(true)}
          >
            {saving === "publish" ? <Loader2 className="animate-spin" /> : <Send />}
            Publish Article
          </Button>
        </div>
      </div>

      {(serverError || notice) && (
        <p
          role={serverError ? "alert" : "status"}
          className={`mt-5 rounded-lg px-3 py-2 text-sm ${
            serverError ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"
          }`}
        >
          {serverError ?? notice}
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* ---------- main card ---------- */}
        <section className="space-y-6 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-stone-200 pb-4">
            <div className="flex items-center gap-2 text-[11px] text-stone-500">
              <span className="rounded border border-stone-200 bg-stone-100 px-1.5 py-0.5 font-semibold uppercase tracking-wider text-stone-600">
                Draft
              </span>
              {isDirty ? "Unsaved working copy" : "No changes yet"}
            </div>
            <label className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-stone-500">
              Category:
              <select
                {...register("category")}
                className="rounded-md border border-stone-200 bg-stone-100 px-2 py-1 text-xs normal-case tracking-normal text-stone-800 outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <Field
            label="Title"
            htmlFor="title"
            counter={`${title.length} / 100 characters max`}
            error={errors.title?.message}
            hint="A concise definitive title"
          >
            <Input id="title" maxLength={100} placeholder="e.g. Architecting Distributed Systems" className={inputClass} {...register("title")} />
          </Field>

          <Field
            label="Subtitle"
            htmlFor="subtitle"
            counter={`${subtitle.length} / 250 characters max`}
            error={errors.subtitle?.message}
            hint="Displays directly beneath the cover art on the reader dispatch feed."
          >
            <Textarea
              id="subtitle"
              rows={3}
              maxLength={250}
              placeholder="Summarize the core thesis in one or two deliberate sentences…"
              className={areaClass}
              {...register("subtitle")}
            />
          </Field>

          <Field label="Cover Artwork" error={errors.coverImage?.message}>
            <input
              ref={fileRef}
              type="file"
              accept={COVER_TYPES.join(",")}
              className="hidden"
              onChange={(e) => {
                pickFile(e.target.files?.[0]);
                e.target.value = ""; // lets the same file be chosen again
              }}
            />
            <div
              role="button"
              tabIndex={0}
              aria-label="Upload cover artwork"
              onClick={() => fileRef.current?.click()}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                pickFile(e.dataTransfer.files?.[0]);
              }}
              className={`relative flex min-h-[200px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-4 text-center transition ${
                dragging ? "border-blue-500 bg-blue-50" : "border-stone-300 bg-stone-50 hover:bg-stone-100/70"
              }`}
            >
              {previewUrl ? (
                <>
                  <img src={previewUrl} alt="Cover preview" className="aspect-video max-h-56 rounded-lg object-cover" />
                  <button
                    type="button"
                    aria-label="Remove cover image"
                    onClick={(e) => {
                      e.stopPropagation();
                      setValue("coverImage", undefined as unknown as File, { shouldDirty: true, shouldValidate: submitCount > 0 });
                    }}
                    className="absolute right-3 top-3 rounded-full border border-stone-200 bg-white p-1 text-stone-600 shadow-sm hover:text-red-600"
                  >
                    <X size={14} />
                  </button>
                </>
              ) : (
                <>
                  <span className="grid h-9 w-9 place-items-center rounded-lg border border-stone-200 bg-white text-stone-500">
                    <ImagePlus size={16} />
                  </span>
                  <p className="text-xs text-stone-600">
                    <span className="font-medium text-orange-700 underline">Click to upload</span> or drag and drop image
                  </p>
                  <p className="text-[11px] text-stone-400">Supported formats: WebP, JPG, PNG only (Max file size: 5MB)</p>
                  <div className="flex gap-2 text-[10px] text-stone-500">
                    {["High Res", "RGB Color Profile", "2400 × 1350 px"].map((chip) => (
                      <span key={chip} className="rounded border border-stone-200 bg-white px-2 py-0.5">
                        {chip}
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>
            <p className="text-right text-[11px] text-stone-400">Aspect ratio 16:9 recommended</p>
          </Field>

          <Field
            label="Body Text"
            counter={`${words} words · ${readLabel}`}
            error={typeof errors.content?.message === "string" ? errors.content.message : undefined}
          >
            <div
              className={
                zen
                  ? "fixed inset-0 z-50 overflow-y-auto bg-white p-6 [&_.ProseMirror]:min-h-[70vh]"
                  : "[&_.ProseMirror]:min-h-[320px]"
              }
            >
              <RichTextEditor editor={editor}>
                <RichTextEditor.Toolbar sticky>
                  <RichTextEditor.ControlsGroup>
                    <RichTextEditor.Bold />
                    <RichTextEditor.Italic />
                    <RichTextEditor.Underline />
                    <RichTextEditor.Strikethrough />
                  </RichTextEditor.ControlsGroup>
                  <RichTextEditor.ControlsGroup>
                    <RichTextEditor.H1 />
                    <RichTextEditor.H2 />
                    <RichTextEditor.H3 />
                  </RichTextEditor.ControlsGroup>
                  <RichTextEditor.ControlsGroup>
                    <RichTextEditor.AlignLeft />
                    <RichTextEditor.AlignCenter />
                    <RichTextEditor.AlignRight />
                  </RichTextEditor.ControlsGroup>
                  <RichTextEditor.ControlsGroup>
                    <RichTextEditor.Code />
                    {/* CodeBlock comes from the control list this editor is modelled on; delete this line if TypeScript says it does not exist */}
                    <RichTextEditor.CodeBlock />
                    <RichTextEditor.Blockquote />
                  </RichTextEditor.ControlsGroup>
                  <RichTextEditor.ControlsGroup>
                    <RichTextEditor.BulletList />
                    <RichTextEditor.OrderedList />
                  </RichTextEditor.ControlsGroup>
                  <RichTextEditor.ControlsGroup>
                    <RichTextEditor.Link />
                    <RichTextEditor.Unlink />
                  </RichTextEditor.ControlsGroup>
                  <RichTextEditor.ControlsGroup>
                    <RichTextEditor.Undo />
                    <RichTextEditor.Redo />
                  </RichTextEditor.ControlsGroup>
                  <button
                    type="button"
                    onClick={() => setZen((z) => !z)}
                    className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-stone-500 hover:bg-stone-100 hover:text-stone-900"
                  >
                    {zen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
                    {zen ? "Exit Zen" : "Zen"}
                  </button>
                </RichTextEditor.Toolbar>
                <RichTextEditor.Content />
              </RichTextEditor>
            </div>
          </Field>
        </section>

        {/* ---------- monetization card ---------- */}
        <aside className="h-fit space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm lg:sticky lg:top-6">
          <div>
            <h2 className="font-serif text-base text-stone-900">Monetization &amp; Tier</h2>
            <p className="text-[11px] text-stone-500">Reader access &amp; paywall settings</p>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-stone-800">Subscription Mode</p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  [false, "Free", Unlock],
                  [true, "Paid", Lock],
                ] as const
              ).map(([paid, label, Icon]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={isPaid === paid}
                  onClick={() => {
                    setValue("isPaid", paid, { shouldDirty: true });
                    if (!paid) clearErrors("amount");
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-medium transition ${
                    isPaid === paid
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-stone-200 bg-stone-50 text-stone-500 hover:text-stone-700"
                  }`}
                >
                  <Icon size={13} /> {label}
                </button>
              ))}
            </div>
          </div>

          <div className={`space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-3 transition ${isPaid ? "" : "opacity-60"}`}>
            <label htmlFor="amount" className="text-[11px] font-medium text-stone-600">
              Price in UGX
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[11px] text-stone-400">
                UGX
              </span>
              <Input
                id="amount"
                inputMode="numeric"
                disabled={!isPaid}
                placeholder="0"
                className="h-8 bg-white pl-11 text-xs md:text-xs"
                {...register("amount")}
              />
            </div>
            {errors.amount?.message && (
              <p role="alert" className="text-[11px] text-red-600">
                {errors.amount.message}
              </p>
            )}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] text-stone-500">Presets:</span>
              {PRICE_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  disabled={!isPaid}
                  onClick={() => setValue("amount", String(p), { shouldValidate: true, shouldDirty: true })}
                  className={`flex-1 rounded-md border px-1 py-1 text-[10px] font-medium leading-tight transition disabled:cursor-not-allowed ${
                    amount === String(p)
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-stone-200 bg-white text-stone-700 hover:border-stone-300"
                  }`}
                >
                  {p.toLocaleString("en-US")}
                  <span className="block text-[8px] text-stone-400">UGX</span>
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* ---------- preview ---------- */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-stone-900/40 p-4 backdrop-blur-sm"
          onMouseDown={(e) => e.target === e.currentTarget && setPreviewOpen(false)}
        >
          <div role="dialog" aria-modal="true" aria-label="Blog preview" className="mx-auto my-8 max-w-3xl rounded-2xl bg-white p-8 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">Preview</span>
              <button type="button" aria-label="Close preview" onClick={() => setPreviewOpen(false)} className="text-stone-500 hover:text-stone-900">
                <X size={18} />
              </button>
            </div>
            <h2 className="font-serif text-4xl leading-tight">{title || "Untitled blog"}</h2>
            <p className="mt-3 text-stone-500">{subtitle}</p>
            {previewUrl && <img src={previewUrl} alt="" className="my-6 aspect-video w-full rounded-xl border object-cover" />}
            {words > 0 ? (
              <SafeHtml html={editor?.getHTML() ?? ""} />
            ) : (
              <p className="text-sm text-stone-400">Nothing written yet.</p>
            )}
          </div>
        </div>
      )}
    </form>
  );
}