import 'dotenv/config'
import prisma from './src/config/prisma'

async function run() {
  await prisma.$executeRaw`
    CREATE TABLE IF NOT EXISTS fitness_embeddings (
      id          TEXT         NOT NULL DEFAULT gen_random_uuid()::text,
      user_id     TEXT         NOT NULL,
      chunk_type  TEXT         NOT NULL,
      content     TEXT         NOT NULL,
      embedding   JSONB        NOT NULL DEFAULT '[]',
      metadata    JSONB        NOT NULL DEFAULT '{}',
      created_at  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fitness_embeddings_pkey PRIMARY KEY (id),
      CONSTRAINT fitness_embeddings_chunk_type_check
        CHECK (chunk_type IN ('workout', 'body', 'meal'))
    )
  `
  console.log('✅ Table created')

  await prisma.$executeRaw`
    CREATE INDEX IF NOT EXISTS fitness_embeddings_user_idx
      ON fitness_embeddings(user_id)
  `
  await prisma.$executeRaw`
    CREATE INDEX IF NOT EXISTS fitness_embeddings_type_idx
      ON fitness_embeddings(user_id, chunk_type)
  `
  console.log('✅ Indexes created')
  console.log('🎉 Done — run: npm run rag:seed')
  await prisma.$disconnect()
}

run().catch(e => { console.error('❌', e.message); process.exit(1) })