import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type Profile = Tables<"profiles">;

export type NotificationKey =
  | "notify_spending_alerts"
  | "notify_invoice_due"
  | "notify_investments"
  | "notify_weekly_summary"
  | "notify_market";

const AVATAR_LINK_SECONDS = 3600;

export async function fetchProfile(userId: string): Promise<Profile> {
  const found = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (found.error !== null) {
    throw new Error(found.error.message);
  }
  if (found.data !== null) {
    return found.data;
  }
  const created = await supabase.from("profiles").insert({ id: userId }).select("*").single();
  if (created.error !== null) {
    throw new Error(created.error.message);
  }
  return created.data;
}

export async function fetchAvatarUrl(path: string | null): Promise<string | null> {
  if (path === null) {
    return null;
  }
  const { data, error } = await supabase.storage
    .from("avatars")
    .createSignedUrl(path, AVATAR_LINK_SECONDS);
  if (error !== null) {
    return null;
  }
  return data.signedUrl;
}

export interface Lookup<Result> {
  readonly queryKey: Array<string | null>;
  readonly queryFn: () => Promise<Result>;
}

export function profileOptions(userId: string): Lookup<Profile> {
  return { queryKey: ["profile", userId], queryFn: () => fetchProfile(userId) };
}

export function avatarOptions(path: string | null): Lookup<string | null> {
  return { queryKey: ["avatar", path], queryFn: () => fetchAvatarUrl(path) };
}

export function firstName(profile: Profile, email: string): string {
  const [first = ""] = profile.display_name.trim().split(" ");
  if (first !== "") {
    return first;
  }
  const [beforeAt = ""] = email.split("@");
  return beforeAt;
}
