import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'skillswap.db');

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS members (
    id TEXT PRIMARY KEY,
    namespace TEXT NOT NULL CHECK(namespace IN ('demo', 'live')),
    email TEXT,
    password_hash TEXT,
    role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('member', 'admin')),
    display_name TEXT NOT NULL,
    avatar_initials TEXT NOT NULL,
    avatar_color TEXT NOT NULL,
    bio TEXT NOT NULL DEFAULT '',
    experience TEXT NOT NULL DEFAULT '',
    time_zone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    teaching_skills_json TEXT NOT NULL DEFAULT '[]',
    learning_interests_json TEXT NOT NULL DEFAULT '[]',
    privacy_json TEXT NOT NULL DEFAULT '{"bio":true,"teachingSkills":true,"learningInterests":true,"achievements":true,"gameStats":true,"activityHistory":true}',
    xp INTEGER NOT NULL DEFAULT 0,
    level INTEGER NOT NULL DEFAULT 1,
    reliability_score INTEGER NOT NULL DEFAULT 100,
    mentor_cancellations INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_members_live_email
    ON members(namespace, email) WHERE email IS NOT NULL;

  CREATE TABLE IF NOT EXISTS offers (
    id TEXT PRIMARY KEY,
    namespace TEXT NOT NULL CHECK(namespace IN ('demo', 'live')),
    mentor_id TEXT NOT NULL REFERENCES members(id),
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    level TEXT NOT NULL CHECK(level IN ('Beginner', 'Intermediate', 'Advanced')),
    duration_minutes INTEGER NOT NULL CHECK(duration_minutes IN (30, 60)),
    credit_cost INTEGER NOT NULL CHECK(credit_cost BETWEEN 1 AND 5),
    status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Draft', 'Active', 'Paused', 'Closed')),
    artwork_key TEXT NOT NULL DEFAULT 'programming',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_offers_ns_status ON offers(namespace, status);

  CREATE TABLE IF NOT EXISTS availability_slots (
    id TEXT PRIMARY KEY,
    namespace TEXT NOT NULL CHECK(namespace IN ('demo', 'live')),
    offer_id TEXT NOT NULL REFERENCES offers(id),
    mentor_id TEXT NOT NULL REFERENCES members(id),
    starts_at TEXT NOT NULL,
    ends_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Open' CHECK(status IN ('Open', 'Booked', 'Cancelled')),
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_slots_offer ON availability_slots(offer_id, status);

  CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    public_booking_id TEXT NOT NULL UNIQUE,
    namespace TEXT NOT NULL CHECK(namespace IN ('demo', 'live')),
    offer_id TEXT NOT NULL REFERENCES offers(id),
    learner_id TEXT NOT NULL REFERENCES members(id),
    mentor_id TEXT NOT NULL REFERENCES members(id),
    slot_id TEXT NOT NULL REFERENCES availability_slots(id),
    credit_cost_snapshot INTEGER NOT NULL CHECK(credit_cost_snapshot BETWEEN 1 AND 5),
    status TEXT NOT NULL DEFAULT 'Booked' CHECK(status IN ('Booked', 'Completed', 'Cancelled')),
    created_at TEXT NOT NULL,
    completed_at TEXT,
    cancelled_at TEXT,
    cancelled_by TEXT CHECK(cancelled_by IN ('learner', 'mentor', 'admin') OR cancelled_by IS NULL),
    cancellation_reason TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_bookings_learner ON bookings(namespace, learner_id, status);
  CREATE INDEX IF NOT EXISTS idx_bookings_mentor ON bookings(namespace, mentor_id, status);

  CREATE TABLE IF NOT EXISTS wallets (
    id TEXT PRIMARY KEY,
    namespace TEXT NOT NULL CHECK(namespace IN ('demo', 'live')),
    member_id TEXT NOT NULL UNIQUE REFERENCES members(id),
    cached_balance INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS credit_transactions (
    id TEXT PRIMARY KEY,
    namespace TEXT NOT NULL CHECK(namespace IN ('demo', 'live')),
    member_id TEXT NOT NULL REFERENCES members(id),
    booking_id TEXT REFERENCES bookings(id),
    type TEXT NOT NULL CHECK(type IN (
      'initial_grant',
      'booking_deduction',
      'cancellation_refund',
      'mentor_earning',
      'mentor_cancellation_refund',
      'admin_adjustment'
    )),
    direction TEXT NOT NULL CHECK(direction IN ('CREDIT', 'DEBIT')),
    amount INTEGER NOT NULL CHECK(amount >= 0),
    status TEXT NOT NULL DEFAULT 'POSTED' CHECK(status IN ('POSTED')),
    idempotency_key TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_tx_member ON credit_transactions(member_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS reviews (
    id TEXT PRIMARY KEY,
    namespace TEXT NOT NULL CHECK(namespace IN ('demo', 'live')),
    booking_id TEXT NOT NULL UNIQUE REFERENCES bookings(id),
    offer_id TEXT NOT NULL REFERENCES offers(id),
    mentor_id TEXT NOT NULL REFERENCES members(id),
    learner_id TEXT NOT NULL REFERENCES members(id),
    rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    namespace TEXT NOT NULL CHECK(namespace IN ('demo', 'live')),
    recipient_id TEXT NOT NULL REFERENCES members(id),
    type TEXT NOT NULL,
    message TEXT NOT NULL,
    related_entity_id TEXT,
    read_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS disputes (
    id TEXT PRIMARY KEY,
    namespace TEXT NOT NULL CHECK(namespace IN ('demo', 'live')),
    booking_id TEXT NOT NULL REFERENCES bookings(id),
    reporter_id TEXT NOT NULL REFERENCES members(id),
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    evidence_ref TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Open' CHECK(status IN ('Open', 'Under Review', 'Resolved', 'Rejected')),
    resolution TEXT,
    admin_notes TEXT,
    created_at TEXT NOT NULL,
    resolved_at TEXT
  );

  CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    namespace TEXT NOT NULL CHECK(namespace IN ('demo', 'live')),
    reporter_id TEXT NOT NULL REFERENCES members(id),
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Open',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    namespace TEXT NOT NULL CHECK(namespace IN ('demo', 'live')),
    participant_a TEXT NOT NULL REFERENCES members(id),
    participant_b TEXT NOT NULL REFERENCES members(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(namespace, participant_a, participant_b)
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    namespace TEXT NOT NULL CHECK(namespace IN ('demo', 'live')),
    conversation_id TEXT NOT NULL REFERENCES conversations(id),
    sender_id TEXT NOT NULL REFERENCES members(id),
    body TEXT NOT NULL,
    read_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS game_sessions (
    id TEXT PRIMARY KEY,
    namespace TEXT NOT NULL CHECK(namespace IN ('demo', 'live')),
    game_id TEXT NOT NULL,
    member_id TEXT NOT NULL REFERENCES members(id),
    difficulty TEXT NOT NULL CHECK(difficulty IN ('Easy', 'Medium', 'Hard', 'Expert')),
    score INTEGER NOT NULL,
    xp_awarded INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'Completed',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS member_achievements (
    id TEXT PRIMARY KEY,
    namespace TEXT NOT NULL CHECK(namespace IN ('demo', 'live')),
    member_id TEXT NOT NULL REFERENCES members(id),
    achievement_id TEXT NOT NULL,
    earned_at TEXT NOT NULL,
    UNIQUE(member_id, achievement_id)
  );

  CREATE TABLE IF NOT EXISTS verification_records (
    id TEXT PRIMARY KEY,
    namespace TEXT NOT NULL CHECK(namespace IN ('demo', 'live')),
    member_id TEXT NOT NULL REFERENCES members(id),
    skill_name TEXT NOT NULL,
    score INTEGER NOT NULL,
    passing_threshold INTEGER NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('Verified', 'Assessment not passed')),
    completed_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    namespace TEXT NOT NULL CHECK(namespace IN ('demo', 'live')),
    creator_id TEXT NOT NULL REFERENCES members(id),
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    skills_used_json TEXT NOT NULL DEFAULT '[]',
    external_url TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS project_likes (
    project_id TEXT NOT NULL REFERENCES projects(id),
    member_id TEXT NOT NULL REFERENCES members(id),
    PRIMARY KEY(project_id, member_id)
  );

  CREATE TABLE IF NOT EXISTS project_comments (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id),
    author_id TEXT NOT NULL REFERENCES members(id),
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS member_quest_progress (
    member_id TEXT NOT NULL REFERENCES members(id),
    quest_id TEXT NOT NULL,
    stage_id TEXT NOT NULL,
    completed_at TEXT NOT NULL,
    PRIMARY KEY(member_id, quest_id, stage_id)
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    namespace TEXT NOT NULL CHECK(namespace IN ('demo', 'live')),
    actor_id TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS idempotency_cache (
    idempotency_key TEXT PRIMARY KEY,
    namespace TEXT NOT NULL,
    member_id TEXT NOT NULL,
    operation TEXT NOT NULL,
    response_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

export function withTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
