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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admin_gallery: {
        Row: {
          created_at: string
          id: string
          size_bytes: number | null
          url: string
        }
        Insert: {
          created_at?: string
          id?: string
          size_bytes?: number | null
          url: string
        }
        Update: {
          created_at?: string
          id?: string
          size_bytes?: number | null
          url?: string
        }
        Relationships: []
      }
      admin_profile: {
        Row: {
          bio: string | null
          brand_name: string
          elevenlabs_api_key: string | null
          email: string | null
          formatting_config: Json
          github: string | null
          id: string
          linkedin: string | null
          location: string | null
          name: string
          profession: string | null
          profile_picture_url: string | null
          skills: Json
          updated_at: string
          website: string | null
        }
        Insert: {
          bio?: string | null
          brand_name?: string
          elevenlabs_api_key?: string | null
          email?: string | null
          formatting_config?: Json
          github?: string | null
          id?: string
          linkedin?: string | null
          location?: string | null
          name?: string
          profession?: string | null
          profile_picture_url?: string | null
          skills?: Json
          updated_at?: string
          website?: string | null
        }
        Update: {
          bio?: string | null
          brand_name?: string
          elevenlabs_api_key?: string | null
          email?: string | null
          formatting_config?: Json
          github?: string | null
          id?: string
          linkedin?: string | null
          location?: string | null
          name?: string
          profession?: string | null
          profile_picture_url?: string | null
          skills?: Json
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      api_providers: {
        Row: {
          api_key: string
          created_at: string
          display_name: string
          endpoint_url: string
          id: string
          is_active: boolean
          last_status: string | null
          last_used_at: string | null
          model_name: string
          priority_order: number
          provider_type: string
        }
        Insert: {
          api_key: string
          created_at?: string
          display_name: string
          endpoint_url: string
          id?: string
          is_active?: boolean
          last_status?: string | null
          last_used_at?: string | null
          model_name: string
          priority_order?: number
          provider_type: string
        }
        Update: {
          api_key?: string
          created_at?: string
          display_name?: string
          endpoint_url?: string
          id?: string
          is_active?: boolean
          last_status?: string | null
          last_used_at?: string | null
          model_name?: string
          priority_order?: number
          provider_type?: string
        }
        Relationships: []
      }
      app_notifications: {
        Row: {
          auto_dismiss: boolean
          auto_dismiss_seconds: number
          created_at: string
          delay_seconds: number
          frequency: string
          icon: string
          id: string
          is_active: boolean
          message: string
          style: string
          target_guest: string | null
          title: string
          updated_at: string
        }
        Insert: {
          auto_dismiss?: boolean
          auto_dismiss_seconds?: number
          created_at?: string
          delay_seconds?: number
          frequency?: string
          icon?: string
          id?: string
          is_active?: boolean
          message: string
          style?: string
          target_guest?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          auto_dismiss?: boolean
          auto_dismiss_seconds?: number
          created_at?: string
          delay_seconds?: number
          frequency?: string
          icon?: string
          id?: string
          is_active?: boolean
          message?: string
          style?: string
          target_guest?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      chat_sessions: {
        Row: {
          ai_enabled: boolean
          first_seen: string
          guest_id: string
          id: string
          is_blocked: boolean
          last_active: string
          total_messages: number
        }
        Insert: {
          ai_enabled?: boolean
          first_seen?: string
          guest_id: string
          id?: string
          is_blocked?: boolean
          last_active?: string
          total_messages?: number
        }
        Update: {
          ai_enabled?: boolean
          first_seen?: string
          guest_id?: string
          id?: string
          is_blocked?: boolean
          last_active?: string
          total_messages?: number
        }
        Relationships: []
      }
      message_feedback: {
        Row: {
          created_at: string
          guest_id: string
          id: string
          is_positive: boolean
          message_id: string
        }
        Insert: {
          created_at?: string
          guest_id: string
          id?: string
          is_positive: boolean
          message_id: string
        }
        Update: {
          created_at?: string
          guest_id?: string
          id?: string
          is_positive?: boolean
          message_id?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          content: string
          created_at: string
          id: string
          provider_used: string | null
          role: Database["public"]["Enums"]["message_role"]
          session_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          provider_used?: string | null
          role: Database["public"]["Enums"]["message_role"]
          session_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          provider_used?: string | null
          role?: Database["public"]["Enums"]["message_role"]
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      user_profiles: {
        Row: {
          age: string | null
          avatar_url: string | null
          bio: string | null
          created_at: string
          guest_id: string
          id: string
          interests: string[]
          location: string | null
          name: string | null
          updated_at: string
        }
        Insert: {
          age?: string | null
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          guest_id: string
          id?: string
          interests?: string[]
          location?: string | null
          name?: string | null
          updated_at?: string
        }
        Update: {
          age?: string | null
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          guest_id?: string
          id?: string
          interests?: string[]
          location?: string | null
          name?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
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
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin"
      message_role: "user" | "assistant" | "admin"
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
      app_role: ["admin"],
      message_role: ["user", "assistant", "admin"],
    },
  },
} as const
