import { Router } from 'express';
import { authenticateToken, AuthRequest } from '../middleware/auth.middleware';
import { query } from '../database/db';
import { logger } from '../utils/logger';

const router = Router();

router.use(authenticateToken);

router.get('/', async (req: AuthRequest, res) => {
  try {
    const { platform, unreadOnly, limit = 50, offset = 0 } = req.query;

    let queryText = `
      SELECT m.*, ui.platform_user_email as integration_email
      FROM messages m
      JOIN user_integrations ui ON m.integration_id = ui.id
      WHERE m.user_id = $1
    `;

    const params: any[] = [req.userId];
    let paramIndex = 2;

    if (platform) {
      queryText += ` AND m.platform = $${paramIndex}`;
      params.push(platform);
      paramIndex++;
    }

    if (unreadOnly === 'true') {
      queryText += ` AND m.is_read = false`;
    }

    queryText += ` ORDER BY m.priority_score DESC, m.received_at DESC`;
    queryText += ` LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(Number(limit), Number(offset));

    const result = await query(queryText, params);

    const countResult = await query(
      `SELECT COUNT(*) as total FROM messages WHERE user_id = $1 ${unreadOnly === 'true' ? 'AND is_read = false' : ''}`,
      [req.userId]
    );

    res.json({
      messages: result.rows,
      total: parseInt(countResult.rows[0].total),
      limit: Number(limit),
      offset: Number(offset)
    });
  } catch (error) {
    logger.error('Error fetching messages', error);
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

router.get('/:id', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;

    const result = await query(
      'SELECT * FROM messages WHERE id = $1 AND user_id = $2',
      [id, req.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Message not found' });
    }

    res.json({ message: result.rows[0] });
  } catch (error) {
    logger.error('Error fetching message', error);
    res.status(500).json({ error: 'Failed to fetch message' });
  }
});

router.patch('/:id/read', async (req: AuthRequest, res) => {
  try {
    const { id } = req.params;
    const { isRead } = req.body;

    const result = await query(
      'UPDATE messages SET is_read = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 AND user_id = $3 RETURNING *',
      [isRead, id, req.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Message not found' });
    }

    res.json({ message: result.rows[0] });
  } catch (error) {
    logger.error('Error updating message read status', error);
    res.status(500).json({ error: 'Failed to update message' });
  }
});

router.get('/thread/:threadId', async (req: AuthRequest, res) => {
  try {
    const { threadId } = req.params;

    const result = await query(
      `SELECT * FROM messages
       WHERE thread_id = $1 AND user_id = $2
       ORDER BY received_at ASC`,
      [threadId, req.userId]
    );

    res.json({ messages: result.rows });
  } catch (error) {
    logger.error('Error fetching thread messages', error);
    res.status(500).json({ error: 'Failed to fetch thread messages' });
  }
});

router.get('/stats/summary', async (req: AuthRequest, res) => {
  try {
    const stats = await query(
      `SELECT
         COUNT(*) as total_messages,
         COUNT(*) FILTER (WHERE is_read = false) as unread_messages,
         COUNT(*) FILTER (WHERE platform = 'slack') as slack_messages,
         COUNT(*) FILTER (WHERE platform = 'outlook') as outlook_messages
       FROM messages
       WHERE user_id = $1`,
      [req.userId]
    );

    res.json({ stats: stats.rows[0] });
  } catch (error) {
    logger.error('Error fetching message stats', error);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

export default router;
