import { Server } from 'socket.io';
import { query } from '../database/db';
import { logger } from '../utils/logger';
import { fetchSlackMessages, startSlackRealtimeListener } from './slack.service';
import { fetchOutlookMessages, pollOutlookMessages } from './microsoft.service';
import { emitNewMessage } from './websocket.service';
import { analyzeToneAndUpdateProfile } from './ai-reply.service';

const SYNC_INTERVAL = 5 * 60 * 1000; // 5 minutes
const TONE_ANALYSIS_INTERVAL = 60 * 60 * 1000; // 1 hour

export function startMessageSync(io: Server): void {
  logger.info('Starting message sync service');

  setInterval(async () => {
    await syncAllUserMessages(io);
  }, SYNC_INTERVAL);

  setInterval(async () => {
    await updateAllUserToneProfiles();
  }, TONE_ANALYSIS_INTERVAL);

  syncAllUserMessages(io);
  updateAllUserToneProfiles();
}

async function syncAllUserMessages(io: Server): Promise<void> {
  try {
    const integrations = await query(
      'SELECT id, user_id, platform FROM user_integrations WHERE is_active = true'
    );

    for (const integration of integrations.rows) {
      try {
        if (integration.platform === 'slack') {
          await fetchSlackMessages(integration.user_id, integration.id);
        } else if (integration.platform === 'outlook') {
          await fetchOutlookMessages(integration.user_id, integration.id);
        }

        const newMessages = await query(
          `SELECT * FROM messages
           WHERE integration_id = $1 AND created_at > NOW() - INTERVAL '5 minutes'
           ORDER BY received_at DESC`,
          [integration.id]
        );

        for (const message of newMessages.rows) {
          emitNewMessage(io, integration.user_id, message);
        }
      } catch (error) {
        logger.error(`Error syncing messages for integration ${integration.id}`, error);
      }
    }
  } catch (error) {
    logger.error('Error in sync service', error);
  }
}

async function updateAllUserToneProfiles(): Promise<void> {
  try {
    const users = await query('SELECT DISTINCT user_id FROM messages WHERE is_sent_by_user = true');

    for (const user of users.rows) {
      try {
        await analyzeToneAndUpdateProfile(user.user_id);
      } catch (error) {
        logger.error(`Error updating tone profile for user ${user.user_id}`, error);
      }
    }
  } catch (error) {
    logger.error('Error updating tone profiles', error);
  }
}

export async function initializeRealtimeListeners(): Promise<void> {
  try {
    const slackIntegrations = await query(
      'SELECT id, user_id FROM user_integrations WHERE platform = $1 AND is_active = true',
      ['slack']
    );

    for (const integration of slackIntegrations.rows) {
      startSlackRealtimeListener(integration.user_id, integration.id);
    }

    const outlookIntegrations = await query(
      'SELECT id, user_id FROM user_integrations WHERE platform = $1 AND is_active = true',
      ['outlook']
    );

    for (const integration of outlookIntegrations.rows) {
      pollOutlookMessages(integration.user_id, integration.id);
    }

    logger.info('Initialized all realtime listeners');
  } catch (error) {
    logger.error('Error initializing realtime listeners', error);
  }
}
