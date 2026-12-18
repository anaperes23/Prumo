// Leituras do app direto no Supabase, com a RLS conferindo dono e permissões de cada linha.
import { supabase } from "@/integrations/supabase/client";
import type {
  AccountRow,
  AgentMessageRow,
  BillRow,
  InvestmentRow,
  ItemRow,
  PortfolioSnapshotRow,
  ProfileRow,
  ReminderRow,
  ShareGrantRow,
  ShareRequestRow,
  SpendDailyRow,
  TransactionRow,
} from "@/integrations/supabase/types";

export interface Lookup<Result> {
  readonly queryKey: ReadonlyArray<string>;
  readonly queryFn: () => Promise<Result>;
}

export interface Me {
  readonly userId: string;
  readonly profile: ProfileRow;
  readonly acceptedTerms: boolean;
}

async function rows<T>(
  request: PromiseLike<{ data: Array<T> | null; error: unknown }>,
): Promise<Array<T>> {
  const { data, error } = await request;
  if (error !== null) {
    throw new Error("Não foi possível carregar os dados.");
  }
  return data ?? [];
}

// O banco devolve no máximo 1000 linhas por pedido: na visão Nós (duas pessoas, com parcelas
// futuras) passa disso, e as mais antigas de uma das pessoas sumiam. Lê de 1000 em 1000.
const PAGE = 1000;
const MAX_PAGES = 10;

async function allPages<T>(
  page: (from: number) => PromiseLike<{ data: Array<T> | null; error: unknown }>,
  index = 0,
): Promise<Array<T>> {
  const part = await rows(page(index * PAGE));
  if (part.length < PAGE || index + 1 >= MAX_PAGES) {
    return part;
  }
  return [...part, ...(await allPages(page, index + 1))];
}

// Mensagem do erro de login sem perfil (conta apagada ou cadastro quebrado).
export const PROFILE_MISSING = "Perfil não encontrado.";

export function meOptions(userId: string): Lookup<Me> {
  return {
    queryKey: ["me", userId],
    queryFn: async (): Promise<Me> => {
      const { data: profile, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("user_id", userId)
        .single();
      if (error !== null) {
        throw new Error(PROFILE_MISSING);
      }
      const consents = await rows(
        supabase.from("consents").select("type").eq("user_id", userId).is("revoked_at", null),
      );
      return {
        userId,
        profile,
        acceptedTerms: consents.some((consent) => consent.type === "termos"),
      };
    },
  };
}

export interface Person {
  readonly userId: string;
  readonly prumoId: string;
  readonly name: string;
  readonly avatarPath: string | null;
}

export interface Sharing {
  readonly people: ReadonlyArray<Person>;
  // Quem me mostra os dados (eu sou leitor).
  readonly incoming: ReadonlyArray<ShareGrantRow>;
  // Para quem eu mostro os meus (eu sou dono).
  readonly outgoing: ReadonlyArray<ShareGrantRow>;
  readonly requestsToMe: ReadonlyArray<ShareRequestRow>;
  readonly myRequests: ReadonlyArray<ShareRequestRow>;
}

export function sharingOptions(userId: string): Lookup<Sharing> {
  return {
    queryKey: ["sharing", userId],
    queryFn: async (): Promise<Sharing> => {
      const [people, grants, requests] = await Promise.all([
        rows(supabase.rpc("share_people")),
        rows(supabase.from("share_grants").select("*").eq("status", "active")),
        rows(
          supabase
            .from("share_requests")
            .select("*")
            .eq("status", "pending")
            .order("created_at", { ascending: false }),
        ),
      ]);
      return {
        people: people.map((person) => ({
          userId: person.user_id,
          prumoId: person.prumo_id,
          name: person.display_name ?? "Pessoa",
          avatarPath: person.avatar_path,
        })),
        incoming: grants.filter((grant) => grant.reader_id === userId),
        outgoing: grants.filter((grant) => grant.owner_id === userId),
        requestsToMe: requests.filter((request) => request.owner_id === userId),
        myRequests: requests.filter((request) => request.requester_id === userId),
      };
    },
  };
}

function ownersKey(owners: ReadonlyArray<string>): string {
  return owners.toSorted().join(",");
}

export interface CdiRow {
  readonly date: string;
  readonly rate_percent: number;
}

export function itemsOptions(owners: ReadonlyArray<string>): Lookup<Array<ItemRow>> {
  return {
    queryKey: ["items", ownersKey(owners)],
    queryFn: (): Promise<Array<ItemRow>> =>
      owners.length === 0
        ? Promise.resolve([])
        : rows(
            supabase
              .from("pluggy_items")
              .select("*")
              .in("user_id", [...owners])
              .order("created_at"),
          ),
  };
}

export function accountsOptions(owners: ReadonlyArray<string>): Lookup<Array<AccountRow>> {
  return {
    queryKey: ["accounts", ownersKey(owners)],
    queryFn: (): Promise<Array<AccountRow>> =>
      owners.length === 0
        ? Promise.resolve([])
        : rows(
            supabase
              .from("accounts")
              .select("*")
              .in("user_id", [...owners])
              .order("name"),
          ),
  };
}

export function spendOptions(
  owners: ReadonlyArray<string>,
  fromDate: string,
): Lookup<Array<SpendDailyRow>> {
  return {
    queryKey: ["spend", ownersKey(owners), fromDate],
    queryFn: (): Promise<Array<SpendDailyRow>> =>
      owners.length === 0
        ? Promise.resolve([])
        : rows(
            supabase
              .from("spend_daily")
              .select("*")
              .in("user_id", [...owners])
              .gte("date", fromDate),
          ),
  };
}

export function billsOptions(owners: ReadonlyArray<string>): Lookup<Array<BillRow>> {
  return {
    queryKey: ["bills", ownersKey(owners)],
    queryFn: (): Promise<Array<BillRow>> =>
      owners.length === 0
        ? Promise.resolve([])
        : rows(
            supabase
              .from("bills")
              .select("*")
              .in("user_id", [...owners])
              .order("due_date", { ascending: false })
              .limit(60),
          ),
  };
}

export interface TransactionFilter {
  readonly owners: ReadonlyArray<string>;
  readonly fromDate: string;
  readonly toDate: string | null;
  readonly accountIds: ReadonlyArray<string> | null;
  readonly categoryId: string | null;
}

export function transactionsOptions(filter: TransactionFilter): Lookup<Array<TransactionRow>> {
  return {
    queryKey: [
      "transactions",
      ownersKey(filter.owners),
      filter.fromDate,
      filter.toDate ?? "",
      filter.accountIds?.join(",") ?? "",
      filter.categoryId ?? "",
    ],
    queryFn: (): Promise<Array<TransactionRow>> => {
      if (
        filter.owners.length === 0 ||
        (filter.accountIds !== null && filter.accountIds.length === 0)
      ) {
        return Promise.resolve([]);
      }
      const page = (from: number) => {
        let query = supabase
          .from("transactions")
          .select("*")
          .in("user_id", [...filter.owners])
          .gte("local_date", filter.fromDate);
        if (filter.toDate !== null) {
          query = query.lte("local_date", filter.toDate);
        }
        if (filter.accountIds !== null) {
          query = query.in("account_id", [...filter.accountIds]);
        }
        if (filter.categoryId !== null) {
          query = query.eq("category_id", filter.categoryId);
        }
        return query
          .order("occurred_at", { ascending: false })
          .order("id")
          .range(from, from + PAGE - 1);
      };
      return allPages(page);
    },
  };
}

export function investmentsOptions(owners: ReadonlyArray<string>): Lookup<Array<InvestmentRow>> {
  return {
    queryKey: ["investments", ownersKey(owners)],
    queryFn: (): Promise<Array<InvestmentRow>> =>
      owners.length === 0
        ? Promise.resolve([])
        : rows(
            supabase
              .from("investments")
              .select("*")
              .in("user_id", [...owners])
              .eq("status", "ACTIVE")
              .order("gross_cents", { ascending: false }),
          ),
  };
}

export function portfolioOptions(
  owners: ReadonlyArray<string>,
  fromDate: string,
): Lookup<Array<PortfolioSnapshotRow>> {
  return {
    queryKey: ["portfolio", ownersKey(owners), fromDate],
    queryFn: (): Promise<Array<PortfolioSnapshotRow>> =>
      owners.length === 0
        ? Promise.resolve([])
        : rows(
            supabase
              .from("portfolio_snapshots")
              .select("*")
              .in("user_id", [...owners])
              .gte("date", fromDate)
              .order("date"),
          ),
  };
}

export function cdiOptions(fromDate: string): Lookup<Array<CdiRow>> {
  return {
    queryKey: ["cdi", fromDate],
    queryFn: (): Promise<Array<CdiRow>> =>
      rows(
        supabase.from("cdi_daily").select("date, rate_percent").gte("date", fromDate).order("date"),
      ),
  };
}

export async function avatarUrl(path: string | null): Promise<string | null> {
  if (path === null) {
    return null;
  }
  const { data } = await supabase.storage.from("avatars").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

// Conversa do app com o agente, da mais antiga para a mais nova (últimas 80).
export function agentMessagesOptions(userId: string): Lookup<Array<AgentMessageRow>> {
  return {
    queryKey: ["agent-messages", userId],
    queryFn: async (): Promise<Array<AgentMessageRow>> => {
      const latest = await rows(
        supabase
          .from("agent_messages")
          .select("*")
          .eq("user_id", userId)
          .eq("channel", "app")
          .order("created_at", { ascending: false })
          .limit(80),
      );
      return latest.toReversed();
    },
  };
}

export function remindersOptions(userId: string): Lookup<Array<ReminderRow>> {
  return {
    queryKey: ["reminders", userId],
    queryFn: (): Promise<Array<ReminderRow>> =>
      rows(
        supabase
          .from("reminders")
          .select("*")
          .eq("user_id", userId)
          .is("done_at", null)
          .order("due_date"),
      ),
  };
}

// Avisos não lidos (o ponto verde do sininho).
export function unreadOptions(userId: string): Lookup<number> {
  return {
    queryKey: ["unread", userId],
    queryFn: async (): Promise<number> => {
      const { count, error } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .is("read_at", null);
      return error === null ? (count ?? 0) : 0;
    },
  };
}

// Créditos dos cartões (pagamentos, parcelamentos de fatura e estornos) de um período longo:
// é com eles que cada fatura anterior aparece como paga.
export function cardCreditsOptions(
  owners: ReadonlyArray<string>,
  accountIds: ReadonlyArray<string>,
  fromDate: string,
): Lookup<Array<TransactionRow>> {
  return {
    queryKey: ["card-credits", ownersKey(owners), accountIds.join(","), fromDate],
    queryFn: (): Promise<Array<TransactionRow>> =>
      owners.length === 0 || accountIds.length === 0
        ? Promise.resolve([])
        : rows(
            supabase
              .from("transactions")
              .select("*")
              .in("user_id", [...owners])
              .in("account_id", [...accountIds])
              .lt("amount_cents", 0)
              .gte("local_date", fromDate)
              .order("local_date", { ascending: false })
              .limit(2000),
          ),
  };
}
