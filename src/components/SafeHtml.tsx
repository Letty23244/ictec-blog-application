
import DOMPurify from "dompurify";
import type { HTMLAttributes } from "react";

export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html);
}

interface SafeHtmlProps extends HTMLAttributes<HTMLDivElement> {
  html: string;
}

export default function SafeHtml({
  html,
  ...props
}: SafeHtmlProps) {
  return (
    <div
      {...props}
      dangerouslySetInnerHTML={{
        __html: sanitizeHtml(html),
      }}
    />
  );
}
