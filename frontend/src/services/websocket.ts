import { io, Socket } from 'socket.io-client';
import { useAuthStore } from '../store/authStore';

let socket: Socket | null = null;

export const connectWebSocket = () => {
  const token = useAuthStore.getState().token;

  if (!token || socket?.connected) {
    return socket;
  }

  socket = io(import.meta.env.VITE_API_URL || 'http://localhost:3001', {
    auth: {
      token,
    },
    transports: ['websocket', 'polling'],
  });

  socket.on('connect', () => {
    console.log('WebSocket connected');
  });

  socket.on('disconnect', () => {
    console.log('WebSocket disconnected');
  });

  socket.on('error', (error) => {
    console.error('WebSocket error:', error);
  });

  return socket;
};

export const disconnectWebSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};

export const getSocket = () => socket;

export const onNewMessage = (callback: (message: any) => void) => {
  socket?.on('new_message', callback);
};

export const onMessageUpdate = (callback: (data: { messageId: number; updates: any }) => void) => {
  socket?.on('message_update', callback);
};

export const markMessageAsRead = (messageId: number) => {
  socket?.emit('mark_read', messageId);
};
