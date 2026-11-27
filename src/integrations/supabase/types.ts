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
      activity_submissions: {
        Row: {
          activity_id: string
          body: string
          feedback: string | null
          feedback_at: string | null
          feedback_by: string | null
          id: string
          student_id: string
          submitted_at: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          activity_id: string
          body: string
          feedback?: string | null
          feedback_at?: string | null
          feedback_by?: string | null
          id?: string
          student_id: string
          submitted_at?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          activity_id?: string
          body?: string
          feedback?: string | null
          feedback_at?: string | null
          feedback_by?: string | null
          id?: string
          student_id?: string
          submitted_at?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_submissions_activity_id_workspace_id_fkey"
            columns: ["activity_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "lesson_activities"
            referencedColumns: ["id", "workspace_id"]
          },
        ]
      }
      agent_quotas: {
        Row: {
          period_start: string
          runs_limit: number
          runs_used: number
          workspace_id: string
        }
        Insert: {
          period_start?: string
          runs_limit?: number
          runs_used?: number
          workspace_id: string
        }
        Update: {
          period_start?: string
          runs_limit?: number
          runs_used?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_quotas_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_runs: {
        Row: {
          agent_key: string
          approved_at: string | null
          approved_by: string | null
          approved_version: number | null
          attempts: number
          briefing: string
          client_request_id: string
          created_at: string
          document_ids: string[]
          error: string | null
          finished_at: string | null
          id: string
          lease_until: string | null
          max_attempts: number
          model: string | null
          project_id: string
          requested_by: string
          result: Json | null
          result_version: number
          started_at: string | null
          status: string
          workspace_id: string
        }
        Insert: {
          agent_key?: string
          approved_at?: string | null
          approved_by?: string | null
          approved_version?: number | null
          attempts?: number
          briefing: string
          client_request_id: string
          created_at?: string
          document_ids?: string[]
          error?: string | null
          finished_at?: string | null
          id?: string
          lease_until?: string | null
          max_attempts?: number
          model?: string | null
          project_id: string
          requested_by: string
          result?: Json | null
          result_version?: number
          started_at?: string | null
          status?: string
          workspace_id: string
        }
        Update: {
          agent_key?: string
          approved_at?: string | null
          approved_by?: string | null
          approved_version?: number | null
          attempts?: number
          briefing?: string
          client_request_id?: string
          created_at?: string
          document_ids?: string[]
          error?: string | null
          finished_at?: string | null
          id?: string
          lease_until?: string | null
          max_attempts?: number
          model?: string | null
          project_id?: string
          requested_by?: string
          result?: Json | null
          result_version?: number
          started_at?: string | null
          status?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_runs_project_id_workspace_id_fkey"
            columns: ["project_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id", "workspace_id"]
          },
        ]
      }
      agent_usage: {
        Row: {
          attempt: number
          created_at: string
          duration_ms: number
          id: string
          input_tokens: number
          model: string
          outcome: string
          output_tokens: number
          run_id: string
          user_id: string
          workspace_id: string
        }
        Insert: {
          attempt: number
          created_at?: string
          duration_ms?: number
          id?: string
          input_tokens?: number
          model: string
          outcome: string
          output_tokens?: number
          run_id: string
          user_id: string
          workspace_id: string
        }
        Update: {
          attempt?: number
          created_at?: string
          duration_ms?: number
          id?: string
          input_tokens?: number
          model?: string
          outcome?: string
          output_tokens?: number
          run_id?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_usage_run_id_workspace_id_fkey"
            columns: ["run_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "agent_runs"
            referencedColumns: ["id", "workspace_id"]
          },
        ]
      }
      chat_channels: {
        Row: {
          created_at: string
          id: string
          key: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          key: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_channels_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      class_members: {
        Row: {
          class_id: string
          created_at: string
          id: string
          role: string
          user_id: string
          workspace_id: string
        }
        Insert: {
          class_id: string
          created_at?: string
          id?: string
          role: string
          user_id: string
          workspace_id: string
        }
        Update: {
          class_id?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_members_class_id_workspace_id_fkey"
            columns: ["class_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id", "workspace_id"]
          },
        ]
      }
      classes: {
        Row: {
          course_id: string
          created_at: string
          created_by: string
          id: string
          name: string
          time_zone: string
          workspace_id: string
        }
        Insert: {
          course_id: string
          created_at?: string
          created_by: string
          id?: string
          name: string
          time_zone?: string
          workspace_id: string
        }
        Update: {
          course_id?: string
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          time_zone?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "classes_course_id_workspace_id_fkey"
            columns: ["course_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id", "workspace_id"]
          },
        ]
      }
      courses: {
        Row: {
          created_at: string
          created_by: string
          description: string
          id: string
          title: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          description?: string
          id?: string
          title: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          title?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "courses_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          created_at: string
          created_by: string
          email: string
          expires_at: string
          id: string
          max_uses: number
          revoked_at: string | null
          role: Database["public"]["Enums"]["workspace_role"]
          token_hash: string
          use_count: number
          workspace_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          email: string
          expires_at: string
          id?: string
          max_uses?: number
          revoked_at?: string | null
          role: Database["public"]["Enums"]["workspace_role"]
          token_hash: string
          use_count?: number
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          email?: string
          expires_at?: string
          id?: string
          max_uses?: number
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["workspace_role"]
          token_hash?: string
          use_count?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_activities: {
        Row: {
          created_at: string
          created_by: string
          id: string
          lesson_id: string
          prompt: string
          released_at: string | null
          workspace_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          lesson_id: string
          prompt: string
          released_at?: string | null
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          lesson_id?: string
          prompt?: string
          released_at?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_activities_lesson_id_workspace_id_fkey"
            columns: ["lesson_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id", "workspace_id"]
          },
        ]
      }
      lesson_attendance: {
        Row: {
          admitted_at: string | null
          id: string
          invited_by: string | null
          last_seen_at: string
          lesson_id: string
          requested_at: string | null
          status: string
          user_id: string
          workspace_id: string
        }
        Insert: {
          admitted_at?: string | null
          id?: string
          invited_by?: string | null
          last_seen_at?: string
          lesson_id: string
          requested_at?: string | null
          status: string
          user_id: string
          workspace_id: string
        }
        Update: {
          admitted_at?: string | null
          id?: string
          invited_by?: string | null
          last_seen_at?: string
          lesson_id?: string
          requested_at?: string | null
          status?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_attendance_lesson_id_workspace_id_fkey"
            columns: ["lesson_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id", "workspace_id"]
          },
        ]
      }
      lesson_materials: {
        Row: {
          body: string
          created_at: string
          created_by: string
          id: string
          lesson_id: string
          released_at: string | null
          title: string
          workspace_id: string
        }
        Insert: {
          body: string
          created_at?: string
          created_by: string
          id?: string
          lesson_id: string
          released_at?: string | null
          title: string
          workspace_id: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string
          id?: string
          lesson_id?: string
          released_at?: string | null
          title?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_materials_lesson_id_workspace_id_fkey"
            columns: ["lesson_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id", "workspace_id"]
          },
        ]
      }
      lessons: {
        Row: {
          admission_mode: string
          class_id: string
          created_at: string
          created_by: string
          description: string
          ended_at: string | null
          ends_at: string | null
          id: string
          late_join: boolean
          live_at: string | null
          opened_at: string | null
          starts_at: string | null
          status: string
          status_changed_by: string | null
          title: string
          workspace_id: string
        }
        Insert: {
          admission_mode?: string
          class_id: string
          created_at?: string
          created_by: string
          description?: string
          ended_at?: string | null
          ends_at?: string | null
          id?: string
          late_join?: boolean
          live_at?: string | null
          opened_at?: string | null
          starts_at?: string | null
          status?: string
          status_changed_by?: string | null
          title: string
          workspace_id: string
        }
        Update: {
          admission_mode?: string
          class_id?: string
          created_at?: string
          created_by?: string
          description?: string
          ended_at?: string | null
          ends_at?: string | null
          id?: string
          late_join?: boolean
          live_at?: string | null
          opened_at?: string | null
          starts_at?: string | null
          status?: string
          status_changed_by?: string | null
          title?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lessons_class_id_workspace_id_fkey"
            columns: ["class_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id", "workspace_id"]
          },
        ]
      }
      memberships: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["workspace_role"]
          user_id: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["workspace_role"]
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["workspace_role"]
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          author_id: string
          body: string
          channel_id: string
          client_id: string
          created_at: string
          id: string
          workspace_id: string
        }
        Insert: {
          author_id?: string
          body: string
          channel_id: string
          client_id: string
          created_at?: string
          id?: string
          workspace_id: string
        }
        Update: {
          author_id?: string
          body?: string
          channel_id?: string
          client_id?: string
          created_at?: string
          id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_channel_id_workspace_id_fkey"
            columns: ["channel_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "chat_channels"
            referencedColumns: ["id", "workspace_id"]
          },
        ]
      }
      profiles: {
        Row: {
          appearance_key: string
          created_at: string
          display_name: string
          id: string
          updated_at: string
        }
        Insert: {
          appearance_key?: string
          created_at?: string
          display_name: string
          id: string
          updated_at?: string
        }
        Update: {
          appearance_key?: string
          created_at?: string
          display_name?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      project_documents: {
        Row: {
          body: string
          created_at: string
          created_by: string
          id: string
          project_id: string
          title: string
          workspace_id: string
        }
        Insert: {
          body: string
          created_at?: string
          created_by: string
          id?: string
          project_id: string
          title: string
          workspace_id: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string
          id?: string
          project_id?: string
          title?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_documents_project_id_workspace_id_fkey"
            columns: ["project_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id", "workspace_id"]
          },
        ]
      }
      projects: {
        Row: {
          created_at: string
          created_by: string
          id: string
          name: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          name: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assignee_id: string | null
          created_at: string
          created_by: string
          description: string
          due_date: string | null
          id: string
          project_id: string
          source_item_key: string | null
          source_run_id: string | null
          status: string
          title: string
          workspace_id: string
        }
        Insert: {
          assignee_id?: string | null
          created_at?: string
          created_by: string
          description?: string
          due_date?: string | null
          id?: string
          project_id: string
          source_item_key?: string | null
          source_run_id?: string | null
          status?: string
          title: string
          workspace_id: string
        }
        Update: {
          assignee_id?: string | null
          created_at?: string
          created_by?: string
          description?: string
          due_date?: string | null
          id?: string
          project_id?: string
          source_item_key?: string | null
          source_run_id?: string | null
          status?: string
          title?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_project_id_workspace_id_fkey"
            columns: ["project_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id", "workspace_id"]
          },
          {
            foreignKeyName: "tasks_source_run_id_workspace_id_fkey"
            columns: ["source_run_id", "workspace_id"]
            isOneToOne: false
            referencedRelation: "agent_runs"
            referencedColumns: ["id", "workspace_id"]
          },
        ]
      }
      workspaces: {
        Row: {
          created_at: string
          created_by: string
          id: string
          name: string
          time_zone: string
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          name: string
          time_zone?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          time_zone?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_invitation: { Args: { _token: string }; Returns: string }
      add_lesson_activity: {
        Args: { _lesson: string; _prompt: string }
        Returns: string
      }
      add_lesson_material: {
        Args: { _body: string; _lesson: string; _title: string }
        Returns: string
      }
      add_project_document: {
        Args: { _body: string; _project: string; _title: string }
        Returns: string
      }
      approve_agent_run: {
        Args: { _items: Json; _run: string; _version: number }
        Returns: number
      }
      can_access_realtime_topic: { Args: { _topic: string }; Returns: boolean }
      can_see_course: { Args: { _course: string }; Returns: boolean }
      cancel_agent_run: { Args: { _run: string }; Returns: undefined }
      claim_agent_run: {
        Args: { _lease_seconds: number; _run: string }
        Returns: {
          agent_key: string
          approved_at: string | null
          approved_by: string | null
          approved_version: number | null
          attempts: number
          briefing: string
          client_request_id: string
          created_at: string
          document_ids: string[]
          error: string | null
          finished_at: string | null
          id: string
          lease_until: string | null
          max_attempts: number
          model: string | null
          project_id: string
          requested_by: string
          result: Json | null
          result_version: number
          started_at: string | null
          status: string
          workspace_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "agent_runs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      class_role_of: { Args: { _class: string }; Returns: string }
      complete_agent_run: {
        Args: {
          _attempt: number
          _in: number
          _model: string
          _ms: number
          _out: number
          _result: Json
          _run: string
        }
        Returns: boolean
      }
      create_class: {
        Args: { _course: string; _name: string; _time_zone: string }
        Returns: string
      }
      create_course: {
        Args: { _description: string; _title: string; _ws: string }
        Returns: string
      }
      create_invitation: {
        Args: {
          _email: string
          _role: Database["public"]["Enums"]["workspace_role"]
          _ttl_hours?: number
          _ws: string
        }
        Returns: {
          invitation_id: string
          token: string
        }[]
      }
      create_lesson: {
        Args: {
          _class: string
          _description: string
          _ends: string
          _starts: string
          _title: string
        }
        Returns: string
      }
      create_project: { Args: { _name: string; _ws: string }; Returns: string }
      create_task: {
        Args: {
          _assignee: string
          _due: string
          _project: string
          _title: string
        }
        Returns: string
      }
      create_workspace: { Args: { _name: string }; Returns: string }
      enqueue_project_agent_run: {
        Args: {
          _briefing: string
          _client_request_id: string
          _document_ids: string[]
          _project: string
        }
        Returns: string
      }
      fail_agent_run: {
        Args: {
          _attempt: number
          _error: string
          _in: number
          _model: string
          _ms: number
          _out: number
          _retryable: boolean
          _run: string
        }
        Returns: string
      }
      get_workspace_context: {
        Args: { _ws: string }
        Returns: {
          name: string
          office_channel_id: string
          role: Database["public"]["Enums"]["workspace_role"]
          time_zone: string
          workspace_id: string
        }[]
      }
      give_submission_feedback: {
        Args: { _feedback: string; _submission: string }
        Returns: undefined
      }
      is_workspace_admin: { Args: { _ws: string }; Returns: boolean }
      is_workspace_member: { Args: { _ws: string }; Returns: boolean }
      is_workspace_worker: { Args: { _ws: string }; Returns: boolean }
      leave_workspace: { Args: { _ws: string }; Returns: undefined }
      lesson_call_access: {
        Args: { _lesson: string }
        Returns: {
          allowed: boolean
          class_role: string
          reason: string
          workspace_id: string
        }[]
      }
      lesson_class_role: { Args: { _lesson: string }; Returns: string }
      remove_class_member: {
        Args: { _class: string; _user: string }
        Returns: undefined
      }
      remove_member: { Args: { _membership_id: string }; Returns: undefined }
      request_lesson_entry: { Args: { _lesson: string }; Returns: string }
      revoke_invitation: {
        Args: { _invitation_id: string }
        Returns: undefined
      }
      send_message: {
        Args: { _body: string; _channel_id: string; _client_id: string }
        Returns: {
          author_id: string
          body: string
          channel_id: string
          client_id: string
          created_at: string
          id: string
          workspace_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "messages"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      set_class_member: {
        Args: { _class: string; _role: string; _user: string }
        Returns: string
      }
      set_content_released: {
        Args: { _id: string; _kind: string; _released: boolean }
        Returns: undefined
      }
      set_lesson_admission: {
        Args: { _lesson: string; _status: string; _user: string }
        Returns: undefined
      }
      set_lesson_status: {
        Args: { _lesson: string; _to: string }
        Returns: string
      }
      set_member_role: {
        Args: {
          _membership_id: string
          _role: Database["public"]["Enums"]["workspace_role"]
        }
        Returns: undefined
      }
      set_task_status: {
        Args: { _status: string; _task: string }
        Returns: undefined
      }
      shares_workspace: { Args: { _other: string }; Returns: boolean }
      student_sees_lesson: { Args: { _lesson: string }; Returns: boolean }
      submit_activity_answer: {
        Args: { _activity: string; _body: string }
        Returns: string
      }
      update_lesson_settings: {
        Args: {
          _admission: string
          _ends: string
          _late_join: boolean
          _lesson: string
          _starts: string
        }
        Returns: undefined
      }
      workspace_role_of: {
        Args: { _ws: string }
        Returns: Database["public"]["Enums"]["workspace_role"]
      }
    }
    Enums: {
      workspace_role: "owner" | "admin" | "member" | "guest"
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
      workspace_role: ["owner", "admin", "member", "guest"],
    },
  },
} as const
