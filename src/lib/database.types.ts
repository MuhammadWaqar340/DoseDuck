// Database types for the DoseDuck schema in supabase/migrations.
// Regenerate after schema changes with:
//   npx supabase gen types typescript --project-id uzxycbflostjnrjqutqw > src/lib/database.types.ts

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type DoseyTone = 'cheerful' | 'calm' | 'strict';
export type VoiceMode = 'dosey' | 'own_first' | 'silent';
export type MedicineForm =
  | 'tablet'
  | 'capsule'
  | 'syrup'
  | 'injection'
  | 'inhaler'
  | 'drops'
  | 'cream'
  | 'other';
export type DoseStatus = 'taken' | 'skipped' | 'missed';
export type DuckLanguage = 'en' | 'ur' | 'hi' | 'ar' | 'es';
export type FlockShare = 'missed_only' | 'full';

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          duck_name: string;
          tone: DoseyTone;
          language: DuckLanguage;
          voice_mode: VoiceMode;
          snooze_minutes: number;
          caregiver_alert_minutes: number;
          time_zone: string | null;
          trial_started_at: string;
          purchased_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          duck_name?: string;
          tone?: DoseyTone;
          language?: DuckLanguage;
          voice_mode?: VoiceMode;
          snooze_minutes?: number;
        };
        Update: {
          caregiver_alert_minutes?: number;
          time_zone?: string | null;
          display_name?: string | null;
          duck_name?: string;
          tone?: DoseyTone;
          language?: DuckLanguage;
          voice_mode?: VoiceMode;
          snooze_minutes?: number;
        };
        Relationships: [];
      };
      medicines: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          strength: string | null;
          form: MedicineForm;
          dose_amount: string;
          instructions: string[];
          notes: string | null;
          pill_count: number | null;
          refill_threshold: number;
          color: string;
          start_date: string;
          end_date: string | null;
          active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          strength?: string | null;
          form?: MedicineForm;
          dose_amount?: string;
          instructions?: string[];
          notes?: string | null;
          pill_count?: number | null;
          refill_threshold?: number;
          color?: string;
          start_date?: string;
          end_date?: string | null;
          active?: boolean;
        };
        Update: Partial<Database['public']['Tables']['medicines']['Insert']>;
        Relationships: [];
      };
      schedules: {
        Row: {
          id: string;
          medicine_id: string;
          user_id: string;
          time_of_day: string;
          weekdays: number[];
          created_at: string;
        };
        Insert: {
          id?: string;
          medicine_id: string;
          user_id?: string;
          time_of_day: string;
          weekdays?: number[];
        };
        Update: Partial<Database['public']['Tables']['schedules']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'schedules_medicine_id_fkey';
            columns: ['medicine_id'];
            isOneToOne: false;
            referencedRelation: 'medicines';
            referencedColumns: ['id'];
          },
        ];
      };
      dose_logs: {
        Row: {
          id: string;
          user_id: string;
          medicine_id: string;
          schedule_id: string | null;
          scheduled_for: string;
          status: DoseStatus;
          skip_reason: string | null;
          logged_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          medicine_id: string;
          schedule_id?: string | null;
          scheduled_for: string;
          status: DoseStatus;
          skip_reason?: string | null;
        };
        Update: Partial<Database['public']['Tables']['dose_logs']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'dose_logs_medicine_id_fkey';
            columns: ['medicine_id'];
            isOneToOne: false;
            referencedRelation: 'medicines';
            referencedColumns: ['id'];
          },
        ];
      };
      flock_links: {
        Row: {
          id: string;
          patient_id: string;
          caregiver_id: string | null;
          invite_code: string | null;
          invite_expires_at: string | null;
          share: FlockShare;
          alerts_enabled: boolean;
          nickname: string | null;
          created_at: string;
          accepted_at: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      push_tokens: {
        Row: { token: string; user_id: string; platform: string | null; updated_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      missed_dose_alerts: {
        Row: {
          id: string;
          patient_id: string;
          medicine_id: string;
          scheduled_for: string;
          medicine_label: string;
          created_at: string;
          taken_at: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      log_dose: {
        Args: {
          p_medicine_id: string;
          p_schedule_id: string | null;
          p_scheduled_for: string;
          p_status: DoseStatus;
          p_skip_reason?: string | null;
        };
        Returns: Database['public']['Tables']['dose_logs']['Row'];
      };
      report_missed_dose: {
        Args: { p_medicine_id: string; p_scheduled_for: string };
        Returns: string | null;
      };
      register_device_key: { Args: Record<string, never>; Returns: string };
      revoke_device_key: { Args: { p_key: string }; Returns: undefined };
      device_report: {
        Args: {
          p_device_key: string;
          p_kind: 'taken' | 'skipped' | 'missed';
          p_medicine_id: string;
          p_schedule_id: string | null;
          p_scheduled_for: string;
          p_skip_reason?: string | null;
        };
        Returns: string;
      };
      register_push_token: { Args: { p_token: string; p_platform: string }; Returns: undefined };
      unregister_push_token: { Args: { p_token: string }; Returns: undefined };
      create_flock_invite: {
        Args: { p_share?: FlockShare };
        Returns: Database['public']['Tables']['flock_links']['Row'];
      };
      join_flock: { Args: { p_code: string; p_nickname?: string | null }; Returns: JoinResult };
      set_flock_share: { Args: { p_link_id: string; p_share: FlockShare }; Returns: undefined };
      set_flock_caregiver_prefs: {
        Args: { p_link_id: string; p_alerts_enabled: boolean; p_nickname: string | null };
        Returns: undefined;
      };
      my_flock: { Args: Record<string, never>; Returns: FlockMember[] };
      delete_my_account: { Args: Record<string, never>; Returns: undefined };
    };
    Enums: {
      dosey_tone: DoseyTone;
      voice_mode: VoiceMode;
      medicine_form: MedicineForm;
      dose_status: DoseStatus;
      flock_share: FlockShare;
    };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Profile = Database['public']['Tables']['profiles']['Row'];
export type Medicine = Database['public']['Tables']['medicines']['Row'];
export type Schedule = Database['public']['Tables']['schedules']['Row'];
export type DoseLog = Database['public']['Tables']['dose_logs']['Row'];
export type MedicineWithSchedules = Medicine & { schedules: Schedule[] };

export type JoinResult = 'joined' | 'not_found' | 'expired' | 'own_code' | 'already' | 'too_many';
export type MissedDoseAlert = Database['public']['Tables']['missed_dose_alerts']['Row'];

/** One row of my_flock(): a link seen from the signed-in user's side. */
export type FlockMember = {
  link_id: string;
  /** 'patient': I am looked after by other_user. 'caregiver': I look after other_user. */
  role: 'patient' | 'caregiver';
  other_user_id: string | null;
  other_name: string | null;
  share: FlockShare;
  alerts_enabled: boolean;
  nickname: string | null;
  invite_code: string | null;
  invite_expires_at: string | null;
  accepted_at: string | null;
  created_at: string;
  other_has_push: boolean;
  /** Minutes the patient waits before an alert goes out. */
  alert_minutes: number;
};
