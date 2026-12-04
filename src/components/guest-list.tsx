import { createSupabaseServerClient } from "@/lib/supabase/server";
import { toggleSoloAction } from "@/lib/auth-actions";
import { SubmitButton } from "@/components/submit-button";

type GuestRow = { first_name: string; total: number };
type CrewRow = { first_name: string; is_me: boolean; crew_number: number; solo_total: number };

// A fixed set of tints so the same name always gets the same face colour.
const FACE_TINTS = [
  "bg-violet-600",
  "bg-amber-600",
  "bg-sky-600",
  "bg-emerald-600",
  "bg-rose-600",
  "bg-indigo-600",
];

function tintFor(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) | 0;
  return FACE_TINTS[Math.abs(h) % FACE_TINTS.length];
}

function Face({ name, ring = "ring-[var(--background)]" }: { name: string; ring?: string }) {
  return (
    <span
      title={name}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-full text-[13px] font-bold text-white ring-[3px] ${ring} ${tintFor(name)}`}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/**
 * "Who's going": faces of goIRL people who RSVP'd, plus the solo crew
 * for people who said they're going alone.
 */
export async function GuestList({
  eventId,
  isPast,
  isGoing,
  isSolo,
  signedIn,
}: {
  eventId: string;
  isPast: boolean;
  isGoing: boolean;
  isSolo: boolean;
  signedIn: boolean;
}) {
  const supabase = await createSupabaseServerClient();
  const [{ data: guests }, crewRes] = await Promise.all([
    supabase.rpc("event_guest_list", { p_event_id: eventId }),
    isSolo ? supabase.rpc("my_solo_crew", { p_event_id: eventId }) : Promise.resolve({ data: null }),
  ]);

  const rows = (guests ?? []) as GuestRow[];
  const total = rows[0]?.total ?? (isGoing ? 1 : 0);
  const named = rows.map((r) => r.first_name).filter(Boolean);
  const hidden = Math.max(0, total - named.length);
  const crew = (crewRes.data ?? []) as CrewRow[];
  const others = total - (isGoing ? 1 : 0);

  const headline =
    total === 0
      ? isPast
        ? "Nobody from goIRL marked this one."
        : "Be the first from goIRL to say you're going."
      : isGoing
        ? others === 0
          ? "You're the first from goIRL. Others will see you here."
          : `You and ${others} ${others === 1 ? "other" : "others"} from goIRL ${isPast ? "went" : "are going"}.`
        : `${total} ${total === 1 ? "person" : "people"} from goIRL ${isPast ? "went" : "are going"}.`;

  return (
    <section className="rounded-2xl bg-[var(--card)] p-5 shadow-[var(--card-shadow)] ring-1 ring-[var(--card-ring)]">
      <div className="flex flex-wrap items-center gap-4">
        {named.length > 0 && (
          <div className="flex -space-x-2.5" aria-hidden>
            {named.map((n, i) => (
              <Face key={`${n}-${i}`} name={n} ring="ring-[var(--card)]" />
            ))}
            {hidden > 0 && (
              <span className="inline-flex h-9 min-w-9 items-center justify-center rounded-full bg-[var(--foreground)]/10 px-2 text-[12px] font-bold text-[var(--foreground)]/70 ring-[3px] ring-[var(--card)]">
                +{hidden}
              </span>
            )}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-bold text-[var(--foreground)]">Who&apos;s going</h2>
          <p className="mt-0.5 text-sm text-[var(--muted)]">
            {headline}
            {named.length > 0 && (
              <span className="sr-only"> Including {named.join(", ")}.</span>
            )}
          </p>
        </div>
      </div>

      {!isPast && (
        <div className="mt-5 border-t border-[var(--border)] pt-5">
          {isSolo ? (
            <div>
              <p className="text-sm font-semibold text-[var(--foreground)]">
                {crew.length > 1 ? `Your solo crew${crew[0].solo_total > 6 ? ` (crew ${crew[0].crew_number})` : ""}` : "You're going solo"}
              </p>
              {crew.length > 1 ? (
                <>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {crew.map((m, i) => (
                      <li
                        key={`${m.first_name}-${i}`}
                        className="inline-flex items-center gap-2 rounded-full bg-[var(--foreground)]/[0.05] py-1 pl-1 pr-3 text-sm font-medium text-[var(--foreground)]"
                      >
                        <Face name={m.first_name || "?"} ring="ring-transparent" />
                        {m.is_me ? "You" : m.first_name}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-sm text-[var(--muted)]">
                    Meet at the registration desk 15 minutes before it starts, then walk in together.
                    We&apos;ll put your crew in the reminder email too.
                  </p>
                </>
              ) : (
                <p className="mt-1 text-sm text-[var(--muted)]">
                  When someone else going alone joins, you&apos;ll be put in a crew of up to 6 and
                  see each other here and in your reminder email.
                </p>
              )}
              <form action={toggleSoloAction} className="mt-3">
                <input type="hidden" name="eventId" value={eventId} />
                <SubmitButton
                  pendingLabel="Updating…"
                  className="text-sm font-medium text-[var(--muted)] underline underline-offset-2 hover:text-[var(--foreground)]"
                >
                  I&apos;m not going alone anymore
                </SubmitButton>
              </form>
            </div>
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-[var(--foreground)]">Going alone?</p>
                <p className="mt-0.5 text-sm text-[var(--muted)]">
                  Get matched with up to 5 others going solo, and meet at the door. Your crew sees your first name.
                </p>
              </div>
              <form action={toggleSoloAction} className="shrink-0">
                <input type="hidden" name="eventId" value={eventId} />
                <SubmitButton
                  pendingLabel="Saving…"
                  className="rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent/90"
                >
                  {signedIn ? "I'm going alone" : "Sign in to join a crew"}
                </SubmitButton>
              </form>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
