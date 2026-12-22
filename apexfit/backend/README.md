# ⚡ ApexFit — AI-Powered Fitness SaaS

A production-grade fitness tracking platform powered by Claude AI.

## Project Structure

```
apexfit/
├── frontend/          # React + Vite + TypeScript
│   └── src/
│       ├── components/    # Reusable UI components
│       │   ├── layout/    # Sidebar, Header, AppShell
│       │   ├── dashboard/ # Dashboard widgets
│       │   ├── workouts/  # Workout cards, planner
│       │   ├── progress/  # Charts, body stats
│       │   ├── nutrition/ # Macro tracker, meal log
│       │   ├── coach/     # AI chat interface
│       │   └── ui/        # Design system primitives
│       ├── pages/         # Route-level page components
│       ├── hooks/         # Custom React hooks
│       ├── context/       # Global state (Auth, Theme)
│       ├── services/      # API client functions
│       ├── utils/         # Helpers, formatters
│       └── styles/        # Global CSS, design tokens
│
└── backend/           # Node.js + Express + TypeScript
    └── src/
        ├── routes/        # Express route definitions
        ├── controllers/   # Business logic handlers
        ├── middleware/     # Auth, validation, logging
        ├── models/        # Prisma DB schemas
        ├── services/      # External APIs (Claude, RAG, etc.)
        ├── utils/         # Shared utilities
        └── config/        # DB, env, app config
```

## Tech Stack

### Frontend
- **React 18** + **TypeScript** + **Vite**
- **Tailwind CSS** + custom design tokens
- **Recharts** for data visualization
- **React Query** for server state
- **React Router v6** for navigation
- **Zustand** for client state

### Backend
- **Node.js** + **Express** + **TypeScript**
- **PostgreSQL** + **Prisma ORM**
- **Redis** for caching + BullMQ queues
- **Claude API** (Anthropic) for AI coaching
- **Ollama** for local embeddings and RAG retrieval
- **Stripe** for subscriptions

## Quick Start

### Frontend
```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

### Backend
```bash
cd backend
npm install
cp .env.example .env
npx prisma migrate dev
npm run dev
```

## Environment Variables

See `.env.example` in each folder for required variables.
