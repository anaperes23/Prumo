import { useSuspenseQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface AccountRow {
  id: string;
  type: string;
  subtype: string | null;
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
      if (error !== null) {
        throw error;
      }
      return (data ?? []).map((row) => ({
        id: row.id,
        type: row.type,
        subtype: row.subtype,
        name: row.name,
        number: row.number,
        balance_cents: row.balance_cents,
        credit_limit_cents: row.credit_limit_cents,
        due_date: row.due_date,
      }));
    },
  });
}

export interface InvestmentRow {
  id: string;
  name: string | null;
  type: string | null;
  balance_cents: number | null;
  amount_original_cents: number | null;
  status: string | null;
}

export function useInvestments(userId: string) {
  return useSuspenseQuery({
    queryKey: ["investments", userId],
    queryFn: async (): Promise<InvestmentRow[]> => {
      const { data, error } = await supabase
        .from("investments")
        .select("*")
        .eq("user_id", userId);
      if (error !== null) {
        throw error;
      }
      return (data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        type: row.type,
        balance_cents: row.balance_cents,
        amount_original_cents: row.amount_original_cents,
        status: row.status,
      }));
    },
  });
}

export function useTransactions(userId: string) {
  return useSuspenseQuery({
    queryKey: ["transactions", userId],
    queryFn: async (): Promise<TransactionRow[]> => {
      const { data, error } = await supabase
        .from("transactions")
        .select("*")
        .eq("user_id", userId)
        .order("date", { ascending: false })
        .limit(1000);
      if (error !== null) {
        throw error;
      }
      return (data ?? []).flatMap((row) =>
        row.account_id === null
          ? []
          : [
              {
                id: row.id,
                account_id: row.account_id,
                date: row.date,
                description: row.description,
                amount_cents: row.amount_cents,
                type: row.type,
                category: row.category,
              },
            ],
      );
    },
  });
}
