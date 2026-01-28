import { Client } from '@microsoft/microsoft-graph-client';
import axios from 'axios';
import { query } from '../database/db';
import { logger } from '../utils/logger';

const microsoftAuthStates = new Map<string, number>();

export function getMicrosoftAuthUrl(userId: number): string {
  const state = `${userId}_${Date.now()}_${Math.random().toString(36).substring(7)}`;
  microsoftAuthStates.set(state, userId);

  const params = new URLSearchParams({
    client_id: process.env.MICROSOFT_CLIENT_ID!,
    response_type: 'code',
    redirect_uri: process.env.MICROSOFT_REDIRECT_URI!,
    response_mode: 'query',
    scope: 'offline_access User.Read Mail.ReadWrite Mail.Send',
    state
  });

  const tenantId = process.env.MICROSOFT_TENANT_ID || 'common';
  return `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/authorize?${params.toString()}`;
}

export async function microsoftOAuthCallback(code: string, state: string): Promise<void> {
  const userId = microsoftAuthStates.get(state);
  if (!userId) {
    throw new Error('Invalid state parameter');
  }

  microsoftAuthStates.delete(state);

  try {
    const tenantId = process.env.MICROSOFT_TENANT_ID || 'common';
    const tokenResponse = await axios.post(
      `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`,
      new URLSearchParams({
        client_id: process.env.MICROSOFT_CLIENT_ID!,
        client_secret: process.env.MICROSOFT_CLIENT_SECRET!,
        code,
        redirect_uri: process.env.MICROSOFT_REDIRECT_URI!,
        grant_type: 'authorization_code'
      }),
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
      }
    );

    const { access_token, refresh_token, expires_in } = tokenResponse.data;
    const expiresAt = new Date(Date.now() + expires_in * 1000);

    const client = Client.init({
      authProvider: (done) => {
        done(null, access_token);
      }
    });

    const userInfo = await client.api('/me').get();

    await query(
      `INSERT INTO user_integrations (user_id, platform, access_token, refresh_token, token_expires_at, platform_user_id, platform_user_email, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (user_id, platform, platform_user_id)
       DO UPDATE SET access_token = $3, refresh_token = $4, token_expires_at = $5, is_active = $8, updated_at = CURRENT_TIMESTAMP`,
      [userId, 'outlook', access_token, refresh_token, expiresAt, userInfo.id, userInfo.mail || userInfo.userPrincipalName, true]
    );

    logger.info(`Microsoft integration added for user ${userId}`);
  } catch (error) {
    logger.error('Microsoft OAuth error', error);
    throw error;
  }
}

export async function getMicrosoftClient(integrationId: number): Promise<Client> {
  const result = await query(
    'SELECT access_token, refresh_token, token_expires_at FROM user_integrations WHERE id = $1 AND platform = $2',
    [integrationId, 'outlook']
  );

  if (result.rows.length === 0) {
    throw new Error('Microsoft integration not found');
  }

  let { access_token, refresh_token, token_expires_at } = result.rows[0];

  if (new Date() >= new Date(token_expires_at)) {
    const tokens = await refreshMicrosoftToken(refresh_token);
    access_token = tokens.access_token;

    await query(
      'UPDATE user_integrations SET access_token = $1, token_expires_at = $2 WHERE id = $3',
      [tokens.access_token, tokens.expires_at, integrationId]
    );
  }

  return Client.init({
    authProvider: (done) => {
      done(null, access_token);
    }
  });
}

async function refreshMicrosoftToken(refreshToken: string): Promise<{ access_token: string; expires_at: Date }> {
  const tenantId = process.env.MICROSOFT_TENANT_ID || 'common';
  const response = await axios.post(
    `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`,
    new URLSearchParams({
      client_id: process.env.MICROSOFT_CLIENT_ID!,
      client_secret: process.env.MICROSOFT_CLIENT_SECRET!,
      refresh_token: refreshToken,
      grant_type: 'refresh_token'
    }),
    {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    }
  );

  const { access_token, expires_in } = response.data;
  const expires_at = new Date(Date.now() + expires_in * 1000);

  return { access_token, expires_at };
}

export async function fetchOutlookMessages(userId: number, integrationId: number): Promise<void> {
  try {
    const client = await getMicrosoftClient(integrationId);

    const messages = await client
      .api('/me/messages')
      .top(50)
      .orderby('receivedDateTime DESC')
      .select('id,subject,from,bodyPreview,receivedDateTime,isRead,conversationId')
      .get();

    for (const message of messages.value) {
      const senderName = message.from?.emailAddress?.name || 'Unknown';
      const senderEmail = message.from?.emailAddress?.address || '';

      await query(
        `INSERT INTO messages (user_id, integration_id, platform, platform_message_id, thread_id, sender_name, sender_email, subject, content, received_at, is_read)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         ON CONFLICT (platform, platform_message_id, user_id) DO NOTHING`,
        [
          userId,
          integrationId,
          'outlook',
          message.id,
          message.conversationId,
          senderName,
          senderEmail,
          message.subject || '(No Subject)',
          message.bodyPreview,
          new Date(message.receivedDateTime),
          message.isRead
        ]
      );
    }

    logger.info(`Fetched Outlook messages for user ${userId}`);
  } catch (error) {
    logger.error('Error fetching Outlook messages', error);
    throw error;
  }
}

export async function sendOutlookMessage(integrationId: number, to: string, subject: string, body: string, conversationId?: string): Promise<void> {
  try {
    const client = await getMicrosoftClient(integrationId);

    const message = {
      subject,
      body: {
        contentType: 'Text',
        content: body
      },
      toRecipients: [
        {
          emailAddress: {
            address: to
          }
        }
      ]
    };

    if (conversationId) {
      await client.api(`/me/messages/${conversationId}/reply`).post({
        comment: body
      });
    } else {
      await client.api('/me/sendMail').post({ message });
    }

    logger.info(`Sent Outlook message to ${to}`);
  } catch (error) {
    logger.error('Error sending Outlook message', error);
    throw error;
  }
}

export async function pollOutlookMessages(userId: number, integrationId: number, intervalMs: number = 60000): Promise<void> {
  setInterval(async () => {
    try {
      await fetchOutlookMessages(userId, integrationId);
    } catch (error) {
      logger.error('Error polling Outlook messages', error);
    }
  }, intervalMs);

  logger.info(`Started Outlook message polling for user ${userId}`);
}
