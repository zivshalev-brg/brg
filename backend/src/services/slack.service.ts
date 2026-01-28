import { WebClient } from '@slack/web-api';
import { SocketModeClient } from '@slack/socket-mode';
import axios from 'axios';
import { query } from '../database/db';
import { logger } from '../utils/logger';
import { AuthTokens } from '../types';

const slackAuthStates = new Map<string, number>();

export function getSlackAuthUrl(userId: number): string {
  const state = `${userId}_${Date.now()}_${Math.random().toString(36).substring(7)}`;
  slackAuthStates.set(state, userId);

  const params = new URLSearchParams({
    client_id: process.env.SLACK_CLIENT_ID!,
    scope: 'channels:history,channels:read,chat:write,groups:history,groups:read,im:history,im:read,mpim:history,mpim:read,users:read,users:read.email',
    redirect_uri: process.env.SLACK_REDIRECT_URI!,
    state
  });

  return `https://slack.com/oauth/v2/authorize?${params.toString()}`;
}

export async function slackOAuthCallback(code: string, state: string): Promise<void> {
  const userId = slackAuthStates.get(state);
  if (!userId) {
    throw new Error('Invalid state parameter');
  }

  slackAuthStates.delete(state);

  try {
    const response = await axios.post('https://slack.com/api/oauth.v2.access', null, {
      params: {
        client_id: process.env.SLACK_CLIENT_ID,
        client_secret: process.env.SLACK_CLIENT_SECRET,
        code,
        redirect_uri: process.env.SLACK_REDIRECT_URI
      }
    });

    if (!response.data.ok) {
      throw new Error(`Slack OAuth failed: ${response.data.error}`);
    }

    const { access_token, team, authed_user } = response.data;

    await query(
      `INSERT INTO user_integrations (user_id, platform, access_token, platform_user_id, platform_user_email, team_id, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (user_id, platform, platform_user_id)
       DO UPDATE SET access_token = $3, is_active = $7, updated_at = CURRENT_TIMESTAMP`,
      [userId, 'slack', access_token, authed_user.id, authed_user.email, team.id, true]
    );

    logger.info(`Slack integration added for user ${userId}`);
  } catch (error) {
    logger.error('Slack OAuth error', error);
    throw error;
  }
}

export async function getSlackClient(integrationId: number): Promise<WebClient> {
  const result = await query(
    'SELECT access_token FROM user_integrations WHERE id = $1 AND platform = $2',
    [integrationId, 'slack']
  );

  if (result.rows.length === 0) {
    throw new Error('Slack integration not found');
  }

  return new WebClient(result.rows[0].access_token);
}

export async function fetchSlackMessages(userId: number, integrationId: number): Promise<void> {
  try {
    const client = await getSlackClient(integrationId);

    const conversationsResult = await client.conversations.list({
      types: 'public_channel,private_channel,mpim,im',
      limit: 200
    });

    if (!conversationsResult.channels) {
      logger.warn(`No channels found for integration ${integrationId}`);
      return;
    }

    for (const channel of conversationsResult.channels) {
      try {
        const history = await client.conversations.history({
          channel: channel.id!,
          limit: 50
        });

        if (!history.messages) continue;

        for (const message of history.messages) {
          if (message.type !== 'message' || !message.text) continue;

          const timestamp = new Date(parseFloat(message.ts!) * 1000);

          await query(
            `INSERT INTO messages (user_id, integration_id, platform, platform_message_id, channel_id, thread_id, sender_name, content, received_at, is_read, metadata)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
             ON CONFLICT (platform, platform_message_id, user_id) DO NOTHING`,
            [
              userId,
              integrationId,
              'slack',
              message.ts,
              channel.id,
              message.thread_ts || null,
              message.user || 'Unknown',
              message.text,
              timestamp,
              false,
              JSON.stringify({ channel_name: channel.name })
            ]
          );
        }
      } catch (channelError) {
        logger.error(`Error fetching messages from channel ${channel.id}`, channelError);
      }
    }

    logger.info(`Fetched Slack messages for user ${userId}`);
  } catch (error) {
    logger.error('Error fetching Slack messages', error);
    throw error;
  }
}

export async function sendSlackMessage(integrationId: number, channelId: string, text: string, threadTs?: string): Promise<void> {
  try {
    const client = await getSlackClient(integrationId);

    await client.chat.postMessage({
      channel: channelId,
      text,
      thread_ts: threadTs
    });

    logger.info(`Sent Slack message to channel ${channelId}`);
  } catch (error) {
    logger.error('Error sending Slack message', error);
    throw error;
  }
}

export async function startSlackRealtimeListener(userId: number, integrationId: number): Promise<void> {
  try {
    const result = await query(
      'SELECT access_token FROM user_integrations WHERE id = $1 AND platform = $2',
      [integrationId, 'slack']
    );

    if (result.rows.length === 0) {
      throw new Error('Slack integration not found');
    }

    const socketModeClient = new SocketModeClient({
      appToken: result.rows[0].access_token
    });

    socketModeClient.on('message', async (event: any) => {
      if (event.type === 'message' && event.text) {
        const timestamp = new Date(parseFloat(event.ts) * 1000);

        await query(
          `INSERT INTO messages (user_id, integration_id, platform, platform_message_id, channel_id, thread_id, sender_name, content, received_at, is_read)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           ON CONFLICT (platform, platform_message_id, user_id) DO NOTHING`,
          [
            userId,
            integrationId,
            'slack',
            event.ts,
            event.channel,
            event.thread_ts || null,
            event.user || 'Unknown',
            event.text,
            timestamp,
            false
          ]
        );

        logger.info(`New Slack message received for user ${userId}`);
      }
    });

    await socketModeClient.start();
    logger.info(`Started Slack realtime listener for user ${userId}`);
  } catch (error) {
    logger.error('Error starting Slack realtime listener', error);
  }
}
