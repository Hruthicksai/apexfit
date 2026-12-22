-- CreateTable: subscription_logs (removed erroneous DROP TABLE fitness_embeddings)
CREATE TABLE IF NOT EXISTS "subscription_logs" (
    "id"            TEXT NOT NULL,
    "userId"        TEXT NOT NULL,
    "fromPlan"      TEXT NOT NULL,
    "toPlan"        TEXT NOT NULL,
    "transactionId" TEXT,
    "method"        TEXT,
    "amountPaise"   INTEGER,
    "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "subscription_logs_userId_createdAt_idx"
  ON "subscription_logs"("userId", "createdAt");
