import { StarterKit } from "@tiptap/starter-kit";
import { Underline } from "@tiptap/extension-underline";
import { TextAlign } from "@tiptap/extension-text-align";
import { Link } from "@/components/editor";

// The editor (CreateBlogForm) and the renderer (BlogDetailsPage, Preview) must use the
// same extensions, otherwise saved content may not display correctly.
// If the console warns "Duplicate extension names: underline", delete the `Underline,` line
// (it means your StarterKit version already includes it).
export const contentExtensions = [
  StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
  Underline,
  Link,
  TextAlign.configure({ types: ["heading", "paragraph"] }),
];