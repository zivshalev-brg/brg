import { Router } from 'express';
import { authenticateToken, AuthRequest } from '../middleware/auth.middleware';
import { query } from '../database/db';
import { logger } from '../utils/logger';
import { generateReplySuggestions } from '../services/ai-reply.service';
import { sendSlackMessage } from '../services/slack.service';
import { sendOutlookMessage } from '../services/microsoft.service';

const router = Router();

router.use(authenticateToken);

router.post('/suggestions/:messageId', async (req: AuthRequest, res) => {
  try {
    const { messageId } = req.params;

    const suggestions = await generateReplySuggestions(parseInt(messageId), req.userId!);

    res.json({ suggestions });
  } catch (error) {
    logger.error('Error generating reply suggestions', error);
    res.status(500).json({ error: 'Failed to generate reply suggestions' });
  }
});

router.get('/suggestions/:messageId', async (req: AuthRequest, res) => {
  try {
    const { messageId } = req.params;

    const result = await query(
      `SELECT rs.* FROM reply_suggestions rs
       JOIN messages m ON rs.message_id = m.id
       WHERE rs.message_id = $1 AND m.user_id = $2
       ORDER BY rs.created_at DESC
       LIMIT 5`,
      [messageId, req.userId]
    );

    res.json({ suggestions: result.rows });
  } catch (error) {
    logger.error('Error fetching reply suggestions', error);
    res.status(500).json({ error: 'Failed to fetch reply suggestions' });
  }
});

router.post('/send', async (req: AuthRequest, res) => {
  try {
    const { messageId, replyText } = req.body;

    if (!replyText) {
      return res.status(400).json({ error: 'Reply text is required' });
    }

    const messageResult = await query(
      `SELECT m.*, ui.id as integration_id, ui.platform
       FROM messages m
       JOIN user_integrations ui ON m.integration_id = ui.id
       WHERE m.id = $1 AND m.user_id = $2`,
      [messageId, req.userId]
    );

    if (messageResult.rows.length === 0) {
      return res.status(404).json({ error: 'Message not found' });
    }

    const message = messageResult.rows[0];

    if (message.platform === 'slack') {
      await sendSlackMessage(
        message.integration_id,
        message.channel_id,
        replyText,
        message.thread_id || message.platform_message_id
      );
    } else if (message.platform === 'outlook') {
      if (!message.sender_email) {
        return res.status(400).json({ error: 'Cannot reply: sender email not found' });
      }

      await sendOutlookMessage(
        message.integration_id,
        message.sender_email,
        `RE: ${message.subject || ''}`,
        replyText,
        message.thread_id
      );
    } else {
      return res.status(400).json({ error: 'Unsupported platform' });
    }

    await query(
      `INSERT INTO messages (user_id, integration_id, platform, platform_message_id, thread_id, channel_id, content, received_at, is_read, is_sent_by_user)
       VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP, true, true)`,
      [
        req.userId,
        message.integration_id,
        message.platform,
        `sent_${Date.now()}`,
        message.thread_id,
        message.channel_id,
        replyText
      ]
    );

    res.json({ success: true, message: 'Reply sent successfully' });
  } catch (error) {
    logger.error('Error sending reply', error);
    res.status(500).json({ error: 'Failed to send reply' });
  }
});

export default router;
