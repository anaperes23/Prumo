import { useSuspenseQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface AccountRow {
  id: string;
  type: string;
  name: string | null;
  number: string | null;
  balance_cents: number | null;
  credit_limit_cents: number | null;
  due_date: string | null;
}

export interface TransactionRow {
  id: string;
  account_id: string;
  date: string;
  description: string | null;
  amount_cents: number;
  type: string | null;
  category: string | null;
}

export function useAccounts(userId: string) {
  return useSuspenseQuery({
    queryKey: ["accounts", userId],
    queryFn: async (): Promise<AccountRow[]> => {
      const { data, error } = await supabase.from("accounts").select("*").eq("user_id", userId);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useTransactions(userId: string) {
  return useSuspenseQuery({
    queryKey: ["transactions", userId],
    queryFn: async (): Promise<TransactionRow[]> => {
      const { data, error } = await supabase.from("transactions").select("*").eq("user_id", userId).order("date", { ascending: false }).limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });
}
