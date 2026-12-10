export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      app_visits: {
        Row: {
          created_at: string
          id: string
          path: string
          user_id: string | null
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          path: string
          user_id?: string | null
          visitor_id: string
        }
        Update: {
          created_at?: string
          id?: string
          path?: string
          user_id?: string | null
          visitor_id?: string
        }
        Relationships: []
      }
      assistant_notes: {
        Row: {
          amount: number | null
          category: string
          created_at: string
          day: string
          id: string
          kind: string
          text: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          category?: string
          created_at?: string
          day?: string
          id?: string
          kind: string
          text: string
          user_id?: string
        }
        Update: {
          amount?: number | null
          category?: string
          created_at?: string
          day?: string
          id?: string
          kind?: string
          text?: string
          user_id?: string
        }
        Relationships: []
      }
      bank_connections: {
        Row: {
          bank_code: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bank_code: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Update: {
          bank_code?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      accounts: {
        Row: {
          balance_cents: number | null
          credit_limit_cents: number | null
          due_date: string | null
          id: string
          item_id: string | null
          name: string | null
          number: string | null
          pluggy_account_id: string
          subtype: string | null
          type: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance_cents?: number | null
          credit_limit_cents?: number | null
          due_date?: string | null
          id?: string
          item_id?: string | null
          name?: string | null
          number?: string | null
          pluggy_account_id: string
          subtype?: string | null
          type: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          balance_cents?: number | null
          credit_limit_cents?: number | null
          due_date?: string | null
          id?: string
          item_id?: string | null
          name?: string | null
          number?: string | null
          pluggy_account_id?: string
          subtype?: string | null
          type?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      investment_snapshots: {
        Row: {
          gross_cents: number | null
          id: string
          investment_id: string | null
          net_cents: number | null
          source: string | null
          taken_at: string | null
        }
        ComputedFields: never
        Insert: {
          gross_cents?: number | null
          id?: string
          investment_id?: string | null
          net_cents?: number | null
          source?: string | null
          taken_at?: string | null
        }
        Update: {
          gross_cents?: number | null
          id?: string
          investment_id?: string | null
          net_cents?: number | null
          source?: string | null
          taken_at?: string | null
        }
        Relationships: []
      }
      investments: {
        Row: {
          amount_original_cents: number | null
          balance_cents: number | null
          id: string
          item_id: string | null
          name: string | null
          pluggy_investment_id: string
          status: string | null
          subtype: string | null
          type: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_original_cents?: number | null
          balance_cents?: number | null
          id?: string
          item_id?: string | null
          name?: string | null
          pluggy_investment_id: string
          status?: string | null
          subtype?: string | null
          type?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          amount_original_cents?: number | null
          balance_cents?: number | null
          id?: string
          item_id?: string | null
          name?: string | null
          pluggy_investment_id?: string
          status?: string | null
          subtype?: string | null
          type?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      pluggy_items: {
        Row: {
          connector_name: string | null
          created_at: string | null
          id: string
          identity_checked_at: string | null
          identity_match: string | null
          pluggy_item_id: string
          status: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connector_name?: string | null
          created_at?: string | null
          id?: string
          identity_checked_at?: string | null
          identity_match?: string | null
          pluggy_item_id: string
          status?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          connector_name?: string | null
          created_at?: string | null
          id?: string
          identity_checked_at?: string | null
          identity_match?: string | null
          pluggy_item_id?: string
          status?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          account_id: string | null
          amount_cents: number
          category: string | null
          created_at: string | null
          date: string
          description: string | null
          id: string
          is_internal_transfer: boolean | null
          pluggy_transaction_id: string | null
          status: string | null
          type: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount_cents: number
          category?: string | null
          created_at?: string | null
          date: string
          description?: string | null
          id?: string
          is_internal_transfer?: boolean | null
          pluggy_transaction_id?: string | null
          status?: string | null
          type?: string | null
          user_id: string
        }
        Update: {
          account_id?: string | null
          amount_cents?: number
          category?: string | null
          created_at?: string | null
          date?: string
          description?: string | null
          id?: string
          is_internal_transfer?: boolean | null
          pluggy_transaction_id?: string | null
          status?: string | null
          type?: string | null
          user_id?: string
        }
        Relationships: []
      }
      category_overrides: {
        Row: {
          category: string
          created_at: string
          merchant: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          merchant: string
          user_id?: string
        }
        Update: {
          category?: string
          created_at?: string
          merchant?: string
          user_id?: string
        }
        Relationships: []
      }
      cut_choices: {
        Row: {
          code: string
          created_at: string
          id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          status: string
          user_id?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      exchange_goals: {
        Row: {
          created_at: string
          frequency: string
          id: string
          last_alert_on: string | null
          name: string
          range_max: number
          range_min: number
          target_usd: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          frequency?: string
          id?: string
          last_alert_on?: string | null
          name: string
          range_max: number
          range_min: number
          target_usd: number
          user_id?: string
        }
        Update: {
          created_at?: string
          frequency?: string
          id?: string
          last_alert_on?: string | null
          name?: string
          range_max?: number
          range_min?: number
          target_usd?: number
          user_id?: string
        }
        Relationships: []
      }
      exchange_purchases: {
        Row: {
          bought_on: string
          created_at: string
          goal_id: string
          id: string
          rate: number
          usd_amount: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bought_on?: string
          created_at?: string
          goal_id: string
          id?: string
          rate: number
          usd_amount: number
          user_id?: string
        }
        Update: {
          bought_on?: string
          created_at?: string
          goal_id?: string
          id?: string
          rate?: number
          usd_amount?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exchange_purchases_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "exchange_goals"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_settings: {
        Row: {
          code: string
          enabled: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          enabled: boolean
          updated_at?: string
        }
        Update: {
          code?: string
          enabled?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      money_goals: {
        Row: {
          created_at: string
          id: string
          leftover_month: string | null
          monthly: number
          name: string
          saved: number
          target: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          leftover_month?: string | null
          monthly?: number
          name: string
          saved?: number
          target: number
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          leftover_month?: string | null
          monthly?: number
          name?: string
          saved?: number
          target?: number
          user_id?: string
        }
        Relationships: []
      }
      panel_events: {
        Row: {
          bank_code: string | null
          created_at: string
          delivered: boolean
          failure: string | null
          file_kind: string | null
          id: string
          response_status: number | null
          type: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          bank_code?: string | null
          created_at?: string
          delivered?: boolean
          failure?: string | null
          file_kind?: string | null
          id?: string
          response_status?: number | null
          type: string
          user_id?: string | null
        }
        Update: {
          bank_code?: string | null
          created_at?: string
          delivered?: boolean
          failure?: string | null
          file_kind?: string | null
          id?: string
          response_status?: number | null
          type?: string
          user_id?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_path: string | null
          created_at: string
          display_name: string
          fixed_daily_limit: number | null
          goals: string[]
          id: string
          identity: string | null
          income_day: number | null
          loan_swap_accepted_at: string | null
          loan_swap_hidden: boolean
          loan_swap_offer: string | null
          loan_swap_opened_at: string | null
          message_frequency: string
          message_time: string
          monthly_income: number | null
          monthly_reserve: number
          notify_investments: boolean
          notify_invoice_due: boolean
          notify_market: boolean
          notify_spending_alerts: boolean
          notify_weekly_summary: boolean
          onboarding_done_at: string | null
          pattern_warning: boolean
          patterns_enabled: boolean
          purchase_wait_threshold: number
          secretary: string | null
          updated_at: string
          whatsapp_consent_at: string | null
          whatsapp_number: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          created_at?: string
          display_name?: string
          fixed_daily_limit?: number | null
          goals?: string[]
          id: string
          identity?: string | null
          income_day?: number | null
          loan_swap_accepted_at?: string | null
          loan_swap_hidden?: boolean
          loan_swap_offer?: string | null
          loan_swap_opened_at?: string | null
          message_frequency?: string
          message_time?: string
          monthly_income?: number | null
          monthly_reserve?: number
          notify_investments?: boolean
          notify_invoice_due?: boolean
          notify_market?: boolean
          notify_spending_alerts?: boolean
          notify_weekly_summary?: boolean
          onboarding_done_at?: string | null
          pattern_warning?: boolean
          patterns_enabled?: boolean
          purchase_wait_threshold?: number
          secretary?: string | null
          updated_at?: string
          whatsapp_consent_at?: string | null
          whatsapp_number?: string | null
        }
        Update: {
          avatar_path?: string | null
          created_at?: string
          display_name?: string
          fixed_daily_limit?: number | null
          goals?: string[]
          id?: string
          identity?: string | null
          income_day?: number | null
          loan_swap_accepted_at?: string | null
          loan_swap_hidden?: boolean
          loan_swap_offer?: string | null
          loan_swap_opened_at?: string | null
          message_frequency?: string
          message_time?: string
          monthly_income?: number | null
          monthly_reserve?: number
          notify_investments?: boolean
          notify_invoice_due?: boolean
          notify_market?: boolean
          notify_spending_alerts?: boolean
          notify_weekly_summary?: boolean
          onboarding_done_at?: string | null
          pattern_warning?: boolean
          patterns_enabled?: boolean
          purchase_wait_threshold?: number
          secretary?: string | null
          updated_at?: string
          whatsapp_consent_at?: string | null
          whatsapp_number?: string | null
        }
        Relationships: []
      }
      purchase_decisions: {
        Row: {
          created_at: string
          decided_at: string | null
          id: string
          item: string
          note: string
          postponed_count: number
          price: number
          source: string
          status: string
          user_id: string
          wait_until: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          id?: string
          item: string
          note?: string
          postponed_count?: number
          price: number
          source?: string
          status?: string
          user_id?: string
          wait_until?: string | null
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          id?: string
          item?: string
          note?: string
          postponed_count?: number
          price?: number
          source?: string
          status?: string
          user_id?: string
          wait_until?: string | null
        }
        Relationships: []
      }
      saving_records: {
        Row: {
          amount: number
          created_at: string
          day: string
          id: string
          rule_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          day: string
          id?: string
          rule_id: string
          user_id?: string
        }
        Update: {
          amount?: number
          created_at?: string
          day?: string
          id?: string
          rule_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saving_records_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "saving_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      saving_rules: {
        Row: {
          active: boolean
          amount: number
          created_at: string
          id: string
          merchant: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount: number
          created_at?: string
          id?: string
          merchant: string
          user_id?: string
        }
        Update: {
          active?: boolean
          amount?: number
          created_at?: string
          id?: string
          merchant?: string
          user_id?: string
        }
        Relationships: []
      }
      statement_entries: {
        Row: {
          amount: number
          bank_code: string
          category: string
          created_at: string
          description: string
          entry_date: string
          id: string
          kind: string
          merchant: string
          method: string
          pluggy_transaction_id: string | null
          upload_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          bank_code: string
          category?: string
          created_at?: string
          description: string
          entry_date: string
          id?: string
          kind: string
          merchant: string
          method: string
          pluggy_transaction_id?: string | null
          upload_id: string
          user_id?: string
        }
        Update: {
          amount?: number
          bank_code?: string
          category?: string
          created_at?: string
          description?: string
          entry_date?: string
          id?: string
          kind?: string
          merchant?: string
          method?: string
          pluggy_transaction_id?: string | null
          upload_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "statement_entries_upload_id_fkey"
            columns: ["upload_id"]
            isOneToOne: false
            referencedRelation: "statement_uploads"
            referencedColumns: ["id"]
          },
        ]
      }
      statement_uploads: {
        Row: {
          balance_date: string | null
          bank_code: string
          card_last_digits: string | null
          card_limit: number | null
          card_name: string | null
          closing_balance: number | null
          created_at: string
          due_date: string | null
          file_name: string
          id: string
          invoice_total: number | null
          kind: string
          pluggy_account_id: string | null
          pluggy_item_id: string | null
          storage_path: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance_date?: string | null
          bank_code: string
          card_last_digits?: string | null
          card_limit?: number | null
          card_name?: string | null
          closing_balance?: number | null
          created_at?: string
          due_date?: string | null
          file_name?: string
          id?: string
          invoice_total?: number | null
          kind: string
          pluggy_account_id?: string | null
          pluggy_item_id?: string | null
          storage_path?: string | null
          user_id?: string
        }
        Update: {
          balance_date?: string | null
          bank_code?: string
          card_last_digits?: string | null
          card_limit?: number | null
          card_name?: string | null
          closing_balance?: number | null
          created_at?: string
          due_date?: string | null
          file_name?: string
          id?: string
          invoice_total?: number | null
          kind?: string
          pluggy_account_id?: string | null
          pluggy_item_id?: string | null
          storage_path?: string | null
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_delete_user_data: { Args: { _user_id: string }; Returns: undefined }
      admin_overview: { Args: { _days: number }; Returns: Json }
      admin_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          bank_codes: string[]
          created_at: string
          disabled: boolean
          display_name: string
          email: string
          email_confirmed: boolean
          id: string
          last_sign_in_at: string
          last_visit_at: string
          onboarding_done: boolean
          visits: number
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
