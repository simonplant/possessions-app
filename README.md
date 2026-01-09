# Possessions App

A mobile-first web application for personal inventory management with AI-powered features.

## Features

- **Smart Inventory**: Photo/video upload with AI-powered item detection and cataloging
- **Flexible Organization**: Track items across homes, rooms, storage units, and boxes
- **AI Chat Interface**: Natural language queries to find and manage your items
- **Moving Management**: Checklists and status tracking for moving items between locations
- **Insurance Documentation**: Maintain records with photos and values for insurance claims
- **Estate Planning**: Comprehensive inventory for estate planning purposes

## Tech Stack

- **Frontend/Backend**: Next.js 16 (App Router) with TypeScript
- **Database**: PostgreSQL 16 with Drizzle ORM
- **AI**: Anthropic Claude API (Vision & Chat)
- **Styling**: Tailwind CSS 4 + shadcn/ui component library
- **Icons**: Lucide React
- **Development**: Docker Compose

## Getting Started

### Prerequisites

- Node.js 20 or later
- Docker and Docker Compose
- Anthropic API key ([get one here](https://console.anthropic.com/))

### Installation

1. Clone the repository and install dependencies:

   ```bash
   npm install
   ```

2. Set up environment variables:

   ```bash
   cp .env.example .env.local
   ```

   Edit `.env.local` and add your Claude API key:

   ```
   ANTHROPIC_API_KEY=your_api_key_here
   ```

3. Start the PostgreSQL database:

   ```bash
   npm run docker:up
   ```

4. Initialize the database:

   ```bash
   npm run db:push
   ```

5. Start the development server:

   ```bash
   npm run dev
   ```

6. Open [http://localhost:3000](http://localhost:3000) in your browser

## Development

See [CLAUDE.md](./CLAUDE.md) for detailed development documentation, including:

- Architecture overview
- Service layer design
- Database schema
- Development commands
- Code quality tools

### Quick Commands

```bash
# Development
npm run dev              # Start dev server
npm run build           # Build for production
npm run start           # Start production server

# Database
npm run db:studio       # Open database viewer
npm run db:push         # Update database schema
npm run docker:up       # Start PostgreSQL
npm run docker:down     # Stop PostgreSQL

# Code Quality
npm run lint            # Run ESLint
npm run format          # Format with Prettier
npm run type-check      # TypeScript checking
```

## Project Structure

- `/src/app` - Next.js pages and API routes
- `/src/components` - Reusable UI components
  - `/src/components/ui` - shadcn/ui base components (Button, Card, etc.)
- `/src/services` - Business logic services (Inventory, Vision, Search, Chat)
- `/src/db` - Database schema and migrations
- `/src/lib` - Shared utilities and service factory
- `/docs` - Project documentation

## License

Private project
