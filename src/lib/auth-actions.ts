"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { safeNext } from "@/lib/safe-next";

export async function signInAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const rawName = String(formData.get("name") ?? "").trim();
  const next = safeNext(String(formData.get("next") ?? ""));

  if (!email.includes("@") || email.length < 5) {
    redirect(`/login?error=${encodeURIComponent("Enter a valid email")}`);
  }

  const supabase = await createSupabaseServerClient();
  const hdrs = await headers();
  const host = hdrs.get("host") ?? "localhost:3000";
  const protocol = host.startsWith("localhost") ? "http" : "https";
  const emailRedirectTo = `${protocol}://${host}/auth/callback?next=${encodeURIComponent(next)}`;

  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo,
      data: rawName ? { name: rawName } : undefined,
    },
  });

  if (error) {
    redirect(`/login?error=${encodeURIComponent(error.message)}`);
  }

  redirect(`/login?sent=1&email=${encodeURIComponent(email)}`);
}

export async function signOutAction() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function toggleTopicAction(formData: FormData) {
  const topic = String(formData.get("topic") ?? "");
  const session = await getSession();
  if (!session || !topic) return;

  const supabase = await createSupabaseServerClient();
  if (session.followedTopics.includes(topic)) {
    await supabase
      .from("followed_topics")
      .delete()
      .eq("user_id", session.userId)
      .eq("topic", topic);
  } else {
    await supabase
      .from("followed_topics")
      .insert({ user_id: session.userId, topic });
  }
  revalidatePath("/profile");
  revalidatePath("/dashboard");
}

export async function toggleCityAction(formData: FormData) {
  const city = String(formData.get("city") ?? "");
  const session = await getSession();
  if (!session || !city) return;

  const supabase = await createSupabaseServerClient();
  if (session.preferredCities.includes(city)) {
    await supabase
      .from("preferred_cities")
      .delete()
      .eq("user_id", session.userId)
      .eq("city", city);
  } else {
    await supabase
      .from("preferred_cities")
      .insert({ user_id: session.userId, city });
  }
  revalidatePath("/profile");
  revalidatePath("/dashboard");
}

export async function toggleRsvpAction(formData: FormData) {
  const eventId = String(formData.get("eventId") ?? "");
  const redirectTo = safeNext(String(formData.get("redirectTo") ?? ""), "");
  const session = await getSession();
  if (!session) {
    if (redirectTo) redirect(`/login?next=${encodeURIComponent(redirectTo)}`);
    redirect("/login");
  }
  if (!eventId) return;

  const supabase = await createSupabaseServerClient();
  if (session.rsvps.includes(eventId)) {
    await supabase
      .from("rsvps")
      .delete()
      .eq("user_id", session.userId)
      .eq("event_id", eventId);
  } else {
    await supabase
      .from("rsvps")
      .insert({ user_id: session.userId, event_id: eventId });
  }
  revalidatePath(`/events/${eventId}`);
  revalidatePath("/profile");
}

/** Flip "I'm going alone" on an existing RSVP (creating the RSVP if needed). */
export async function toggleSoloAction(formData: FormData) {
  const eventId = String(formData.get("eventId") ?? "");
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(`/events/${eventId}`)}`);
  if (!eventId) return;

  const supabase = await createSupabaseServerClient();
  const goingSolo = !session.soloRsvps.includes(eventId);
  if (session.rsvps.includes(eventId)) {
    await supabase
      .from("rsvps")
      .update({ going_solo: goingSolo })
      .eq("user_id", session.userId)
      .eq("event_id", eventId);
  } else {
    await supabase
      .from("rsvps")
      .insert({ user_id: session.userId, event_id: eventId, going_solo: true });
  }
  revalidatePath(`/events/${eventId}`);
  revalidatePath("/profile");
}

export async function toggleFollowOrganizerAction(formData: FormData) {
  const organizer = String(formData.get("organizer") ?? "").trim();
  const back = safeNext(String(formData.get("redirectTo") ?? ""), "/profile");
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(back)}`);
  if (!organizer) return;

  const supabase = await createSupabaseServerClient();
  if (session.followedOrganizers.includes(organizer)) {
    await supabase
      .from("followed_organizers")
      .delete()
      .eq("user_id", session.userId)
      .eq("organizer", organizer);
  } else {
    await supabase
      .from("followed_organizers")
      .insert({ user_id: session.userId, organizer });
  }
  revalidatePath(back);
  revalidatePath("/profile");
}

const PREF_COLUMNS = {
  showOnGuestList: "show_on_guest_list",
  emailReminders: "email_reminders",
  weeklyDigest: "weekly_digest",
  organizerAlerts: "organizer_alerts",
} as const;

export async function togglePrefAction(formData: FormData) {
  const key = String(formData.get("pref") ?? "") as keyof typeof PREF_COLUMNS;
  const session = await getSession();
  if (!session || !(key in PREF_COLUMNS)) return;

  const supabase = await createSupabaseServerClient();
  await supabase
    .from("profiles")
    .update({ [PREF_COLUMNS[key]]: !session.prefs[key] })
    .eq("id", session.userId);
  revalidatePath("/profile");
}

/** New calendar link; the old one stops working. */
export async function resetCalendarLinkAction() {
  const session = await getSession();
  if (!session) return;
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("profiles")
    .update({ calendar_token: crypto.randomUUID() })
    .eq("id", session.userId);
  revalidatePath("/profile");
}

export async function saveProfileAction(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const session = await getSession();
  if (!session) redirect("/login");
  if (!name) {
    revalidatePath("/profile");
    return;
  }

  const supabase = await createSupabaseServerClient();
  await supabase.from("profiles").update({ name }).eq("id", session!.userId);
  revalidatePath("/profile");
}

/** <input type="datetime-local"> gives "2026-12-10T18:00" with no zone; events are in India. */
function fromIstInput(value: string) {
  return new Date(`${value.length === 16 ? `${value}:00` : value}+05:30`).toISOString();
}

export async function submitEventAction(formData: FormData) {
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const whyAttend = String(formData.get("whyAttend") ?? "").trim();
  const startsAt = String(formData.get("startsAt") ?? "").trim();
  const endsAt = String(formData.get("endsAt") ?? "").trim();
  const deadline = String(formData.get("deadline") ?? "").trim();
  const city = String(formData.get("city") ?? "").trim();
  const registerUrl = String(formData.get("registerUrl") ?? "").trim();
  const organizer = String(formData.get("organizer") ?? "").trim();
  const priceRaw = String(formData.get("price") ?? "").trim();
  const difficulty = String(formData.get("difficulty") ?? "").trim();
  const topics = formData.getAll("topics").map((t) => String(t));

  if (!title || !description || !startsAt || !endsAt || !registerUrl || !organizer) {
    redirect(`/submit?error=${encodeURIComponent("Fill in every field marked with *")}`);
  }
  if (Date.parse(fromIstInput(endsAt)) <= Date.parse(fromIstInput(startsAt))) {
    redirect(`/submit?error=${encodeURIComponent("The end time has to be after the start time")}`);
  }
  if (!/^https?:\/\//i.test(registerUrl)) {
    redirect(`/submit?error=${encodeURIComponent("The registration link has to start with https://")}`);
  }

  const session = await getSession();
  const supabase = await createSupabaseServerClient();

  const { error } = await supabase.from("pending_events").insert({
    submitter_id: session?.userId ?? null,
    submitter_email: session?.email ?? null,
    title,
    description,
    why_attend: whyAttend || null,
    starts_at: fromIstInput(startsAt),
    ends_at: fromIstInput(endsAt),
    deadline: deadline ? fromIstInput(deadline) : null,
    city: city || null,
    is_virtual: !city,
    register_url: registerUrl,
    organizer,
    topics,
    difficulty: difficulty || null,
    price: priceRaw === "" ? null : Number(priceRaw),
  });

  if (error) {
    redirect(`/submit?error=${encodeURIComponent(error.message)}`);
  }

  redirect("/submit?success=1");
}
