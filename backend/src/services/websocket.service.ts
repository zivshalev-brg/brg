import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { logger } from '../utils/logger';

interface AuthenticatedSocket extends Socket {
  userId?: number;
}

export function initializeWebSocket(io: Server): void {
  io.use((socket: AuthenticatedSocket, next) => {
    const token = socket.handshake.auth.token;

    if (!token) {
      return next(new Error('Authentication token required'));
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
      socket.userId = decoded.userId;
      next();
    } catch (error) {
      logger.error('WebSocket authentication failed', error);
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket: AuthenticatedSocket) => {
    logger.info(`Client connected: ${socket.id}, User: ${socket.userId}`);

    socket.join(`user_${socket.userId}`);

    socket.on('mark_read', async (messageId: number) => {
      try {
        logger.info(`Marking message ${messageId} as read for user ${socket.userId}`);
      } catch (error) {
        logger.error('Error marking message as read', error);
        socket.emit('error', { message: 'Failed to mark message as read' });
      }
    });

    socket.on('disconnect', () => {
      logger.info(`Client disconnected: ${socket.id}`);
    });
  });

  logger.info('WebSocket server initialized');
}

export function emitNewMessage(io: Server, userId: number, message: any): void {
  io.to(`user_${userId}`).emit('new_message', message);
}

export function emitMessageUpdate(io: Server, userId: number, messageId: number, updates: any): void {
  io.to(`user_${userId}`).emit('message_update', { messageId, updates });
}
