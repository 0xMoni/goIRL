import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import { unsubscribeAction } from "./actions";
import { UNSUB_KINDS, type UnsubKind } from "./kinds";

export const metadata = { title: "Unsubscribe · goIRL", robots: { index: false } };

type Search = Promise<{ t?: string; k?: string; done?: string; error?: string }>;

// Unsubscribing takes a button press rather than happening on page load,
// so mail scanners that open links don't unsubscribe people by accident.
export default async function UnsubscribePage({ searchParams }: { searchParams: Search }) {
  const { t = "", k = "all", done, error } = await searchParams;
  const kind: UnsubKind = k in UNSUB_KINDS ? (k as UnsubKind) : "all";

  return (
    <main className="mx-auto flex min-h-[60vh] w-full max-w-md flex-col justify-center px-5 py-16">
      {done && done in UNSUB_KINDS ? (
        <>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--foreground)]">You&apos;re unsubscribed</h1>
          <p className="mt-2 text-[var(--muted)]">
            You won&apos;t get {UNSUB_KINDS[done as UnsubKind].label} any more. You can turn emails back on
            from your profile.
          </p>
          <Link href="/profile" className="mt-6 inline-flex w-fit rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white">
            Go to profile
          </Link>
        </>
      ) : error || !t ? (
        <>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--foreground)]">This link doesn&apos;t work</h1>
          <p className="mt-2 text-[var(--muted)]">
            It may be from an old email. Sign in and change your email settings on your profile instead.
          </p>
          <Link href="/profile" className="mt-6 inline-flex w-fit rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white">
            Email settings
          </Link>
        </>
      ) : (
        <>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--foreground)]">
            Stop {UNSUB_KINDS[kind].label}?
          </h1>
          <form action={unsubscribeAction} className="mt-6 flex flex-col gap-3">
            <input type="hidden" name="t" value={t} />
            <input type="hidden" name="k" value={kind} />
            <SubmitButton
              pendingLabel="Unsubscribing…"
              className="rounded-xl bg-[var(--foreground)] px-5 py-3 text-sm font-semibold text-[var(--background)]"
            >
              Unsubscribe from {UNSUB_KINDS[kind].label}
            </SubmitButton>
            {kind !== "all" && (
              <Link
                href={`/unsubscribe?t=${encodeURIComponent(t)}&k=all`}
                className="text-center text-sm text-[var(--muted)] underline underline-offset-2"
              >
                Stop all goIRL emails instead
              </Link>
            )}
          </form>
        </>
      )}
    </main>
  );
}
