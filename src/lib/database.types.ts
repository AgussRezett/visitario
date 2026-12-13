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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      seller_visit: {
        Row: {
          company_id: string
          created_at: string
          deleted_at: string | null
          id: string
          note: string | null
          order_lines: Json
          outcome: Database["public"]["Enums"]["seller_visit_outcome"]
          person_id: string
          reason: string | null
          seller_id: number
          store_id: string
          updated_at: string
          version: number
          visited_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          deleted_at?: string | null
          id: string
          note?: string | null
          order_lines?: Json
          outcome: Database["public"]["Enums"]["seller_visit_outcome"]
          person_id: string
          reason?: string | null
          seller_id: number
          store_id: string
          updated_at?: string
          version?: number
          visited_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          note?: string | null
          order_lines?: Json
          outcome?: Database["public"]["Enums"]["seller_visit_outcome"]
          person_id?: string
          reason?: string | null
          seller_id?: number
          store_id?: string
          updated_at?: string
          version?: number
          visited_at?: string
        }
        Relationships: []
      }
      assistant_conversation: {
        Row: {
          company_id: string
          created_at: string
          deleted_at: string | null
          id: string
          person_id: string
          title: string | null
          updated_at: string
          version: number
        }
        Insert: {
          company_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          person_id: string
          title?: string | null
          updated_at?: string
          version?: number
        }
        Update: {
          company_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          person_id?: string
          title?: string | null
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      assistant_message: {
        Row: {
          company_id: string
          content: string
          conversation_id: string
          cost_micro_usd: number | null
          created_at: string
          id: number
          input_tokens: number | null
          model: string | null
          output_tokens: number | null
          role: string
          replaced_at: string | null
          feedback: number | null
          tools: Json
        }
        Insert: {
          company_id: string
          content: string
          conversation_id: string
          cost_micro_usd?: number | null
          created_at?: string
          id?: never
          input_tokens?: number | null
          model?: string | null
          output_tokens?: number | null
          role: string
          replaced_at?: string | null
          feedback?: number | null
          tools?: Json
        }
        Update: {
          company_id?: string
          content?: string
          conversation_id?: string
          cost_micro_usd?: number | null
          created_at?: string
          id?: never
          input_tokens?: number | null
          model?: string | null
          output_tokens?: number | null
          role?: string
          replaced_at?: string | null
          feedback?: number | null
          tools?: Json
        }
        Relationships: []
      }
      activation_request: {
        Row: {
          answer: string | null
          answered_at: string | null
          answered_by: string | null
          company_id: string
          created_at: string
          deleted_at: string | null
          id: string
          note: string | null
          requested_by: string
          scheduled_for: string | null
          scheduled_merchandiser: string | null
          status: Database["public"]["Enums"]["activation_request_status"]
          store_id: string
          updated_at: string
          version: number
          visit_id: string | null
        }
        Insert: {
          answer?: string | null
          answered_at?: string | null
          answered_by?: string | null
          company_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          note?: string | null
          requested_by: string
          scheduled_for?: string | null
          scheduled_merchandiser?: string | null
          status?: Database["public"]["Enums"]["activation_request_status"]
          store_id: string
          updated_at?: string
          version?: number
          visit_id?: string | null
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          answered_by?: string | null
          company_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          note?: string | null
          requested_by?: string
          scheduled_for?: string | null
          scheduled_merchandiser?: string | null
          status?: Database["public"]["Enums"]["activation_request_status"]
          store_id?: string
          updated_at?: string
          version?: number
          visit_id?: string | null
        }
        Relationships: []
      }
      ai_event: {
        Row: {
          at: string
          company_id: string
          cost_usd_thousandths: number
          feature: string
          id: number
          person_id: string | null
        }
        Insert: {
          at?: string
          company_id: string
          cost_usd_thousandths?: number
          feature?: string
          id?: never
          person_id?: string | null
        }
        Update: {
          at?: string
          company_id?: string
          cost_usd_thousandths?: number
          feature?: string
          id?: never
          person_id?: string | null
        }
        Relationships: []
      }
      route_zone: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          id: string
          name: string
          ring: Json
          updated_at: string
          version: number
        }
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          name: string
          ring: Json
          updated_at?: string
          version?: number
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          name?: string
          ring?: Json
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      ai_usage: {
        Row: {
          captures: number
          company_id: string
          cost_usd_thousandths: number
          month: string
        }
        Insert: {
          captures?: number
          company_id: string
          cost_usd_thousandths?: number
          month: string
        }
        Update: {
          captures?: number
          company_id?: string
          cost_usd_thousandths?: number
          month?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company"
            referencedColumns: ["id"]
          },
        ]
      }
      brand: {
        Row: {
          active: boolean
          company_id: string
          group_name: string | null
          id: number
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          company_id: string
          group_name?: string | null
          id?: never
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          company_id?: string
          group_name?: string | null
          id?: never
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company"
            referencedColumns: ["id"]
          },
        ]
      }
      channel: {
        Row: {
          active: boolean
          company_id: string
          id: number
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          company_id: string
          id?: never
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          company_id?: string
          id?: never
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      comment: {
        Row: {
          author_id: string
          body: string
          company_id: string
          created_at: string
          display_id: string | null
          id: string
          kind: Database["public"]["Enums"]["comment_kind"]
          visit_id: string
        }
        Insert: {
          author_id: string
          body: string
          company_id: string
          created_at?: string
          display_id?: string | null
          id?: string
          kind: Database["public"]["Enums"]["comment_kind"]
          visit_id: string
        }
        Update: {
          author_id?: string
          body?: string
          company_id?: string
          created_at?: string
          display_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["comment_kind"]
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comment_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comment_company_id_visit_id_display_id_fkey"
            columns: ["company_id", "visit_id", "display_id"]
            isOneToOne: false
            referencedRelation: "display"
            referencedColumns: ["company_id", "visit_id", "id"]
          },
          {
            foreignKeyName: "comment_company_id_visit_id_display_id_fkey"
            columns: ["company_id", "visit_id", "display_id"]
            isOneToOne: false
            referencedRelation: "display_status"
            referencedColumns: ["company_id", "visit_id", "id"]
          },
          {
            foreignKeyName: "comment_company_id_visit_id_fkey"
            columns: ["company_id", "visit_id"]
            isOneToOne: false
            referencedRelation: "visit"
            referencedColumns: ["company_id", "id"]
          },
        ]
      }
      company: {
        Row: {
          ai_daily_per_person: number | null
          assistant_daily_per_person: number | null
          created_at: string
          geocoding_scope: Database["public"]["Enums"]["geocoding_scope"]
          id: string
          kind: Database["public"]["Enums"]["company_kind"]
          logo_version: number | null
          messages_after: string
          messages_before: string
          messages_per_display: boolean
          name: string
          owner_person_id: string | null
          photo_retention_months: number
          require_before_after: boolean
          require_shelf_facings: boolean
          shift_end: string
          shift_start: string
          slides_cover_path: string | null
          slides_page_path: string | null
          show_whatsapp: boolean
          timezone: string
          updated_at: string
          version: number
        }
        Insert: {
          ai_daily_per_person?: number | null
          assistant_daily_per_person?: number | null
          created_at?: string
          geocoding_scope?: Database["public"]["Enums"]["geocoding_scope"]
          id?: string
          kind: Database["public"]["Enums"]["company_kind"]
          logo_version?: number | null
          messages_after?: string
          messages_before?: string
          messages_per_display?: boolean
          name: string
          owner_person_id?: string | null
          photo_retention_months?: number
          require_before_after?: boolean
          require_shelf_facings?: boolean
          shift_end?: string
          shift_start?: string
          slides_cover_path?: string | null
          slides_page_path?: string | null
          show_whatsapp?: boolean
          timezone?: string
          updated_at?: string
          version?: number
        }
        Update: {
          ai_daily_per_person?: number | null
          assistant_daily_per_person?: number | null
          created_at?: string
          geocoding_scope?: Database["public"]["Enums"]["geocoding_scope"]
          id?: string
          kind?: Database["public"]["Enums"]["company_kind"]
          logo_version?: number | null
          messages_after?: string
          messages_before?: string
          messages_per_display?: boolean
          name?: string
          owner_person_id?: string | null
          photo_retention_months?: number
          require_before_after?: boolean
          require_shelf_facings?: boolean
          shift_end?: string
          shift_start?: string
          slides_cover_path?: string | null
          slides_page_path?: string | null
          show_whatsapp?: boolean
          timezone?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "company_owner_person_id_fkey"
            columns: ["owner_person_id"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
        ]
      }
      display: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          display_type_id: number
          id: string
          reference: string | null
          sort_order: number
          source: Database["public"]["Enums"]["display_source"]
          updated_at: string
          version: number
          visit_id: string
        }
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          display_type_id: number
          id?: string
          reference?: string | null
          sort_order?: number
          source?: Database["public"]["Enums"]["display_source"]
          updated_at?: string
          version?: number
          visit_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          display_type_id?: number
          id?: string
          reference?: string | null
          sort_order?: number
          source?: Database["public"]["Enums"]["display_source"]
          updated_at?: string
          version?: number
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "display_company_id_display_type_id_fkey"
            columns: ["company_id", "display_type_id"]
            isOneToOne: false
            referencedRelation: "display_type"
            referencedColumns: ["company_id", "id"]
          },
          {
            foreignKeyName: "display_company_id_visit_id_fkey"
            columns: ["company_id", "visit_id"]
            isOneToOne: false
            referencedRelation: "visit"
            referencedColumns: ["company_id", "id"]
          },
          {
            foreignKeyName: "display_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
        ]
      }
      display_type: {
        Row: {
          active: boolean
          company_id: string
          id: number
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          company_id: string
          id?: never
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          company_id?: string
          id?: never
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "display_type_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company"
            referencedColumns: ["id"]
          },
        ]
      }
      dni_lookup: {
        Row: {
          company_id: string
          dni_hash: string
          found: boolean
          id: number
          searched_at: string
          searched_by: string
        }
        Insert: {
          company_id: string
          dni_hash: string
          found: boolean
          id?: never
          searched_at?: string
          searched_by: string
        }
        Update: {
          company_id?: string
          dni_hash?: string
          found?: boolean
          id?: never
          searched_at?: string
          searched_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "dni_lookup_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dni_lookup_searched_by_fkey"
            columns: ["searched_by"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
        ]
      }
      issue_type: {
        Row: {
          active: boolean
          company_id: string
          id: number
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          company_id: string
          id?: number
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          company_id?: string
          id?: number
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      import_format: {
        Row: {
          company_id: string
          created_at: string
          id: string
          last_used_at: string | null
          mapping: Json
          name: string
          signature: string
          updated_at: string
          version: number
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          last_used_at?: string | null
          mapping: Json
          name: string
          signature: string
          updated_at?: string
          version?: number
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          last_used_at?: string | null
          mapping?: Json
          name?: string
          signature?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "import_format_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company"
            referencedColumns: ["id"]
          },
        ]
      }
      invitation: {
        Row: {
          accept_notified_at: string | null
          accepted_by: string | null
          answered_at: string | null
          company_id: string
          created_at: string
          dni: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          roles: Database["public"]["Enums"]["role"][]
          seller_id: number | null
          send_error: string | null
          sends: number
          sent_at: string | null
          starts_on: string
          status: Database["public"]["Enums"]["invitation_status"]
          team_id: string | null
          token_hash: string
          updated_at: string
          version: number
        }
        Insert: never
        Update: never
        Relationships: []
      }
      membership: {
        Row: {
          auto_approve: boolean
          company_id: string
          created_at: string
          id: string
          invited_by: string | null
          person_id: string
          roles: Database["public"]["Enums"]["role"][]
          shift_end: string | null
          shift_start: string | null
          starts_on: string
          status: Database["public"]["Enums"]["membership_status"]
          team_id: string | null
          updated_at: string
          version: number
        }
        Insert: {
          auto_approve?: boolean
          company_id: string
          created_at?: string
          id?: string
          invited_by?: string | null
          person_id: string
          roles: Database["public"]["Enums"]["role"][]
          shift_end?: string | null
          shift_start?: string | null
          starts_on?: string
          status?: Database["public"]["Enums"]["membership_status"]
          team_id?: string | null
          updated_at?: string
          version?: number
        }
        Update: {
          auto_approve?: boolean
          company_id?: string
          created_at?: string
          id?: string
          invited_by?: string | null
          person_id?: string
          roles?: Database["public"]["Enums"]["role"][]
          shift_end?: string | null
          shift_start?: string | null
          starts_on?: string
          status?: Database["public"]["Enums"]["membership_status"]
          team_id?: string | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "membership_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membership_company_id_team_id_fkey"
            columns: ["company_id", "team_id"]
            isOneToOne: false
            referencedRelation: "team"
            referencedColumns: ["company_id", "id"]
          },
          {
            foreignKeyName: "membership_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membership_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
        ]
      }
      message_template: {
        Row: {
          body: string
          company_id: string
          kind: Database["public"]["Enums"]["template_kind"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          body: string
          company_id: string
          kind: Database["public"]["Enums"]["template_kind"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string
          company_id?: string
          kind?: Database["public"]["Enums"]["template_kind"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "message_template_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_template_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
        ]
      }
      operation: {
        Row: {
          company_id: string
          created_at: string
          created_by: string
          ended_at: string | null
          host_id: string
          id: string
          name: string | null
          updated_at: string
          version: number
          work_date: string
          workday_id: string
        }
        Insert: {
          company_id: string
          created_at?: string
          created_by: string
          ended_at?: string | null
          host_id: string
          id?: string
          name?: string | null
          updated_at?: string
          version?: number
          work_date: string
          workday_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string
          ended_at?: string | null
          host_id?: string
          id?: string
          name?: string | null
          updated_at?: string
          version?: number
          work_date?: string
          workday_id?: string
        }
        Relationships: []
      }
      operation_member: {
        Row: {
          added_by: string | null
          company_id: string
          joined_at: string
          left_at: string | null
          operation_id: string
          person_id: string
          workday_id: string
        }
        Insert: {
          added_by?: string | null
          company_id: string
          joined_at?: string
          left_at?: string | null
          operation_id: string
          person_id: string
          workday_id: string
        }
        Update: {
          added_by?: string | null
          company_id?: string
          joined_at?: string
          left_at?: string | null
          operation_id?: string
          person_id?: string
          workday_id?: string
        }
        Relationships: []
      }
      person: {
        Row: {
          avatar_path: string | null
          auth_user_id: string | null
          created_at: string
          first_name: string
          id: string
          last_name: string
          updated_at: string
          version: number
        }
        Insert: {
          avatar_path?: string | null
          auth_user_id?: string | null
          created_at?: string
          first_name: string
          id?: string
          last_name: string
          updated_at?: string
          version?: number
        }
        Update: {
          avatar_path?: string | null
          auth_user_id?: string | null
          created_at?: string
          first_name?: string
          id?: string
          last_name?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      person_private: {
        Row: {
          birth_date: string | null
          dni: string
          person_id: string
          phone: string | null
          phone_verified_at: string | null
          updated_at: string
        }
        Insert: {
          birth_date?: string | null
          dni: string
          person_id: string
          phone?: string | null
          phone_verified_at?: string | null
          updated_at?: string
        }
        Update: {
          birth_date?: string | null
          dni?: string
          person_id?: string
          phone?: string | null
          phone_verified_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "person_private_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: true
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
        ]
      }
      photo: {
        Row: {
          bytes: number
          crop: number[] | null
          company_id: string
          created_at: string
          created_by: string
          deleted_at: string | null
          display_id: string | null
          height: number
          id: string
          kind: Database["public"]["Enums"]["photo_kind"]
          sort_order: number
          taken_at: string
          updated_at: string
          uploaded_at: string | null
          version: number
          visit_id: string
          width: number
        }
        Insert: {
          bytes: number
          crop?: number[] | null
          company_id: string
          created_at?: string
          created_by: string
          deleted_at?: string | null
          display_id?: string | null
          height: number
          id: string
          kind: Database["public"]["Enums"]["photo_kind"]
          sort_order?: number
          taken_at: string
          updated_at?: string
          uploaded_at?: string | null
          version?: number
          visit_id: string
          width: number
        }
        Update: {
          bytes?: number
          crop?: number[] | null
          company_id?: string
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          display_id?: string | null
          height?: number
          id?: string
          kind?: Database["public"]["Enums"]["photo_kind"]
          sort_order?: number
          taken_at?: string
          updated_at?: string
          uploaded_at?: string | null
          version?: number
          visit_id?: string
          width?: number
        }
        Relationships: [
          {
            foreignKeyName: "photo_company_id_visit_id_display_id_fkey"
            columns: ["company_id", "visit_id", "display_id"]
            isOneToOne: false
            referencedRelation: "display"
            referencedColumns: ["company_id", "visit_id", "id"]
          },
          {
            foreignKeyName: "photo_company_id_visit_id_display_id_fkey"
            columns: ["company_id", "visit_id", "display_id"]
            isOneToOne: false
            referencedRelation: "display_status"
            referencedColumns: ["company_id", "visit_id", "id"]
          },
          {
            foreignKeyName: "photo_company_id_visit_id_fkey"
            columns: ["company_id", "visit_id"]
            isOneToOne: false
            referencedRelation: "visit"
            referencedColumns: ["company_id", "id"]
          },
          {
            foreignKeyName: "photo_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_admin: {
        Row: {
          created_at: string
          person_id: string
        }
        Insert: {
          created_at?: string
          person_id: string
        }
        Update: {
          created_at?: string
          person_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_admin_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: true
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
        ]
      }
      r2_trash: {
        Row: {
          attempts: number
          created_at: string
          key: string
        }
        Insert: {
          attempts?: number
          created_at?: string
          key: string
        }
        Update: {
          attempts?: number
          created_at?: string
          key?: string
        }
        Relationships: []
      }
      route_plan: {
        Row: {
          by_street: boolean
          company_id: string
          created_at: string
          custom: boolean
          from_origin: boolean
          km: number
          line: Json | null
          merchandiser_id: string
          minutes: number | null
          mode: string
          stop_ids: string[]
          updated_at: string
          version: number
          workday_id: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      seller: {
        Row: {
          active: boolean
          company_id: string
          id: number
          monthly_target: number | null
          name: string
          person_id: string | null
          sort_order: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          company_id: string
          id?: never
          name: string
          person_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          company_id?: string
          id?: never
          name?: string
          person_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      store: {
        Row: {
          address: string
          area: string | null
          channel_id: number | null
          company_id: string
          created_at: string
          created_by: string | null
          customer_number: string | null
          deleted_at: string | null
          id: string
          lat: number | null
          lng: number | null
          located_at: string | null
          located_by: string | null
          location_status: Database["public"]["Enums"]["location_status"]
          merged_into: string | null
          name: string | null
          removed_at: string | null
          seller_id: number | null
          source: Database["public"]["Enums"]["store_source"]
          updated_at: string
          version: number
        }
        Insert: {
          address: string
          area?: string | null
          channel_id?: number | null
          company_id: string
          created_at?: string
          created_by?: string | null
          customer_number?: string | null
          deleted_at?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          located_at?: string | null
          located_by?: string | null
          location_status?: Database["public"]["Enums"]["location_status"]
          merged_into?: string | null
          name?: string | null
          removed_at?: string | null
          seller_id?: number | null
          source?: Database["public"]["Enums"]["store_source"]
          updated_at?: string
          version?: number
        }
        Update: {
          address?: string
          area?: string | null
          channel_id?: number | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          customer_number?: string | null
          deleted_at?: string | null
          id?: string
          lat?: number | null
          lng?: number | null
          located_at?: string | null
          located_by?: string | null
          location_status?: Database["public"]["Enums"]["location_status"]
          merged_into?: string | null
          name?: string | null
          removed_at?: string | null
          seller_id?: number | null
          source?: Database["public"]["Enums"]["store_source"]
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "store_located_by_fkey"
            columns: ["located_by"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_company_id_merged_into_fkey"
            columns: ["company_id", "merged_into"]
            isOneToOne: false
            referencedRelation: "store"
            referencedColumns: ["company_id", "id"]
          },
          {
            foreignKeyName: "store_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
        ]
      }
      store_contact: {
        Row: {
          company_id: string
          created_at: string
          created_by: string
          deleted_at: string | null
          id: string
          name: string
          note: string | null
          role: string | null
          store_id: string
          updated_at: string
          updated_by: string | null
          version: number
        }
        Insert: {
          company_id?: string
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          id?: string
          name: string
          note?: string | null
          role?: string | null
          store_id: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          id?: string
          name?: string
          note?: string | null
          role?: string | null
          store_id?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: []
      }
      store_issue: {
        Row: {
          company_id: string
          created_at: string
          created_by: string
          deleted_at: string | null
          id: string
          note: string | null
          resolution: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: Database["public"]["Enums"]["issue_status"]
          store_id: string
          type_id: number
          updated_at: string
          version: number
          visit_id: string
        }
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          id: string
          note?: string | null
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["issue_status"]
          store_id: string
          type_id: number
          updated_at?: string
          version?: number
          visit_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          id?: string
          note?: string | null
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["issue_status"]
          store_id?: string
          type_id?: number
          updated_at?: string
          version?: number
          visit_id?: string
        }
        Relationships: []
      }
      subscription: {
        Row: {
          ai_monthly_limit: number | null
          assistant_monthly_limit: number | null
          auto_debit: boolean
          company_id: string
          currency: string
          ends_on: string | null
          estimated_amount_cents: number | null
          next_billing_on: string | null
          payment_method_summary: string | null
          plan: Database["public"]["Enums"]["plan_kind"]
          status: Database["public"]["Enums"]["subscription_status"]
          updated_at: string
        }
        Insert: {
          ai_monthly_limit?: number | null
          assistant_monthly_limit?: number | null
          auto_debit?: boolean
          company_id: string
          currency?: string
          ends_on?: string | null
          estimated_amount_cents?: number | null
          next_billing_on?: string | null
          payment_method_summary?: string | null
          plan?: Database["public"]["Enums"]["plan_kind"]
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
        }
        Update: {
          ai_monthly_limit?: number | null
          assistant_monthly_limit?: number | null
          auto_debit?: boolean
          company_id?: string
          currency?: string
          ends_on?: string | null
          estimated_amount_cents?: number | null
          next_billing_on?: string | null
          payment_method_summary?: string | null
          plan?: Database["public"]["Enums"]["plan_kind"]
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "company"
            referencedColumns: ["id"]
          },
        ]
      }
      support_access: {
        Row: {
          admin_id: string
          company_id: string
          ends_at: string
          id: string
          reason: string
          starts_at: string
        }
        Insert: {
          admin_id: string
          company_id: string
          ends_at?: string
          id?: string
          reason: string
          starts_at?: string
        }
        Update: {
          admin_id?: string
          company_id?: string
          ends_at?: string
          id?: string
          reason?: string
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_access_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_access_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_report: {
        Row: {
          company_id: string
          failed: number
          oldest_at: string | null
          pending: number
          person_id: string
          photos: number
          reported_at: string
        }
        Insert: {
          company_id: string
          failed?: number
          oldest_at?: string | null
          pending?: number
          person_id: string
          photos?: number
          reported_at?: string
        }
        Update: {
          company_id?: string
          failed?: number
          oldest_at?: string | null
          pending?: number
          person_id?: string
          photos?: number
          reported_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sync_report_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sync_report_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
        ]
      }
      team: {
        Row: {
          areas: string | null
          company_id: string
          created_at: string
          id: string
          name: string
          updated_at: string
          version: number
        }
        Insert: {
          areas?: string | null
          company_id: string
          created_at?: string
          id?: string
          name: string
          updated_at?: string
          version?: number
        }
        Update: {
          areas?: string | null
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "team_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company"
            referencedColumns: ["id"]
          },
        ]
      }
      visit: {
        Row: {
          added_by: string
          arrived_at: string | null
          auto_approved: boolean
          company_id: string
          consent: Database["public"]["Enums"]["consent_kind"] | null
          created_at: string
          deleted_at: string | null
          finished_at: string | null
          id: string
          merchandiser_id: string
          notes: string | null
          objection: string | null
          rapport: Database["public"]["Enums"]["rapport_kind"] | null
          resume_dismissed_at: string | null
          resumed_from: string | null
          retry_after: string | null
          review_status: Database["public"]["Enums"]["review_status"]
          reviewed_at: string | null
          reviewed_by: string | null
          sort_order: number
          source: Database["public"]["Enums"]["visit_source"]
          store_id: string
          task: string | null
          updated_at: string
          updated_by: string | null
          version: number
          work_date: string
          work_status: Database["public"]["Enums"]["work_status"]
          workday_id: string
        }
        Insert: {
          added_by: string
          arrived_at?: string | null
          auto_approved?: boolean
          company_id: string
          consent?: Database["public"]["Enums"]["consent_kind"] | null
          created_at?: string
          deleted_at?: string | null
          finished_at?: string | null
          id?: string
          merchandiser_id: string
          notes?: string | null
          objection?: string | null
          rapport?: Database["public"]["Enums"]["rapport_kind"] | null
          resume_dismissed_at?: string | null
          resumed_from?: string | null
          retry_after?: string | null
          review_status?: Database["public"]["Enums"]["review_status"]
          reviewed_at?: string | null
          reviewed_by?: string | null
          sort_order?: number
          source?: Database["public"]["Enums"]["visit_source"]
          store_id: string
          task?: string | null
          updated_at?: string
          updated_by?: string | null
          version?: number
          work_date: string
          work_status?: Database["public"]["Enums"]["work_status"]
          workday_id: string
        }
        Update: {
          added_by?: string
          arrived_at?: string | null
          auto_approved?: boolean
          company_id?: string
          consent?: Database["public"]["Enums"]["consent_kind"] | null
          created_at?: string
          deleted_at?: string | null
          finished_at?: string | null
          id?: string
          merchandiser_id?: string
          notes?: string | null
          objection?: string | null
          rapport?: Database["public"]["Enums"]["rapport_kind"] | null
          resume_dismissed_at?: string | null
          resumed_from?: string | null
          retry_after?: string | null
          review_status?: Database["public"]["Enums"]["review_status"]
          reviewed_at?: string | null
          reviewed_by?: string | null
          sort_order?: number
          source?: Database["public"]["Enums"]["visit_source"]
          store_id?: string
          task?: string | null
          updated_at?: string
          updated_by?: string | null
          version?: number
          work_date?: string
          work_status?: Database["public"]["Enums"]["work_status"]
          workday_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "visit_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visit_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visit_company_id_resumed_from_fkey"
            columns: ["company_id", "resumed_from"]
            isOneToOne: false
            referencedRelation: "visit"
            referencedColumns: ["company_id", "id"]
          },
          {
            foreignKeyName: "visit_company_id_store_id_fkey"
            columns: ["company_id", "store_id"]
            isOneToOne: false
            referencedRelation: "store"
            referencedColumns: ["company_id", "id"]
          },
          {
            foreignKeyName: "visit_company_id_workday_id_fkey"
            columns: ["company_id", "workday_id"]
            isOneToOne: false
            referencedRelation: "workday"
            referencedColumns: ["company_id", "id"]
          },
          {
            foreignKeyName: "visit_merchandiser_id_fkey"
            columns: ["merchandiser_id"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visit_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visit_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
        ]
      }
      visit_brand: {
        Row: {
          brand_id: number
          company_id: string
          visit_id: string
        }
        Insert: {
          brand_id: number
          company_id: string
          visit_id: string
        }
        Update: {
          brand_id?: number
          company_id?: string
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "visit_brand_company_id_brand_id_fkey"
            columns: ["company_id", "brand_id"]
            isOneToOne: false
            referencedRelation: "brand"
            referencedColumns: ["company_id", "id"]
          },
          {
            foreignKeyName: "visit_brand_company_id_visit_id_fkey"
            columns: ["company_id", "visit_id"]
            isOneToOne: false
            referencedRelation: "visit"
            referencedColumns: ["company_id", "id"]
          },
        ]
      }
      visit_event: {
        Row: {
          actor_id: string | null
          company_id: string
          from_value: string | null
          id: number
          kind: Database["public"]["Enums"]["visit_event_kind"]
          occurred_at: string
          to_value: string | null
          visit_id: string
        }
        Insert: {
          actor_id?: string | null
          company_id: string
          from_value?: string | null
          id?: never
          kind: Database["public"]["Enums"]["visit_event_kind"]
          occurred_at?: string
          to_value?: string | null
          visit_id: string
        }
        Update: {
          actor_id?: string | null
          company_id?: string
          from_value?: string | null
          id?: never
          kind?: Database["public"]["Enums"]["visit_event_kind"]
          occurred_at?: string
          to_value?: string | null
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "visit_event_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visit_event_company_id_visit_id_fkey"
            columns: ["company_id", "visit_id"]
            isOneToOne: false
            referencedRelation: "visit"
            referencedColumns: ["company_id", "id"]
          },
        ]
      }
      visit_metric: {
        Row: {
          company_id: string
          metric_id: number
          quantity: number
          visit_id: string
        }
        Insert: {
          company_id: string
          metric_id: number
          quantity: number
          visit_id: string
        }
        Update: {
          company_id?: string
          metric_id?: number
          quantity?: number
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "visit_metric_company_id_metric_id_fkey"
            columns: ["company_id", "metric_id"]
            isOneToOne: false
            referencedRelation: "work_metric"
            referencedColumns: ["company_id", "id"]
          },
          {
            foreignKeyName: "visit_metric_company_id_visit_id_fkey"
            columns: ["company_id", "visit_id"]
            isOneToOne: false
            referencedRelation: "visit"
            referencedColumns: ["company_id", "id"]
          },
        ]
      }
      work_metric: {
        Row: {
          active: boolean
          company_id: string
          id: number
          name: string
          report_label: string | null
          sort_order: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          company_id: string
          id?: never
          name: string
          report_label?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          company_id?: string
          id?: never
          name?: string
          report_label?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_metric_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company"
            referencedColumns: ["id"]
          },
        ]
      }
      workday_position: {
        Row: {
          accuracy: number | null
          company_id: string
          device_id: string
          id: number
          lat: number
          lng: number
          person_id: string
          recorded_at: string
          workday_id: string
        }
        Insert: {
          accuracy?: number | null
          company_id: string
          device_id: string
          id?: never
          lat: number
          lng: number
          person_id: string
          recorded_at?: string
          workday_id: string
        }
        Update: {
          accuracy?: number | null
          company_id?: string
          device_id?: string
          id?: never
          lat?: number
          lng?: number
          person_id?: string
          recorded_at?: string
          workday_id?: string
        }
        Relationships: []
      }
      workday: {
        Row: {
          company_id: string
          created_at: string
          created_by: string
          deleted_at: string | null
          id: string
          merchandiser_id: string
          published_at: string | null
          status: Database["public"]["Enums"]["workday_status"]
          updated_at: string
          version: number
          work_date: string
        }
        Insert: {
          company_id: string
          created_at?: string
          created_by: string
          deleted_at?: string | null
          id?: string
          merchandiser_id: string
          published_at?: string | null
          status?: Database["public"]["Enums"]["workday_status"]
          updated_at?: string
          version?: number
          work_date: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          id?: string
          merchandiser_id?: string
          published_at?: string | null
          status?: Database["public"]["Enums"]["workday_status"]
          updated_at?: string
          version?: number
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "workday_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workday_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workday_merchandiser_id_fkey"
            columns: ["merchandiser_id"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      daily_metrics: {
        Row: {
          company_id: string | null
          merchandiser_id: string | null
          metric_id: number | null
          quantity: number | null
          work_date: string | null
        }
        Relationships: [
          {
            foreignKeyName: "visit_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visit_merchandiser_id_fkey"
            columns: ["merchandiser_id"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_progress: {
        Row: {
          added: number | null
          approved: number | null
          closed: number | null
          company_id: string | null
          done: number | null
          last_activity_at: string | null
          merchandiser_id: string | null
          needs_fix: number | null
          refused: number | null
          total: number | null
          visited: number | null
          work_date: string | null
        }
        Relationships: [
          {
            foreignKeyName: "visit_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "company"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visit_merchandiser_id_fkey"
            columns: ["merchandiser_id"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
        ]
      }
      display_status: {
        Row: {
          arranged: boolean | null
          company_id: string | null
          created_at: string | null
          created_by: string | null
          deleted_at: string | null
          display_type_id: number | null
          id: string | null
          reference: string | null
          sort_order: number | null
          source: Database["public"]["Enums"]["display_source"] | null
          updated_at: string | null
          version: number | null
          visit_id: string | null
        }
        Insert: {
          arranged?: never
          company_id?: string | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          display_type_id?: number | null
          id?: string | null
          reference?: string | null
          sort_order?: number | null
          source?: Database["public"]["Enums"]["display_source"] | null
          updated_at?: string | null
          version?: number | null
          visit_id?: string | null
        }
        Update: {
          arranged?: never
          company_id?: string | null
          created_at?: string | null
          created_by?: string | null
          deleted_at?: string | null
          display_type_id?: number | null
          id?: string | null
          reference?: string | null
          sort_order?: number | null
          source?: Database["public"]["Enums"]["display_source"] | null
          updated_at?: string | null
          version?: number | null
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "display_company_id_display_type_id_fkey"
            columns: ["company_id", "display_type_id"]
            isOneToOne: false
            referencedRelation: "display_type"
            referencedColumns: ["company_id", "id"]
          },
          {
            foreignKeyName: "display_company_id_visit_id_fkey"
            columns: ["company_id", "visit_id"]
            isOneToOne: false
            referencedRelation: "visit"
            referencedColumns: ["company_id", "id"]
          },
          {
            foreignKeyName: "display_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "person"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      add_stores_to_day: { Args: { p_workday: string; p_stores: string[] }; Returns: number }
      route_candidates: {
        Args: { p_company: string; p_date: string }
        Returns: { store_id: string; open_request: boolean; request_by: string | null; open_issues: number; planned_for: string | null }[]
      }
      ai_allow: {
        Args: { p_company: string; p_person: string; p_platform_daily?: number | null }
        Returns: string | null
      }
      assistant_quota: {
        Args: { p_company: string }
        Returns: { month_used: number; month_limit: number; my_today: number; my_daily_limit: number | null }[]
      }
      company_assistant_usage: { Args: { p_company: string }; Returns: Json }
      rate_assistant_answer: { Args: { p_message: number; p_value: number | null }; Returns: undefined }
      ai_quota: {
        Args: { p_company: string }
        Returns: { month_used: number; month_limit: number; my_today: number; my_daily_limit: number | null }[]
      }
      company_ai_usage: { Args: { p_company: string }; Returns: Json }
      company_close_preview: {
        Args: { p_company: string }
        Returns: { name: string; kind: Database["public"]["Enums"]["company_kind"]; members: number; invited: number; stores: number; days_today: number }[]
      }
      close_company: { Args: { p_company: string; p_name: string; p_reason?: string | null }; Returns: string }
      my_closed_companies: {
        Args: never
        Returns: { company_id: string; name: string; closed_at: string; closed_by: string; reopen_until: string }[]
      }
      reopen_company: { Args: { p_company: string }; Returns: undefined }
      platform_reopen_company: { Args: { p_company: string }; Returns: undefined }
      platform_set_ai_limit: {
        Args: { p_company: string; p_limit: number | null }
        Returns: undefined
      }
      record_seller_visit: {
        Args: { p_id: string; p_lines?: Json; p_note?: string; p_outcome: Database["public"]["Enums"]["seller_visit_outcome"]; p_reason?: string; p_store: string }
        Returns: string
      }
      remove_seller_visit: { Args: { p_id: string }; Returns: undefined }
      seller_coverage: {
        Args: { p_company: string; p_from: string; p_to: string }
        Returns: {
          activated_clients: number
          clients: number
          closed: number
          has_user: boolean
          monthly_target: number | null
          name: string
          no_orders: number
          orders: number
          seller_id: number
          visited_clients: number
          visits: number
        }[]
      }
      set_seller_target: { Args: { p_seller: number; p_target: number }; Returns: undefined }
      cancel_activation_request: { Args: { p_request: string }; Returns: undefined }
      dismiss_activation_request: {
        Args: { p_answer?: string; p_request: string }
        Returns: undefined
      }
      request_activation: { Args: { p_note?: string; p_store: string }; Returns: string }
      schedule_activation_request: {
        Args: { p_date: string; p_merchandiser: string; p_request: string }
        Returns: string
      }
      add_visit: {
        Args: {
          p_address?: string
          p_area?: string
          p_customer_number?: string
          p_display_types?: number[]
          p_id?: string
          p_lat?: number
          p_lng?: number
          p_location_status?: Database["public"]["Enums"]["location_status"]
          p_name?: string
          p_store?: string
          p_task?: string
          p_workday: string
        }
        Returns: string
      }
      add_visits: {
        Args: { p_rows: Json; p_workday: string }
        Returns: {
          created: boolean
          detail: string
          error: string
          idx: number
          matched_by: string
          store_id: string
          visit_id: string
        }[]
      }
      company_people: {
        Args: { p_company: string }
        Returns: {
          first_name: string
          invited_at: string
          last_activity_at: string
          last_name: string
          membership_id: string
          person_id: string
          phone_last4: string
          roles: Database["public"]["Enums"]["role"][]
          starts_on: string
          status: Database["public"]["Enums"]["membership_status"]
          team_id: string
        }[]
      }
      company_usage: {
        Args: { p_company: string }
        Returns: {
          active_people: number
          ai_captures_this_month: number
          photo_bytes: number
          photos: number
          stores: number
          visits_this_month: number
        }[]
      }
      complete_identity: {
        Args: {
          p_birth_date: string
          p_dni: string
          p_first_name: string
          p_last_name: string
          p_phone: string
        }
        Returns: string
      }
      copy_workday: { Args: { p_from: string; p_to: string }; Returns: number }
      create_personal_company: { Args: never; Returns: string }
      day_overlaps: {
        Args: { p_rows: Json; p_workday: string }
        Returns: {
          added_by_first: string
          added_by_merchandiser: boolean
          address: string
          idx: number
          merchandiser_first: string
          merchandiser_last: string
          same_workday: boolean
          store_id: string
          store_name: string
          visit_id: string
          work_status: Database["public"]["Enums"]["work_status"]
        }[]
      }
      delete_seller: { Args: { p_seller: number }; Returns: undefined }
      dismiss_resumable: { Args: { p_visits: string[] }; Returns: number }
      fix_store_location: {
        Args: { p_address?: string; p_lat: number; p_lng: number; p_store: string }
        Returns: undefined
      }
      history_photos: { Args: { p_ids: string[] }; Returns: { company_id: string; id: string; visit_id: string }[] }
      history_visit: { Args: { p_visit: string }; Returns: Json }
      find_person_by_dni: {
        Args: { p_company: string; p_dni: string }
        Returns: {
          first_name: string
          is_member: boolean
          last_name: string
          person_id: string
          phone_last4: string
        }[]
      }
      has_password: { Args: never; Returns: boolean }
      my_identity: { Args: never; Returns: Json }
      client_history: { Args: { p_company: string; p_store: string }; Returns: Json }
      store_map: {
        Args: { p_company: string }
        Returns: {
          id: string
          name: string | null
          address: string
          area: string | null
          customer_number: string | null
          lat: number | null
          lng: number | null
          location_status: Database["public"]["Enums"]["location_status"]
          channel_id: number | null
          seller_id: number | null
          last_visit_date: string | null
          last_visit_status: Database["public"]["Enums"]["work_status"] | null
          last_merchandiser: string | null
          visits_30d: number
          visits_90d: number
          rapport: number | null
          display_types: number[]
        }[]
      }
      company_catalogs: { Args: { p_company: string }; Returns: Json }
      import_mvp_backup: {
        Args: { p_company: string; p_data: Json }
        Returns: Json
      }
      import_workdays: {
        Args: {
          p_company: string
          p_date: string
          p_format?: Json
          p_rows: Json
        }
        Returns: Json
      }
      accept_invitation: {
        Args: { p_accept?: boolean; p_invitation?: string; p_token?: string }
        Returns: Json
      }
      cancel_invitation: { Args: { p_invitation: string }; Returns: undefined }
      create_invitation: {
        Args: {
          p_company: string
          p_dni: string
          p_email: string
          p_roles: Database["public"]["Enums"]["role"][]
          p_seller?: number | null
          p_starts_on: string | null
          p_team: string | null
          p_token: string
        }
        Returns: Json
      }
      invitation_preview: { Args: { p_token: string }; Returns: Json }
      mark_invitation_sent: { Args: { p_error?: string; p_invitation: string }; Returns: undefined }
      my_invitations: {
        Args: never
        Returns: {
          company: string
          expires_at: string
          id: string
          inviter: string
          roles: Database["public"]["Enums"]["role"][]
          starts_on: string
        }[]
      }
      platform_new_company: {
        Args: {
          p_ends_on: string | null
          p_kind: Database["public"]["Enums"]["company_kind"]
          p_name: string
          p_plan: Database["public"]["Enums"]["plan_kind"]
        }
        Returns: string
      }
      resend_invitation: { Args: { p_invitation: string; p_token: string }; Returns: Json }
      invite_person: {
        Args: {
          p_company: string
          p_dni: string
          p_first_name?: string
          p_last_name?: string
          p_phone?: string
          p_roles: Database["public"]["Enums"]["role"][]
          p_starts_on: string
          p_team: string
        }
        Returns: string
      }
      match_stores: {
        Args: { p_company: string; p_rows: Json }
        Returns: {
          address: string
          area: string
          customer_number: string
          idx: number
          location_status: Database["public"]["Enums"]["location_status"]
          matched_by: string
          name: string
          store_id: string
        }[]
      }
      merchandiser_pending: {
        Args: { p_before: string; p_company: string; p_merchandiser: string }
        Returns: {
          address: string
          finished_at: string
          pending_displays: number
          store_name: string
          visit_id: string
          work_date: string
          work_status: Database["public"]["Enums"]["work_status"]
        }[]
      }
      merge_sellers: {
        Args: { p_drop: number; p_keep: number }
        Returns: number
      }
      merge_stores: {
        Args: { p_drop: string; p_keep: string }
        Returns: number
      }
      open_workday: {
        Args: { p_company: string; p_date: string }
        Returns: string
      }
      plan_workday: {
        Args: { p_company: string; p_date: string; p_merchandiser: string }
        Returns: string
      }
      platform_companies: {
        Args: never
        Returns: {
          admins: string
          ai_captures: number
          ai_cost_usd_thousandths: number
          created_at: string
          ends_on: string
          id: string
          invited: number
          kind: Database["public"]["Enums"]["company_kind"]
          last_activity_at: string
          members: number
          name: string
          photo_bytes: number
          photos: number
          plan: Database["public"]["Enums"]["plan_kind"]
          status: Database["public"]["Enums"]["subscription_status"]
          support_until: string
          visits_30d: number
          ai_limit: number
          ai_custom_limit: number | null
          closed_at: string | null
        }[]
      }
      platform_create_company: {
        Args: {
          p_admin_dni: string
          p_ends_on: string | null
          p_first_name?: string
          p_kind: Database["public"]["Enums"]["company_kind"]
          p_last_name?: string
          p_name: string
          p_phone?: string
          p_plan: Database["public"]["Enums"]["plan_kind"]
        }
        Returns: string
      }
      platform_set_plan: {
        Args: {
          p_company: string
          p_ends_on: string | null
          p_plan: Database["public"]["Enums"]["plan_kind"]
          p_status: Database["public"]["Enums"]["subscription_status"]
        }
        Returns: undefined
      }
      platform_totals: {
        Args: never
        Returns: {
          active_people: number
          ai_captures: number
          ai_captures_today: number
          ai_cost_usd_thousandths: number
          db_bytes: number
          photo_bytes: number
          photos: number
        }[]
      }
      purge_authorized: { Args: { p_secret: string }; Returns: boolean }
      rapport_facts: {
        Args: { p_company: string; p_from: string; p_to: string }
        Returns: {
          address: string
          area: string
          first_name: string
          last_name: string
          merchandiser_id: string
          rapport: Database["public"]["Enums"]["rapport_kind"]
          store_id: string
          store_name: string
          visits: number
          week: string
        }[]
      }
      record_ai_usage: {
        Args: { p_company: string; p_cost_thousandths: number; p_person?: string | null }
        Returns: number
      }
      remove_store: { Args: { p_store: string }; Returns: undefined }
      remove_store_issue: { Args: { p_issue: string }; Returns: undefined }
      report_sync: {
        Args: {
          p_company: string
          p_failed: number
          p_oldest?: string
          p_pending: number
          p_photos: number
        }
        Returns: undefined
      }
      request_fix: {
        Args: { p_body: string; p_display?: string; p_visit: string }
        Returns: undefined
      }
      respond_invitation: {
        Args: { p_accept: boolean; p_membership: string }
        Returns: undefined
      }
      report_facts: {
        Args: { p_company: string; p_from: string; p_to: string }
        Returns: Json
      }
      resumable_visits: {
        Args: { p_before: string; p_company: string }
        Returns: {
          address: string
          finished_at: string
          pending_displays: number
          store_name: string
          visit_id: string
          work_date: string
          work_status: Database["public"]["Enums"]["work_status"]
        }[]
      }
      resolve_store_issue: {
        Args: { p_issue: string; p_note?: string; p_resolved?: boolean }
        Returns: undefined
      }
      resume_visit: {
        Args: { p_id?: string; p_visit: string; p_workday: string }
        Returns: string
      }
      run_purge: { Args: never; Returns: number }
      save_route_plan: {
        Args: { p_by_street: boolean; p_custom?: boolean; p_from_origin: boolean; p_km: number; p_line?: Json; p_minutes?: number; p_mode: string; p_stop_ids: string[]; p_workday: string }
        Returns: undefined
      }
      share_day_position: {
        Args: { p_accuracy: number; p_device: string; p_lat: number; p_lng: number; p_workday: string }
        Returns: boolean
      }
      match_day_stores: {
        Args: { p_company: string; p_rows: Json }
        Returns: {
          idx: number
          store_id: string
          matched_by: string
          name: string | null
          address: string
          area: string | null
          customer_number: string | null
          channel_id: number | null
          seller_id: number | null
        }[]
      }
      clear_workday: {
        Args: { p_workday: string }
        Returns: { removed: number; kept: number }[]
      }
      move_visits: {
        Args: { p_to: string; p_visits: string[] }
        Returns: { already: number; moved: number; target_workday: string }[]
      }
      set_photo_crop: {
        Args: { p_crop: number[] | null; p_photo: string }
        Returns: undefined
      }
      store_history: {
        Args: { p_visit: string }
        Returns: {
          afters: number
          consent: Database["public"]["Enums"]["consent_kind"] | null
          displays: number
          id: string
          merchandiser: string
          review_status: Database["public"]["Enums"]["review_status"]
          work_date: string
          work_status: Database["public"]["Enums"]["work_status"]
        }[]
      }
      search_stores: {
        Args: { p_company: string; p_limit?: number; p_query: string }
        Returns: {
          address: string
          area: string
          customer_number: string
          id: string
          location_status: Database["public"]["Enums"]["location_status"]
          name: string
        }[]
      }
      store_directory: {
        Args: {
          p_area?: string
          p_company: string
          p_filter?: string
          p_limit?: number
          p_offset?: number
          p_query?: string
        }
        Returns: {
          address: string
          area: string
          created_by_name: string
          customer_number: string
          id: string
          last_merchandiser: string
          last_visit_date: string
          last_visit_review: Database["public"]["Enums"]["review_status"]
          last_visit_status: Database["public"]["Enums"]["work_status"]
          location_status: Database["public"]["Enums"]["location_status"]
          name: string
          source: Database["public"]["Enums"]["store_source"]
          total: number
          visits_30d: number
        }[]
      }
      create_operation: {
        Args: { p_company: string; p_date: string; p_host?: string; p_members: string[]; p_name?: string }
        Returns: string
      }
      add_operation_member: { Args: { p_operation: string; p_person: string }; Returns: undefined }
      leave_operation: { Args: { p_operation: string }; Returns: undefined }
      end_operation: { Args: { p_operation: string }; Returns: undefined }
      bring_to_operation: { Args: { p_operation: string; p_visits: string[] }; Returns: number }
      day_operations: { Args: { p_company: string; p_date: string }; Returns: Json }
      store_directory_v2: {
        Args: {
          p_areas?: string[]
          p_channels?: number[]
          p_company: string
          p_filter?: string
          p_limit?: number
          p_offset?: number
          p_query?: string
          p_sellers?: number[]
          p_sort?: string
        }
        Returns: {
          address: string
          area: string
          channel_id: number
          created_by_name: string
          customer_number: string
          id: string
          last_merchandiser: string
          last_visit_date: string
          last_visit_review: Database["public"]["Enums"]["review_status"]
          last_visit_status: Database["public"]["Enums"]["work_status"]
          location_status: Database["public"]["Enums"]["location_status"]
          name: string
          seller_id: number
          source: Database["public"]["Enums"]["store_source"]
          total: number
          visits_30d: number
        }[]
      }
      seller_stores: {
        Args: { p_company: string }
        Returns: {
          address: string
          area: string
          channel_id: number
          customer_number: string
          id: string
          last_merchandiser: string
          last_visit_date: string
          last_visit_review: Database["public"]["Enums"]["review_status"]
          last_visit_status: Database["public"]["Enums"]["work_status"]
          my_last_outcome: Database["public"]["Enums"]["seller_visit_outcome"] | null
          my_last_visit: string | null
          name: string
          visits_30d: number
        }[]
      }
      tag_store: {
        Args: { p_channel?: number; p_seller?: number; p_store: string }
        Returns: undefined
      }
      store_directory_counts: {
        Args: { p_company: string }
        Returns: {
          added: number
          areas: string[]
          total: number
          unverified: number
        }[]
      }
      start_support: {
        Args: { p_company: string; p_reason: string }
        Returns: string
      }
      store_open_stops_count: { Args: { p_store: string }; Returns: number }
      support_company: { Args: { p_company: string }; Returns: Json }
      store_reputation: {
        Args: { p_company: string; p_stores: string[] }
        Returns: {
          last_rated: string
          previous: number
          rated: number
          recent: number
          score: number
          store_id: string
        }[]
      }
      take_acceptance_notices: {
        Args: { p_auth_user: string }
        Returns: {
          company: string
          invitation_id: string
          inviter_first: string
          person_email: string
          person_first: string
          person_last: string
          recipients: string[]
          roles: Database["public"]["Enums"]["role"][]
          starts_on: string
          team: string
          to_inviter: boolean
        }[]
      }
      team_day: {
        Args: { p_company: string; p_date: string }
        Returns: {
          approved: number
          closed: number
          first_name: string
          in_progress: number
          last_activity_at: string
          last_name: string
          last_place: string
          needs_fix: number
          person_id: string
          refused: number
          sync_failed: number
          sync_pending: number
          sync_photos: number
          sync_reported_at: string
          to_review: number
          total: number
          visited: number
          workday_id: string
          workday_status: Database["public"]["Enums"]["workday_status"]
        }[]
      }
    }
    Enums: {
      seller_visit_outcome: "order" | "no_order" | "closed"
      activation_request_status: "open" | "scheduled" | "dismissed"
      comment_kind: "fix_request" | "reply" | "note"
      company_kind: "distributor" | "brand" | "agency" | "personal"
      consent_kind: "yes" | "with_objection" | "refused" | "closed"
      display_source: "assigned" | "found"
      geocoding_scope: "caba" | "argentina"
      location_status: "verified" | "approximate" | "unverified"
      invitation_status: "pending" | "accepted" | "declined" | "canceled"
      membership_status: "invited" | "active" | "declined" | "disabled"
      issue_status: "open" | "resolved"
      photo_kind: "storefront" | "before" | "after"
      plan_kind: "free" | "pilot" | "team" | "internal"
      rapport_kind: "welcoming" | "restricted" | "indifferent" | "unwilling"
      review_status: "unreviewed" | "approved" | "needs_fix"
      role: "merchandiser" | "seller" | "supervisor" | "admin"
      store_source: "imported" | "manual" | "merchandiser"
      subscription_status: "active" | "expired" | "canceled"
      template_kind: "before" | "after" | "daily_report" | "visit_report"
      visit_event_kind:
        | "created"
        | "work"
        | "review"
        | "reassigned"
        | "resumed"
        | "deleted"
        | "edited"
      visit_source: "assigned" | "added"
      work_status: "pending" | "in_progress" | "done" | "refused" | "closed"
      workday_status: "draft" | "published" | "closed"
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
    Enums: {
      seller_visit_outcome: ["order", "no_order", "closed"],
      activation_request_status: ["open", "scheduled", "dismissed"],
      comment_kind: ["fix_request", "reply", "note"],
      company_kind: ["distributor", "brand", "agency", "personal"],
      consent_kind: ["yes", "with_objection", "refused", "closed"],
      display_source: ["assigned", "found"],
      geocoding_scope: ["caba", "argentina"],
      location_status: ["verified", "approximate", "unverified"],
      invitation_status: ["pending", "accepted", "declined", "canceled"],
      membership_status: ["invited", "active", "declined", "disabled"],
      issue_status: ["open", "resolved"],
      photo_kind: ["storefront", "before", "after"],
      plan_kind: ["free", "pilot", "team", "internal"],
      rapport_kind: ["welcoming", "restricted", "indifferent", "unwilling"],
      review_status: ["unreviewed", "approved", "needs_fix"],
      role: ["merchandiser", "seller", "supervisor", "admin"],
      store_source: ["imported", "manual", "merchandiser"],
      subscription_status: ["active", "expired", "canceled"],
      template_kind: ["before", "after", "daily_report", "visit_report"],
      visit_event_kind: [
        "created",
        "work",
        "review",
        "reassigned",
        "resumed",
        "deleted",
        "edited",
      ],
      visit_source: ["assigned", "added"],
      work_status: ["pending", "in_progress", "done", "refused", "closed"],
      workday_status: ["draft", "published", "closed"],
    },
  },
} as const
