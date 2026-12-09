import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import type { Lookup } from "@/lib/account";
import type { FeatureFlags } from "@/lib/shortcuts";
import { DEFAULT_FEATURES, resolveFeatures } from "@/lib/shortcuts";

export type CategoryCorrection = Tables<"category_overrides">;
export type CutChoiceRow = Tables<"cut_choices">;
export type GoalRow = Tables<"money_goals">;
export type NoteRow = Tables<"assistant_notes">;
export type StatementEntryRow = Tables<"statement_entries">;
export type StatementUploadRow = Tables<"statement_uploads">;

// Throws when a database call came back with an error.
export function check(error: Readonly<{ message: string }> | null): void {
  if (error !== null) {
    throw new Error(error.message);
  }
}

export function categoriesOptions(userId: string): Lookup<Array<CategoryCorrection>> {
  return {
    queryKey: ["categories", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("category_overrides")
        .select("*")
        .eq("user_id", userId);
      check(error);
      return data ?? [];
    },
  };
}

export function statementEntriesOptions(userId: string): Lookup<Array<StatementEntryRow>> {
  return {
    queryKey: ["statement-entries", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("statement_entries")
        .select("*")
        .eq("user_id", userId)
        .order("entry_date", { ascending: false });
      check(error);
      return data ?? [];
    },
  };
}

export function statementUploadsOptions(userId: string): Lookup<Array<StatementUploadRow>> {
  return {
    queryKey: ["statement-uploads", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("statement_uploads")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      check(error);
      return data ?? [];
    },
  };
}

export function cutChoicesOptions(userId: string): Lookup<Array<CutChoiceRow>> {
  return {
    queryKey: ["cut-choices", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("cut_choices").select("*").eq("user_id", userId);
      check(error);
      return data ?? [];
    },
  };
}

export function goalsOptions(userId: string): Lookup<Array<GoalRow>> {
  return {
    queryKey: ["goals", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("money_goals")
        .select("*")
        .eq("user_id", userId)
        .order("created_at");
      check(error);
      return data ?? [];
    },
  };
}

export function notesOptions(userId: string): Lookup<Array<NoteRow>> {
  return {
    queryKey: ["notes", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assistant_notes")
        .select("*")
        .eq("user_id", userId)
        .order("day", { ascending: false });
      check(error);
      return data ?? [];
    },
  };
}

// Which features are switched on. If the read fails, the app keeps the values set in code.
export function featureFlagsOptions(): Lookup<FeatureFlags> {
  return {
    queryKey: ["feature-flags"],
    queryFn: async () => {
      const { data, error } = await supabase.from("feature_settings").select("code, enabled");
      return error === null ? resolveFeatures(data) : DEFAULT_FEATURES;
    },
  };
}
