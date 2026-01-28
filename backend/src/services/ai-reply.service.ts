import Anthropic from '@anthropic-ai/sdk';
import { query } from '../database/db';
import { logger } from '../utils/logger';
import { Message, ToneProfile } from '../types';

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY
});

export async function generateReplySuggestions(messageId: number, userId: number): Promise<string[]> {
  try {
    const messageResult = await query(
      'SELECT * FROM messages WHERE id = $1 AND user_id = $2',
      [messageId, userId]
    );

    if (messageResult.rows.length === 0) {
      throw new Error('Message not found');
    }

    const message: Message = messageResult.rows[0];

    const toneProfile = await getUserToneProfile(userId);
    const conversationContext = await getConversationContext(message);

    const prompt = buildReplyPrompt(message, conversationContext, toneProfile);

    const response = await anthropic.messages.create({
      model: 'claude-3-5-sonnet-20241022',
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: prompt
        }
      ]
    });

    const suggestions: string[] = [];
    const content = response.content[0];

    if (content.type === 'text') {
      const text = content.text;
      const optionMatches = text.match(/(?:Option \d+|Reply \d+):\s*(.+?)(?=(?:Option \d+|Reply \d+)|$)/gs);

      if (optionMatches) {
        suggestions.push(...optionMatches.map(match =>
          match.replace(/^(?:Option \d+|Reply \d+):\s*/i, '').trim()
        ));
      } else {
        suggestions.push(text.trim());
      }
    }

    for (const suggestion of suggestions.slice(0, 3)) {
      await query(
        'INSERT INTO reply_suggestions (message_id, suggested_reply, confidence_score) VALUES ($1, $2, $3)',
        [messageId, suggestion, 0.85]
      );
    }

    return suggestions;
  } catch (error) {
    logger.error('Error generating reply suggestions', error);
    throw error;
  }
}

function buildReplyPrompt(message: Message, context: Message[], toneProfile?: ToneProfile): string {
  let prompt = `You are assisting a user in replying to a message. Generate 3 different reply suggestions that match the user's communication style.\n\n`;

  if (toneProfile) {
    prompt += `User's Communication Style:\n`;
    prompt += `- Formality Level: ${toneProfile.tone_analysis.formality}/100\n`;
    prompt += `- Enthusiasm: ${toneProfile.tone_analysis.enthusiasm}/100\n`;
    prompt += `- Directness: ${toneProfile.tone_analysis.directness}/100\n`;
    prompt += `- Empathy: ${toneProfile.tone_analysis.empathy}/100\n`;
    prompt += `- Technical Level: ${toneProfile.tone_analysis.technical_level}/100\n`;

    if (toneProfile.tone_analysis.common_phrases.length > 0) {
      prompt += `- Common Phrases: ${toneProfile.tone_analysis.common_phrases.join(', ')}\n`;
    }
    prompt += `\n`;
  }

  if (context.length > 0) {
    prompt += `Conversation Context:\n`;
    for (const msg of context.slice(-5)) {
      const sender = msg.is_sent_by_user ? 'User' : msg.sender_name;
      prompt += `${sender}: ${msg.content}\n`;
    }
    prompt += `\n`;
  }

  prompt += `Current Message to Reply To:\n`;
  prompt += `From: ${message.sender_name || message.sender_email}\n`;
  if (message.subject) {
    prompt += `Subject: ${message.subject}\n`;
  }
  prompt += `Content: ${message.content}\n\n`;

  prompt += `Please generate 3 different reply options:\n`;
  prompt += `1. A brief, concise reply\n`;
  prompt += `2. A moderate, balanced reply\n`;
  prompt += `3. A detailed, thorough reply\n\n`;
  prompt += `Format each option as:\nOption 1: [reply text]\nOption 2: [reply text]\nOption 3: [reply text]\n\n`;
  prompt += `Match the user's tone and communication style as described above.`;

  return prompt;
}

async function getConversationContext(message: Message): Promise<Message[]> {
  let contextQuery = '';

  if (message.thread_id) {
    contextQuery = `
      SELECT * FROM messages
      WHERE thread_id = $1 AND user_id = $2
      ORDER BY received_at ASC
      LIMIT 10
    `;
    const result = await query(contextQuery, [message.thread_id, message.user_id]);
    return result.rows;
  }

  if (message.sender_email) {
    contextQuery = `
      SELECT * FROM messages
      WHERE sender_email = $1 AND user_id = $2
      ORDER BY received_at DESC
      LIMIT 5
    `;
    const result = await query(contextQuery, [message.sender_email, message.user_id]);
    return result.rows.reverse();
  }

  return [];
}

async function getUserToneProfile(userId: number): Promise<ToneProfile | undefined> {
  const result = await query(
    'SELECT * FROM user_tone_profiles WHERE user_id = $1',
    [userId]
  );

  return result.rows.length > 0 ? result.rows[0] : undefined;
}

export async function analyzeToneAndUpdateProfile(userId: number): Promise<void> {
  try {
    const messagesResult = await query(
      `SELECT content FROM messages
       WHERE user_id = $1 AND is_sent_by_user = true
       ORDER BY received_at DESC
       LIMIT 50`,
      [userId]
    );

    if (messagesResult.rows.length < 5) {
      logger.info(`Not enough sent messages to analyze tone for user ${userId}`);
      return;
    }

    const sampleMessages = messagesResult.rows.map(row => row.content).join('\n\n---\n\n');

    const prompt = `Analyze the following messages sent by a user and create a communication style profile. Return your analysis in JSON format with the following structure:

{
  "formality": 0-100,
  "enthusiasm": 0-100,
  "directness": 0-100,
  "empathy": 0-100,
  "technical_level": 0-100,
  "common_phrases": ["phrase1", "phrase2"],
  "signature_style": "brief description"
}

Messages:
${sampleMessages}

Provide only the JSON object, no additional text.`;

    const response = await anthropic.messages.create({
      model: 'claude-3-5-sonnet-20241022',
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: prompt
        }
      ]
    });

    const content = response.content[0];
    if (content.type === 'text') {
      const jsonMatch = content.text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const toneAnalysis = JSON.parse(jsonMatch[0]);

        await query(
          `INSERT INTO user_tone_profiles (user_id, tone_analysis, sample_messages_count, last_updated)
           VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
           ON CONFLICT (user_id)
           DO UPDATE SET tone_analysis = $2, sample_messages_count = $3, last_updated = CURRENT_TIMESTAMP`,
          [userId, JSON.stringify(toneAnalysis), messagesResult.rows.length]
        );

        logger.info(`Updated tone profile for user ${userId}`);
      }
    }
  } catch (error) {
    logger.error('Error analyzing tone profile', error);
  }
}
