import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { messagesAPI } from '../services/api';
import { useAuthStore } from '../store/authStore';
import { connectWebSocket, onNewMessage, disconnectWebSocket } from '../services/websocket';
import MessageList from '../components/MessageList';
import MessageDetail from '../components/MessageDetail';
import { LogOut, Settings } from 'lucide-react';

export default function Dashboard() {
  const { user, logout } = useAuthStore();
  const [selectedMessageId, setSelectedMessageId] = useState<number | null>(null);
  const [filterPlatform, setFilterPlatform] = useState<string>('all');
  const [showUnreadOnly, setShowUnreadOnly] = useState(true);

  const { data: messagesData, refetch } = useQuery({
    queryKey: ['messages', filterPlatform, showUnreadOnly],
    queryFn: () =>
      messagesAPI.getMessages({
        platform: filterPlatform === 'all' ? undefined : filterPlatform,
        unreadOnly: showUnreadOnly,
        limit: 50,
      }),
  });

  const { data: statsData } = useQuery({
    queryKey: ['stats'],
    queryFn: () => messagesAPI.getStats(),
    refetchInterval: 30000,
  });

  useEffect(() => {
    const socket = connectWebSocket();

    if (socket) {
      onNewMessage((message) => {
        console.log('New message received:', message);
        refetch();
      });
    }

    return () => {
      disconnectWebSocket();
    };
  }, [refetch]);

  const stats = statsData?.data.stats;

  return (
    <div className="h-screen flex flex-col bg-gray-100">
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Unified Messaging Dashboard
            </h1>
            <p className="text-sm text-gray-500">Welcome, {user?.email}</p>
          </div>
          <div className="flex items-center space-x-4">
            <Link
              to="/integrations"
              className="flex items-center space-x-2 px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900"
            >
              <Settings size={20} />
              <span>Integrations</span>
            </Link>
            <button
              onClick={logout}
              className="flex items-center space-x-2 px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900"
            >
              <LogOut size={20} />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      {stats && (
        <div className="bg-white border-b border-gray-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
            <div className="grid grid-cols-4 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-gray-900">{stats.total_messages}</div>
                <div className="text-sm text-gray-500">Total Messages</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-indigo-600">{stats.unread_messages}</div>
                <div className="text-sm text-gray-500">Unread</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-slack">{stats.slack_messages}</div>
                <div className="text-sm text-gray-500">Slack</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-outlook">{stats.outlook_messages}</div>
                <div className="text-sm text-gray-500">Outlook</div>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-hidden">
        <div className="h-full flex">
          <div className="w-96 bg-white border-r border-gray-200 flex flex-col">
            <div className="p-4 border-b border-gray-200">
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Filter by Platform
                  </label>
                  <select
                    value={filterPlatform}
                    onChange={(e) => setFilterPlatform(e.target.value)}
                    className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                  >
                    <option value="all">All Platforms</option>
                    <option value="slack">Slack</option>
                    <option value="outlook">Outlook</option>
                  </select>
                </div>
                <div className="flex items-center">
                  <input
                    id="unread-only"
                    type="checkbox"
                    checked={showUnreadOnly}
                    onChange={(e) => setShowUnreadOnly(e.target.checked)}
                    className="h-4 w-4 text-indigo-600 focus:ring-indigo-500 border-gray-300 rounded"
                  />
                  <label htmlFor="unread-only" className="ml-2 block text-sm text-gray-900">
                    Show unread only
                  </label>
                </div>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto">
              <MessageList
                messages={messagesData?.data.messages || []}
                selectedMessageId={selectedMessageId}
                onSelectMessage={setSelectedMessageId}
              />
            </div>
          </div>

          <div className="flex-1 overflow-hidden">
            {selectedMessageId ? (
              <MessageDetail
                messageId={selectedMessageId}
                onClose={() => setSelectedMessageId(null)}
                onReplySuccess={refetch}
              />
            ) : (
              <div className="h-full flex items-center justify-center text-gray-500">
                <div className="text-center">
                  <p className="text-lg">Select a message to view details</p>
                  <p className="text-sm mt-2">
                    {messagesData?.data.messages.length === 0
                      ? 'No messages found. Connect your Slack or Outlook account to get started.'
                      : 'Choose a message from the list'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
