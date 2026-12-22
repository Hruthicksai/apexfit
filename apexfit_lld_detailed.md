# ApexFit — Complete Low Level Design (LLD)

---

## 1. Entity Relationship Diagram (Database Schema)

```mermaid
erDiagram
    USER {
        string id PK
        string email UK
        string name
        string passwordHash
        enum plan
        string stripeCustomId
        datetime createdAt
    }

    USER_PROFILE {
        string id PK
        string userId FK
        float height
        float targetWeight
        int age
        string activityLevel
        string goals
        string equipment
        string injuries
    }

    BODY_LOG {
        string id PK
        string userId FK
        float weight
        float bodyFat
        float muscleMass
        string notes
        datetime loggedAt
    }

    WORKOUT {
        string id PK
        string userId FK
        string name
        enum type
        enum intensity
        int durationMin
        int caloriesBurned
        float volumeKg
        boolean completed
        datetime completedAt
        datetime scheduledAt
    }

    EXERCISE {
        string id PK
        string name UK
        enum muscleGroup
        string equipment
        string description
    }

    WORKOUT_EXERCISE {
        string id PK
        string workoutId FK
        string exerciseId FK
        string exerciseName
        int sets
        int reps
        float weightKg
        int restSec
        int order
    }

    STRENGTH_LOG {
        string id PK
        string userId FK
        string exerciseId FK
        string exerciseName
        float weightKg
        int reps
        boolean isPR
        datetime loggedAt
    }

    NUTRITION_LOG {
        string id PK
        string userId FK
        date date UK
        int calories
        float proteinG
        float carbsG
        float fatsG
    }

    MEAL {
        string id PK
        string userId FK
        string nutritionLogId FK
        string name
        int calories
        float proteinG
        float carbsG
        float fatsG
        datetime loggedAt
    }

    COACH_MESSAGE {
        string id PK
        string userId FK
        string role
        string content
        int tokens
        datetime createdAt
    }

    DAILY_FOCUS {
        string id PK
        string userId FK
        date date UK
        string focus
    }

    FITNESS_EMBEDDINGS {
        string id PK
        string user_id
        string chunk_type
        string content
        vector embedding_vec
        json metadata
        datetime created_at
    }

    SUBSCRIPTION_LOG {
        string id PK
        string userId
        string fromPlan
        string toPlan
        string transactionId
        int amountPaise
    }

    USER ||--o| USER_PROFILE : "has"
    USER ||--o{ BODY_LOG : "logs"
    USER ||--o{ WORKOUT : "creates"
    USER ||--o{ STRENGTH_LOG : "logs"
    USER ||--o{ NUTRITION_LOG : "tracks"
    USER ||--o{ MEAL : "eats"
    USER ||--o{ COACH_MESSAGE : "chats"
    USER ||--o{ DAILY_FOCUS : "receives"
    WORKOUT ||--o{ WORKOUT_EXERCISE : "contains"
    EXERCISE ||--o{ WORKOUT_EXERCISE : "used in"
    EXERCISE ||--o{ STRENGTH_LOG : "tracked by"
    NUTRITION_LOG ||--o{ MEAL : "contains"
```

---

## 2. UML Class Diagram — Service Layer

```mermaid
classDiagram

    class CoachController {
        +buildContext(userId) UserFitnessContext
        +checkFreeMessageLimit(userId, iat) LimitResult
        +coachChat(req, res, next) void
        +getInsights(req, res, next) void
        +getWeeklyReport(req, res, next) void
        +getChatHistory(req, res, next) void
        +generateRecommendedWorkoutHandler(req, res, next) void
        +getDailyBriefingHandler(req, res, next) void
        -calculateTDEE(weight, height, age, activity) number
        -calculateCalorieTarget(tdee, weight, target) number
    }

    class RAGService {
        +buildRAGContext(userId, query) string
        +refreshProfileSnapshot(userId) void
        +refreshPlateauCauseSnapshots(userId, lifts) void
        -cohereRerank(query, chunks, topN) EmbeddingChunk[]
    }

    class AnthropicService {
        +chat(messages, ctx) ChatResult
        +generateInsights(ctx) string
        +generateWeeklyReport(ctx, opts) string
        +callOllamaGenerate(prompt) string
        +formatContext(ctx) string
    }

    class PlateauAnalysisService {
        +analyzePlateauCause(userId, exerciseId) PlateauAnalysis
        +computeAdaptiveWindow(userId) WindowConfig
        -checkVolumeDropped(userId, window, baseline) PlateauFinding
        -checkProteinDropped(userId, window, baseline) PlateauFinding
        -checkRecoveryDropped(userId, window, baseline) PlateauFinding
    }

    class WorkoutRecommendationService {
        +generateRecommendedWorkout(userId, ctx) RecommendedWorkout
        -filterByEquipment(exercises, equipment) Exercise[]
        -filterByInjury(exercises, injuries) Exercise[]
        -rankExercises(exercises, history) ScoredExercise[]
        -computeProgressiveOverload(exercise, lastSet) OverloadTarget
        -rephraseWithLLM(reasoning, exercises) string
    }

    class DailyBriefingService {
        +getDailyBriefing(userId, proteinTarget, injuries) DailyBriefing
        +getRecommendedFocus(userId, injuries) string
        +getRecoveryScore(userId) RecoveryResult
        -getStreak(userId) number
        -getYesterdaySummary(userId) YesterdaySummary
        -getSuggestedDinner(proteinRemaining, injuryFilter) DinnerSuggestion
    }

    class ExerciseScoring {
        +scoreExercise(exercise, history, ragSignal) ScoredExercise
        +rankExercises(exercises, history) ScoredExercise[]
        -recencyScore(lastLoggedAt) number
        -progressionScore(history) number
        -ragMentionBoost(exerciseName, ragContext) number
        -compoundPriority(exercise) number
    }

    class EmbeddingsConfig {
        +generateEmbedding(text) number[]
        +searchRelevantChunks(userId, query, k, threshold) EmbeddingChunk[]
        +storeEmbedding(userId, type, content, metadata) void
        +storeProfileSnapshot(userId, content, metadata) void
        +upsertPlateauCauseEmbedding(userId, exerciseId, content) void
        +deletePlateauCauseEmbedding(userId, exerciseId) void
    }

    class StrengthUtil {
        +computeStrengthSummary(userId) StrengthSummary[]
        +logStrengthSet(userId, exerciseId, weight, reps) LogResult
        -computeLinearRegression(points) RegressionResult
        -detectPlateau(slope) boolean
    }

    CoachController --> RAGService : uses
    CoachController --> AnthropicService : uses
    CoachController --> DailyBriefingService : uses
    CoachController --> WorkoutRecommendationService : uses
    CoachController --> StrengthUtil : uses
    RAGService --> EmbeddingsConfig : uses
    RAGService --> PlateauAnalysisService : uses
    WorkoutRecommendationService --> ExerciseScoring : uses
    WorkoutRecommendationService --> RAGService : uses
    WorkoutRecommendationService --> AnthropicService : uses (rephrase only)
    DailyBriefingService --> StrengthUtil : uses
```

---

## 3. UML Class Diagram — Domain Interfaces

```mermaid
classDiagram

    class UserFitnessContext {
        +name string
        +weight number
        +height number
        +targetWeight number
        +bodyFat number
        +muscleMass number
        +totalWorkouts number
        +caloriesConsumed number
        +caloriesTarget number
        +proteinToday number
        +proteinTarget number
        +carbsConsumed number
        +fatsConsumed number
        +recoveryScore number
        +recoveryNote string
        +recommendedFocus string
        +injuries string
        +equipment string
        +goalDirection string
        +ragContext string
        +recentWorkouts WorkoutSummary[]
        +strengthPRs StrengthPR[]
        +todayMeals MealSummary[]
        +plateauLift string
    }

    class StrengthSummary {
        +exerciseId string
        +exerciseName string
        +muscleGroup string
        +current number
        +target number
        +pct number
        +plateau boolean
        +trendSlope number
        +maxReps number
    }

    class PlateauAnalysis {
        +exerciseName string
        +muscleGroup string
        +isPlateaued boolean
        +hasEnoughData boolean
        +headline string
        +findings PlateauFinding[]
        +windowDays number
        +baselineDays number
    }

    class PlateauFinding {
        +factor string
        +flagged boolean
        +summary string
        +windowValue number
        +baselineValue number
    }

    class RecommendedWorkout {
        +focus string
        +exercises RecommendedExercise[]
        +progressionNote string
        +reasoning string
    }

    class RecommendedExercise {
        +name string
        +sets number
        +reps string
        +restSeconds number
        +notes string
    }

    class DailyBriefing {
        +timeOfDay string
        +yesterday YesterdayData
        +today TodayData
    }

    class EmbeddingChunk {
        +content string
        +chunk_type string
        +similarity number
        +metadata Record
    }

    PlateauAnalysis "1" --> "many" PlateauFinding : contains
    RecommendedWorkout "1" --> "many" RecommendedExercise : contains
    UserFitnessContext "1" --> "many" StrengthSummary : has
```

---

## 4. Sequence Diagram — Coach Chat (Most Complex Flow)

```mermaid
sequenceDiagram
    actor User
    participant FE as Frontend (React)
    participant API as Express API
    participant Redis
    participant DB as PostgreSQL
    participant RAG as RAG Service
    participant Cohere as Cohere Rerank API
    participant Ollama as Ollama LLM

    User->>FE: Types message in coach chat
    FE->>API: POST /api/coach/chat { messages, userContext }

    API->>Redis: INCR coach:msgcount:{uid}:{iat}
    Redis-->>API: count = 3
    note over API: count ≤ 5 → allowed (FREE plan)

    par Build Context (7 parallel queries)
        API->>DB: user + profile
        API->>DB: latest body log
        API->>DB: workout aggregate count
        API->>DB: today's nutrition + meals
        API->>DB: recent 5 workouts (last 7 days)
        API->>DB: strength logs → regression → StrengthSummary
        API->>DB: workout history → recommendedFocus + recoveryScore
    end
    DB-->>API: all 7 results merged into UserFitnessContext

    API->>RAG: buildRAGContext(userId, lastMessage)
    RAG->>DB: pgvector HNSW search (k=20, threshold=0.20)
    DB-->>RAG: 20 candidate chunks
    RAG->>Cohere: POST /v1/rerank { query, documents: 20 chunks }
    Cohere-->>RAG: ranked results, top-4
    RAG-->>API: formatted context string "[PLATEAU_CAUSE · 94%]..."

    API->>Ollama: POST /api/chat { system: ctx+rag, messages }
    Ollama-->>API: { content, inputTokens, outputTokens }

    API->>DB: coachMessage.createMany() (fire-and-forget)

    API-->>FE: { message, rag: {chunksUsed}, usage, limit: {remaining: 2} }
    FE-->>User: Renders AI response
```

---

## 5. Sequence Diagram — Daily Briefing

```mermaid
sequenceDiagram
    actor User
    participant FE as Frontend
    participant API as Express API
    participant Redis
    participant DB as PostgreSQL
    participant USDA as USDA FoodData API

    User->>FE: Opens Dashboard
    FE->>API: GET /api/coach/daily-briefing?proteinTarget=150

    API->>Redis: GET "daily-briefing:{uid}:pt150"
    alt Cache HIT
        Redis-->>API: cached JSON
        API-->>FE: briefing (fast path, ~5ms)
    else Cache MISS
        Redis-->>API: null

        par Fetch briefing data
            API->>DB: yesterday's workout (completedAt in [yesterday])
            API->>DB: yesterday's nutrition log (proteinG)
            API->>DB: workout history → least-recently-trained muscle
            API->>DB: recent workouts → recovery score (training load)
        end

        API->>USDA: GET /foods/search?query="chicken breast"
        USDA-->>API: { protein per 100g: 31g }
        note over API: grams = proteinRemaining / (31/100) = X grams

        API->>Redis: SETEX "daily-briefing:{uid}:pt150" secondsUntilMidnight data
        API-->>FE: briefing
    end
    FE-->>User: Shows Daily Briefing card
```

---

## 6. Sequence Diagram — Workout Recommendation (6-Stage Pipeline)

```mermaid
sequenceDiagram
    participant API as Express API
    participant DB as PostgreSQL
    participant RAG as RAG Service
    participant Score as ExerciseScoring
    participant Ollama as Ollama LLM

    API->>DB: buildContext() → recommendedFocus = "SHOULDERS"

    API->>DB: exercises WHERE muscleGroup = "SHOULDERS"
    DB-->>API: [OHP, Lateral Raise, Face Pull, Arnold Press, ...]

    note over API: STAGE 3 — Equipment Filter (SOFT)
    API->>API: filter by user.equipment
    alt All exercises filtered out
        API->>API: relax filter, use all, notify user
    end

    note over API: STAGE 4 — Injury Filter (HARD)
    API->>API: injuryFilter(exercises, "left shoulder")
    note over API: If entire focus is unsafe → redirect to BACK

    API->>RAG: buildRAGContext("shoulder workout exercises")
    RAG-->>API: "[WORKOUT · 78%] OHP session 80kg..."

    note over API: STAGE 5 — Ranking
    API->>Score: rankExercises(candidates, strengthHistory, ragContext)
    Score->>DB: StrengthLog WHERE exerciseId IN [...] ORDER BY loggedAt DESC
    DB-->>Score: per-exercise history
    Score->>Score: recencyScore + regressionTrend + ragBoost + compoundPriority
    Score-->>API: sorted ScoredExercise[]

    note over API: STAGE 6 — Progressive Overload
    API->>DB: last StrengthLog per selected exercise
    DB-->>API: { OHP: 60kg×8, Lateral: 12kg×12 }
    API->>API: If reps < top of range → add reps
    note over API: If reps = top of range → add weight (double progression)

    API->>Ollama: rephrase reasoning text (NOT exercise selection)
    Ollama-->>API: natural language explanation
    API->>API: validate: no hallucinated exercise names
    alt Validation fails
        API->>API: fallback to deterministic reasoning text
    end

    API-->>API: RecommendedWorkout { focus, exercises, progressionNote, reasoning }
```

---

## 7. Sequence Diagram — Log Strength (Write Path + Invalidation)

```mermaid
sequenceDiagram
    actor User
    participant FE as Frontend
    participant API as Express API
    participant DB as PostgreSQL
    participant Redis
    participant RAG as RAG Service
    participant Embed as Embeddings

    User->>FE: Logs Squat: 100kg × 5 reps
    FE->>API: POST /api/progress/strength

    API->>DB: StrengthLog.create({ userId, exerciseId, weightKg: 100, reps: 5 })
    DB->>DB: isPR check vs MAX(weightKg) WHERE exerciseId = squat
    DB-->>API: { logId, isPR: true }

    API->>Redis: DEL "strength-prs:{userId}"
    note over Redis: Cache invalidated immediately

    API-->>FE: { isPR: true, weightKg: 100, reps: 5 }
    FE-->>User: Shows PR badge 🎉

    note over API: Fire-and-forget (non-blocking)
    API-)RAG: refreshProfileSnapshot(userId)
    RAG->>DB: computeStrengthSummary() → check plateaus
    RAG->>Embed: storeProfileSnapshot() → update embedded profile
    RAG->>Embed: upsertPlateauCauseEmbedding() if plateau changed
```

---

## 8. Sequence Diagram — Plateau Analysis

```mermaid
sequenceDiagram
    participant API as Express API
    participant PlateauSvc as PlateauAnalysisService
    participant DB as PostgreSQL

    API->>PlateauSvc: analyzePlateauCause(userId, exerciseId)

    PlateauSvc->>PlateauSvc: computeAdaptiveWindow(userId)
    note over PlateauSvc: totalHistory = 21 days<br/>recentDays = ceil(21/2) = 11<br/>baselineDays = 10

    PlateauSvc->>DB: StrengthLog WHERE exerciseId ORDER BY loggedAt
    DB-->>PlateauSvc: all sets for this exercise

    PlateauSvc->>PlateauSvc: linearRegression(sets) → trendSlope
    note over PlateauSvc: slope < threshold → isPlateaued = true

    par Cross-domain factor checks
        PlateauSvc->>DB: workouts in recent window → session count
        PlateauSvc->>DB: workouts in baseline window → session count
        note over PlateauSvc: VOLUME: recent 8 sessions vs baseline 11 → flagged ✓

        PlateauSvc->>DB: nutritionLogs in recent window → avg proteinG
        PlateauSvc->>DB: nutritionLogs in baseline window → avg proteinG
        note over PlateauSvc: NUTRITION: recent 88g vs baseline 120g → 27% drop → flagged ✓

        PlateauSvc->>DB: workout dates → avg rest between sessions
        note over PlateauSvc: RECOVERY: recent 1.2d vs baseline 1.8d → not flagged ✗
    end

    PlateauSvc-->>API: PlateauAnalysis {
        headline: "Likely cause: lower protein + reduced volume",
        findings: [
            { factor: "nutrition", flagged: true, windowValue: 88, baselineValue: 120 },
            { factor: "volume", flagged: true, windowValue: 8, baselineValue: 11 },
            { factor: "recovery", flagged: false, ... }
        ]
    }
```

---

## 9. Database Schema — Detailed Table Relations

### 9.1 User → Everything (Star Pattern)
```
User is the central node. ALL tables except Exercise and fitness_embeddings
(which are global/managed separately) cascade-delete from User.

User
 ├── UserProfile        (1:1) — fitness profile, equipment, injuries
 ├── BodyLog[]          (1:N) — weight/fat/muscle time-series
 ├── Workout[]          (1:N) — each workout session
 │     └── WorkoutExercise[] (1:N) — exercises IN the workout
 ├── StrengthLog[]      (1:N) — individual sets logged (PR tracking)
 ├── NutritionLog[]     (1:N) — one per day (UNIQUE userId+date)
 │     └── Meal[]       (1:N) — individual meals within the day
 ├── CoachMessage[]     (1:N) — chat history with AI coach
 └── DailyFocus[]       (1:N) — one per day (UNIQUE userId+date)

Exercise (global, no userId)
 ├── WorkoutExercise[]  ← used inside user workouts
 └── StrengthLog[]      ← tracked by users

fitness_embeddings (no FK — managed by raw SQL)
 └── user_id (string, not enforced by DB) — isolates per user at query time
```

### 9.2 Key Indexes and Why

| Table | Index | Query It Enables |
|---|---|---|
| `body_logs` | `(userId, loggedAt)` | "Latest body log for user" — used in `buildContext()` |
| `workouts` | `(userId, scheduledAt)` | "This week's workouts" — used in `buildContext()` |
| `strength_logs` | `(userId, exerciseId, loggedAt)` | "All sets for this exercise ordered by time" — plateau regression |
| `nutrition_logs` | UNIQUE `(userId, date)` | "Today's nutrition log" — upsert pattern |
| `coach_messages` | `(userId, createdAt)` | "Last 50 messages for user" — chat history |
| `daily_focus` | UNIQUE `(userId, date)` | "Today's focus" — upsert pattern |
| `fitness_embeddings` | HNSW on `embedding_vec` | ANN vector search — core of RAG |
| `fitness_embeddings` | `(user_id, chunk_type)` | Filter by type before vector search |

### 9.3 Denormalization Decisions

```
WorkoutExercise.exerciseName  ← copied from Exercise.name at insert time
StrengthLog.exerciseName      ← copied from Exercise.name at insert time

WHY: Exercise names are immutable after creation. The strength log query
pattern is: fetch all sets for user across time → never needs exercise details.
Adding a JOIN doubles query complexity on a table hit thousands of times
for plateau analysis. Denormalization eliminates the join.

RISK: If an exercise name were changed (it isn't), historical logs would mismatch.
This is an accepted trade-off documented in the schema comment.
```

### 9.4 The Two "Special" Tables

**`DailyFocus`** — stores the BASE muscle group recommendation only:
```
focus = "SHOULDERS"   (NOT "SHOULDERS (injury-safe)")

Injury safety is computed FRESH at read time (not stored).
If user adds "shoulder injury" to profile AFTER today's focus was stored,
reading focus = "SHOULDERS" and then applying injury filter will
correctly redirect to a safe group. If injury-adjusted value were stored,
it would go stale.
```

**`fitness_embeddings`** — intentionally has NO foreign key:
```
user_id = string (not enforced by DB FK)

WHY: Embedding writes happen asynchronously (fire-and-forget). If a user
account is deleted while an embedding write is in flight, a FK constraint
would cause the write to fail and crash the async task. Without FK,
the orphaned embedding is harmless and gets naturally ignored
(filtered by user_id in queries; no user = no query).

Cleanup can be done on a background job basis.
```

---

## 10. Redis Architecture

```mermaid
graph TD
    A[Request arrives] --> B{redis.get cache key}
    B -->|HIT| C[Return cached JSON ~5ms]
    B -->|MISS| D[Compute: DB queries / LLM]
    B -->|Redis DOWN| D
    D --> E[redis.setex key TTL result]
    E -->|Redis DOWN| F[.catch silent skip]
    E -->|Success| G[Return result]
    F --> G

    H[Write operation] --> I[DB write]
    I --> J[redis.del affected cache key]
    J -->|Redis DOWN| K[.catch silent skip]
```

| Key | TTL | Invalidated By |
|---|---|---|
| `coach:msgcount:{uid}:{iat}` | 24h | Auto-expiry |
| `daily-briefing:{uid}:pt{n}` | Until midnight (exact seconds) | Auto-expiry |
| `strength-prs:{uid}` | 5 min | `redis.del` on `logStrength` |
| `insights:{uid}` | 1h | Auto-expiry |
| `weekly-report:{uid}` | 7 days | Auto-expiry |
| `exercises:all` | 24h | Auto-expiry (global, all users share) |

---

## 11. Middleware Pipeline (Per Request)

```mermaid
flowchart LR
    R[Request] --> H[helmet]
    H --> C[cors]
    C --> T[setTimeout 30s/200s]
    T --> RL[rateLimit global]
    RL --> RLR[rateLimit per-route]
    RLR --> BP[body-parser 8mb]
    BP --> GZ[compression]
    GZ --> LOG[morgan]
    LOG --> AUTH[authenticateJWT]
    AUTH --> CTL[Controller]
    CTL --> ERR[errorHandler]
    ERR --> NF[notFound 404]
```

---

## 12. Design Patterns Summary

| Pattern | Where Used | Problem Solved |
|---|---|---|
| **Cache-Aside** | 5 read endpoints | Expensive DB/LLM calls on every request |
| **Write-Invalidation** | logStrength → del strength-prs | Stale PR data after new set logged |
| **Fire-and-Forget** | Embedding refresh, message persist | Never block response for async side effects |
| **Fail-Open** | All Redis calls, Cohere rerank | Optional infra must not take down core features |
| **Facade** | `buildContext()` | Hides 7 parallel query complexity behind one call |
| **Strategy** | injuryFilter (hard) vs equipmentFilter (soft) | Different enforcement rules, same interface |
| **Denormalization** | exerciseName in StrengthLog | Eliminate join on hot read path |
| **Adaptive Window** | Plateau analysis | New users get useful output from day 1 |
| **Two-Stage Retrieval** | RAG pipeline | Speed (ANN) + accuracy (cross-encoder) |
| **LLM as Explainer Only** | Workout reasoning | Deterministic selection, LLM only rephrases |
