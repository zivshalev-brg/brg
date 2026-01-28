import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { messagesAPI, replyAPI } from '../services/api';
import { format } from 'date-fns';
import { X, Mail, MessageSquare, Loader, Send, Sparkles } from 'lucide-react';
import clsx from 'clsx';

interface MessageDetailProps {
  messageId: number;
  onClose: () => void;
  onReplySuccess: () => void;
}

export default function MessageDetail({
  messageId,
  onClose,
  onReplySuccess,
}: MessageDetailProps) {
  const [replyText, setReplyText] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const queryClient = useQueryClient();

  const { data: messageData, isLoading } = useQuery({
    queryKey: ['message', messageId],
    queryFn: () => messagesAPI.getMessage(messageId),
  });

  const { data: suggestionsData, isLoading: loadingSuggestions } = useQuery({
    queryKey: ['suggestions', messageId],
    queryFn: () => replyAPI.getSuggestions(messageId),
    enabled: showSuggestions,
  });

  const markAsReadMutation = useMutation({
    mutationFn: (isRead: boolean) => messagesAPI.markAsRead(messageId, isRead),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['messages'] });
      queryClient.invalidateQueries({ queryKey: ['message', messageId] });
    },
  });

  const sendReplyMutation = useMutation({
    mutationFn: (text: string) => replyAPI.sendReply(messageId, text),
    onSuccess: () => {
      setReplyText('');
      setShowSuggestions(false);
      onReplySuccess();
      onClose();
    },
  });

  const message = messageData?.data.message;

  if (isLoading) {
    return (
      <div className="h-full flex items-center justify-center">
        <Loader className="animate-spin h-8 w-8 text-indigo-600" />
      </div>
    );
  }

  if (!message) {
    return (
      <div className="h-full flex items-center justify-center text-gray-500">
        Message not found
      </div>
    );
  }

  const handleSendReply = () => {
    if (replyText.trim()) {
      sendReplyMutation.mutate(replyText);
    }
  };

  const handleUseSuggestion = (suggestion: string) => {
    setReplyText(suggestion);
    setShowSuggestions(false);
  };

  return (
    <div className="h-full flex flex-col bg-white">
      <div className="flex-shrink-0 px-6 py-4 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            {message.platform === 'slack' ? (
              <MessageSquare className="h-6 w-6 text-slack" />
            ) : (
              <Mail className="h-6 w-6 text-outlook" />
            )}
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                {message.subject || 'Message Details'}
              </h2>
              <p className="text-sm text-gray-500">
                From: {message.sender_name || message.sender_email}
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={() => markAsReadMutation.mutate(!message.is_read)}
              className={clsx(
                'px-3 py-1 text-sm font-medium rounded-md',
                message.is_read
                  ? 'text-gray-700 bg-gray-100 hover:bg-gray-200'
                  : 'text-indigo-700 bg-indigo-100 hover:bg-indigo-200'
              )}
            >
              {message.is_read ? 'Mark Unread' : 'Mark Read'}
            </button>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
            >
              <X size={24} />
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4">
        <div className="mb-4">
          <p className="text-xs text-gray-500 mb-2">
            Received {format(new Date(message.received_at), 'PPpp')}
          </p>
          {message.metadata?.channel_name && (
            <p className="text-xs text-gray-500 mb-2">
              Channel: #{message.metadata.channel_name}
            </p>
          )}
        </div>

        <div className="prose max-w-none">
          <p className="text-gray-900 whitespace-pre-wrap">{message.content}</p>
        </div>
      </div>

      <div className="flex-shrink-0 border-t border-gray-200 p-4">
        <div className="mb-3">
          <button
            onClick={() => setShowSuggestions(!showSuggestions)}
            disabled={loadingSuggestions}
            className="flex items-center space-x-2 px-3 py-2 text-sm font-medium text-indigo-700 bg-indigo-50 rounded-md hover:bg-indigo-100 disabled:opacity-50"
          >
            <Sparkles size={16} />
            <span>
              {loadingSuggestions
                ? 'Generating suggestions...'
                : showSuggestions
                ? 'Hide AI Suggestions'
                : 'Get AI Reply Suggestions'}
            </span>
          </button>
        </div>

        {showSuggestions && suggestionsData?.data.suggestions && (
          <div className="mb-3 space-y-2">
            {suggestionsData.data.suggestions.map((suggestion, index) => (
              <button
                key={index}
                onClick={() => handleUseSuggestion(suggestion)}
                className="w-full text-left p-3 text-sm text-gray-700 bg-gray-50 rounded-md hover:bg-gray-100 border border-gray-200"
              >
                <span className="font-medium text-indigo-600">Suggestion {index + 1}:</span>{' '}
                {suggestion}
              </button>
            ))}
          </div>
        )}

        <div className="flex space-x-2">
          <textarea
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Type your reply..."
            rows={3}
            className="flex-1 px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
          />
          <button
            onClick={handleSendReply}
            disabled={!replyText.trim() || sendReplyMutation.isPending}
            className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
          >
            {sendReplyMutation.isPending ? (
              <Loader className="animate-spin h-5 w-5" />
            ) : (
              <>
                <Send size={18} />
                <span>Send</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
