"use server";

import { redirect } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { UNSUB_KINDS, type UnsubKind } from "./kinds";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function unsubscribeAction(formData: FormData) {
  const token = String(formData.get("t") ?? "");
  const kind = String(formData.get("k") ?? "all") as UnsubKind;
  if (!UUID.test(token) || !(kind in UNSUB_KINDS)) redirect("/unsubscribe?error=1");

  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("profiles")
    .update(UNSUB_KINDS[kind].columns)
    .eq("email_token", token)
    .select("id");
  if (!data || data.length === 0) redirect("/unsubscribe?error=1");

  redirect(`/unsubscribe?done=${kind}`);
}
