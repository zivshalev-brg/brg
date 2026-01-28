# Unified Messaging Dashboard

A modern web application that unifies your Slack messages and Outlook emails in a single dashboard with AI-powered reply suggestions that match your communication style.

## Features

- **Unified Inbox**: View all your Slack messages and Outlook emails in one place
- **Prioritized Unread Messages**: Automatic prioritization of unread messages
- **AI-Powered Reply Suggestions**: Get context-aware reply suggestions powered by Claude AI
- **Tone Matching**: AI learns your communication style and generates replies that match your tone
- **Real-time Updates**: Live message synchronization via WebSocket
- **Direct Responses**: Send replies directly from the app to Slack or Outlook
- **Persistent Connections**: Maintains active connections to both Slack and Outlook

## Tech Stack

### Backend
- Node.js with Express
- TypeScript
- PostgreSQL database
- Socket.io for real-time updates
- Slack Web API & Socket Mode
- Microsoft Graph API
- Anthropic Claude API for AI features

### Frontend
- React with TypeScript
- Vite for build tooling
- Tailwind CSS for styling
- React Query for data fetching
- Socket.io client for real-time updates
- Zustand for state management

## Prerequisites

Before you begin, ensure you have the following installed:
- Node.js (v18 or higher)
- PostgreSQL (v14 or higher)
- npm or yarn

You'll also need to create accounts and obtain API credentials for:
- Slack App (with OAuth & Socket Mode)
- Microsoft Azure App Registration
- Anthropic API key

## Installation

### 1. Clone the repository

```bash
git clone <repository-url>
cd brg
```

### 2. Install dependencies

```bash
npm install
```

This will install dependencies for both the backend and frontend workspaces.

### 3. Set up PostgreSQL

Create a new PostgreSQL database:

```bash
createdb unified_messages
```

### 4. Configure environment variables

#### Backend (.env)

Copy the example environment file:

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` and fill in your credentials:

```env
# Server Configuration
PORT=3001
NODE_ENV=development

# Database
DATABASE_URL=postgresql://username:password@localhost:5432/unified_messages

# JWT Secret (generate a secure random string)
JWT_SECRET=your-secret-key-change-in-production

# Slack Configuration
SLACK_CLIENT_ID=your-slack-client-id
SLACK_CLIENT_SECRET=your-slack-client-secret
SLACK_SIGNING_SECRET=your-slack-signing-secret
SLACK_REDIRECT_URI=http://localhost:3001/auth/slack/callback

# Microsoft/Outlook Configuration
MICROSOFT_CLIENT_ID=your-microsoft-client-id
MICROSOFT_CLIENT_SECRET=your-microsoft-client-secret
MICROSOFT_TENANT_ID=common
MICROSOFT_REDIRECT_URI=http://localhost:3001/auth/microsoft/callback

# Anthropic API
ANTHROPIC_API_KEY=your-anthropic-api-key

# Frontend URL
FRONTEND_URL=http://localhost:3000
```

### 5. Set up API Integrations

#### Slack App Setup

1. Go to [Slack API](https://api.slack.com/apps)
2. Create a new app
3. Enable Socket Mode and generate an App-Level Token
4. Add OAuth Scopes:
   - `channels:history`
   - `channels:read`
   - `chat:write`
   - `groups:history`
   - `groups:read`
   - `im:history`
   - `im:read`
   - `mpim:history`
   - `mpim:read`
   - `users:read`
   - `users:read.email`
5. Set OAuth Redirect URL: `http://localhost:3001/auth/slack/callback`
6. Copy Client ID, Client Secret, and Signing Secret to your `.env` file

#### Microsoft Azure App Setup

1. Go to [Azure Portal](https://portal.azure.com)
2. Navigate to Azure Active Directory > App registrations
3. Create a new registration
4. Add API permissions:
   - `User.Read`
   - `Mail.ReadWrite`
   - `Mail.Send`
5. Add redirect URI: `http://localhost:3001/auth/microsoft/callback`
6. Create a client secret
7. Copy Application (client) ID and client secret to your `.env` file

#### Anthropic API

1. Sign up at [Anthropic](https://www.anthropic.com)
2. Generate an API key from your dashboard
3. Add it to your `.env` file

### 6. Run database migrations

```bash
npm run db:migrate --workspace=backend
```

## Running the Application

### Development Mode

Run both backend and frontend concurrently:

```bash
npm run dev
```

Or run them separately:

```bash
# Terminal 1 - Backend
npm run dev:backend

# Terminal 2 - Frontend
npm run dev:frontend
```

The application will be available at:
- Frontend: http://localhost:3000
- Backend API: http://localhost:3001

### Production Build

```bash
npm run build
npm start
```

## Usage

1. **Register an Account**: Navigate to http://localhost:3000 and create an account

2. **Connect Integrations**:
   - Go to the Integrations page
   - Connect your Slack workspace
   - Connect your Outlook account

3. **View Messages**:
   - Messages will start syncing automatically
   - Use filters to view Slack or Outlook messages
   - Toggle "Show unread only" to focus on unread messages

4. **Reply to Messages**:
   - Click on any message to view details
   - Click "Get AI Reply Suggestions" to generate context-aware replies
   - Edit the suggestion or write your own reply
   - Click "Send" to reply directly via Slack or Outlook

5. **Real-time Updates**:
   - New messages appear automatically
   - No need to refresh the page

## Project Structure

```
brg/
├── backend/
│   ├── src/
│   │   ├── database/
│   │   │   ├── db.ts
│   │   │   ├── schema.sql
│   │   │   └── migrate.ts
│   │   ├── middleware/
│   │   │   └── auth.middleware.ts
│   │   ├── routes/
│   │   │   ├── auth.routes.ts
│   │   │   ├── messages.routes.ts
│   │   │   └── reply.routes.ts
│   │   ├── services/
│   │   │   ├── slack.service.ts
│   │   │   ├── microsoft.service.ts
│   │   │   ├── ai-reply.service.ts
│   │   │   ├── websocket.service.ts
│   │   │   └── sync.service.ts
│   │   ├── types/
│   │   │   └── index.ts
│   │   ├── utils/
│   │   │   └── logger.ts
│   │   └── index.ts
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── MessageList.tsx
│   │   │   └── MessageDetail.tsx
│   │   ├── pages/
│   │   │   ├── Login.tsx
│   │   │   ├── Register.tsx
│   │   │   ├── Dashboard.tsx
│   │   │   └── Integrations.tsx
│   │   ├── services/
│   │   │   ├── api.ts
│   │   │   └── websocket.ts
│   │   ├── store/
│   │   │   └── authStore.ts
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── index.css
│   ├── package.json
│   └── tsconfig.json
└── package.json
```

## API Endpoints

### Authentication
- `POST /auth/register` - Register a new user
- `POST /auth/login` - Login
- `GET /auth/integrations` - Get connected integrations
- `GET /auth/slack/authorize` - Get Slack OAuth URL
- `GET /auth/slack/callback` - Slack OAuth callback
- `GET /auth/microsoft/authorize` - Get Microsoft OAuth URL
- `GET /auth/microsoft/callback` - Microsoft OAuth callback

### Messages
- `GET /api/messages` - Get all messages (with filters)
- `GET /api/messages/:id` - Get specific message
- `PATCH /api/messages/:id/read` - Mark message as read/unread
- `GET /api/messages/thread/:threadId` - Get thread messages
- `GET /api/messages/stats/summary` - Get message statistics

### Replies
- `POST /api/reply/suggestions/:messageId` - Generate AI reply suggestions
- `GET /api/reply/suggestions/:messageId` - Get cached suggestions
- `POST /api/reply/send` - Send reply

## Features in Detail

### AI Reply Suggestions

The app uses Claude AI to generate contextual reply suggestions that match your communication style:

1. **Tone Analysis**: Analyzes your sent messages to learn your communication patterns
2. **Context Awareness**: Considers conversation history and thread context
3. **Multiple Options**: Generates brief, moderate, and detailed reply options
4. **Style Matching**: Matches your formality, enthusiasm, directness, and technical level

### Real-time Synchronization

- **Slack**: Uses Socket Mode for instant message delivery
- **Outlook**: Polls Microsoft Graph API every minute for new emails
- **WebSocket**: Pushes updates to frontend in real-time

### Message Prioritization

Messages are prioritized based on:
- Read/unread status
- Recency
- Platform (configurable)

## Troubleshooting

### Database connection issues
- Ensure PostgreSQL is running
- Check DATABASE_URL in .env file
- Run migrations: `npm run db:migrate --workspace=backend`

### Slack connection issues
- Verify Socket Mode is enabled
- Check all required OAuth scopes are added
- Ensure redirect URI matches exactly

### Microsoft/Outlook connection issues
- Verify API permissions are granted (requires admin consent for some)
- Check redirect URI matches exactly
- Ensure tenant ID is correct

### AI suggestions not working
- Verify ANTHROPIC_API_KEY is valid
- Check API rate limits
- Ensure you have sent at least 5 messages for tone analysis

## Contributing

Contributions are welcome! Please follow these steps:

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## License

MIT License - see LICENSE file for details

## Support

For issues and questions, please open an issue on GitHub.
