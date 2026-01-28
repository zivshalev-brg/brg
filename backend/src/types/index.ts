export interface User {
  id: number;
  email: string;
  created_at: Date;
  updated_at: Date;
}

export interface UserIntegration {
  id: number;
  user_id: number;
  platform: 'slack' | 'outlook';
  access_token: string;
  refresh_token?: string;
  token_expires_at?: Date;
  platform_user_id?: string;
  platform_user_email?: string;
  team_id?: string;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface Message {
  id: number;
  user_id: number;
  integration_id: number;
  platform: 'slack' | 'outlook';
  platform_message_id: string;
  thread_id?: string;
  channel_id?: string;
  sender_name?: string;
  sender_email?: string;
  subject?: string;
  content: string;
  is_read: boolean;
  is_sent_by_user: boolean;
  priority_score: number;
  received_at: Date;
  created_at: Date;
  updated_at: Date;
  metadata?: any;
}

export interface ToneProfile {
  id: number;
  user_id: number;
  tone_analysis: {
    formality: number; // 0-100
    enthusiasm: number; // 0-100
    directness: number; // 0-100
    empathy: number; // 0-100
    technical_level: number; // 0-100
    common_phrases: string[];
    signature_style: string;
  };
  sample_messages_count: number;
  last_updated: Date;
  created_at: Date;
}

export interface ReplySuggestion {
  id: number;
  message_id: number;
  suggested_reply: string;
  confidence_score: number;
  created_at: Date;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: Date;
}
