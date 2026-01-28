import { Message } from '../services/api';
import { formatDistanceToNow } from 'date-fns';
import { Mail, MessageSquare } from 'lucide-react';
import clsx from 'clsx';

interface MessageListProps {
  messages: Message[];
  selectedMessageId: number | null;
  onSelectMessage: (id: number) => void;
}

export default function MessageList({
  messages,
  selectedMessageId,
  onSelectMessage,
}: MessageListProps) {
  if (messages.length === 0) {
    return (
      <div className="p-4 text-center text-gray-500">
        <p>No messages found</p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-gray-200">
      {messages.map((message) => (
        <div
          key={message.id}
          onClick={() => onSelectMessage(message.id)}
          className={clsx(
            'p-4 cursor-pointer hover:bg-gray-50 transition-colors',
            selectedMessageId === message.id && 'bg-indigo-50 hover:bg-indigo-50',
            !message.is_read && 'bg-blue-50'
          )}
        >
          <div className="flex items-start space-x-3">
            <div className="flex-shrink-0">
              {message.platform === 'slack' ? (
                <MessageSquare className="h-5 w-5 text-slack" />
              ) : (
                <Mail className="h-5 w-5 text-outlook" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <p className={clsx(
                  'text-sm truncate',
                  !message.is_read ? 'font-semibold text-gray-900' : 'font-medium text-gray-700'
                )}>
                  {message.sender_name || message.sender_email || 'Unknown'}
                </p>
                {!message.is_read && (
                  <span className="ml-2 inline-block h-2 w-2 rounded-full bg-indigo-600"></span>
                )}
              </div>
              {message.subject && (
                <p className={clsx(
                  'text-sm truncate mt-1',
                  !message.is_read ? 'font-medium text-gray-900' : 'text-gray-600'
                )}>
                  {message.subject}
                </p>
              )}
              <p className="text-sm text-gray-500 truncate mt-1">
                {message.content}
              </p>
              <p className="text-xs text-gray-400 mt-1">
                {formatDistanceToNow(new Date(message.received_at), { addSuffix: true })}
              </p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
