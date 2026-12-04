import type { JSONContent } from "@tiptap/react";

export function buildPreviewHtml(content: JSONContent): string {
  const blocks = content.content ?? [];
  const rendered = blocks.slice(0, 3).map((block) => {
    if (block.type === "paragraph") {
      const text = jsonToText(block);
      return text ? `<p>${escapeHtml(text)}</p>` : "";
    }
    if (block.type === "heading") {
      return `<h2>${escapeHtml(jsonToText(block))}</h2>`;
    }
    if (block.type === "blockquote") {
      return `<blockquote><p>${escapeHtml(jsonToText(block))}</p></blockquote>`;
    }
    if (block.type === "bulletList" || block.type === "orderedList") {
      const tag = block.type === "orderedList" ? "ol" : "ul";
      const items = (block.content ?? [])
        .map((item) => `<li>${escapeHtml(jsonToText(item))}</li>`)
        .join("");
      return `<${tag}>${items}</${tag}>`;
    }
    return "";
  });
  return rendered.filter(Boolean).join("");
}

export function makeExcerpt(text: string, maxLength = 160): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 3).trim()}...`;
}

export function readTimeLabel(wordCount: number): string {
  return `${Math.max(1, Math.ceil(wordCount / 200))} min read`;
}

function jsonToText(node: JSONContent): string {
  if (node.text) return node.text;
  return (node.content ?? []).map(jsonToText).join(" ");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** "2400 × 1350" for the chosen cover image, or undefined if it can't be read. */
export function getImageDimensions(file: File): Promise<string | undefined> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve(`${img.naturalWidth} × ${img.naturalHeight}`);
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      resolve(undefined);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  });
}