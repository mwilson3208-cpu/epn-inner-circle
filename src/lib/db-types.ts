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
      action_steps: {
        Row: {
          created_at: string
          due_at: string
          goal_id: string | null
          id: string
          is_demo: boolean
          source: string | null
          status: Database["public"]["Enums"]["step_status"]
          title: string
          user_id: string
          visibility: Database["public"]["Enums"]["visibility"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          due_at: string
          goal_id?: string | null
          id?: string
          is_demo?: boolean
          source?: string | null
          status?: Database["public"]["Enums"]["step_status"]
          title: string
          user_id: string
          visibility?: Database["public"]["Enums"]["visibility"]
        }
        Update: {
          created_at?: string
          due_at?: string
          goal_id?: string | null
          id?: string
          is_demo?: boolean
          source?: string | null
          status?: Database["public"]["Enums"]["step_status"]
          title?: string
          user_id?: string
          visibility?: Database["public"]["Enums"]["visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "action_steps_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
        ]
      }
      announcement_attachments: {
        Row: {
          announcement_id: string
          file_name: string
          id: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          file_name: string
          id?: string
          storage_path: string
        }
        Update: {
          announcement_id?: string
          file_name?: string
          id?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_attachments_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
        ]
      }
      announcement_chapters: {
        Row: {
          announcement_id: string
          chapter_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          chapter_id: string
        }
        Update: {
          announcement_id?: string
          chapter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_chapters_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "announcement_chapters_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      announcement_reads: {
        Row: {
          announcement_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          announcement_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_reads_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          author_id: string
          body: string
          created_at: string
          expires_at: string | null
          id: string
          is_demo: boolean
          is_network: boolean
          pinned: boolean
          title: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          expires_at?: string | null
          id?: string
          is_demo?: boolean
          is_network?: boolean
          pinned?: boolean
          title: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          is_demo?: boolean
          is_network?: boolean
          pinned?: boolean
          title?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      application_decisions: {
        Row: {
          application_id: string
          created_at: string
          decided_by: string
          decision: Database["public"]["Enums"]["application_status"]
          id: string
          note: string | null
        }
        ComputedFields: never
        Insert: {
          application_id: string
          created_at?: string
          decided_by: string
          decision: Database["public"]["Enums"]["application_status"]
          id?: string
          note?: string | null
        }
        Update: {
          application_id?: string
          created_at?: string
          decided_by?: string
          decision?: Database["public"]["Enums"]["application_status"]
          id?: string
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "application_decisions_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
        ]
      }
      application_notes: {
        Row: {
          application_id: string
          author_id: string
          body: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          author_id: string
          body: string
          created_at?: string
          id?: string
        }
        Update: {
          application_id?: string
          author_id?: string
          body?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_notes_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
        ]
      }
      applications: {
        Row: {
          business_name: string
          chapter_id: string | null
          city: string | null
          confirm_active_owner: boolean
          confirm_confidential: boolean
          confirm_not_mlm: boolean
          confirm_standards: boolean
          contributes: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          industry_id: string | null
          industry_other: string | null
          info_request: string | null
          is_demo: boolean
          owns_business: boolean
          phone: string | null
          referred_by: string | null
          status: Database["public"]["Enums"]["application_status"]
          updated_at: string
          user_id: string
          wants: string | null
          website: string | null
          years_in_business: number | null
        }
        ComputedFields: never
        Insert: {
          business_name: string
          chapter_id?: string | null
          city?: string | null
          confirm_active_owner?: boolean
          confirm_confidential?: boolean
          confirm_not_mlm?: boolean
          confirm_standards?: boolean
          contributes?: string | null
          created_at?: string
          email: string
          full_name: string
          id?: string
          industry_id?: string | null
          industry_other?: string | null
          info_request?: string | null
          is_demo?: boolean
          owns_business?: boolean
          phone?: string | null
          referred_by?: string | null
          status?: Database["public"]["Enums"]["application_status"]
          updated_at?: string
          user_id: string
          wants?: string | null
          website?: string | null
          years_in_business?: number | null
        }
        Update: {
          business_name?: string
          chapter_id?: string | null
          city?: string | null
          confirm_active_owner?: boolean
          confirm_confidential?: boolean
          confirm_not_mlm?: boolean
          confirm_standards?: boolean
          contributes?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          industry_id?: string | null
          industry_other?: string | null
          info_request?: string | null
          is_demo?: boolean
          owns_business?: boolean
          phone?: string | null
          referred_by?: string | null
          status?: Database["public"]["Enums"]["application_status"]
          updated_at?: string
          user_id?: string
          wants?: string | null
          website?: string | null
          years_in_business?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "applications_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_industry_id_fkey"
            columns: ["industry_id"]
            isOneToOne: false
            referencedRelation: "industries"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: Json | null
          id: string
          target_id: string | null
          target_type: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: Json | null
          id?: string
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: []
      }
      chapter_files: {
        Row: {
          chapter_id: string
          created_at: string
          file_name: string
          id: string
          mime_type: string | null
          size_bytes: number | null
          storage_path: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          created_at?: string
          file_name: string
          id?: string
          mime_type?: string | null
          size_bytes?: number | null
          storage_path: string
          uploaded_by: string
        }
        Update: {
          chapter_id?: string
          created_at?: string
          file_name?: string
          id?: string
          mime_type?: string | null
          size_bytes?: number | null
          storage_path?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "chapter_files_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      chapter_leaders: {
        Row: {
          chapter_id: string
          id: string
          is_demo: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          id?: string
          is_demo?: boolean
          user_id: string
        }
        Update: {
          chapter_id?: string
          id?: string
          is_demo?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chapter_leaders_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      chapter_memberships: {
        Row: {
          chapter_id: string
          end_reason: string | null
          ended_at: string | null
          id: string
          is_demo: boolean
          payment_status: Database["public"]["Enums"]["payment_status"]
          proxy_for: string | null
          renewal_date: string | null
          started_at: string
          status: Database["public"]["Enums"]["membership_status"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          end_reason?: string | null
          ended_at?: string | null
          id?: string
          is_demo?: boolean
          payment_status?: Database["public"]["Enums"]["payment_status"]
          proxy_for?: string | null
          renewal_date?: string | null
          started_at?: string
          status?: Database["public"]["Enums"]["membership_status"]
          user_id: string
        }
        Update: {
          chapter_id?: string
          end_reason?: string | null
          ended_at?: string | null
          id?: string
          is_demo?: boolean
          payment_status?: Database["public"]["Enums"]["payment_status"]
          proxy_for?: string | null
          renewal_date?: string | null
          started_at?: string
          status?: Database["public"]["Enums"]["membership_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chapter_memberships_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      chapters: {
        Row: {
          area_served: string | null
          billing_period: string | null
          created_at: string
          default_location: string | null
          id: string
          is_demo: boolean
          meeting_schedule: string | null
          membership_price_cents: number | null
          name: string
          seat_capacity: number
          status: Database["public"]["Enums"]["chapter_status"]
          timezone: string
        }
        ComputedFields: never
        Insert: {
          area_served?: string | null
          billing_period?: string | null
          created_at?: string
          default_location?: string | null
          id?: string
          is_demo?: boolean
          meeting_schedule?: string | null
          membership_price_cents?: number | null
          name: string
          seat_capacity?: number
          status?: Database["public"]["Enums"]["chapter_status"]
          timezone?: string
        }
        Update: {
          area_served?: string | null
          billing_period?: string | null
          created_at?: string
          default_location?: string | null
          id?: string
          is_demo?: boolean
          meeting_schedule?: string | null
          membership_price_cents?: number | null
          name?: string
          seat_capacity?: number
          status?: Database["public"]["Enums"]["chapter_status"]
          timezone?: string
        }
        Relationships: []
      }
      checkin_schedules: {
        Row: {
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          id: string
          pairing_id: string
          proposed_by: string
          recurrence_day: number | null
          recurrence_time: string | null
          specific_dates: string[] | null
        }
        ComputedFields: never
        Insert: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          id?: string
          pairing_id: string
          proposed_by: string
          recurrence_day?: number | null
          recurrence_time?: string | null
          specific_dates?: string[] | null
        }
        Update: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          id?: string
          pairing_id?: string
          proposed_by?: string
          recurrence_day?: number | null
          recurrence_time?: string | null
          specific_dates?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "checkin_schedules_pairing_id_fkey"
            columns: ["pairing_id"]
            isOneToOne: false
            referencedRelation: "partner_pairings"
            referencedColumns: ["id"]
          },
        ]
      }
      checkins: {
        Row: {
          accomplished: string | null
          chapter_id: string | null
          id: string
          is_demo: boolean
          last_commitment_done: boolean | null
          need_help: string | null
          next_commitment: string | null
          submitted_at: string
          user_id: string
          visibility: Database["public"]["Enums"]["visibility"]
          week_start: string
        }
        ComputedFields: never
        Insert: {
          accomplished?: string | null
          chapter_id?: string | null
          id?: string
          is_demo?: boolean
          last_commitment_done?: boolean | null
          need_help?: string | null
          next_commitment?: string | null
          submitted_at?: string
          user_id: string
          visibility?: Database["public"]["Enums"]["visibility"]
          week_start: string
        }
        Update: {
          accomplished?: string | null
          chapter_id?: string | null
          id?: string
          is_demo?: boolean
          last_commitment_done?: boolean | null
          need_help?: string | null
          next_commitment?: string | null
          submitted_at?: string
          user_id?: string
          visibility?: Database["public"]["Enums"]["visibility"]
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "checkins_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_participants: {
        Row: {
          conversation_id: string
          id: string
          last_read_at: string | null
          left_at: string | null
          notify_level: Database["public"]["Enums"]["notify_level"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          id?: string
          last_read_at?: string | null
          left_at?: string | null
          notify_level?: Database["public"]["Enums"]["notify_level"]
          user_id: string
        }
        Update: {
          conversation_id?: string
          id?: string
          last_read_at?: string | null
          left_at?: string | null
          notify_level?: Database["public"]["Enums"]["notify_level"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          chapter_id: string | null
          created_at: string
          created_by: string | null
          id: string
          is_demo: boolean
          kind: Database["public"]["Enums"]["conversation_kind"]
          name: string | null
          pairing_id: string | null
        }
        ComputedFields: never
        Insert: {
          chapter_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_demo?: boolean
          kind: Database["public"]["Enums"]["conversation_kind"]
          name?: string | null
          pairing_id?: string | null
        }
        Update: {
          chapter_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_demo?: boolean
          kind?: Database["public"]["Enums"]["conversation_kind"]
          name?: string | null
          pairing_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversations_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      email_templates: {
        Row: {
          body: string
          key: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          key: string
          subject: string
          updated_at?: string
        }
        Update: {
          body?: string
          key?: string
          subject?: string
          updated_at?: string
        }
        Relationships: []
      }
      event_attachments: {
        Row: {
          event_id: string
          file_name: string
          id: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          file_name: string
          id?: string
          storage_path: string
        }
        Update: {
          event_id?: string
          file_name?: string
          id?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_attachments_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_attendance: {
        Row: {
          event_id: string
          id: string
          marked_by: string | null
          status: Database["public"]["Enums"]["attendance_status"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          id?: string
          marked_by?: string | null
          status: Database["public"]["Enums"]["attendance_status"]
          user_id: string
        }
        Update: {
          event_id?: string
          id?: string
          marked_by?: string | null
          status?: Database["public"]["Enums"]["attendance_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_attendance_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_rsvps: {
        Row: {
          event_id: string
          id: string
          note: string | null
          status: Database["public"]["Enums"]["rsvp_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          id?: string
          note?: string | null
          status: Database["public"]["Enums"]["rsvp_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          event_id?: string
          id?: string
          note?: string | null
          status?: Database["public"]["Enums"]["rsvp_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_rsvps_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          agenda: string | null
          capacity: number | null
          chapter_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          ends_at: string | null
          id: string
          is_demo: boolean
          location: string | null
          map_url: string | null
          recurrence_rule: string | null
          rsvp_deadline: string | null
          series_id: string | null
          starts_at: string
          timezone: string
          title: string
          type: Database["public"]["Enums"]["event_type"]
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          agenda?: string | null
          capacity?: number | null
          chapter_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          id?: string
          is_demo?: boolean
          location?: string | null
          map_url?: string | null
          recurrence_rule?: string | null
          rsvp_deadline?: string | null
          series_id?: string | null
          starts_at: string
          timezone?: string
          title: string
          type: Database["public"]["Enums"]["event_type"]
          video_url?: string | null
        }
        Update: {
          agenda?: string | null
          capacity?: number | null
          chapter_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          id?: string
          is_demo?: boolean
          location?: string | null
          map_url?: string | null
          recurrence_rule?: string | null
          rsvp_deadline?: string | null
          series_id?: string | null
          starts_at?: string
          timezone?: string
          title?: string
          type?: Database["public"]["Enums"]["event_type"]
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "events_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      follow_up_notes: {
        Row: {
          author_id: string
          chapter_id: string
          created_at: string
          id: string
          member_id: string
          note: string
          note_date: string
          outcome: string | null
        }
        ComputedFields: never
        Insert: {
          author_id: string
          chapter_id: string
          created_at?: string
          id?: string
          member_id: string
          note: string
          note_date?: string
          outcome?: string | null
        }
        Update: {
          author_id?: string
          chapter_id?: string
          created_at?: string
          id?: string
          member_id?: string
          note?: string
          note_date?: string
          outcome?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "follow_up_notes_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      goal_updates: {
        Row: {
          body: string
          created_at: string
          goal_id: string
          id: string
          user_id: string
          visibility: Database["public"]["Enums"]["visibility"]
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          goal_id: string
          id?: string
          user_id: string
          visibility?: Database["public"]["Enums"]["visibility"]
        }
        Update: {
          body?: string
          created_at?: string
          goal_id?: string
          id?: string
          user_id?: string
          visibility?: Database["public"]["Enums"]["visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "goal_updates_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
        ]
      }
      goals: {
        Row: {
          created_at: string
          id: string
          is_demo: boolean
          quarter: string
          status: Database["public"]["Enums"]["goal_status"]
          success_measure: string | null
          title: string
          user_id: string
          visibility: Database["public"]["Enums"]["visibility"]
          why_it_matters: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_demo?: boolean
          quarter: string
          status?: Database["public"]["Enums"]["goal_status"]
          success_measure?: string | null
          title: string
          user_id: string
          visibility?: Database["public"]["Enums"]["visibility"]
          why_it_matters?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_demo?: boolean
          quarter?: string
          status?: Database["public"]["Enums"]["goal_status"]
          success_measure?: string | null
          title?: string
          user_id?: string
          visibility?: Database["public"]["Enums"]["visibility"]
          why_it_matters?: string | null
        }
        Relationships: []
      }
      help_credits: {
        Row: {
          id: string
          request_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          request_id: string
          user_id: string
        }
        Update: {
          id?: string
          request_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "help_credits_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "help_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      help_requests: {
        Row: {
          chapter_id: string
          created_at: string
          details: string | null
          good_outcome: string | null
          id: string
          is_demo: boolean
          needed_by: string | null
          resolved_at: string | null
          status: Database["public"]["Enums"]["help_status"]
          title: string
          type: Database["public"]["Enums"]["help_type"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          created_at?: string
          details?: string | null
          good_outcome?: string | null
          id?: string
          is_demo?: boolean
          needed_by?: string | null
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["help_status"]
          title: string
          type: Database["public"]["Enums"]["help_type"]
          user_id: string
        }
        Update: {
          chapter_id?: string
          created_at?: string
          details?: string | null
          good_outcome?: string | null
          id?: string
          is_demo?: boolean
          needed_by?: string | null
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["help_status"]
          title?: string
          type?: Database["public"]["Enums"]["help_type"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "help_requests_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      help_responses: {
        Row: {
          body: string | null
          created_at: string
          id: string
          is_demo: boolean
          is_offer: boolean
          request_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          is_demo?: boolean
          is_offer?: boolean
          request_id: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          is_demo?: boolean
          is_offer?: boolean
          request_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "help_responses_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "help_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      hot_seat_files: {
        Row: {
          file_name: string
          hot_seat_id: string
          id: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          file_name: string
          hot_seat_id: string
          id?: string
          storage_path: string
        }
        Update: {
          file_name?: string
          hot_seat_id?: string
          id?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "hot_seat_files_hot_seat_id_fkey"
            columns: ["hot_seat_id"]
            isOneToOne: false
            referencedRelation: "hot_seat_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      hot_seat_requests: {
        Row: {
          advice_received: string | null
          already_tried: string | null
          assigned_event_id: string | null
          background: string | null
          chapter_id: string
          commitments_made: string | null
          created_at: string
          id: string
          is_demo: boolean
          preferred_event_id: string | null
          question: string | null
          queue_position: number | null
          status: Database["public"]["Enums"]["hot_seat_status"]
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          advice_received?: string | null
          already_tried?: string | null
          assigned_event_id?: string | null
          background?: string | null
          chapter_id: string
          commitments_made?: string | null
          created_at?: string
          id?: string
          is_demo?: boolean
          preferred_event_id?: string | null
          question?: string | null
          queue_position?: number | null
          status?: Database["public"]["Enums"]["hot_seat_status"]
          title: string
          user_id: string
        }
        Update: {
          advice_received?: string | null
          already_tried?: string | null
          assigned_event_id?: string | null
          background?: string | null
          chapter_id?: string
          commitments_made?: string | null
          created_at?: string
          id?: string
          is_demo?: boolean
          preferred_event_id?: string | null
          question?: string | null
          queue_position?: number | null
          status?: Database["public"]["Enums"]["hot_seat_status"]
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hot_seat_requests_assigned_event_id_fkey"
            columns: ["assigned_event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hot_seat_requests_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hot_seat_requests_preferred_event_id_fkey"
            columns: ["preferred_event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      industries: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          merged_into: string | null
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          merged_into?: string | null
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          merged_into?: string | null
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "industries_merged_into_fkey"
            columns: ["merged_into"]
            isOneToOne: false
            referencedRelation: "industries"
            referencedColumns: ["id"]
          },
        ]
      }
      industry_seats: {
        Row: {
          chapter_id: string
          id: string
          industry_id: string
          member_id: string | null
          occupied_since: string | null
          reserved_for_application: string | null
          reserved_until: string | null
          status: Database["public"]["Enums"]["seat_status"]
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          id?: string
          industry_id: string
          member_id?: string | null
          occupied_since?: string | null
          reserved_for_application?: string | null
          reserved_until?: string | null
          status?: Database["public"]["Enums"]["seat_status"]
        }
        Update: {
          chapter_id?: string
          id?: string
          industry_id?: string
          member_id?: string | null
          occupied_since?: string | null
          reserved_for_application?: string | null
          reserved_until?: string | null
          status?: Database["public"]["Enums"]["seat_status"]
        }
        Relationships: [
          {
            foreignKeyName: "industry_seats_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "industry_seats_industry_id_fkey"
            columns: ["industry_id"]
            isOneToOne: false
            referencedRelation: "industries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "industry_seats_reserved_for_application_fkey"
            columns: ["reserved_for_application"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
        ]
      }
      message_attachments: {
        Row: {
          file_name: string
          id: string
          message_id: string
          mime_type: string | null
          size_bytes: number | null
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          file_name: string
          id?: string
          message_id: string
          mime_type?: string | null
          size_bytes?: number | null
          storage_path: string
        }
        Update: {
          file_name?: string
          id?: string
          message_id?: string
          mime_type?: string | null
          size_bytes?: number | null
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_attachments_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      message_mentions: {
        Row: {
          id: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          message_id: string
          user_id: string
        }
        Update: {
          id?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_mentions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      message_reactions: {
        Row: {
          id: string
          message_id: string
          reaction: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          message_id: string
          reaction: string
          user_id: string
        }
        Update: {
          id?: string
          message_id?: string
          reaction?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          author_id: string
          body: string
          conversation_id: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          is_demo: boolean
          is_pinned: boolean
          is_win: boolean
          link_id: string | null
          link_type: string | null
          parent_id: string | null
          removed_by: string | null
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body?: string
          conversation_id: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          is_demo?: boolean
          is_pinned?: boolean
          is_win?: boolean
          link_id?: string | null
          link_type?: string | null
          parent_id?: string | null
          removed_by?: string | null
        }
        Update: {
          author_id?: string
          body?: string
          conversation_id?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          is_demo?: boolean
          is_pinned?: boolean
          is_win?: boolean
          link_id?: string | null
          link_type?: string | null
          parent_id?: string | null
          removed_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          category: string
          channel: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          channel?: string
          id?: string
          user_id: string
        }
        Update: {
          category?: string
          channel?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          category: string
          created_at: string
          id: string
          link: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          category: string
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          category?: string
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      partner_pairing_members: {
        Row: {
          id: string
          pairing_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          pairing_id: string
          user_id: string
        }
        Update: {
          id?: string
          pairing_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_pairing_members_pairing_id_fkey"
            columns: ["pairing_id"]
            isOneToOne: false
            referencedRelation: "partner_pairings"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_pairings: {
        Row: {
          chapter_id: string
          ended_at: string | null
          id: string
          is_active: boolean
          is_demo: boolean
          period_id: string | null
          started_at: string
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          ended_at?: string | null
          id?: string
          is_active?: boolean
          is_demo?: boolean
          period_id?: string | null
          started_at?: string
        }
        Update: {
          chapter_id?: string
          ended_at?: string | null
          id?: string
          is_active?: boolean
          is_demo?: boolean
          period_id?: string | null
          started_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_pairings_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_pairings_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "partner_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_periods: {
        Row: {
          chapter_id: string
          confirmed: boolean
          created_at: string
          ends_on: string
          id: string
          starts_on: string
        }
        ComputedFields: never
        Insert: {
          chapter_id: string
          confirmed?: boolean
          created_at?: string
          ends_on: string
          id?: string
          starts_on: string
        }
        Update: {
          chapter_id?: string
          confirmed?: boolean
          created_at?: string
          ends_on?: string
          id?: string
          starts_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_periods_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_records: {
        Row: {
          amount_cents: number | null
          created_at: string
          id: string
          membership_id: string | null
          method: string | null
          note: string | null
          paid_on: string
          recorded_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number | null
          created_at?: string
          id?: string
          membership_id?: string | null
          method?: string | null
          note?: string | null
          paid_on?: string
          recorded_by?: string | null
          user_id: string
        }
        Update: {
          amount_cents?: number | null
          created_at?: string
          id?: string
          membership_id?: string | null
          method?: string | null
          note?: string | null
          paid_on?: string
          recorded_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_records_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "chapter_memberships"
            referencedColumns: ["id"]
          },
        ]
      }
      poll_options: {
        Row: {
          id: string
          label: string
          poll_id: string
          position: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          label: string
          poll_id: string
          position?: number
        }
        Update: {
          id?: string
          label?: string
          poll_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "poll_options_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "polls"
            referencedColumns: ["id"]
          },
        ]
      }
      poll_votes: {
        Row: {
          created_at: string
          id: string
          option_id: string
          poll_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          option_id: string
          poll_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          option_id?: string
          poll_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "poll_votes_option_id_fkey"
            columns: ["option_id"]
            isOneToOne: false
            referencedRelation: "poll_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "polls"
            referencedColumns: ["id"]
          },
        ]
      }
      polls: {
        Row: {
          allow_multiple: boolean
          announcement_id: string | null
          anonymous: boolean
          chapter_id: string | null
          closes_at: string | null
          created_at: string
          created_by: string
          id: string
          is_demo: boolean
          question: string
        }
        ComputedFields: never
        Insert: {
          allow_multiple?: boolean
          announcement_id?: string | null
          anonymous?: boolean
          chapter_id?: string | null
          closes_at?: string | null
          created_at?: string
          created_by: string
          id?: string
          is_demo?: boolean
          question: string
        }
        Update: {
          allow_multiple?: boolean
          announcement_id?: string | null
          anonymous?: boolean
          chapter_id?: string | null
          closes_at?: string | null
          created_at?: string
          created_by?: string
          id?: string
          is_demo?: boolean
          question?: string
        }
        Relationships: [
          {
            foreignKeyName: "polls_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "polls_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          about_me: string | null
          ideal_referral: string | null
          referral_partners: string | null
          service_area: string | null
          business_description: string | null
          business_name: string | null
          can_help_with: string | null
          created_at: string
          current_goals: string | null
          email: string | null
          expertise: string[]
          facebook_url: string | null
          full_name: string | null
          hide_email: boolean
          hide_phone: boolean
          id: string
          industry_id: string | null
          instagram_url: string | null
          is_demo: boolean
          is_former_member: boolean
          last_seen_at: string | null
          linkedin_url: string | null
          need_help_with: string | null
          other_url: string | null
          phone: string | null
          preferred_contact: string | null
          tiktok_url: string | null
          title: string | null
          updated_at: string
          website: string | null
          x_url: string | null
          youtube_url: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          about_me?: string | null
          ideal_referral?: string | null
          referral_partners?: string | null
          service_area?: string | null
          business_description?: string | null
          business_name?: string | null
          can_help_with?: string | null
          created_at?: string
          current_goals?: string | null
          email?: string | null
          expertise?: string[]
          facebook_url?: string | null
          full_name?: string | null
          hide_email?: boolean
          hide_phone?: boolean
          id: string
          industry_id?: string | null
          instagram_url?: string | null
          is_demo?: boolean
          is_former_member?: boolean
          last_seen_at?: string | null
          linkedin_url?: string | null
          need_help_with?: string | null
          other_url?: string | null
          phone?: string | null
          preferred_contact?: string | null
          tiktok_url?: string | null
          title?: string | null
          updated_at?: string
          website?: string | null
          x_url?: string | null
          youtube_url?: string | null
        }
        Update: {
          avatar_path?: string | null
          about_me?: string | null
          ideal_referral?: string | null
          referral_partners?: string | null
          service_area?: string | null
          business_description?: string | null
          business_name?: string | null
          can_help_with?: string | null
          created_at?: string
          current_goals?: string | null
          email?: string | null
          expertise?: string[]
          facebook_url?: string | null
          full_name?: string | null
          hide_email?: boolean
          hide_phone?: boolean
          id?: string
          industry_id?: string | null
          instagram_url?: string | null
          is_demo?: boolean
          is_former_member?: boolean
          last_seen_at?: string | null
          linkedin_url?: string | null
          need_help_with?: string | null
          other_url?: string | null
          phone?: string | null
          preferred_contact?: string | null
          tiktok_url?: string | null
          title?: string | null
          updated_at?: string
          website?: string | null
          x_url?: string | null
          youtube_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_industry_id_fkey"
            columns: ["industry_id"]
            isOneToOne: false
            referencedRelation: "industries"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_notes: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          referral_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          referral_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          referral_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_notes_referral_id_fkey"
            columns: ["referral_id"]
            isOneToOne: false
            referencedRelation: "referrals"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          chapter_id: string | null
          client_contact: string | null
          client_name: string | null
          created_at: string
          deal_value_cents: number | null
          giver_id: string
          id: string
          kind: string
          last_activity_at: string
          receiver_id: string
          status: Database["public"]["Enums"]["referral_status"]
          summary: string
        }
        ComputedFields: never
        Insert: {
          chapter_id?: string | null
          client_contact?: string | null
          client_name?: string | null
          created_at?: string
          deal_value_cents?: number | null
          giver_id: string
          id?: string
          kind?: string
          last_activity_at?: string
          receiver_id: string
          status?: Database["public"]["Enums"]["referral_status"]
          summary: string
        }
        Update: {
          chapter_id?: string | null
          client_contact?: string | null
          client_name?: string | null
          created_at?: string
          deal_value_cents?: number | null
          giver_id?: string
          id?: string
          kind?: string
          last_activity_at?: string
          receiver_id?: string
          status?: Database["public"]["Enums"]["referral_status"]
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          action_taken: string | null
          created_at: string
          id: string
          reason: string
          reporter_id: string
          resolved_by: string | null
          status: Database["public"]["Enums"]["report_status"]
          target_id: string | null
          target_type: string
        }
        ComputedFields: never
        Insert: {
          action_taken?: string | null
          created_at?: string
          id?: string
          reason: string
          reporter_id: string
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          target_id?: string | null
          target_type: string
        }
        Update: {
          action_taken?: string | null
          created_at?: string
          id?: string
          reason?: string
          reporter_id?: string
          resolved_by?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          target_id?: string | null
          target_type?: string
        }
        Relationships: []
      }
      resources: {
        Row: {
          category: string | null
          chapter_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          kind: string
          storage_path: string | null
          title: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          chapter_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          kind?: string
          storage_path?: string | null
          title: string
          url?: string | null
        }
        Update: {
          category?: string | null
          chapter_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          kind?: string
          storage_path?: string | null
          title?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "resources_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      seat_waitlist: {
        Row: {
          application_id: string
          chapter_id: string
          created_at: string
          flagged: boolean
          id: string
          industry_id: string
          position: number
        }
        ComputedFields: never
        Insert: {
          application_id: string
          chapter_id: string
          created_at?: string
          flagged?: boolean
          id?: string
          industry_id: string
          position: number
        }
        Update: {
          application_id?: string
          chapter_id?: string
          created_at?: string
          flagged?: boolean
          id?: string
          industry_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "seat_waitlist_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: true
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seat_waitlist_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seat_waitlist_industry_id_fkey"
            columns: ["industry_id"]
            isOneToOne: false
            referencedRelation: "industries"
            referencedColumns: ["id"]
          },
        ]
      }
      standards_acceptances: {
        Row: {
          accepted_at: string
          document_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          document_id: string
          id?: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          document_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "standards_acceptances_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "standards_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      standards_documents: {
        Row: {
          body: string
          id: string
          kind: Database["public"]["Enums"]["standards_kind"]
          published_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          body: string
          id?: string
          kind: Database["public"]["Enums"]["standards_kind"]
          published_at?: string
          version: number
        }
        Update: {
          body?: string
          id?: string
          kind?: Database["public"]["Enums"]["standards_kind"]
          published_at?: string
          version?: number
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_application_note: {
        Args: { _application: string; _body: string }
        Returns: undefined
      }
      add_follow_up_note: {
        Args: {
          _chapter: string
          _date: string
          _member: string
          _note: string
          _outcome: string
        }
        Returns: undefined
      }
      admin_assign_member: {
        Args: { _chapter: string; _industry: string; _user: string }
        Returns: string
      }
      admin_assign_open_member: {
        Args: { _chapter: string; _industry: string; _user: string }
        Returns: string
      }
      admin_audit: {
        Args: {
          _action: string
          _details?: Json
          _target_id: string
          _target_type: string
        }
        Returns: undefined
      }
      admin_engagement: {
        Args: { _chapter: string }
        Returns: {
          checkins_completed: number
          hot_seats_taken: number
          last_sign_in_at: string
          meetings_attended: number
          missed_checkins_streak: number
          missed_meetings_streak: number
          open_action_steps: number
          user_id: string
        }[]
      }
      admin_move_member: {
        Args: { _membership: string; _to_chapter: string; _to_industry: string }
        Returns: string
      }
      admin_record_payment: {
        Args: {
          _amount_cents: number
          _membership: string
          _method: string
          _note: string
          _paid_on: string
        }
        Returns: undefined
      }
      admin_remove_member: {
        Args: { _membership: string; _reason: string }
        Returns: undefined
      }
      admin_set_membership: {
        Args: {
          _membership: string
          _status: Database["public"]["Enums"]["membership_status"]
        }
        Returns: undefined
      }
      admin_set_payment: {
        Args: {
          _membership: string
          _renewal: string
          _status: Database["public"]["Enums"]["payment_status"]
        }
        Returns: undefined
      }
      admin_set_role: {
        Args: {
          _assign: boolean
          _chapter?: string
          _role: Database["public"]["Enums"]["app_role"]
          _user: string
        }
        Returns: undefined
      }
      admin_update_report: {
        Args: {
          _action: string
          _member?: string
          _report: string
          _status: Database["public"]["Enums"]["report_status"]
        }
        Returns: undefined
      }
      application_chapter_options: {
        Args: Record<PropertyKey, never>
        Returns: {
          area_served: string
          id: string
          name: string
          status: Database["public"]["Enums"]["chapter_status"]
        }[]
      }
      assert_admin: { Args: Record<PropertyKey, never>; Returns: undefined }
      assert_chapter_manager: { Args: { _chapter: string }; Returns: undefined }
      assign_member_to_seat: {
        Args: {
          _application?: string
          _chapter: string
          _industry: string
          _user: string
        }
        Returns: string
      }
      can_access_chapter: {
        Args: { _chapter: string; _uid: string }
        Returns: boolean
      }
      can_read_conversation: {
        Args: { _conv: string; _uid: string }
        Returns: boolean
      }
      can_view_announcement: {
        Args: { _a: string; _uid: string }
        Returns: boolean
      }
      can_view_event: {
        Args: { _event: string; _uid: string }
        Returns: boolean
      }
      can_view_owned: {
        Args: {
          _owner: string
          _viewer: string
          _vis: Database["public"]["Enums"]["visibility"]
        }
        Returns: boolean
      }
      can_view_poll: { Args: { _p: string; _uid: string }; Returns: boolean }
      can_write_conversation: {
        Args: { _conv: string; _uid: string }
        Returns: boolean
      }
      chapter_directory: {
        Args: { _chapter: string }
        Returns: {
          avatar_path: string
          business_name: string
          can_help_with: string
          email: string
          expertise: string[]
          full_name: string
          id: string
          industry: string
          is_former_member: boolean
          is_leader: boolean
          phone: string
          title: string
        }[]
      }
      confirm_partner_period: { Args: { _period: string }; Returns: undefined }
      conversation_in_setup: {
        Args: { _conv: string; _uid: string }
        Returns: boolean
      }
      create_partner_period: {
        Args: {
          _chapter: string
          _ends: string
          _groups: Json
          _starts: string
        }
        Returns: string
      }
      delete_former_member_personal_data: {
        Args: { _user: string }
        Returns: undefined
      }
      export_former_member_data: { Args: { _user: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      in_pairing: { Args: { _pairing: string; _uid: string }; Returns: boolean }
      is_active_partner: { Args: { _a: string; _b: string }; Returns: boolean }
      is_admin: { Args: { _uid: string }; Returns: boolean }
      is_chapter_leader: {
        Args: { _chapter: string; _uid: string }
        Returns: boolean
      }
      is_chapter_member: {
        Args: { _chapter: string; _uid: string }
        Returns: boolean
      }
      leads_member: {
        Args: { _leader: string; _member: string }
        Returns: boolean
      }
      mark_event_attendance: {
        Args: {
          _event: string
          _status: Database["public"]["Enums"]["attendance_status"]
          _user: string
        }
        Returns: undefined
      }
      publish_standard: {
        Args: {
          _body: string
          _kind: Database["public"]["Enums"]["standards_kind"]
        }
        Returns: string
      }
      remove_demo_data: { Args: Record<PropertyKey, never>; Returns: undefined }
      resolve_member_industry: {
        Args: { _chapter: string; _industry?: string; _name?: string }
        Returns: string
      }
      review_application: {
        Args: {
          _application: string
          _decision: Database["public"]["Enums"]["application_status"]
          _note?: string
        }
        Returns: undefined
      }
      save_chapter: {
        Args: {
          _area: string
          _billing_period: string
          _capacity: number
          _id: string
          _location: string
          _name: string
          _price_cents: number
          _schedule: string
          _status: Database["public"]["Enums"]["chapter_status"]
          _timezone: string
        }
        Returns: string
      }
      save_email_template: {
        Args: { _body: string; _key: string; _subject: string }
        Returns: undefined
      }
      save_follow_up_settings: {
        Args: {
          _days_without_signin: number
          _missed_checkins: number
          _missed_meetings: number
        }
        Returns: undefined
      }
      save_industry: {
        Args: { _id: string; _merged_into?: string; _name: string }
        Returns: string
      }
      set_industry_seat: {
        Args: {
          _application?: string
          _seat: string
          _status: Database["public"]["Enums"]["seat_status"]
          _until?: string
        }
        Returns: undefined
      }
      shares_chapter: { Args: { _a: string; _b: string }; Returns: boolean }
    }
    Enums: {
      app_role: "applicant" | "member" | "chapter_leader" | "epn_admin"
      application_status:
        | "under_review"
        | "more_info"
        | "waitlisted"
        | "approved"
        | "declined"
      attendance_status: "present" | "absent" | "excused"
      chapter_status: "forming" | "open" | "full" | "paused"
      conversation_kind: "chapter" | "direct" | "group" | "partner"
      event_type: "mastermind" | "retreat" | "workshop" | "social"
      goal_status: "on_track" | "at_risk" | "done" | "dropped"
      help_status: "open" | "in_progress" | "resolved"
      help_type: "challenge" | "introduction" | "recommendation"
      hot_seat_status: "requested" | "confirmed" | "completed" | "withdrawn"
      membership_status: "active" | "paused" | "ended"
      notify_level: "all" | "mentions" | "muted"
      payment_status:
        | "active"
        | "past_due"
        | "canceled"
        | "paused"
        | "complimentary"
      referral_status:
        | "shared"
        | "accepted"
        | "declined"
        | "contacted"
        | "in_conversation"
        | "closed"
        | "did_not_proceed"
      report_status: "new" | "reviewing" | "resolved"
      rsvp_status: "going" | "maybe" | "not_going"
      seat_status: "open" | "reserved" | "occupied"
      standards_kind: "confidentiality" | "community"
      step_status: "open" | "done" | "missed"
      visibility: "only_me" | "partner" | "chapter"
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
      app_role: ["applicant", "member", "chapter_leader", "epn_admin"],
      application_status: [
        "under_review",
        "more_info",
        "waitlisted",
        "approved",
        "declined",
      ],
      attendance_status: ["present", "absent", "excused"],
      chapter_status: ["forming", "open", "full", "paused"],
      conversation_kind: ["chapter", "direct", "group", "partner"],
      event_type: ["mastermind", "retreat", "workshop", "social"],
      goal_status: ["on_track", "at_risk", "done", "dropped"],
      help_status: ["open", "in_progress", "resolved"],
      help_type: ["challenge", "introduction", "recommendation"],
      hot_seat_status: ["requested", "confirmed", "completed", "withdrawn"],
      membership_status: ["active", "paused", "ended"],
      notify_level: ["all", "mentions", "muted"],
      payment_status: [
        "active",
        "past_due",
        "canceled",
        "paused",
        "complimentary",
      ],
      referral_status: [
        "shared",
        "accepted",
        "declined",
        "contacted",
        "in_conversation",
        "closed",
        "did_not_proceed",
      ],
      report_status: ["new", "reviewing", "resolved"],
      rsvp_status: ["going", "maybe", "not_going"],
      seat_status: ["open", "reserved", "occupied"],
      standards_kind: ["confidentiality", "community"],
      step_status: ["open", "done", "missed"],
      visibility: ["only_me", "partner", "chapter"],
    },
  },
} as const
