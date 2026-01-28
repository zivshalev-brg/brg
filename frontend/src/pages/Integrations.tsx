import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { authAPI } from '../services/api';
import { ArrowLeft, CheckCircle, Mail, MessageSquare } from 'lucide-react';
import { useEffect, useState } from 'react';

export default function Integrations() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [notification, setNotification] = useState<string | null>(null);

  const { data: integrationsData, refetch } = useQuery({
    queryKey: ['integrations'],
    queryFn: () => authAPI.getIntegrations(),
  });

  useEffect(() => {
    if (searchParams.get('slack_connected') === 'true') {
      setNotification('Slack connected successfully!');
      refetch();
    } else if (searchParams.get('microsoft_connected') === 'true') {
      setNotification('Outlook connected successfully!');
      refetch();
    } else if (searchParams.get('error')) {
      setNotification(`Connection failed: ${searchParams.get('error')}`);
    }

    if (notification) {
      const timer = setTimeout(() => setNotification(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [searchParams, refetch, notification]);

  const handleConnectSlack = async () => {
    try {
      const response = await authAPI.getSlackAuthUrl();
      window.location.href = response.data.authUrl;
    } catch (error) {
      console.error('Failed to get Slack auth URL', error);
    }
  };

  const handleConnectMicrosoft = async () => {
    try {
      const response = await authAPI.getMicrosoftAuthUrl();
      window.location.href = response.data.authUrl;
    } catch (error) {
      console.error('Failed to get Microsoft auth URL', error);
    }
  };

  const integrations = integrationsData?.data.integrations || [];
  const slackIntegration = integrations.find((i) => i.platform === 'slack');
  const outlookIntegration = integrations.find((i) => i.platform === 'outlook');

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-4xl mx-auto py-8 px-4 sm:px-6 lg:px-8">
        <div className="mb-6">
          <button
            onClick={() => navigate('/')}
            className="flex items-center text-sm text-gray-600 hover:text-gray-900"
          >
            <ArrowLeft size={20} className="mr-2" />
            Back to Dashboard
          </button>
        </div>

        {notification && (
          <div className="mb-6 rounded-md bg-green-50 p-4">
            <div className="flex">
              <CheckCircle className="h-5 w-5 text-green-400" />
              <div className="ml-3">
                <p className="text-sm font-medium text-green-800">{notification}</p>
              </div>
            </div>
          </div>
        )}

        <div className="bg-white shadow sm:rounded-lg">
          <div className="px-4 py-5 sm:p-6">
            <h3 className="text-lg leading-6 font-medium text-gray-900">
              Connected Integrations
            </h3>
            <div className="mt-5 space-y-4">
              <div className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <MessageSquare className="h-8 w-8 text-slack" />
                    </div>
                    <div className="ml-4">
                      <h4 className="text-lg font-medium text-gray-900">Slack</h4>
                      {slackIntegration ? (
                        <p className="text-sm text-green-600">
                          Connected as {slackIntegration.platform_user_email}
                        </p>
                      ) : (
                        <p className="text-sm text-gray-500">
                          Connect your Slack workspace to receive messages
                        </p>
                      )}
                    </div>
                  </div>
                  <div>
                    {slackIntegration ? (
                      <span className="inline-flex items-center px-3 py-2 border border-transparent text-sm leading-4 font-medium rounded-md text-green-700 bg-green-100">
                        <CheckCircle className="mr-2 h-4 w-4" />
                        Connected
                      </span>
                    ) : (
                      <button
                        onClick={handleConnectSlack}
                        className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-slack hover:bg-purple-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-slack"
                      >
                        Connect Slack
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center">
                    <div className="flex-shrink-0">
                      <Mail className="h-8 w-8 text-outlook" />
                    </div>
                    <div className="ml-4">
                      <h4 className="text-lg font-medium text-gray-900">Outlook</h4>
                      {outlookIntegration ? (
                        <p className="text-sm text-green-600">
                          Connected as {outlookIntegration.platform_user_email}
                        </p>
                      ) : (
                        <p className="text-sm text-gray-500">
                          Connect your Microsoft account to receive emails
                        </p>
                      )}
                    </div>
                  </div>
                  <div>
                    {outlookIntegration ? (
                      <span className="inline-flex items-center px-3 py-2 border border-transparent text-sm leading-4 font-medium rounded-md text-green-700 bg-green-100">
                        <CheckCircle className="mr-2 h-4 w-4" />
                        Connected
                      </span>
                    ) : (
                      <button
                        onClick={handleConnectMicrosoft}
                        className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-outlook hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-outlook"
                      >
                        Connect Outlook
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
          <h4 className="text-sm font-medium text-blue-900 mb-2">Getting Started</h4>
          <ul className="text-sm text-blue-800 space-y-1 list-disc list-inside">
            <li>Connect your Slack and/or Outlook accounts above</li>
            <li>Messages will automatically sync and appear in your dashboard</li>
            <li>AI-powered reply suggestions will match your communication style</li>
            <li>New messages appear in real-time as they arrive</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
