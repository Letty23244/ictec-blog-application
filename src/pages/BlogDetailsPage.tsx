import { useEffect, useRef, useState } from "react";
import { useAction, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { Clock } from "lucide-react";

import { api } from "../../convex/_generated/api";
import PaywallDialog, { PaymentFailedError } from "../components/PaywallDialog";
import SafeHtml from "../components/SafeHtml";

const POLL_EVERY_MS = 3000;
const GIVE_UP_AFTER_MS = 120_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function errorMessage(error: unknown): string {
  if (error instanceof ConvexError) return String(error.data);
  if (error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}

// The blog comes from blogs.getByIdOrSlug. For paid blogs the server sends only the preview
// until it receives an accessKey: the id of a completed transaction for this blog.
export default function BlogDetailsPage() {
  // cards link to ?id=<slug>. If your router has its own hook for this, use it instead.
  const identifier = new URLSearchParams(window.location.search).get("id") ?? undefined;
  const storageKey = identifier ? `blogAccess:${identifier}` : "";

  const [accessKey, setAccessKey] = useState<string | undefined>(
    () => (storageKey ? (localStorage.getItem(storageKey) ?? undefined) : undefined),
  );

  const blog = useQuery(api.blogs.getByIdOrSlug, identifier ? { identifier, accessKey } : "skip");

  const initiateCollection = useAction(api.iotecPay.iotecPayActions.initiateCollection);
  const checkCollectionStatus = useAction(api.iotecPay.iotecPayActions.checkCollectionStatus);
  const restoreAccess = useAction(api.iotecPay.iotecPayActions.restoreAccess);

  // stop polling if the reader leaves the page
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  if (blog === undefined) return <p className="p-8 text-sm">Loading…</p>;
  if (blog === null) return <p className="p-8 text-sm">Blog not found.</p>;

  // Remember the completed transaction so the full article loads, now and on later visits.
  const grantAccess = (transactionId: string) => {
    localStorage.setItem(`blogAccess:${blog.slug}`, transactionId);
    setAccessKey(transactionId);
  };

  // Ask iotecPay every few seconds until the reader approves or declines on their phone.
  const waitForPayment = async (transactionId: Parameters<typeof checkCollectionStatus>[0]["transactionId"]) => {
    const deadline = Date.now() + GIVE_UP_AFTER_MS;
    while (mounted.current && Date.now() < deadline) {
      const result = await checkCollectionStatus({ transactionId });
      if (result.status === "completed") return;
      if (result.status === "failed") {
        throw new PaymentFailedError(result.message);
      }
      await sleep(POLL_EVERY_MS);
    }
    throw new Error(
      "We are still waiting for the payment. If you approved it, open the Returning Reader tab and enter your email.",
    );
  };

  return (
    <>
      <article className="mx-auto max-w-3xl px-6 py-10">
        <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">{blog.badgeLabel}</p>
        <h1 className="mt-2 font-serif text-4xl leading-tight">{blog.title}</h1>
        <p className="mt-3 text-lg text-stone-600">{blog.subtitle}</p>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-stone-500">
          <Clock size={12} aria-hidden="true" />
          {blog.author.name} · {blog.date} · {blog.readTime}
        </p>

        <figure className="my-8">
          <img src={blog.imageUrl} alt={blog.imageAlt} className="aspect-video w-full rounded-xl border object-cover" />
          {blog.imageCaption && <figcaption className="mt-2 text-xs text-stone-500">{blog.imageCaption}</figcaption>}
        </figure>

        {blog.hasAccess ? (
          <SafeHtml html={blog.authorizedHtml} />
        ) : (
          // locked: only the preview, faded out at the bottom
          <div className="relative max-h-72 overflow-hidden">
            <SafeHtml html={blog.authorizedHtml} />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-white to-transparent" />
          </div>
        )}
      </article>

      {!blog.hasAccess && (
        <PaywallDialog
          amount={blog.price.amount}
          currency={blog.paymentCurrency ?? "UGX"}
          onPay={async ({ email, phone }) => {
            try {
              const started = await initiateCollection({ blogId: blog._id, phoneNumber: phone, email });
              if (started.status === "failed") {
                throw new PaymentFailedError("The payment failed. Please try again.");
              }
              if (started.status !== "completed") await waitForPayment(started.transactionId);
              return { reference: started.transactionId };
            } catch (error) {
              if (error instanceof PaymentFailedError) {
                console.warn("Payment failed:", error.message); // the provider's reason, for debugging only
                throw error;
              }
              throw new Error(errorMessage(error));
            }
          }}
          onComplete={({ reference }) => grantAccess(reference)}
          onRestore={async (email) => {
            try {
              const transactionId = await restoreAccess({ blogId: blog._id, email });
              if (!transactionId) throw new Error("No completed payment was found for this email on this blog.");
              return { reference: transactionId };
            } catch (error) {
              throw new Error(errorMessage(error));
            }
          }}
        />
      )}
    </>
  );
}