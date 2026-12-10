// Tipos do banco Prumo v2 (supabase/migrations/20261210000000_prumo_v2.sql).
// Escrito a partir do gerador do Supabase; Insert torna opcionais as colunas com valor padrão.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Table<Row, Optional extends keyof Row> = {
  Row: Row;
  Insert: Omit<Row, Optional> & Partial<Pick<Row, Optional>>;
  Update: Partial<Row>;
  Relationships: [];
};

export type ProfileRow = {
  user_id: string;
  prumo_id: string;
  display_name: string | null;
  email: string | null;
  phone_e164: string | null;
  phone_verified_at: string | null;
  cpf_encrypted: string | null;
  cpf_hash: string | null;
  avatar_path: string | null;
  agent: string | null;
  onboarding_step: number;
  onboarding_completed_at: string | null;
  hide_values: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ConsentRow = {
  id: string;
  user_id: string;
  type: string;
  version: string;
  text_hash: string;
  details: Json;
  accepted_at: string;
  revoked_at: string | null;
};

export type WhatsappLinkRow = {
  phone_e164: string;
  user_id: string;
  wa_id: string | null;
  opt_in_at: string | null;
  opt_out_at: string | null;
  last_inbound_at: string | null;
};

export type AgentMessageRow = {
  id: string;
  user_id: string;
  agent: string;
  channel: string;
  role: string;
  content: string;
  tool_calls: Json | null;
  created_at: string;
};

export type ReminderRow = {
  id: string;
  user_id: string;
  title: string;
  due_date: string;
  due_time: string;
  monthly_day: number | null;
  amount_cents: number | null;
  done_at: string | null;
  source_message_id: string | null;
  created_at: string;
};

export type NotificationSettingRow = {
  user_id: string;
  type: string;
  push: boolean;
  whatsapp: boolean;
  email: boolean;
  threshold_cents: number | null;
  quiet_hours: Json | null;
};

export type NotificationRow = {
  id: string;
  user_id: string;
  type: string;
  payload: Json;
  sent_channels: string[];
  read_at: string | null;
  created_at: string;
};

export type DeviceRow = {
  id: string;
  user_id: string;
  push_token: string;
  platform: string;
  last_seen_at: string;
};

export type ItemRow = {
  id: string;
  user_id: string;
  connector_id: number | null;
  connector_name: string | null;
  connector_logo: string | null;
  connector_color: string | null;
  is_open_finance: boolean;
  status: string;
  execution_status: string | null;
  status_detail: Json | null;
  last_updated_at: string | null;
  next_auto_sync_at: string | null;
  consent_expires_at: string | null;
  identity_match: string | null;
  identity_checked_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AccountRow = {
  id: string;
  item_id: string;
  user_id: string;
  type: string;
  subtype: string | null;
  name: string | null;
  number_last4: string | null;
  balance_cents: number | null;
  currency: string;
  owner_name: string | null;
  tax_number_hash: string | null;
  credit_limit_cents: number | null;
  available_limit_cents: number | null;
  brand: string | null;
  level: string | null;
  due_date: string | null;
  minimum_payment_cents: number | null;
  balance_checked_at: string | null;
  updated_at: string;
};

export type CategoryRow = {
  id: string;
  name: string;
  icon: string;
  color: string;
  sort: number;
  counts_as_spending: boolean;
};

export type TransactionRow = {
  id: string;
  account_id: string | null;
  item_id: string | null;
  user_id: string;
  occurred_at: string;
  local_date: string;
  description: string;
  description_raw: string | null;
  amount_cents: number;
  type: string;
  status: string;
  pluggy_category: string | null;
  pluggy_category_id: string | null;
  category_id: string;
  user_category_override: boolean;
  merchant_name: string | null;
  merchant_cnpj: string | null;
  payment_method: string | null;
  counterparty_cpf_hash: string | null;
  installment_number: number | null;
  total_installments: number | null;
  purchase_date: string | null;
  bill_id: string | null;
  is_internal_transfer: boolean;
  is_card_payment: boolean;
  is_manual: boolean;
  created_at: string;
  updated_at: string;
};

export type BillRow = {
  id: string;
  account_id: string;
  user_id: string;
  due_date: string;
  closing_date: string | null;
  total_cents: number;
  minimum_cents: number | null;
  finance_charges: Json | null;
  paid: boolean | null;
};

export type InvestmentRow = {
  id: string;
  item_id: string;
  user_id: string;
  name: string;
  code: string | null;
  type: string | null;
  subtype: string | null;
  issuer: string | null;
  gross_cents: number;
  net_cents: number | null;
  original_cents: number | null;
  rate: number | null;
  rate_type: string | null;
  fixed_annual_rate: number | null;
  due_date: string | null;
  status: string;
  last_value_date: string | null;
  updated_at: string;
};

export type InvestmentTransactionRow = {
  id: string;
  investment_id: string;
  user_id: string;
  type: string | null;
  date: string;
  amount_cents: number;
  quantity: number | null;
};

export type RecurringPaymentRow = {
  id: string;
  user_id: string;
  item_id: string | null;
  description: string;
  avg_amount_cents: number;
  frequency: string | null;
  next_date: string | null;
  category_id: string | null;
  updated_at: string;
};

export type WebhookEventRow = {
  event_id: string;
  event: string;
  item_id: string | null;
  payload: Json;
  received_at: string;
  processed_at: string | null;
  error: string | null;
};

export type SyncRunRow = {
  id: string;
  item_id: string;
  trigger: string;
  started_at: string;
  finished_at: string | null;
  result: string | null;
  products_synced: Json | null;
  error: string | null;
};

export type BalanceSnapshotRow = {
  account_id: string;
  date: string;
  user_id: string;
  balance_cents: number;
};

export type InvestmentSnapshotRow = {
  investment_id: string;
  taken_at: string;
  user_id: string;
  gross_cents: number;
  net_cents: number | null;
  source: string;
};

export type InvestmentFlowRow = {
  id: string;
  investment_id: string;
  user_id: string;
  date: string;
  amount_cents: number;
  inferred: boolean;
};

export type PortfolioSnapshotRow = {
  user_id: string;
  date: string;
  gross_cents: number;
  net_cents: number | null;
  flows_cents: number;
  by_type: Json;
};

export type UserVisitRow = {
  id: string;
  user_id: string;
  screen: string;
  scope: string;
  seen_at: string;
  portfolio_gross_cents: number | null;
};

export type SpendDailyRow = {
  user_id: string;
  date: string;
  category_id: string;
  amount_cents: number;
  count: number;
};

export type CategoryRuleRow = {
  id: string;
  user_id: string;
  match_text: string | null;
  match_cnpj: string | null;
  category_id: string;
  pluggy_rule_id: string | null;
  created_at: string;
};

export type BudgetRow = {
  user_id: string;
  category_id: string;
  monthly_limit_cents: number;
};

export type CdiDailyRow = {
  date: string;
  rate_percent: number;
};

export type ShareRequestRow = {
  id: string;
  requester_id: string;
  owner_id: string;
  offer_reciprocal: boolean;
  status: string;
  created_at: string;
  expires_at: string;
  decided_at: string | null;
};

export type ShareGrantRow = {
  id: string;
  owner_id: string;
  reader_id: string;
  permissions: string[];
  excluded_item_ids: string[];
  status: string;
  created_at: string;
  revoked_at: string | null;
  revoked_by: string | null;
};

export type ShareBlockRow = {
  owner_id: string;
  blocked_user_id: string;
  created_at: string;
};

export type ShareAuditRow = {
  id: string;
  owner_id: string;
  reader_id: string;
  resource: string;
  channel: string;
  at: string;
};

export type Database = {
  __InternalSupabase: { PostgrestVersion: "17.1" };
  public: {
    Tables: {
      profiles: Table<
        ProfileRow,
        | "display_name"
        | "email"
        | "phone_e164"
        | "phone_verified_at"
        | "cpf_encrypted"
        | "cpf_hash"
        | "avatar_path"
        | "agent"
        | "onboarding_step"
        | "onboarding_completed_at"
        | "hide_values"
        | "deleted_at"
        | "created_at"
        | "updated_at"
      >;
      consents: Table<ConsentRow, "id" | "details" | "accepted_at" | "revoked_at">;
      whatsapp_links: Table<
        WhatsappLinkRow,
        "wa_id" | "opt_in_at" | "opt_out_at" | "last_inbound_at"
      >;
      agent_messages: Table<AgentMessageRow, "id" | "tool_calls" | "created_at">;
      notification_settings: Table<
        NotificationSettingRow,
        "push" | "whatsapp" | "email" | "threshold_cents" | "quiet_hours"
      >;
      notifications: Table<
        NotificationRow,
        "id" | "payload" | "sent_channels" | "read_at" | "created_at"
      >;
      devices: Table<DeviceRow, "id" | "last_seen_at">;
      pluggy_items: Table<
        ItemRow,
        | "connector_id"
        | "connector_name"
        | "connector_logo"
        | "connector_color"
        | "is_open_finance"
        | "status"
        | "execution_status"
        | "status_detail"
        | "last_updated_at"
        | "next_auto_sync_at"
        | "consent_expires_at"
        | "identity_match"
        | "identity_checked_at"
        | "created_at"
        | "updated_at"
      >;
      accounts: Table<
        AccountRow,
        | "subtype"
        | "name"
        | "number_last4"
        | "balance_cents"
        | "currency"
        | "owner_name"
        | "tax_number_hash"
        | "credit_limit_cents"
        | "available_limit_cents"
        | "brand"
        | "level"
        | "due_date"
        | "minimum_payment_cents"
        | "balance_checked_at"
        | "updated_at"
      >;
      categories: Table<CategoryRow, "counts_as_spending">;
      transactions: Table<
        TransactionRow,
        | "account_id"
        | "item_id"
        | "description_raw"
        | "status"
        | "pluggy_category"
        | "pluggy_category_id"
        | "category_id"
        | "user_category_override"
        | "merchant_name"
        | "merchant_cnpj"
        | "payment_method"
        | "counterparty_cpf_hash"
        | "installment_number"
        | "total_installments"
        | "purchase_date"
        | "bill_id"
        | "is_internal_transfer"
        | "is_card_payment"
        | "is_manual"
        | "created_at"
        | "updated_at"
      >;
      bills: Table<BillRow, "closing_date" | "minimum_cents" | "finance_charges" | "paid">;
      investments: Table<
        InvestmentRow,
        | "code"
        | "type"
        | "subtype"
        | "issuer"
        | "gross_cents"
        | "net_cents"
        | "original_cents"
        | "rate"
        | "rate_type"
        | "fixed_annual_rate"
        | "due_date"
        | "status"
        | "last_value_date"
        | "updated_at"
      >;
      investment_transactions: Table<InvestmentTransactionRow, "type" | "quantity">;
      recurring_payments: Table<
        RecurringPaymentRow,
        "id" | "item_id" | "frequency" | "next_date" | "category_id" | "updated_at"
      >;
      webhook_events: Table<WebhookEventRow, "item_id" | "received_at" | "processed_at" | "error">;
      sync_runs: Table<
        SyncRunRow,
        "id" | "started_at" | "finished_at" | "result" | "products_synced" | "error"
      >;
      balance_snapshots: Table<BalanceSnapshotRow, never>;
      investment_snapshots: Table<InvestmentSnapshotRow, "net_cents">;
      investment_flows: Table<InvestmentFlowRow, "id" | "inferred">;
      portfolio_snapshots: Table<PortfolioSnapshotRow, "net_cents" | "flows_cents" | "by_type">;
      user_visits: Table<UserVisitRow, "id" | "scope" | "seen_at" | "portfolio_gross_cents">;
      spend_daily: Table<SpendDailyRow, never>;
      category_rules: Table<
        CategoryRuleRow,
        "id" | "match_text" | "match_cnpj" | "pluggy_rule_id" | "created_at"
      >;
      budgets: Table<BudgetRow, never>;
      cdi_daily: Table<CdiDailyRow, never>;
      share_requests: Table<
        ShareRequestRow,
        "id" | "offer_reciprocal" | "status" | "created_at" | "expires_at" | "decided_at"
      >;
      share_grants: Table<
        ShareGrantRow,
        "id" | "excluded_item_ids" | "status" | "created_at" | "revoked_at" | "revoked_by"
      >;
      share_blocks: Table<ShareBlockRow, "created_at">;
      share_audit_log: Table<ShareAuditRow, "id" | "channel" | "at">;
      reminders: Table<
        ReminderRow,
        | "id"
        | "due_time"
        | "monthly_day"
        | "amount_cents"
        | "done_at"
        | "source_message_id"
        | "created_at"
      >;
    };
    Views: { [_ in never]: never };
    Functions: {
      can_read: {
        Args: { item?: string; owner: string; permission: string };
        Returns: boolean;
      };
      gen_prumo_id: { Args: Record<PropertyKey, never>; Returns: string };
      refresh_spend_daily: {
        Args: { from_date: string; target_user: string };
        Returns: undefined;
      };
      share_people: {
        Args: Record<PropertyKey, never>;
        Returns: {
          avatar_path: string | null;
          display_name: string | null;
          prumo_id: string;
          user_id: string;
        }[];
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
