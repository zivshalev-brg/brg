import axios from 'axios';
import { useAuthStore } from '../store/authStore';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3001',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      useAuthStore.getState().logout();
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export interface Message {
  id: number;
  platform: 'slack' | 'outlook';
  platform_message_id: string;
  sender_name?: string;
  sender_email?: string;
  subject?: string;
  content: string;
  is_read: boolean;
  priority_score: number;
  received_at: string;
  channel_id?: string;
  thread_id?: string;
  metadata?: any;
}

export interface Integration {
  platform: string;
  platform_user_email: string;
  is_active: boolean;
  created_at: string;
}

export interface MessageStats {
  total_messages: number;
  unread_messages: number;
  slack_messages: number;
  outlook_messages: number;
}

export const authAPI = {
  register: (email: string, password: string) =>
    api.post('/auth/register', { email, password }),
  login: (email: string, password: string) =>
    api.post('/auth/login', { email, password }),
  getIntegrations: () => api.get<{ integrations: Integration[] }>('/auth/integrations'),
  getSlackAuthUrl: () => api.get<{ authUrl: string }>('/auth/slack/authorize'),
  getMicrosoftAuthUrl: () => api.get<{ authUrl: string }>('/auth/microsoft/authorize'),
};

export const messagesAPI = {
  getMessages: (params?: {
    platform?: string;
    unreadOnly?: boolean;
    limit?: number;
    offset?: number;
  }) =>
    api.get<{
      messages: Message[];
      total: number;
      limit: number;
      offset: number;
    }>('/api/messages', { params }),
  getMessage: (id: number) => api.get<{ message: Message }>(`/api/messages/${id}`),
  markAsRead: (id: number, isRead: boolean) =>
    api.patch<{ message: Message }>(`/api/messages/${id}/read`, { isRead }),
  getThreadMessages: (threadId: string) =>
    api.get<{ messages: Message[] }>(`/api/messages/thread/${threadId}`),
  getStats: () => api.get<{ stats: MessageStats }>('/api/messages/stats/summary'),
};

export const replyAPI = {
  getSuggestions: (messageId: number) =>
    api.post<{ suggestions: string[] }>(`/api/reply/suggestions/${messageId}`),
  sendReply: (messageId: number, replyText: string) =>
    api.post('/api/reply/send', { messageId, replyText }),
};

export default api;
