import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  console.log('🌱 Seeding ApexFit database…')

  // ─── Exercises ──────────────────────────────────────────────────────────────
  const exerciseData: { name: string; muscleGroup: string; equipment: string }[] = [
    // Chest
    { name: 'Bench Press',            muscleGroup: 'CHEST',     equipment: 'Barbell' },
    { name: 'Incline Bench Press',    muscleGroup: 'CHEST',     equipment: 'Barbell' },
    { name: 'Dumbbell Bench Press',   muscleGroup: 'CHEST',     equipment: 'Dumbbell' },
    { name: 'Push-up',                muscleGroup: 'CHEST',     equipment: 'Bodyweight' },
    { name: 'Cable Fly',              muscleGroup: 'CHEST',     equipment: 'Cable' },
    { name: 'Dip',                    muscleGroup: 'CHEST',     equipment: 'Bodyweight' },
    // Back
    { name: 'Deadlift',               muscleGroup: 'BACK',      equipment: 'Barbell' },
    { name: 'Pull-up',                muscleGroup: 'BACK',      equipment: 'Bodyweight' },
    { name: 'Barbell Row',            muscleGroup: 'BACK',      equipment: 'Barbell' },
    { name: 'Lat Pulldown',           muscleGroup: 'BACK',      equipment: 'Cable' },
    { name: 'Seated Cable Row',       muscleGroup: 'BACK',      equipment: 'Cable' },
    { name: 'T-Bar Row',              muscleGroup: 'BACK',      equipment: 'Barbell' },
    // Shoulders
    { name: 'Overhead Press',         muscleGroup: 'SHOULDERS', equipment: 'Barbell' },
    { name: 'Dumbbell Shoulder Press', muscleGroup: 'SHOULDERS', equipment: 'Dumbbell' },
    { name: 'Lateral Raise',          muscleGroup: 'SHOULDERS', equipment: 'Dumbbell' },
    { name: 'Face Pull',              muscleGroup: 'SHOULDERS', equipment: 'Cable' },
    { name: 'Arnold Press',           muscleGroup: 'SHOULDERS', equipment: 'Dumbbell' },
    // Arms
    { name: 'Barbell Curl',           muscleGroup: 'ARMS',      equipment: 'Barbell' },
    { name: 'Dumbbell Curl',          muscleGroup: 'ARMS',      equipment: 'Dumbbell' },
    { name: 'Hammer Curl',            muscleGroup: 'ARMS',      equipment: 'Dumbbell' },
    { name: 'Tricep Pushdown',        muscleGroup: 'ARMS',      equipment: 'Cable' },
    { name: 'Skull Crusher',          muscleGroup: 'ARMS',      equipment: 'Barbell' },
    { name: 'Close-Grip Bench Press', muscleGroup: 'ARMS',      equipment: 'Barbell' },
    // Legs
    { name: 'Squat',                  muscleGroup: 'LEGS',      equipment: 'Barbell' },
    { name: 'Front Squat',            muscleGroup: 'LEGS',      equipment: 'Barbell' },
    { name: 'Romanian Deadlift',      muscleGroup: 'LEGS',      equipment: 'Barbell' },
    { name: 'Leg Press',              muscleGroup: 'LEGS',      equipment: 'Machine' },
    { name: 'Walking Lunge',          muscleGroup: 'LEGS',      equipment: 'Dumbbell' },
    { name: 'Leg Curl',               muscleGroup: 'LEGS',      equipment: 'Machine' },
    { name: 'Calf Raise',             muscleGroup: 'LEGS',      equipment: 'Machine' },
    // Core
    { name: 'Plank',                  muscleGroup: 'CORE',      equipment: 'Bodyweight' },
    { name: 'Hanging Leg Raise',      muscleGroup: 'CORE',      equipment: 'Bodyweight' },
    { name: 'Cable Crunch',           muscleGroup: 'CORE',      equipment: 'Cable' },
    { name: 'Russian Twist',          muscleGroup: 'CORE',      equipment: 'Dumbbell' },
    // Full body
    { name: 'Clean and Jerk',         muscleGroup: 'FULL_BODY', equipment: 'Barbell' },
    { name: 'Kettlebell Swing',       muscleGroup: 'FULL_BODY', equipment: 'Kettlebell' },
    { name: 'Burpee',                 muscleGroup: 'FULL_BODY', equipment: 'Bodyweight' },
  ]

  const exercises = await Promise.all(
    exerciseData.map(e =>
      prisma.exercise.upsert({
        where:  { name: e.name },
        update: {},
        create: { name: e.name, muscleGroup: e.muscleGroup as any, equipment: e.equipment },
      }),
    ),
  )

  console.log(`✅ ${exercises.length} exercises seeded`)

  // ─── Demo user ──────────────────────────────────────────────────────────────
  const passwordHash = await bcrypt.hash('password123', 12)

  const user = await prisma.user.upsert({
    where:  { email: 'alex@apexfit.io' },
    update: {},
    create: {
      email:        'alex@apexfit.io',
      name:         'Alex Chen',
      passwordHash,
      plan:         'PRO',
      profile: {
        create: {
          height:       178,
          targetWeight: 75,
          age:          28,
          activityLevel: 'ACTIVE',
          goals: ['lose_fat', 'build_muscle', 'improve_endurance'],
        },
      },
    },
  })

  console.log(`✅ Demo user: ${user.email} (password: password123)`)

  // ─── Body logs (6 weeks) ────────────────────────────────────────────────────
  const bodyData = [
    { weight: 82.4, bodyFat: 22.1, muscleMass: 38.2, daysAgo: 42 },
    { weight: 81.9, bodyFat: 21.6, muscleMass: 38.5, daysAgo: 35 },
    { weight: 81.3, bodyFat: 21.0, muscleMass: 38.9, daysAgo: 28 },
    { weight: 80.8, bodyFat: 20.5, muscleMass: 39.2, daysAgo: 21 },
    { weight: 80.2, bodyFat: 19.9, muscleMass: 39.6, daysAgo: 14 },
    { weight: 79.7, bodyFat: 19.3, muscleMass: 40.0, daysAgo: 0  },
  ]

  for (const b of bodyData) {
    const loggedAt = new Date()
    loggedAt.setDate(loggedAt.getDate() - b.daysAgo)
    await prisma.bodyLog.create({
      data: { userId: user.id, weight: b.weight, bodyFat: b.bodyFat, muscleMass: b.muscleMass, loggedAt },
    })
  }
  console.log(`✅ ${bodyData.length} body logs seeded`)

  // ─── Sample workouts ────────────────────────────────────────────────────────
  const byName = Object.fromEntries(exercises.map(e => [e.name, e]))
  const bench     = byName['Bench Press']
  const squat     = byName['Squat']
  const deadlift  = byName['Deadlift']
  const ohp       = byName['Overhead Press']
  const row       = byName['Barbell Row']
  const pullup    = byName['Pull-up']
  const curl      = byName['Barbell Curl']
  const legPress  = byName['Leg Press']

  await prisma.workout.createMany({
    data: [
      {
        userId: user.id, name: 'Upper Body Power', type: 'STRENGTH',
        intensity: 'HIGH', durationMin: 55, caloriesBurned: 420,
        volumeKg: 12400, avgHeartRate: 142,
        completed: true, completedAt: new Date(Date.now() - 2 * 86400000),
      },
      {
        userId: user.id, name: 'HIIT Cardio Blast', type: 'HIIT',
        intensity: 'MAX', durationMin: 35, caloriesBurned: 380,
        avgHeartRate: 171,
        completed: true, completedAt: new Date(Date.now() - 86400000),
      },
      {
        userId: user.id, name: 'Core & Mobility Flow', type: 'RECOVERY',
        intensity: 'LOW', durationMin: 30, caloriesBurned: 180,
        completed: false, scheduledAt: new Date(Date.now() + 86400000),
      },
      {
        userId: user.id, name: 'Leg Day Destroyer', type: 'STRENGTH',
        intensity: 'HIGH', durationMin: 65, caloriesBurned: 510,
        volumeKg: 15800,
        completed: false, scheduledAt: new Date(Date.now() + 2 * 86400000),
      },
    ],
  })
  console.log('✅ Sample workouts seeded')

  // ─── Strength PRs (+ history for plateau detection) ──────────────────────────
  const daysAgo = (n: number) => new Date(Date.now() - n * 86400000)

  await prisma.strengthLog.createMany({
    data: [
      // Bench Press — steadily progressing, most recent is the PR
      { userId: user.id, exerciseId: bench.id, weightKg: 75, reps: 5, isPR: true,  loggedAt: daysAgo(28) },
      { userId: user.id, exerciseId: bench.id, weightKg: 80, reps: 5, isPR: true,  loggedAt: daysAgo(14) },
      { userId: user.id, exerciseId: bench.id, weightKg: 85, reps: 5, isPR: true,  loggedAt: daysAgo(0)  },

      // Squat
      { userId: user.id, exerciseId: squat.id, weightKg: 110, reps: 5, isPR: true, loggedAt: daysAgo(21) },
      { userId: user.id, exerciseId: squat.id, weightKg: 120, reps: 5, isPR: true, loggedAt: daysAgo(0)  },

      // Deadlift — hit a new best 5 weeks ago, then stalled at that weight for
      // the last 3 sessions (a real, detectable plateau: no improvement over
      // the most recent 3 sessions vs. everything before them)
      { userId: user.id, exerciseId: deadlift.id, weightKg: 140, reps: 3, isPR: true,  loggedAt: daysAgo(42) },
      { userId: user.id, exerciseId: deadlift.id, weightKg: 145, reps: 3, isPR: true,  loggedAt: daysAgo(35) },
      { userId: user.id, exerciseId: deadlift.id, weightKg: 145, reps: 3, isPR: false, loggedAt: daysAgo(21) },
      { userId: user.id, exerciseId: deadlift.id, weightKg: 145, reps: 3, isPR: false, loggedAt: daysAgo(14) },
      { userId: user.id, exerciseId: deadlift.id, weightKg: 143, reps: 3, isPR: false, loggedAt: daysAgo(7)  },

      // Overhead Press
      { userId: user.id, exerciseId: ohp.id, weightKg: 65, reps: 5, isPR: true, loggedAt: daysAgo(0) },

      // Barbell Row
      { userId: user.id, exerciseId: row.id, weightKg: 70, reps: 6, isPR: true, loggedAt: daysAgo(10) },

      // Pull-up (weighted)
      { userId: user.id, exerciseId: pullup.id, weightKg: 15, reps: 6, isPR: true, loggedAt: daysAgo(5) },

      // Barbell Curl
      { userId: user.id, exerciseId: curl.id, weightKg: 30, reps: 8, isPR: true, loggedAt: daysAgo(3) },

      // Leg Press
      { userId: user.id, exerciseId: legPress.id, weightKg: 180, reps: 8, isPR: true, loggedAt: daysAgo(2) },
    ],
  })
  console.log('✅ Strength PRs seeded (8 exercises, with history for plateau detection)')

  console.log('\n🎉 Seed complete!')
  console.log('   Login: alex@apexfit.io / password123')
}

main()
  .catch((e) => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
