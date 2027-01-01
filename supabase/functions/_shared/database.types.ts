// Generated from the Moniger Supabase schema. Regenerate after applying repository migrations.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      account_session_inventory: {
        Row: {
          aal: string | null
          auth_methods: Json
          browser: string
          created_at: string
          device_label: string
          expires_at: string | null
          last_seen_at: string
          os: string
          platform: string
          provider: string | null
          recovery_bypass_active: boolean
          session_id: string
          signed_out_at: string | null
          user_id: string
        }
        Insert: {
          aal?: string | null
          auth_methods?: Json
          browser: string
          created_at?: string
          device_label: string
          expires_at?: string | null
          last_seen_at?: string
          os: string
          platform: string
          provider?: string | null
          recovery_bypass_active?: boolean
          session_id: string
          signed_out_at?: string | null
          user_id: string
        }
        Update: {
          aal?: string | null
          auth_methods?: Json
          browser?: string
          created_at?: string
          device_label?: string
          expires_at?: string | null
          last_seen_at?: string
          os?: string
          platform?: string
          provider?: string | null
          recovery_bypass_active?: boolean
          session_id?: string
          signed_out_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      admin_global_data_deletion_manifests: {
        Row: {
          actor_user_id: string | null
          completed_at: string | null
          created_at: string
          deleted_records: Json
          failure_reason: string | null
          id: string
          planned_records: Json
          protected_super_admin_ids: Json
          reason: string
          status: string
          target_business_ids: Json
          target_user_ids: Json
        }
        Insert: {
          actor_user_id?: string | null
          completed_at?: string | null
          created_at?: string
          deleted_records?: Json
          failure_reason?: string | null
          id?: string
          planned_records?: Json
          protected_super_admin_ids?: Json
          reason: string
          status?: string
          target_business_ids?: Json
          target_user_ids?: Json
        }
        Update: {
          actor_user_id?: string | null
          completed_at?: string | null
          created_at?: string
          deleted_records?: Json
          failure_reason?: string | null
          id?: string
          planned_records?: Json
          protected_super_admin_ids?: Json
          reason?: string
          status?: string
          target_business_ids?: Json
          target_user_ids?: Json
        }
        Relationships: []
      }
      admin_test_data_deletion_manifests: {
        Row: {
          actor_user_id: string | null
          blocked_payouts: Json
          completed_at: string | null
          deleted_at: string
          deleted_records: Json
          failure_reason: string | null
          id: string
          payment_ids: Json
          payout_ids: Json
          reason: string
          resource: string
          status: string
        }
        Insert: {
          actor_user_id?: string | null
          blocked_payouts?: Json
          completed_at?: string | null
          deleted_at?: string
          deleted_records?: Json
          failure_reason?: string | null
          id?: string
          payment_ids?: Json
          payout_ids?: Json
          reason: string
          resource: string
          status?: string
        }
        Update: {
          actor_user_id?: string | null
          blocked_payouts?: Json
          completed_at?: string | null
          deleted_at?: string
          deleted_records?: Json
          failure_reason?: string | null
          id?: string
          payment_ids?: Json
          payout_ids?: Json
          reason?: string
          resource?: string
          status?: string
        }
        Relationships: []
      }
      admin_users: {
        Row: {
          created_at: string
          id: string
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_workspace_support_sessions: {
        Row: {
          admin_user_id: string
          auth_session_id: string | null
          business_id: string
          created_at: string
          ended_at: string | null
          expires_at: string
          id: string
          last_viewed_at: string | null
          reason: string
          target_user_id: string
        }
        Insert: {
          admin_user_id: string
          auth_session_id?: string | null
          business_id: string
          created_at?: string
          ended_at?: string | null
          expires_at: string
          id?: string
          last_viewed_at?: string | null
          reason: string
          target_user_id: string
        }
        Update: {
          admin_user_id?: string
          auth_session_id?: string | null
          business_id?: string
          created_at?: string
          ended_at?: string | null
          expires_at?: string
          id?: string
          last_viewed_at?: string | null
          reason?: string
          target_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_workspace_support_sessions_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          is_test_data: boolean
          published_at: string | null
          target: string
          target_filters: Json
          title: string
          type: string
          updated_at: string
        }
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          is_test_data?: boolean
          published_at?: string | null
          target: string
          target_filters?: Json
          title: string
          type: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          is_test_data?: boolean
          published_at?: string | null
          target?: string
          target_filters?: Json
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          actor_user_id: string | null
          business_id: string
          created_at: string
          detail: Json
          entity_id: string | null
          entity_type: string
          id: number
          summary: string
        }
        Insert: {
          action: string
          actor_user_id?: string | null
          business_id: string
          created_at?: string
          detail?: Json
          entity_id?: string | null
          entity_type: string
          id?: never
          summary: string
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          business_id?: string
          created_at?: string
          detail?: Json
          entity_id?: string | null
          entity_type?: string
          id?: never
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      auth_email_rate_limit_windows: {
        Row: {
          action: string
          attempt_count: number
          created_at: string
          id: string
          key_hash: string
          scope: string
          updated_at: string
          window_started_at: string
        }
        Insert: {
          action: string
          attempt_count?: number
          created_at?: string
          id?: string
          key_hash: string
          scope: string
          updated_at?: string
          window_started_at: string
        }
        Update: {
          action?: string
          attempt_count?: number
          created_at?: string
          id?: string
          key_hash?: string
          scope?: string
          updated_at?: string
          window_started_at?: string
        }
        Relationships: []
      }
      banks: {
        Row: {
          bank_code: string | null
          country_code: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          bank_code?: string | null
          country_code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          bank_code?: string | null
          country_code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      bill_attachments: {
        Row: {
          bill_id: string
          business_id: string
          created_at: string
          file_name: string
          file_size: number
          id: string
          mime_type: string
          storage_path: string
          uploaded_by: string
        }
        Insert: {
          bill_id: string
          business_id: string
          created_at?: string
          file_name: string
          file_size: number
          id?: string
          mime_type: string
          storage_path: string
          uploaded_by: string
        }
        Update: {
          bill_id?: string
          business_id?: string
          created_at?: string
          file_name?: string
          file_size?: number
          id?: string
          mime_type?: string
          storage_path?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "bill_attachments_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_attachments_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      bill_categories: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      bill_items: {
        Row: {
          bill_id: string
          business_id: string
          created_at: string
          description: string
          id: string
          line_number: number
          quantity: number
          unit_price: number
        }
        Insert: {
          bill_id: string
          business_id: string
          created_at?: string
          description: string
          id?: string
          line_number: number
          quantity: number
          unit_price: number
        }
        Update: {
          bill_id?: string
          business_id?: string
          created_at?: string
          description?: string
          id?: string
          line_number?: number
          quantity?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "bill_items_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bill_items_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      bills: {
        Row: {
          amount_paid: number
          balance_due: number | null
          bill_date: string
          bill_number: string
          business_id: string
          category: string | null
          created_at: string
          created_by: string | null
          currency: string
          due_date: string | null
          id: string
          is_test_data: boolean
          notes: string | null
          scheduled_payment_date: string | null
          status: Database["public"]["Enums"]["bill_status"]
          subtotal: number
          tax_total: number
          total_amount: number
          updated_at: string
          updated_by: string | null
          vendor_id: string
        }
        Insert: {
          amount_paid?: number
          balance_due?: number | null
          bill_date?: string
          bill_number: string
          business_id: string
          category?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          due_date?: string | null
          id?: string
          is_test_data?: boolean
          notes?: string | null
          scheduled_payment_date?: string | null
          status?: Database["public"]["Enums"]["bill_status"]
          subtotal?: number
          tax_total?: number
          total_amount?: number
          updated_at?: string
          updated_by?: string | null
          vendor_id: string
        }
        Update: {
          amount_paid?: number
          balance_due?: number | null
          bill_date?: string
          bill_number?: string
          business_id?: string
          category?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          due_date?: string | null
          id?: string
          is_test_data?: boolean
          notes?: string | null
          scheduled_payment_date?: string | null
          status?: Database["public"]["Enums"]["bill_status"]
          subtotal?: number
          tax_total?: number
          total_amount?: number
          updated_at?: string
          updated_by?: string | null
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bills_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bills_vendor_business_fkey"
            columns: ["vendor_id", "business_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id", "business_id"]
          },
          {
            foreignKeyName: "bills_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      business_admin_overrides: {
        Row: {
          business_id: string
          internal_note: string | null
          payout_approval_threshold_amount: number
          payout_limit_daily_amount: number
          payout_limit_per_transaction_amount: number
          payout_limit_weekly_amount: number
          payouts_frozen: boolean
          plan: string
          status: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          business_id: string
          internal_note?: string | null
          payout_approval_threshold_amount?: number
          payout_limit_daily_amount?: number
          payout_limit_per_transaction_amount?: number
          payout_limit_weekly_amount?: number
          payouts_frozen?: boolean
          plan?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          business_id?: string
          internal_note?: string | null
          payout_approval_threshold_amount?: number
          payout_limit_daily_amount?: number
          payout_limit_per_transaction_amount?: number
          payout_limit_weekly_amount?: number
          payouts_frozen?: boolean
          plan?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "business_admin_overrides_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: true
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      business_members: {
        Row: {
          business_id: string
          created_at: string
          id: string
          invited_by: string | null
          joined_at: string
          role: Database["public"]["Enums"]["business_role"]
          status: Database["public"]["Enums"]["business_member_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          business_id: string
          created_at?: string
          id?: string
          invited_by?: string | null
          joined_at?: string
          role?: Database["public"]["Enums"]["business_role"]
          status?: Database["public"]["Enums"]["business_member_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          business_id?: string
          created_at?: string
          id?: string
          invited_by?: string | null
          joined_at?: string
          role?: Database["public"]["Enums"]["business_role"]
          status?: Database["public"]["Enums"]["business_member_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_members_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      business_payment_split_configs: {
        Row: {
          business_id: string
          created_at: string
          created_by: string | null
          currency: string
          fee_source: string
          id: string
          last_sync_error: string | null
          last_verified_at: string | null
          moniger_fee_flat_amount: number
          moniger_fee_percentage_basis_points: number | null
          payout_account_id: string | null
          provider: string
          provider_metadata: Json
          provider_split_code: string | null
          provider_split_id: string | null
          provider_subaccount_code: string | null
          split_mode: string
          status: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          business_id: string
          created_at?: string
          created_by?: string | null
          currency?: string
          fee_source?: string
          id?: string
          last_sync_error?: string | null
          last_verified_at?: string | null
          moniger_fee_flat_amount?: number
          moniger_fee_percentage_basis_points?: number | null
          payout_account_id?: string | null
          provider?: string
          provider_metadata?: Json
          provider_split_code?: string | null
          provider_split_id?: string | null
          provider_subaccount_code?: string | null
          split_mode?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          business_id?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          fee_source?: string
          id?: string
          last_sync_error?: string | null
          last_verified_at?: string | null
          moniger_fee_flat_amount?: number
          moniger_fee_percentage_basis_points?: number | null
          payout_account_id?: string | null
          provider?: string
          provider_metadata?: Json
          provider_split_code?: string | null
          provider_split_id?: string | null
          provider_subaccount_code?: string | null
          split_mode?: string
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "business_payment_split_configs_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: true
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_payment_split_configs_payout_account_id_fkey"
            columns: ["payout_account_id"]
            isOneToOne: false
            referencedRelation: "business_payout_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      business_payout_accounts: {
        Row: {
          account_name: string
          account_number: string
          account_number_last4: string | null
          bank_id: string | null
          bank_name: string
          business_id: string
          country_code: string
          created_at: string
          created_by: string | null
          currency: string
          id: string
          is_default: boolean
          last_sync_error: string | null
          last_verified_at: string | null
          provider: string
          provider_metadata: Json
          provider_settlement_bank_code: string | null
          provider_subaccount_code: string | null
          provider_subaccount_id: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          account_name: string
          account_number: string
          account_number_last4?: string | null
          bank_id?: string | null
          bank_name: string
          business_id: string
          country_code?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          is_default?: boolean
          last_sync_error?: string | null
          last_verified_at?: string | null
          provider?: string
          provider_metadata?: Json
          provider_settlement_bank_code?: string | null
          provider_subaccount_code?: string | null
          provider_subaccount_id?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_name?: string
          account_number?: string
          account_number_last4?: string | null
          bank_id?: string | null
          bank_name?: string
          business_id?: string
          country_code?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          is_default?: boolean
          last_sync_error?: string | null
          last_verified_at?: string | null
          provider?: string
          provider_metadata?: Json
          provider_settlement_bank_code?: string | null
          provider_subaccount_code?: string | null
          provider_subaccount_id?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "business_payout_accounts_bank_id_fkey"
            columns: ["bank_id"]
            isOneToOne: false
            referencedRelation: "banks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_payout_accounts_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: true
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      business_subscriptions: {
        Row: {
          amount: number
          billing_cycle: string
          business_id: string
          cancel_at_period_end: boolean
          cancelled_at: string | null
          currency: string
          expired_at: string | null
          last_payment_reference: string | null
          next_renewal_at: string | null
          notes: string | null
          plan: string
          provider: string
          provider_customer_id: string | null
          provider_email_token: string | null
          provider_mode: string | null
          provider_plan_code: string | null
          provider_subscription_id: string | null
          started_at: string
          status: string
          trial_ends_at: string | null
          trial_started_at: string | null
          trial_used_at: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          amount?: number
          billing_cycle?: string
          business_id: string
          cancel_at_period_end?: boolean
          cancelled_at?: string | null
          currency?: string
          expired_at?: string | null
          last_payment_reference?: string | null
          next_renewal_at?: string | null
          notes?: string | null
          plan?: string
          provider?: string
          provider_customer_id?: string | null
          provider_email_token?: string | null
          provider_mode?: string | null
          provider_plan_code?: string | null
          provider_subscription_id?: string | null
          started_at?: string
          status?: string
          trial_ends_at?: string | null
          trial_started_at?: string | null
          trial_used_at?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount?: number
          billing_cycle?: string
          business_id?: string
          cancel_at_period_end?: boolean
          cancelled_at?: string | null
          currency?: string
          expired_at?: string | null
          last_payment_reference?: string | null
          next_renewal_at?: string | null
          notes?: string | null
          plan?: string
          provider?: string
          provider_customer_id?: string | null
          provider_email_token?: string | null
          provider_mode?: string | null
          provider_plan_code?: string | null
          provider_subscription_id?: string | null
          started_at?: string
          status?: string
          trial_ends_at?: string | null
          trial_started_at?: string | null
          trial_used_at?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "business_subscriptions_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: true
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      businesses: {
        Row: {
          address: string | null
          created_at: string
          default_currency: string
          default_language: string
          default_locale: string
          email: string | null
          fiscal_year_start_month: number
          id: string
          is_test_data: boolean
          legal_name: string | null
          name: string
          owner_user_id: string
          phone: string | null
          rc_number: string | null
          tax_id: string | null
          updated_at: string
          website: string | null
        }
        Insert: {
          address?: string | null
          created_at?: string
          default_currency?: string
          default_language?: string
          default_locale?: string
          email?: string | null
          fiscal_year_start_month?: number
          id?: string
          is_test_data?: boolean
          legal_name?: string | null
          name: string
          owner_user_id: string
          phone?: string | null
          rc_number?: string | null
          tax_id?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string
          default_currency?: string
          default_language?: string
          default_locale?: string
          email?: string | null
          fiscal_year_start_month?: number
          id?: string
          is_test_data?: boolean
          legal_name?: string | null
          name?: string
          owner_user_id?: string
          phone?: string | null
          rc_number?: string | null
          tax_id?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      contact_messages: {
        Row: {
          created_at: string
          delivered_at: string | null
          delivery_status: string
          email: string
          failure_reason: string | null
          full_name: string
          id: string
          message: string
          provider_message_id: string | null
          requester_ip_hash: string | null
          subject: string
        }
        Insert: {
          created_at?: string
          delivered_at?: string | null
          delivery_status?: string
          email: string
          failure_reason?: string | null
          full_name: string
          id?: string
          message: string
          provider_message_id?: string | null
          requester_ip_hash?: string | null
          subject: string
        }
        Update: {
          created_at?: string
          delivered_at?: string | null
          delivery_status?: string
          email?: string
          failure_reason?: string | null
          full_name?: string
          id?: string
          message?: string
          provider_message_id?: string | null
          requester_ip_hash?: string | null
          subject?: string
        }
        Relationships: []
      }
      content_items: {
        Row: {
          body: string
          category: string | null
          changes: Json
          content_type: string
          created_at: string
          created_by: string | null
          excerpt: string | null
          id: string
          is_test_data: boolean
          locale: string
          published: boolean
          published_at: string | null
          related_help_slugs: Json
          release_date: string | null
          slug: string
          sort_order: number
          tag: string | null
          title: string
          updated_at: string
          updated_by: string | null
          version: string | null
        }
        Insert: {
          body?: string
          category?: string | null
          changes?: Json
          content_type: string
          created_at?: string
          created_by?: string | null
          excerpt?: string | null
          id?: string
          is_test_data?: boolean
          locale?: string
          published?: boolean
          published_at?: string | null
          related_help_slugs?: Json
          release_date?: string | null
          slug: string
          sort_order?: number
          tag?: string | null
          title: string
          updated_at?: string
          updated_by?: string | null
          version?: string | null
        }
        Update: {
          body?: string
          category?: string | null
          changes?: Json
          content_type?: string
          created_at?: string
          created_by?: string | null
          excerpt?: string | null
          id?: string
          is_test_data?: boolean
          locale?: string
          published?: boolean
          published_at?: string | null
          related_help_slugs?: Json
          release_date?: string | null
          slug?: string
          sort_order?: number
          tag?: string | null
          title?: string
          updated_at?: string
          updated_by?: string | null
          version?: string | null
        }
        Relationships: []
      }
      customer_bank_accounts: {
        Row: {
          account_name: string
          account_number: string
          account_number_last4: string | null
          bank_id: string | null
          bank_name: string
          business_id: string
          created_at: string
          created_by: string | null
          customer_id: string
          id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          account_name: string
          account_number: string
          account_number_last4?: string | null
          bank_id?: string | null
          bank_name: string
          business_id: string
          created_at?: string
          created_by?: string | null
          customer_id: string
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          account_name?: string
          account_number?: string
          account_number_last4?: string | null
          bank_id?: string | null
          bank_name?: string
          business_id?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_bank_accounts_bank_id_fkey"
            columns: ["bank_id"]
            isOneToOne: false
            referencedRelation: "banks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_bank_accounts_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_bank_accounts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          billing_address: string | null
          business_id: string
          business_name: string | null
          city_state: string | null
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          is_test_data: boolean
          name: string
          notes: string | null
          phone: string | null
          street_address: string | null
          updated_at: string
        }
        Insert: {
          billing_address?: string | null
          business_id: string
          business_name?: string | null
          city_state?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_test_data?: boolean
          name: string
          notes?: string | null
          phone?: string | null
          street_address?: string | null
          updated_at?: string
        }
        Update: {
          billing_address?: string | null
          business_id?: string
          business_name?: string | null
          city_state?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_test_data?: boolean
          name?: string
          notes?: string | null
          phone?: string | null
          street_address?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      edge_function_rate_limits: {
        Row: {
          attempt_count: number
          scope: string
          subject_hash: string
          updated_at: string
          window_started_at: string
        }
        Insert: {
          attempt_count: number
          scope: string
          subject_hash: string
          updated_at?: string
          window_started_at: string
        }
        Update: {
          attempt_count?: number
          scope?: string
          subject_hash?: string
          updated_at?: string
          window_started_at?: string
        }
        Relationships: []
      }
      email_deliveries: {
        Row: {
          business_id: string | null
          created_at: string
          error_message: string | null
          id: string
          metadata: Json
          provider: string
          recipient_email: string
          sent_at: string | null
          status: string
          subject: string
          template_key: string
          updated_at: string
        }
        Insert: {
          business_id?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          metadata?: Json
          provider?: string
          recipient_email: string
          sent_at?: string | null
          status: string
          subject: string
          template_key: string
          updated_at?: string
        }
        Update: {
          business_id?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          metadata?: Json
          provider?: string
          recipient_email?: string
          sent_at?: string | null
          status?: string
          subject?: string
          template_key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_deliveries_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_items: {
        Row: {
          created_at: string
          description: string
          id: string
          invoice_id: string
          line_number: number
          line_total: number | null
          quantity: number
          unit_price: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description: string
          id?: string
          invoice_id: string
          line_number: number
          line_total?: number | null
          quantity: number
          unit_price: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          invoice_id?: string
          line_number?: number
          line_total?: number | null
          quantity?: number
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount_paid: number
          balance_due: number | null
          business_id: string
          created_at: string
          created_by: string | null
          currency: string
          customer_id: string
          delivery_attempt_count: number
          delivery_email: string | null
          delivery_last_attempt_at: string | null
          delivery_last_error: string | null
          delivery_message: string | null
          delivery_method: string
          delivery_status: string
          delivery_subject: string | null
          due_date: string | null
          id: string
          invoice_number: string
          is_test_data: boolean
          issue_date: string
          notes: string | null
          paid_at: string | null
          payment_link_enabled: boolean
          payment_link_last_shared_at: string | null
          payment_public_token: string
          sent_at: string | null
          status: Database["public"]["Enums"]["invoice_status"]
          subtotal: number
          tax_total: number
          total_amount: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          amount_paid?: number
          balance_due?: number | null
          business_id: string
          created_at?: string
          created_by?: string | null
          currency?: string
          customer_id: string
          delivery_attempt_count?: number
          delivery_email?: string | null
          delivery_last_attempt_at?: string | null
          delivery_last_error?: string | null
          delivery_message?: string | null
          delivery_method?: string
          delivery_status?: string
          delivery_subject?: string | null
          due_date?: string | null
          id?: string
          invoice_number: string
          is_test_data?: boolean
          issue_date?: string
          notes?: string | null
          paid_at?: string | null
          payment_link_enabled?: boolean
          payment_link_last_shared_at?: string | null
          payment_public_token?: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          subtotal?: number
          tax_total?: number
          total_amount?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount_paid?: number
          balance_due?: number | null
          business_id?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          customer_id?: string
          delivery_attempt_count?: number
          delivery_email?: string | null
          delivery_last_attempt_at?: string | null
          delivery_last_error?: string | null
          delivery_message?: string | null
          delivery_method?: string
          delivery_status?: string
          delivery_subject?: string | null
          due_date?: string | null
          id?: string
          invoice_number?: string
          is_test_data?: boolean
          issue_date?: string
          notes?: string | null
          paid_at?: string | null
          payment_link_enabled?: boolean
          payment_link_last_shared_at?: string | null
          payment_public_token?: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          subtotal?: number
          tax_total?: number
          total_amount?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_customer_business_fkey"
            columns: ["customer_id", "business_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id", "business_id"]
          },
          {
            foreignKeyName: "invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      mfa_recovery_codes: {
        Row: {
          code_hash: string
          code_hint: string
          created_at: string
          id: string
          used_at: string | null
          used_session_id: string | null
          user_id: string
        }
        Insert: {
          code_hash: string
          code_hint: string
          created_at?: string
          id?: string
          used_at?: string | null
          used_session_id?: string | null
          user_id: string
        }
        Update: {
          code_hash?: string
          code_hint?: string
          created_at?: string
          id?: string
          used_at?: string | null
          used_session_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      mfa_recovery_sessions: {
        Row: {
          created_at: string
          expires_at: string
          recovery_code_id: string | null
          session_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          expires_at: string
          recovery_code_id?: string | null
          session_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          recovery_code_id?: string | null
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mfa_recovery_sessions_recovery_code_id_fkey"
            columns: ["recovery_code_id"]
            isOneToOne: false
            referencedRelation: "mfa_recovery_codes"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          bill_due: boolean
          business_id: string
          created_at: string
          email_digest: boolean
          id: string
          invoice_sent: boolean
          overdue: boolean
          payment_received: boolean
          push_notifications: boolean
          team_updates: boolean
          updated_at: string
          user_id: string
          weekly_report: boolean
        }
        Insert: {
          bill_due?: boolean
          business_id: string
          created_at?: string
          email_digest?: boolean
          id?: string
          invoice_sent?: boolean
          overdue?: boolean
          payment_received?: boolean
          push_notifications?: boolean
          team_updates?: boolean
          updated_at?: string
          user_id: string
          weekly_report?: boolean
        }
        Update: {
          bill_due?: boolean
          business_id?: string
          created_at?: string
          email_digest?: boolean
          id?: string
          invoice_sent?: boolean
          overdue?: boolean
          payment_received?: boolean
          push_notifications?: boolean
          team_updates?: boolean
          updated_at?: string
          user_id?: string
          weekly_report?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "notification_preferences_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          business_id: string
          created_at: string
          id: string
          link: string | null
          read_at: string | null
          recipient_user_id: string
          title: string
          type: Database["public"]["Enums"]["notification_type"]
        }
        Insert: {
          body: string
          business_id: string
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          recipient_user_id: string
          title: string
          type?: Database["public"]["Enums"]["notification_type"]
        }
        Update: {
          body?: string
          business_id?: string
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          recipient_user_id?: string
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
        }
        Relationships: [
          {
            foreignKeyName: "notifications_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          bill_id: string | null
          business_id: string
          counterparty_name: string | null
          created_at: string
          created_by: string | null
          currency: string
          gateway: Database["public"]["Enums"]["payment_gateway"]
          gateway_response: string | null
          id: string
          invoice_id: string | null
          is_test_data: boolean
          metadata: Json
          paid_on: string
          payment_reference: string
          payment_type: Database["public"]["Enums"]["payment_type"]
          status: Database["public"]["Enums"]["payment_status"]
          updated_at: string
        }
        Insert: {
          amount: number
          bill_id?: string | null
          business_id: string
          counterparty_name?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          gateway?: Database["public"]["Enums"]["payment_gateway"]
          gateway_response?: string | null
          id?: string
          invoice_id?: string | null
          is_test_data?: boolean
          metadata?: Json
          paid_on?: string
          payment_reference: string
          payment_type: Database["public"]["Enums"]["payment_type"]
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
        }
        Update: {
          amount?: number
          bill_id?: string | null
          business_id?: string
          counterparty_name?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          gateway?: Database["public"]["Enums"]["payment_gateway"]
          gateway_response?: string | null
          id?: string
          invoice_id?: string | null
          is_test_data?: boolean
          metadata?: Json
          paid_on?: string
          payment_reference?: string
          payment_type?: Database["public"]["Enums"]["payment_type"]
          status?: Database["public"]["Enums"]["payment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_bill_business_fkey"
            columns: ["bill_id", "business_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id", "business_id"]
          },
          {
            foreignKeyName: "payments_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_invoice_business_fkey"
            columns: ["invoice_id", "business_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id", "business_id"]
          },
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_config: {
        Row: {
          id: string
          key: string
          updated_at: string
          value: Json | null
        }
        Insert: {
          id?: string
          key: string
          updated_at?: string
          value?: Json | null
        }
        Update: {
          id?: string
          key?: string
          updated_at?: string
          value?: Json | null
        }
        Relationships: []
      }
      platform_health_checks: {
        Row: {
          checked_at: string
          id: string
          response_ms: number | null
          service: string
          status: string
        }
        Insert: {
          checked_at?: string
          id?: string
          response_ms?: number | null
          service: string
          status: string
        }
        Update: {
          checked_at?: string
          id?: string
          response_ms?: number | null
          service?: string
          status?: string
        }
        Relationships: []
      }
      platform_marketplace_fee_audit: {
        Row: {
          actor_user_id: string | null
          created_at: string
          id: string
          next_settings: Json
          previous_settings: Json | null
        }
        Insert: {
          actor_user_id?: string | null
          created_at?: string
          id?: string
          next_settings: Json
          previous_settings?: Json | null
        }
        Update: {
          actor_user_id?: string | null
          created_at?: string
          id?: string
          next_settings?: Json
          previous_settings?: Json | null
        }
        Relationships: []
      }
      platform_marketplace_fee_settings: {
        Row: {
          currency: string
          fee_mode: string
          flat_amount: number
          percentage_basis_points: number | null
          singleton: boolean
          status: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          currency?: string
          fee_mode: string
          flat_amount?: number
          percentage_basis_points?: number | null
          singleton?: boolean
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          currency?: string
          fee_mode?: string
          flat_amount?: number
          percentage_basis_points?: number | null
          singleton?: boolean
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      platform_webhook_events: {
        Row: {
          amount: number | null
          business_id: string | null
          error_message: string | null
          event_type: string
          id: string
          payload: Json
          processed_at: string | null
          processing_time_ms: number | null
          provider: string
          received_at: string
          retry_count: number
          status: string
        }
        Insert: {
          amount?: number | null
          business_id?: string | null
          error_message?: string | null
          event_type: string
          id?: string
          payload?: Json
          processed_at?: string | null
          processing_time_ms?: number | null
          provider?: string
          received_at?: string
          retry_count?: number
          status?: string
        }
        Update: {
          amount?: number | null
          business_id?: string | null
          error_message?: string | null
          event_type?: string
          id?: string
          payload?: Json
          processed_at?: string | null
          processing_time_ms?: number | null
          provider?: string
          received_at?: string
          retry_count?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_webhook_events_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      privacy_preferences: {
        Row: {
          analytics_opt_in: boolean
          business_id: string
          created_at: string
          id: string
          include_audit_log_in_exports: boolean
          include_contact_details_in_exports: boolean
          product_updates_opt_in: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          analytics_opt_in?: boolean
          business_id: string
          created_at?: string
          id?: string
          include_audit_log_in_exports?: boolean
          include_contact_details_in_exports?: boolean
          product_updates_opt_in?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          analytics_opt_in?: boolean
          business_id?: string
          created_at?: string
          id?: string
          include_audit_log_in_exports?: boolean
          include_contact_details_in_exports?: boolean
          product_updates_opt_in?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "privacy_preferences_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          default_currency: string
          full_name: string | null
          id: string
          language: string | null
          locale: string | null
          phone: string | null
          timezone: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          default_currency?: string
          full_name?: string | null
          id: string
          language?: string | null
          locale?: string | null
          phone?: string | null
          timezone?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          default_currency?: string
          full_name?: string | null
          id?: string
          language?: string | null
          locale?: string | null
          phone?: string | null
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      scheduled_digest_runs: {
        Row: {
          business_id: string
          created_at: string
          email_delivery_id: string | null
          error_message: string | null
          id: string
          item_count: number
          period_key: string
          scheduled_for: string
          status: string
          user_id: string
        }
        Insert: {
          business_id: string
          created_at?: string
          email_delivery_id?: string | null
          error_message?: string | null
          id?: string
          item_count?: number
          period_key: string
          scheduled_for: string
          status: string
          user_id: string
        }
        Update: {
          business_id?: string
          created_at?: string
          email_delivery_id?: string | null
          error_message?: string | null
          id?: string
          item_count?: number
          period_key?: string
          scheduled_for?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_digest_runs_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scheduled_digest_runs_email_delivery_id_fkey"
            columns: ["email_delivery_id"]
            isOneToOne: false
            referencedRelation: "email_deliveries"
            referencedColumns: ["id"]
          },
        ]
      }
      signup_alert_events: {
        Row: {
          auth_user_id: string
          business_name: string | null
          created_at: string
          delivered_at: string | null
          delivery_status: string
          email: string
          environment: string
          failure_reason: string | null
          full_name: string | null
          id: string
          plan: string
          provider_message_id: string | null
          provider_reference: string | null
          signup_status: string
        }
        Insert: {
          auth_user_id: string
          business_name?: string | null
          created_at?: string
          delivered_at?: string | null
          delivery_status?: string
          email: string
          environment?: string
          failure_reason?: string | null
          full_name?: string | null
          id?: string
          plan: string
          provider_message_id?: string | null
          provider_reference?: string | null
          signup_status?: string
        }
        Update: {
          auth_user_id?: string
          business_name?: string | null
          created_at?: string
          delivered_at?: string | null
          delivery_status?: string
          email?: string
          environment?: string
          failure_reason?: string | null
          full_name?: string | null
          id?: string
          plan?: string
          provider_message_id?: string | null
          provider_reference?: string | null
          signup_status?: string
        }
        Relationships: []
      }
      signup_alert_rate_limits: {
        Row: {
          attempt_count: number
          key_hash: string
          scope: string
          window_started_at: string
        }
        Insert: {
          attempt_count?: number
          key_hash: string
          scope: string
          window_started_at: string
        }
        Update: {
          attempt_count?: number
          key_hash?: string
          scope?: string
          window_started_at?: string
        }
        Relationships: []
      }
      signup_alert_request_nonces: {
        Row: {
          consumed_at: string | null
          issued_at: string
          nonce: string
        }
        Insert: {
          consumed_at?: string | null
          issued_at: string
          nonce: string
        }
        Update: {
          consumed_at?: string | null
          issued_at?: string
          nonce?: string
        }
        Relationships: []
      }
      subscription_checkout_sessions: {
        Row: {
          amount: number
          billing_cycle: string
          business_id: string
          checkout_url: string | null
          created_at: string
          currency: string
          initiated_by: string | null
          is_test_data: boolean
          last_error: string | null
          payer_email: string
          payer_name: string | null
          plan: string
          provider: string
          provider_customer_id: string | null
          provider_plan_code: string | null
          provider_subscription_id: string | null
          reference: string
          replacing_billing_cycle: string | null
          replacing_email_token: string | null
          replacing_plan: string | null
          replacing_subscription_id: string | null
          status: string
          switch_kind: string | null
          updated_at: string
          verified_at: string | null
        }
        Insert: {
          amount: number
          billing_cycle: string
          business_id: string
          checkout_url?: string | null
          created_at?: string
          currency?: string
          initiated_by?: string | null
          is_test_data?: boolean
          last_error?: string | null
          payer_email: string
          payer_name?: string | null
          plan: string
          provider?: string
          provider_customer_id?: string | null
          provider_plan_code?: string | null
          provider_subscription_id?: string | null
          reference: string
          replacing_billing_cycle?: string | null
          replacing_email_token?: string | null
          replacing_plan?: string | null
          replacing_subscription_id?: string | null
          status?: string
          switch_kind?: string | null
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          amount?: number
          billing_cycle?: string
          business_id?: string
          checkout_url?: string | null
          created_at?: string
          currency?: string
          initiated_by?: string | null
          is_test_data?: boolean
          last_error?: string | null
          payer_email?: string
          payer_name?: string | null
          plan?: string
          provider?: string
          provider_customer_id?: string | null
          provider_plan_code?: string | null
          provider_subscription_id?: string | null
          reference?: string
          replacing_billing_cycle?: string | null
          replacing_email_token?: string | null
          replacing_plan?: string | null
          replacing_subscription_id?: string | null
          status?: string
          switch_kind?: string | null
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscription_checkout_sessions_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_renewal_notifications: {
        Row: {
          business_id: string
          created_at: string
          error_message: string | null
          id: string
          notice_type: string
          provider_message_id: string | null
          renewal_at: string
          sent_at: string | null
          status: string
          user_id: string
        }
        Insert: {
          business_id: string
          created_at?: string
          error_message?: string | null
          id?: string
          notice_type: string
          provider_message_id?: string | null
          renewal_at: string
          sent_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          business_id?: string
          created_at?: string
          error_message?: string | null
          id?: string
          notice_type?: string
          provider_message_id?: string | null
          renewal_at?: string
          sent_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_renewal_notifications_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      user_admin_overrides: {
        Row: {
          status: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        Insert: {
          status?: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          status?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      vendors: {
        Row: {
          account_name: string | null
          account_number: string | null
          bank_id: string | null
          bank_name: string | null
          business_id: string
          business_name: string
          contact_name: string | null
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          is_test_data: boolean
          notes: string | null
          phone: string | null
          updated_at: string
        }
        Insert: {
          account_name?: string | null
          account_number?: string | null
          bank_id?: string | null
          bank_name?: string | null
          business_id: string
          business_name: string
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_test_data?: boolean
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          account_name?: string | null
          account_number?: string | null
          bank_id?: string | null
          bank_name?: string | null
          business_id?: string
          business_name?: string
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          is_test_data?: boolean
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendors_bank_id_fkey"
            columns: ["bank_id"]
            isOneToOne: false
            referencedRelation: "banks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendors_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_ledger_entries: {
        Row: {
          amount: number
          balance_after: number
          balance_before: number
          business_id: string
          created_at: string
          created_by: string | null
          currency: string
          entry_type: Database["public"]["Enums"]["wallet_ledger_entry_type"]
          id: string
          idempotency_key: string | null
          provider_metadata: Json
          provider_reference: string | null
          reserved_after: number
          reserved_before: number
          wallet_id: string
        }
        Insert: {
          amount: number
          balance_after: number
          balance_before: number
          business_id: string
          created_at?: string
          created_by?: string | null
          currency?: string
          entry_type: Database["public"]["Enums"]["wallet_ledger_entry_type"]
          id?: string
          idempotency_key?: string | null
          provider_metadata?: Json
          provider_reference?: string | null
          reserved_after: number
          reserved_before: number
          wallet_id: string
        }
        Update: {
          amount?: number
          balance_after?: number
          balance_before?: number
          business_id?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          entry_type?: Database["public"]["Enums"]["wallet_ledger_entry_type"]
          id?: string
          idempotency_key?: string | null
          provider_metadata?: Json
          provider_reference?: string | null
          reserved_after?: number
          reserved_before?: number
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_ledger_entries_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_ledger_entries_wallet_business_fkey"
            columns: ["wallet_id", "business_id"]
            isOneToOne: false
            referencedRelation: "workspace_wallets"
            referencedColumns: ["id", "business_id"]
          },
        ]
      }
      workspace_invitations: {
        Row: {
          accepted_at: string | null
          accepted_user_id: string | null
          business_id: string
          created_at: string
          expires_at: string
          id: string
          invitation_token: string
          invited_by: string
          invited_email: string
          role: Database["public"]["Enums"]["business_role"]
          status: string
          updated_at: string
        }
        Insert: {
          accepted_at?: string | null
          accepted_user_id?: string | null
          business_id: string
          created_at?: string
          expires_at?: string
          id?: string
          invitation_token: string
          invited_by: string
          invited_email: string
          role: Database["public"]["Enums"]["business_role"]
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_user_id?: string | null
          business_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          invitation_token?: string
          invited_by?: string
          invited_email?: string
          role?: Database["public"]["Enums"]["business_role"]
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_invitations_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_payouts: {
        Row: {
          amount: number
          approval_required_at: string | null
          approved_at: string | null
          approved_by: string | null
          bill_id: string | null
          business_id: string
          cancelled_at: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          currency: string
          failed_at: string | null
          failure_reason: string | null
          id: string
          idempotency_key: string | null
          is_test_data: boolean
          last_attempt_at: string | null
          next_retry_at: string | null
          provider: string
          provider_metadata: Json
          provider_recipient_code: string | null
          provider_reference: string | null
          provider_transfer_code: string | null
          reserved_at: string | null
          retry_count: number
          reversed_at: string | null
          scheduled_for: string | null
          status: Database["public"]["Enums"]["workspace_payout_status"]
          submitted_at: string | null
          updated_at: string
          updated_by: string | null
          vendor_bank_id: string | null
          vendor_id: string | null
          wallet_id: string
        }
        Insert: {
          amount: number
          approval_required_at?: string | null
          approved_at?: string | null
          approved_by?: string | null
          bill_id?: string | null
          business_id: string
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          failed_at?: string | null
          failure_reason?: string | null
          id?: string
          idempotency_key?: string | null
          is_test_data?: boolean
          last_attempt_at?: string | null
          next_retry_at?: string | null
          provider?: string
          provider_metadata?: Json
          provider_recipient_code?: string | null
          provider_reference?: string | null
          provider_transfer_code?: string | null
          reserved_at?: string | null
          retry_count?: number
          reversed_at?: string | null
          scheduled_for?: string | null
          status?: Database["public"]["Enums"]["workspace_payout_status"]
          submitted_at?: string | null
          updated_at?: string
          updated_by?: string | null
          vendor_bank_id?: string | null
          vendor_id?: string | null
          wallet_id: string
        }
        Update: {
          amount?: number
          approval_required_at?: string | null
          approved_at?: string | null
          approved_by?: string | null
          bill_id?: string | null
          business_id?: string
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          failed_at?: string | null
          failure_reason?: string | null
          id?: string
          idempotency_key?: string | null
          is_test_data?: boolean
          last_attempt_at?: string | null
          next_retry_at?: string | null
          provider?: string
          provider_metadata?: Json
          provider_recipient_code?: string | null
          provider_reference?: string | null
          provider_transfer_code?: string | null
          reserved_at?: string | null
          retry_count?: number
          reversed_at?: string | null
          scheduled_for?: string | null
          status?: Database["public"]["Enums"]["workspace_payout_status"]
          submitted_at?: string | null
          updated_at?: string
          updated_by?: string | null
          vendor_bank_id?: string | null
          vendor_id?: string | null
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_payouts_bill_business_fkey"
            columns: ["bill_id", "business_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id", "business_id"]
          },
          {
            foreignKeyName: "workspace_payouts_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_payouts_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_payouts_vendor_bank_id_fkey"
            columns: ["vendor_bank_id"]
            isOneToOne: false
            referencedRelation: "banks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_payouts_vendor_business_fkey"
            columns: ["vendor_id", "business_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id", "business_id"]
          },
          {
            foreignKeyName: "workspace_payouts_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_payouts_wallet_business_fkey"
            columns: ["wallet_id", "business_id"]
            isOneToOne: false
            referencedRelation: "workspace_wallets"
            referencedColumns: ["id", "business_id"]
          },
          {
            foreignKeyName: "workspace_payouts_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "workspace_wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_test_plan_access_overrides: {
        Row: {
          business_id: string
          created_at: string
          created_by: string | null
          expires_at: string
          plan: string
          reason: string
          revoked_at: string | null
          user_id: string
        }
        Insert: {
          business_id: string
          created_at?: string
          created_by?: string | null
          expires_at: string
          plan: string
          reason: string
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          business_id?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          plan?: string
          reason?: string
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_test_plan_access_overrides_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_wallet_funding_sessions: {
        Row: {
          access_code: string | null
          amount: number
          business_id: string
          callback_url: string
          checkout_url: string
          completed_at: string | null
          created_at: string
          created_by: string | null
          currency: string
          failure_reason: string | null
          id: string
          ledger_entry_id: string | null
          payer_email: string
          payer_name: string | null
          provider: string
          provider_metadata: Json
          provider_reference: string
          status: Database["public"]["Enums"]["wallet_funding_session_status"]
          updated_at: string
          updated_by: string | null
          verified_at: string | null
          wallet_id: string
        }
        Insert: {
          access_code?: string | null
          amount: number
          business_id: string
          callback_url: string
          checkout_url: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          failure_reason?: string | null
          id?: string
          ledger_entry_id?: string | null
          payer_email: string
          payer_name?: string | null
          provider?: string
          provider_metadata?: Json
          provider_reference: string
          status?: Database["public"]["Enums"]["wallet_funding_session_status"]
          updated_at?: string
          updated_by?: string | null
          verified_at?: string | null
          wallet_id: string
        }
        Update: {
          access_code?: string | null
          amount?: number
          business_id?: string
          callback_url?: string
          checkout_url?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          failure_reason?: string | null
          id?: string
          ledger_entry_id?: string | null
          payer_email?: string
          payer_name?: string | null
          provider?: string
          provider_metadata?: Json
          provider_reference?: string
          status?: Database["public"]["Enums"]["wallet_funding_session_status"]
          updated_at?: string
          updated_by?: string | null
          verified_at?: string | null
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_wallet_funding_sessions_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_wallet_funding_sessions_ledger_entry_id_fkey"
            columns: ["ledger_entry_id"]
            isOneToOne: false
            referencedRelation: "wallet_ledger_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workspace_wallet_funding_sessions_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "workspace_wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_wallets: {
        Row: {
          available_balance: number | null
          balance: number
          business_id: string
          created_at: string
          created_by: string | null
          currency: string
          id: string
          last_funded_at: string | null
          provider: string
          provider_metadata: Json
          reserved_balance: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          available_balance?: number | null
          balance?: number
          business_id: string
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          last_funded_at?: string | null
          provider?: string
          provider_metadata?: Json
          reserved_balance?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          available_balance?: number | null
          balance?: number
          business_id?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          last_funded_at?: string | null
          provider?: string
          provider_metadata?: Json
          reserved_balance?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "workspace_wallets_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: true
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_workspace_invitation: {
        Args: { p_token: string }
        Returns: {
          business_id: string
          business_name: string
          membership_id: string
          role: Database["public"]["Enums"]["business_role"]
        }[]
      }
      admin_workspace_support_invoice_access: {
        Args: { p_invoice_id: string }
        Returns: boolean
      }
      admin_workspace_support_is_regular_session: {
        Args: never
        Returns: boolean
      }
      admin_workspace_support_session_access: {
        Args: { p_business_id?: string; p_resource_user_id?: string }
        Returns: boolean
      }
      admin_workspace_support_session_is_active: {
        Args: never
        Returns: boolean
      }
      apply_wallet_funding_completion: {
        Args: {
          p_amount: number
          p_business_id: string
          p_currency: string
          p_funding_session_id: string
          p_paid_at: string
          p_provider_metadata?: Json
          p_reference: string
          p_updated_by?: string
          p_wallet_id: string
        }
        Returns: {
          applied: boolean
          balance_after: number
          balance_before: number
          funding_session_id: string
          ledger_entry_id: string
          message: string
          reserved_after: number
          reserved_before: number
          status: string
        }[]
      }
      apply_workspace_bill_payout_settlement: {
        Args: {
          p_bill_id: string
          p_business_id: string
          p_failure_reason?: string
          p_gateway_response?: string
          p_paid_at: string
          p_payment_reference: string
          p_payout_id: string
          p_provider_metadata?: Json
          p_status: string
          p_updated_by?: string
        }
        Returns: {
          amount_paid: number
          applied: boolean
          bill_id: string
          bill_status: string
          message: string
          payment_id: string
          payment_status: string
        }[]
      }
      apply_workspace_payout_completion: {
        Args: {
          p_business_id: string
          p_paid_at: string
          p_payout_id: string
          p_provider_metadata?: Json
          p_reference: string
          p_transfer_code: string
          p_updated_by?: string
        }
        Returns: {
          applied: boolean
          balance_after: number
          balance_before: number
          ledger_entry_id: string
          message: string
          payout_id: string
          reserved_after: number
          reserved_before: number
          status: string
        }[]
      }
      apply_workspace_payout_failure: {
        Args: {
          p_business_id: string
          p_failed_at: string
          p_failure_reason: string
          p_payout_id: string
          p_provider_metadata?: Json
          p_reference: string
          p_transfer_code: string
          p_updated_by?: string
        }
        Returns: {
          applied: boolean
          balance_after: number
          balance_before: number
          ledger_entry_id: string
          message: string
          payout_id: string
          reserved_after: number
          reserved_before: number
          status: string
        }[]
      }
      apply_workspace_payout_reversal: {
        Args: {
          p_business_id: string
          p_payout_id: string
          p_provider_metadata?: Json
          p_reason: string
          p_reference: string
          p_reversed_at: string
          p_transfer_code: string
          p_updated_by?: string
        }
        Returns: {
          applied: boolean
          balance_after: number
          balance_before: number
          ledger_entry_id: string
          message: string
          payout_id: string
          reserved_after: number
          reserved_before: number
          status: string
        }[]
      }
      assert_financial_actor: {
        Args: { p_actor_id: string; p_business_id: string }
        Returns: undefined
      }
      bump_auth_email_rate_limit_window: {
        Args: {
          p_action: string
          p_key_hash: string
          p_scope: string
          p_window_started_at: string
        }
        Returns: number
      }
      cancel_workspace_payout_reservation: {
        Args: {
          p_business_id: string
          p_failure_reason: string
          p_payout_id: string
          p_updated_by: string
        }
        Returns: {
          balance_after: number
          balance_before: number
          payout_id: string
          reserved_after: number
          reserved_before: number
          status: Database["public"]["Enums"]["workspace_payout_status"]
          wallet_id: string
        }[]
      }
      consume_edge_function_rate_limit: {
        Args: {
          p_max_requests: number
          p_scope: string
          p_subject: string
          p_window_seconds: number
        }
        Returns: {
          allowed: boolean
          retry_after_seconds: number
        }[]
      }
      consume_signup_alert_nonce: {
        Args: { p_issued_at: string; p_nonce: string }
        Returns: boolean
      }
      consume_signup_alert_rate_limit: {
        Args: { p_ip_key: string; p_user_id: string }
        Returns: boolean
      }
      delete_customer_with_guard: {
        Args: { p_business_id: string; p_customer_id: string }
        Returns: Json
      }
      get_mfa_recovery_summary: {
        Args: never
        Returns: {
          last_used_at: string
          latest_generated_at: string
          remaining_codes: number
          total_codes: number
        }[]
      }
      get_workspace_invitation: {
        Args: { p_token: string }
        Returns: {
          business_id: string
          business_name: string
          expires_at: string
          invitation_id: string
          invited_by_name: string
          invited_email: string
          role: Database["public"]["Enums"]["business_role"]
          status: string
        }[]
      }
      get_workspace_test_plan_access: {
        Args: { p_business_id: string }
        Returns: {
          expires_at: string
          plan: string
        }[]
      }
      has_business_role: {
        Args: {
          allowed_roles: Database["public"]["Enums"]["business_role"][]
          target_business_id: string
        }
        Returns: boolean
      }
      has_mfa_recovery_session: {
        Args: { p_session_id: string }
        Returns: boolean
      }
      has_workspace_feature_access: {
        Args: { p_business_id: string; p_feature: string }
        Returns: boolean
      }
      has_workspace_operational_access: {
        Args: { p_business_id: string }
        Returns: boolean
      }
      has_workspace_test_plan_access: {
        Args: { p_business_id: string }
        Returns: boolean
      }
      invite_business_member: {
        Args: {
          p_business_id: string
          p_email: string
          p_role?: Database["public"]["Enums"]["business_role"]
        }
        Returns: Json
      }
      is_admin_user: { Args: { p_user_id?: string }; Returns: boolean }
      is_business_member: {
        Args: { target_business_id: string }
        Returns: boolean
      }
      is_email_registered: { Args: { p_email: string }; Returns: boolean }
      list_account_session_inventory: {
        Args: never
        Returns: {
          aal: string
          auth_methods: Json
          browser: string
          created_at: string
          device_label: string
          expires_at: string
          last_seen_at: string
          os: string
          platform: string
          provider: string
          recovery_bypass_active: boolean
          session_id: string
          signed_out_at: string
        }[]
      }
      list_business_members: {
        Args: { p_business_id: string }
        Returns: {
          avatar_url: string
          business_id: string
          created_at: string
          email: string
          full_name: string
          invited_by: string
          joined_at: string
          membership_id: string
          role: Database["public"]["Enums"]["business_role"]
          status: Database["public"]["Enums"]["business_member_status"]
          updated_at: string
          user_id: string
        }[]
      }
      list_workspace_invitations: {
        Args: { p_business_id: string }
        Returns: {
          accepted_at: string
          accepted_user_id: string
          business_id: string
          created_at: string
          expires_at: string
          invitation_id: string
          invited_by: string
          invited_by_name: string
          invited_email: string
          role: Database["public"]["Enums"]["business_role"]
          status: string
          updated_at: string
        }[]
      }
      log_audit_event: {
        Args: {
          p_action: string
          p_actor_user_id?: string
          p_business_id: string
          p_detail?: Json
          p_entity_id: string
          p_entity_type: string
          p_summary: string
        }
        Returns: {
          action: string
          actor_user_id: string | null
          business_id: string
          created_at: string
          detail: Json
          entity_id: string | null
          entity_type: string
          id: number
          summary: string
        }
        SetofOptions: {
          from: "*"
          to: "audit_logs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mark_account_sessions_signed_out: {
        Args: { p_current_session_id?: string; p_scope: string }
        Returns: number
      }
      marketplace_routing_is_ready: {
        Args: { p_amount?: number; p_business_id: string; p_currency?: string }
        Returns: boolean
      }
      release_workspace_payout_reservation: {
        Args: {
          p_business_id: string
          p_failure_reason: string
          p_payout_id: string
          p_updated_by: string
        }
        Returns: {
          balance_after: number
          balance_before: number
          payout_id: string
          reserved_after: number
          reserved_before: number
          status: Database["public"]["Enums"]["workspace_payout_status"]
          wallet_id: string
        }[]
      }
      reserve_workspace_payout: {
        Args: {
          p_amount: number
          p_bill_id: string
          p_business_id: string
          p_created_by: string
          p_currency: string
          p_idempotency_key: string
          p_provider_metadata?: Json
          p_vendor_bank_id: string
          p_vendor_id: string
          p_wallet_id: string
        }
        Returns: {
          balance_after: number
          balance_before: number
          payout_id: string
          reserved_after: number
          reserved_before: number
          status: Database["public"]["Enums"]["workspace_payout_status"]
          wallet_id: string
        }[]
      }
      schedule_workspace_payout: {
        Args: {
          p_amount: number
          p_bill_id: string
          p_business_id: string
          p_created_by: string
          p_currency: string
          p_idempotency_key: string
          p_provider_metadata?: Json
          p_scheduled_for: string
          p_vendor_bank_id: string
          p_vendor_id: string
          p_wallet_id: string
        }
        Returns: {
          payout_id: string
          scheduled_for: string
          status: Database["public"]["Enums"]["workspace_payout_status"]
        }[]
      }
      update_business_member_role: {
        Args: {
          p_membership_id: string
          p_role: Database["public"]["Enums"]["business_role"]
        }
        Returns: undefined
      }
      update_business_member_status: {
        Args: {
          p_membership_id: string
          p_status: Database["public"]["Enums"]["business_member_status"]
        }
        Returns: undefined
      }
      upsert_account_session_inventory: {
        Args: {
          p_aal?: string
          p_auth_methods?: Json
          p_browser?: string
          p_device_label?: string
          p_expires_at?: string
          p_os?: string
          p_platform?: string
          p_provider?: string
          p_recovery_bypass_active?: boolean
          p_session_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      bill_status: "unpaid" | "scheduled" | "paid" | "overdue"
      business_member_status: "active" | "pending" | "revoked"
      business_role: "owner" | "admin" | "accountant" | "viewer"
      invoice_status: "draft" | "sent" | "overdue" | "paid" | "cancelled"
      notification_type:
        | "invoice"
        | "bill"
        | "payment"
        | "team"
        | "report"
        | "system"
      payment_gateway: "paystack" | "stripe" | "bank_transfer" | "manual"
      payment_status: "pending" | "completed" | "failed" | "scheduled"
      payment_type: "receivable" | "payable"
      wallet_funding_session_status:
        | "initialized"
        | "completed"
        | "failed"
        | "cancelled"
      wallet_ledger_entry_type:
        | "topup_pending"
        | "topup_completed"
        | "payout_reserved"
        | "payout_completed"
        | "payout_failed"
        | "payout_reversed"
        | "adjustment_credit"
        | "adjustment_debit"
      workspace_payout_status:
        | "pending"
        | "reserved"
        | "submitted"
        | "completed"
        | "failed"
        | "reversed"
        | "cancelled"
        | "pending_approval"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

export type MonigerSupabaseClient = import("https://esm.sh/@supabase/supabase-js@2.57.4").SupabaseClient<Database>;

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      bill_status: ["unpaid", "scheduled", "paid", "overdue"],
      business_member_status: ["active", "pending", "revoked"],
      business_role: ["owner", "admin", "accountant", "viewer"],
      invoice_status: ["draft", "sent", "overdue", "paid", "cancelled"],
      notification_type: [
        "invoice",
        "bill",
        "payment",
        "team",
        "report",
        "system",
      ],
      payment_gateway: ["paystack", "stripe", "bank_transfer", "manual"],
      payment_status: ["pending", "completed", "failed", "scheduled"],
      payment_type: ["receivable", "payable"],
      wallet_funding_session_status: [
        "initialized",
        "completed",
        "failed",
        "cancelled",
      ],
      wallet_ledger_entry_type: [
        "topup_pending",
        "topup_completed",
        "payout_reserved",
        "payout_completed",
        "payout_failed",
        "payout_reversed",
        "adjustment_credit",
        "adjustment_debit",
      ],
      workspace_payout_status: [
        "pending",
        "reserved",
        "submitted",
        "completed",
        "failed",
        "reversed",
        "cancelled",
        "pending_approval",
      ],
    },
  },
} as const
