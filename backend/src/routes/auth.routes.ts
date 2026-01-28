import { Router } from 'express';
import { slackOAuthCallback, getSlackAuthUrl } from '../services/slack.service';
import { microsoftOAuthCallback, getMicrosoftAuthUrl } from '../services/microsoft.service';
import { authenticateToken, AuthRequest } from '../middleware/auth.middleware';
import { query } from '../database/db';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { logger } from '../utils/logger';

const router = Router();

// User registration/login
router.post('/register', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    const existingUser = await query('SELECT id FROM users WHERE email = $1', [email]);
    if (existingUser.rows.length > 0) {
      return res.status(400).json({ error: 'User already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await query(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email',
      [email, passwordHash]
    );

    const user = result.rows[0];
    const token = jwt.sign({ userId: user.id, email: user.email }, process.env.JWT_SECRET!, {
      expiresIn: '7d'
    });

    res.json({ token, user: { id: user.id, email: user.email } });
  } catch (error) {
    logger.error('Registration error', error);
    res.status(500).json({ error: 'Registration failed' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    const result = await query('SELECT id, email, password_hash FROM users WHERE email = $1', [email]);
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = result.rows[0];
    const validPassword = await bcrypt.compare(password, user.password_hash);

    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign({ userId: user.id, email: user.email }, process.env.JWT_SECRET!, {
      expiresIn: '7d'
    });

    res.json({ token, user: { id: user.id, email: user.email } });
  } catch (error) {
    logger.error('Login error', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Slack OAuth
router.get('/slack/authorize', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const authUrl = getSlackAuthUrl(req.userId!);
    res.json({ authUrl });
  } catch (error) {
    logger.error('Slack auth URL generation failed', error);
    res.status(500).json({ error: 'Failed to generate Slack authorization URL' });
  }
});

router.get('/slack/callback', async (req, res) => {
  try {
    const { code, state } = req.query;

    if (!code || !state) {
      return res.redirect(`${process.env.FRONTEND_URL}?error=slack_auth_failed`);
    }

    await slackOAuthCallback(code as string, state as string);
    res.redirect(`${process.env.FRONTEND_URL}?slack_connected=true`);
  } catch (error) {
    logger.error('Slack OAuth callback error', error);
    res.redirect(`${process.env.FRONTEND_URL}?error=slack_auth_failed`);
  }
});

// Microsoft/Outlook OAuth
router.get('/microsoft/authorize', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const authUrl = getMicrosoftAuthUrl(req.userId!);
    res.json({ authUrl });
  } catch (error) {
    logger.error('Microsoft auth URL generation failed', error);
    res.status(500).json({ error: 'Failed to generate Microsoft authorization URL' });
  }
});

router.get('/microsoft/callback', async (req, res) => {
  try {
    const { code, state } = req.query;

    if (!code || !state) {
      return res.redirect(`${process.env.FRONTEND_URL}?error=microsoft_auth_failed`);
    }

    await microsoftOAuthCallback(code as string, state as string);
    res.redirect(`${process.env.FRONTEND_URL}?microsoft_connected=true`);
  } catch (error) {
    logger.error('Microsoft OAuth callback error', error);
    res.redirect(`${process.env.FRONTEND_URL}?error=microsoft_auth_failed`);
  }
});

// Get user's connected integrations
router.get('/integrations', authenticateToken, async (req: AuthRequest, res) => {
  try {
    const result = await query(
      `SELECT platform, platform_user_email, is_active, created_at
       FROM user_integrations
       WHERE user_id = $1`,
      [req.userId]
    );

    res.json({ integrations: result.rows });
  } catch (error) {
    logger.error('Failed to fetch integrations', error);
    res.status(500).json({ error: 'Failed to fetch integrations' });
  }
});

export default router;
