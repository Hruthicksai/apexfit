<div align="center">

<h1>⚡ ApexFit</h1>

<p><strong>AI-Powered Fitness SaaS — Personal Coach, Smart Workouts & Nutrition Tracking</strong></p>

![Node.js](https://img.shields.io/badge/Node.js-20-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.4-3178C6?style=flat-square&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-pgvector-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-BullMQ-DC382D?style=flat-square&logo=redis&logoColor=white)
![Ollama](https://img.shields.io/badge/Ollama-llama3.2-000000?style=flat-square)
![Stripe](https://img.shields.io/badge/Stripe-Payments-635BFF?style=flat-square&logo=stripe&logoColor=white)

</div>

---

## What is ApexFit?

ApexFit is a **production-grade AI fitness platform** that goes far beyond a simple workout logger. It combines a local LLM (Ollama), a RAG pipeline with pgvector, and cross-domain data analysis to give users a genuinely intelligent personal trainer experience — without any third-party fitness API dependency.

### What problems does it solve?

| Problem | ApexFit Solution |
|---------|-----------------|
| Generic AI advice that ignores your actual data | AI coach builds a **real-time context** from your workouts, nutrition, body stats, and strength history before every response |
| "Why am I stuck?" — no insight into plateaus | **Plateau Analysis Engine** detects stalls via linear regression and cross-references volume, protein, and recovery to explain the *cause* |
| Cookie-cutter workout plans | **6-stage workout recommendation pipeline** — filters by your equipment and injuries, ranks exercises by recency and progression, applies progressive overload automatically |
| Expensive API calls for every AI request | **RAG pipeline** (pgvector HNSW + Cohere rerank) retrieves only the most relevant personal data chunks — keeps prompts short and accurate |
| Forgetting to eat enough protein | **Daily Briefing** computes exactly how many grams of a specific food you need to hit your protein target by midnight |
| No feedback loop between nutrition and training | All features share one `UserFitnessContext` — the coach knows your macros, your lifts, your recovery score, and your injury history simultaneously |

---

## Feature Overview

### 🤖 AI Coach
- Real-time chat with context-aware LLM (Ollama `llama3.2:3b`)
- Builds `UserFitnessContext` from **7 parallel DB queries** before every message
- RAG-augmented responses using your personal embedding store
- Free plan: 5 messages/day (Redis-enforced per JWT `iat`), Pro plan: unlimited
- Persistent chat history

### 📊 Plateau Analysis
- Detects strength plateaus using **linear regression** on your `StrengthLog`
- **Adaptive window**: automatically adjusts analysis period based on your total logged history (new users still get useful output)
- Cross-domain factor checks: Volume drop, Protein drop, Recovery frequency
- Results embedded back into the vector store for future RAG retrieval

### 🏋️ Workout Recommendation (6-Stage Pipeline)
1. Determine recommended muscle group (least-recently trained)
2. Fetch candidate exercises from DB
3. Equipment filter (**soft** — relaxes if nothing matches)
4. Injury filter (**hard** — redirects focus entirely if unsafe)
5. Score + rank by recency, progression trend, RAG context boost, compound priority
6. Apply **double progression** (reps → weight) based on last logged set → LLM rephrases reasoning (never selects exercises — only explains)

### 🥗 Nutrition Tracking
- Log meals manually or via **food photo analysis** (Ollama `llava` vision model)
- USDA FoodData Central integration for verified macro data
- AI-generated weekly meal plans
- Daily macro targets with live progress

### 📈 Progress Tracking
- Body stats timeline (weight, body fat %, muscle mass)
- Strength PRs with automatic detection on log
- Charts with Recharts (volume, weight, body composition trends)

### 💳 Subscription & Payments
- Free / Pro plans via **Stripe**
- Webhook-based plan upgrade, stored in DB
- Feature gating throughout the app

### ⚡ Daily Briefing
- Cached until midnight (Redis TTL = exact seconds remaining in the day)
- Shows: yesterday's workout + nutrition summary, today's recommended focus, recovery score, and a specific food suggestion to close your protein gap (via USDA API)

---

## Tech Stack

### Frontend
| Technology | Version | Purpose |
|------------|---------|---------|
| React | 18 | UI framework |
| TypeScript | 5.2 | Type safety |
| Vite | 5 | Build tool + dev server |
| Tailwind CSS | 3.4 | Styling |
| Recharts | 2.12 | Data visualization |
| TanStack Query | 5 | Server state + caching |
| React Router | 6 | Client-side routing |
| Zustand | 4.5 | Client state |
| Axios | 1.6 | HTTP client |

### Backend
| Technology | Version | Purpose |
|------------|---------|---------|
| Node.js | 20 | Runtime |
| Express | 4.19 | HTTP framework |
| TypeScript | 5.4 | Type safety |
| Prisma | 5.22 | ORM + migrations |
| PostgreSQL + pgvector | — | Relational DB + ANN vector search |
| Redis + BullMQ | 5 | Caching + job queues |
| Ollama | — | Local LLM (`llama3.2:3b`, `nomic-embed-text`, `llava`) |
| Cohere | 8 | Cross-encoder reranking for RAG |
| Stripe | 15 | Subscriptions + webhooks |
| JWT + bcryptjs | — | Auth |
| Helmet + CORS | — | Security headers |
| express-rate-limit | 7 | Per-route rate limiting |

---

## Architecture

### System Overview
```
Frontend (React/Vite)
        │
        │  REST API (JSON)
        ▼
  Express Backend
        │
   ┌────┼────────────────────┐
   ▼    ▼                    ▼
Neon  Redis              Ollama (local)
 DB   Cache              ┌──────────────┐
  │   (BullMQ)           │ llama3.2:3b  │ ← Chat + Reasoning
  │                      │ nomic-embed  │ ← Embeddings (RAG)
  │                      │ llava        │ ← Vision (Food photos)
  │                      └──────────────┘
  │
  └──► pgvector extension
       HNSW index on fitness_embeddings
              │
        Cohere Rerank API
        (top-4 from top-20 candidates)
```

### RAG Pipeline (Coach Chat)
```
User Message
     │
     ▼
pgvector HNSW search (k=20, threshold=0.20)
     │
     ▼
Cohere cross-encoder rerank → top-4 chunks
     │
     ▼
Format: "[PLATEAU_CAUSE · 94%] Your squat has stalled..."
     │
     ▼
Ollama llama3.2:3b (system: UserFitnessContext + RAG chunks + chat history)
     │
     ▼
Response + { rag: { chunksUsed }, usage, limit: { remaining } }
```

### Embedding Types Stored per User
| `chunk_type` | Content | When Updated |
|-------------|---------|-------------|
| `PROFILE_SNAPSHOT` | Full user fitness profile in prose | On every strength log (fire-and-forget) |
| `WORKOUT` | Individual completed workout summaries | After workout completion |
| `NUTRITION` | Daily nutrition logs | After meal logging |
| `PLATEAU_CAUSE` | Plateau analysis result per exercise | When plateau status changes |

---

## Database Schema (Key Tables)

```
User ──────────────────────────────────────────── (central node)
 ├── UserProfile        (1:1)  height, targetWeight, equipment, injuries
 ├── BodyLog[]          (1:N)  weight/fat/muscle time-series
 ├── Workout[]          (1:N)  sessions
 │     └── WorkoutExercise[]   sets/reps/weight per exercise in session
 ├── StrengthLog[]      (1:N)  individual sets (isPR auto-detected)
 ├── NutritionLog[]     (1:N)  one per day (UNIQUE userId+date)
 │     └── Meal[]              individual meals with macros
 ├── CoachMessage[]     (1:N)  chat history
 └── DailyFocus[]       (1:N)  recommended muscle group per day

Exercise (global)       ← WorkoutExercise + StrengthLog reference this

fitness_embeddings      ← pgvector table, no FK (intentional — async writes)
                           HNSW index on embedding_vec (768 dims)
```

**Key design decisions:**
- `exerciseName` is **denormalized** into `StrengthLog` and `WorkoutExercise` — eliminates joins on the high-frequency plateau regression query path
- `fitness_embeddings` has **no FK** on `user_id` — prevents async embedding writes from crashing if a user is deleted mid-flight
- `DailyFocus` stores the **base** muscle group only — injury-safe redirect is computed fresh at read time so stale stored values never cause unsafe suggestions

---

## Redis Caching Strategy

| Cache Key | TTL | Invalidated By |
|-----------|-----|----------------|
| `coach:msgcount:{uid}:{iat}` | 24h | Auto-expiry |
| `daily-briefing:{uid}:pt{n}` | Until midnight (exact seconds) | Auto-expiry |
| `strength-prs:{uid}` | 5 min | `DEL` on strength log write |
| `insights:{uid}` | 1h | Auto-expiry |
| `weekly-report:{uid}` | 7 days | Auto-expiry |
| `exercises:all` | 24h | Auto-expiry (shared across users) |

**Fail-open design**: All Redis calls are wrapped in `.catch(() => {})` — Redis being down never crashes the API. The app gracefully falls back to full DB computation.

---

## Project Structure

```
apexfit/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── layout/        # Sidebar, Header, AppShell
│   │   │   ├── dashboard/     # Daily briefing, overview widgets
│   │   │   ├── workouts/      # Workout cards, exercise planner
│   │   │   ├── progress/      # Charts, PR tracking, body stats
│   │   │   ├── nutrition/     # Macro tracker, meal log, photo scan
│   │   │   ├── coach/         # AI chat interface
│   │   │   └── ui/            # Design system primitives (Button, Card, etc.)
│   │   ├── pages/             # Route-level components
│   │   ├── hooks/             # Custom React hooks
│   │   ├── services/          # Axios API client + endpoint functions
│   │   └── utils/             # constants.ts, formatters, session, fitness math
│   ├── vercel.json            # SPA fallback routing for Vercel
│   └── vite.config.ts
│
└── backend/
    ├── prisma/
    │   ├── schema.prisma       # Full DB schema with all models
    │   └── migrations/        # SQL migration history
    ├── src/
    │   ├── config/            # env.ts, prisma.ts, redis.ts
    │   ├── routes/            # Express route definitions (auth, workout, coach…)
    │   ├── controllers/       # Business logic (coachController is the most complex)
    │   ├── middleware/        # authenticateJWT, errorHandler, notFound
    │   ├── services/
    │   │   ├── anthropic.service.ts      # Ollama/LLM wrapper
    │   │   ├── rag.service.ts            # RAG pipeline + embedding refresh
    │   │   ├── plateau.service.ts        # Plateau analysis (regression + cross-domain)
    │   │   ├── workoutRecommendation.service.ts  # 6-stage recommendation pipeline
    │   │   └── dailyBriefing.service.ts  # Daily briefing + USDA food suggestions
    │   └── utils/
    │       ├── embeddings.ts   # pgvector HNSW search + store helpers
    │       ├── strength.ts     # Linear regression, plateau detection, PR logic
    │       ├── seed.ts         # Exercise seed data
    │       └── seedEmbeddings.ts  # Initial embedding population
    ├── Dockerfile              # Multi-stage Docker build (for production)
    └── render.yaml             # Render deployment blueprint
```

---

## Local Development Setup

### Prerequisites
- Node.js 20+
- PostgreSQL 15+ with the **pgvector** extension
- Redis
- [Ollama](https://ollama.ai) with models pulled

### 1. Clone & Install
```bash
git clone https://github.com/your-username/apexfit.git
cd apexfit

# Frontend
cd frontend && npm install

# Backend
cd ../backend && npm install
```

### 2. Pull Ollama Models
```bash
ollama pull llama3.2:3b       # Chat + reasoning
ollama pull nomic-embed-text  # Embeddings (768 dims)
ollama pull llava             # Food photo calorie scanner
```

### 3. Configure Backend Environment
```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env`:
```env
DATABASE_URL="postgresql://user:password@localhost:5432/apexfit"
REDIS_URL="redis://localhost:6379"
JWT_SECRET="generate-a-strong-random-secret"

OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_CHAT_MODEL=llama3.2:3b
OLLAMA_EMBED_MODEL=nomic-embed-text
OLLAMA_VISION_MODEL=llava
OLLAMA_EMBED_DIMENSIONS=768

COHERE_API_KEY=your_cohere_key      # Free tier: 1000 reranks/month
ANTHROPIC_API_KEY=your_key          # Optional fallback
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRO_PRICE_ID=price_...
USDA_API_KEY=DEMO_KEY               # Or get a free key at fdc.nal.usda.gov
FRONTEND_URL=http://localhost:3000
```

### 4. Enable pgvector & Run Migrations
```bash
# In psql:
CREATE EXTENSION IF NOT EXISTS vector;

# Then:
cd backend
npx prisma migrate dev
npm run db:seed        # Seed exercise library
npm run rag:seed       # Seed initial embeddings (optional)
```

### 5. Configure Frontend Environment
```bash
cp frontend/.env.example frontend/.env
```
```env
VITE_API_BASE_URL=http://localhost:4000/api
VITE_STRIPE_PUBLISHABLE_KEY=pk_test_...
```

### 6. Start Development Servers
```bash
# Terminal 1 — Backend (port 4000)
cd backend && npm run dev

# Terminal 2 — Frontend (port 3000, proxies /api → 4000)
cd frontend && npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

---

## API Endpoints

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/auth/register` | Register new user |
| `POST` | `/api/auth/login` | Login → returns JWT |

### Coach (AI)
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/coach/chat` | AI chat (RAG-augmented, rate-limited) |
| `GET` | `/api/coach/insights` | AI-generated fitness insights (cached 1h) |
| `GET` | `/api/coach/weekly-report` | Weekly AI summary (cached 7d) |
| `GET` | `/api/coach/history` | Chat message history |
| `GET` | `/api/coach/recommended-workout` | 6-stage workout recommendation |
| `GET` | `/api/coach/daily-briefing` | Daily briefing + protein food suggestion |

### Workouts
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/workouts` | List workouts |
| `POST` | `/api/workouts` | Create workout |
| `PATCH` | `/api/workouts/:id/complete` | Mark complete |
| `DELETE` | `/api/workouts/:id` | Delete workout |

### Progress
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/progress/body-logs` | Body stat history |
| `POST` | `/api/progress/body-logs` | Log body stats |
| `GET` | `/api/progress/strength` | Strength summary + plateau flags |
| `POST` | `/api/progress/strength` | Log a strength set (auto PR detection) |
| `GET` | `/api/progress/plateau/:exerciseId` | Detailed plateau cause analysis |

### Nutrition
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/nutrition/today` | Today's nutrition log + meals |
| `POST` | `/api/nutrition/meals` | Log a meal |
| `POST` | `/api/nutrition/analyze-photo` | AI food photo calorie estimation |
| `POST` | `/api/nutrition/meal-plan` | AI-generated weekly meal plan |

### Users & Subscriptions
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/users/me` | Current user + profile |
| `PATCH` | `/api/users/profile` | Update fitness profile |
| `POST` | `/api/subscription/upgrade` | Initiate Stripe checkout |
| `POST` | `/api/subscription/webhook` | Stripe webhook handler |

---

## Key Design Patterns

| Pattern | Where | Why |
|---------|-------|-----|
| **Cache-Aside** | 5 read endpoints | DB/LLM calls are expensive; cache for TTL |
| **Write-Invalidation** | Strength log → `DEL strength-prs` | Stale PR data immediately after new set |
| **Fire-and-Forget** | Embedding refresh, message persist | Never block the HTTP response for async side effects |
| **Fail-Open** | All Redis + Cohere calls | Optional infrastructure must never take down core features |
| **Facade** | `buildContext()` | Hides 7 parallel queries behind one function call |
| **Strategy** | injuryFilter (hard) vs equipmentFilter (soft) | Different enforcement rules, same interface |
| **Denormalization** | `exerciseName` in StrengthLog | Eliminate JOIN on the hot plateau regression path |
| **Adaptive Window** | Plateau analysis | New users get useful output from day 1 |
| **Two-Stage Retrieval** | RAG pipeline | Speed via ANN, accuracy via cross-encoder rerank |
| **LLM as Explainer** | Workout recommendation | Deterministic selection, LLM only rephrases reasoning |

---

## Environment Variables Reference

### Backend (`backend/.env`)
```env
# Server
PORT=4000
NODE_ENV=development

# Database
DATABASE_URL=postgresql://...

# Redis
REDIS_URL=redis://localhost:6379

# Auth
JWT_SECRET=your-strong-random-secret
JWT_EXPIRES_IN=7d

# Ollama (local AI)
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_CHAT_MODEL=llama3.2:3b
OLLAMA_EMBED_MODEL=nomic-embed-text
OLLAMA_VISION_MODEL=llava
OLLAMA_EMBED_DIMENSIONS=768

# AI APIs (optional / Cohere free tier)
ANTHROPIC_API_KEY=
COHERE_API_KEY=

# Stripe
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
STRIPE_PRO_PRICE_ID=

# USDA (DEMO_KEY works for testing: 30 req/hr)
USDA_API_KEY=DEMO_KEY

# CORS
FRONTEND_URL=http://localhost:3000
```

### Frontend (`frontend/.env`)
```env
VITE_API_BASE_URL=http://localhost:4000/api
VITE_STRIPE_PUBLISHABLE_KEY=pk_test_...
```

---

## Deployment

The project includes full CI/CD configuration:

- **Frontend** → Vercel (GitHub Actions auto-deploys on `main`)
- **Backend** → Render via Docker (GitHub Actions builds image → Docker Hub → Render deploy hook)
- **Database** → [Neon](https://neon.tech) (serverless PostgreSQL + pgvector)
- **Redis** → [Upstash](https://upstash.com) (serverless Redis, BullMQ-compatible)

See [`backend/Dockerfile`](./backend/Dockerfile), [`backend/render.yaml`](./backend/render.yaml), and [`.github/workflows/`](./.github/workflows/) for full configuration.

> **Note:** Ollama cannot run on Render's standard tier. For production AI features, point `OLLAMA_BASE_URL` to a VPS running Ollama, or swap to Anthropic/OpenAI API endpoints.

---

## Scripts Reference

### Backend
```bash
npm run dev           # Start with hot-reload (tsx watch)
npm run build         # Compile TypeScript → dist/
npm run start         # Run compiled dist/server.js
npm run type-check    # tsc --noEmit (no output, just type errors)
npm run db:migrate    # Run Prisma migrations (dev)
npm run db:generate   # Regenerate Prisma client
npm run db:studio     # Open Prisma Studio (DB GUI)
npm run db:seed       # Seed exercise library
npm run rag:seed      # Seed initial user embeddings
```

### Frontend
```bash
npm run dev           # Vite dev server (port 3000)
npm run build         # TypeScript compile + Vite production build
npm run preview       # Preview production build locally
npm run type-check    # tsc --noEmit
```

---

<div align="center">

Built with ⚡ by the ApexFit team

</div>
