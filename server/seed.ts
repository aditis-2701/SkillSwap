import crypto from 'node:crypto';
import { db, withTransaction } from './db.ts';
import type { Namespace, SkillLevel } from '../src/types.ts';

function isoOffset(minutesFromNow: number): string {
  return new Date(Date.now() + minutesFromNow * 60_000).toISOString();
}

export const ACHIEVEMENTS_CATALOG = [
  {
    id: 'ach-first-challenge',
    title: 'First Challenge',
    description: 'Complete your first interactive practice challenge in Game Zone.',
    criteria: 'Complete 1 game session',
    category: 'General',
  },
  {
    id: 'ach-debugging-rookie',
    title: 'Debugging Rookie',
    description: 'Score at least 80 in Code Arena on any difficulty.',
    criteria: 'Code Arena score >= 80',
    category: 'Programming',
  },
  {
    id: 'ach-rhythm-master',
    title: 'Rhythm Master',
    description: 'Score at least 85 in Rhythm Room.',
    criteria: 'Rhythm Room score >= 85',
    category: 'Music',
  },
  {
    id: 'ach-design-explorer',
    title: 'Design Explorer',
    description: 'Score at least 80 in Design Studio.',
    criteria: 'Design Studio score >= 80',
    category: 'Design',
  },
  {
    id: 'ach-logic-legend',
    title: 'Logic Legend',
    description: 'Clear Mind Lab on Hard or Expert with score >= 80.',
    criteria: 'Mind Lab Hard/Expert score >= 80',
    category: 'Academics',
  },
  {
    id: 'ach-verified-mentor',
    title: 'Verified Skill',
    description: 'Pass an official Skill Verification assessment on your Skill Passport.',
    criteria: 'Pass 1 skill verification assessment',
    category: 'Passport',
  },
];

export const QUESTS_CATALOG = [
  {
    id: 'quest-frontend',
    title: 'Frontend Foundations Path',
    description: 'Go from semantic layout and responsive CSS grids to interactive TypeScript applications.',
    category: 'Programming',
    difficulty: 'Beginner' as SkillLevel,
    stages: [
      {
        id: 'q1-s1',
        position: 1,
        title: 'Semantic HTML & Layout Grids',
        description: 'Master accessible document structure, landmarks, and CSS Grid framing.',
        recommendedCategory: 'Programming',
        recommendedGameId: 'code-arena',
      },
      {
        id: 'q1-s2',
        position: 2,
        title: 'Visual Hierarchy & Typography',
        description: 'Pair readable type scales with deliberate dark-mode contrast.',
        recommendedCategory: 'Design',
        recommendedGameId: 'design-studio',
      },
      {
        id: 'q1-s3',
        position: 3,
        title: 'Interactive DOM & State Logic',
        description: 'Handle events, async fetches, and deterministic UI state updates.',
        recommendedCategory: 'Programming',
        recommendedGameId: 'code-arena',
      },
      {
        id: 'q1-s4',
        position: 4,
        title: 'Book a Peer Code Review',
        description: 'Schedule a 30-minute mentor walkthrough in the Skill Marketplace.',
        recommendedCategory: 'Programming',
        recommendedGameId: 'mind-lab',
      },
    ],
  },
  {
    id: 'quest-product-design',
    title: 'Product & Interface Craft',
    description: 'Build cohesive design systems, clean color ratios, and high-craft interactive prototypes.',
    category: 'Design',
    difficulty: 'Intermediate' as SkillLevel,
    stages: [
      {
        id: 'q2-s1',
        position: 1,
        title: 'Color Contrast & 60-30-10 Ratios',
        description: 'Calibrate dark surface elevation without visual glare.',
        recommendedCategory: 'Design',
        recommendedGameId: 'design-studio',
      },
      {
        id: 'q2-s2',
        position: 2,
        title: 'Component Tokens & Spacing',
        description: 'Design scalable spacing and radius tokens for multi-device layouts.',
        recommendedCategory: 'Design',
        recommendedGameId: 'design-studio',
      },
      {
        id: 'q2-s3',
        position: 3,
        title: 'Critique with a Design Mentor',
        description: 'Pair with a peer mentor for live portfolio and prototype critique.',
        recommendedCategory: 'Design',
        recommendedGameId: 'mind-lab',
      },
    ],
  },
  {
    id: 'quest-music-theory',
    title: 'Ear Training & Acoustic Rhythm',
    description: 'Sharpen groove timing, chord voicings, and clean studio mixing workflows.',
    category: 'Music',
    difficulty: 'Beginner' as SkillLevel,
    stages: [
      {
        id: 'q3-s1',
        position: 1,
        title: 'Subdivision & Pocket Timing',
        description: 'Lock in quarter, eighth, and syncopated rhythms inside Rhythm Room.',
        recommendedCategory: 'Music',
        recommendedGameId: 'rhythm-room',
      },
      {
        id: 'q3-s2',
        position: 2,
        title: 'Triads & Seventh Voicings',
        description: 'Explore harmonic progressions through a live 1-on-1 peer session.',
        recommendedCategory: 'Music',
        recommendedGameId: 'rhythm-room',
      },
    ],
  },
];

interface SeedMemberDef {
  suffix: string;
  displayName: string;
  initials: string;
  color: string;
  role: 'member' | 'admin';
  bio: string;
  experience: string;
  targetBalance: number;
  xp: number;
  level: number;
  teachingSkills: Array<{
    skillId: string;
    name: string;
    category: string;
    level: SkillLevel;
    verificationStatus: 'Self-declared' | 'Verified';
    score?: number;
  }>;
  learningInterests: string[];
}

const SEED_MEMBERS: SeedMemberDef[] = [
  {
    suffix: 'aarav',
    displayName: 'Aarav Mehta',
    initials: 'AM',
    color: '#D97706',
    role: 'member',
    bio: 'Final-year CS student building backend APIs and Python automation tools. Happy to trade clean architecture tips for design and acoustic guitar sessions.',
    experience: '2 years mentoring campus coding clubs & hackathon teams',
    targetBalance: 10,
    xp: 420,
    level: 3,
    teachingSkills: [
      { skillId: 'sk-python', name: 'Python & FastAPI', category: 'Programming', level: 'Intermediate', verificationStatus: 'Verified', score: 92 },
      { skillId: 'sk-dsa', name: 'Data Structures', category: 'Programming', level: 'Advanced', verificationStatus: 'Self-declared' },
    ],
    learningInterests: ['UI/UX Design', 'Acoustic Guitar', 'Product Pitching'],
  },
  {
    suffix: 'maya',
    displayName: 'Maya Lin',
    initials: 'ML',
    color: '#0EA5E9',
    role: 'member',
    bio: 'Product designer focused on dark-mode design systems, motion micro-interactions, and editorial typography.',
    experience: 'Design lead for 4 student product launches',
    targetBalance: 12,
    xp: 610,
    level: 4,
    teachingSkills: [
      { skillId: 'sk-figma', name: 'Design Systems & Figma', category: 'Design', level: 'Advanced', verificationStatus: 'Verified', score: 96 },
      { skillId: 'sk-type', name: 'Editorial Typography', category: 'Design', level: 'Intermediate', verificationStatus: 'Self-declared' },
    ],
    learningInterests: ['TypeScript', 'React', 'Financial Modeling'],
  },
  {
    suffix: 'kabir',
    displayName: 'Kabir Rao',
    initials: 'KR',
    color: '#10B981',
    role: 'member',
    bio: 'Indie guitarist and bedroom producer teaching practical chord voicings, rhythm pocket, and vocal mixing.',
    experience: '6 years live acoustic performance & Logic Pro mixing',
    targetBalance: 8,
    xp: 350,
    level: 3,
    teachingSkills: [
      { skillId: 'sk-guitar', name: 'Acoustic Guitar & Chords', category: 'Music', level: 'Beginner', verificationStatus: 'Verified', score: 88 },
      { skillId: 'sk-mixing', name: 'Audio Mixing Basics', category: 'Music', level: 'Intermediate', verificationStatus: 'Self-declared' },
    ],
    learningInterests: ['React & CSS', 'Public Speaking', 'Python'],
  },
  {
    suffix: 'zara',
    displayName: 'Zara Vance',
    initials: 'ZV',
    color: '#F43F5E',
    role: 'member',
    bio: 'Applied math & linguistics major. I love breaking down linear algebra intuition and conversational Spanish.',
    experience: 'Peer academic tutor for 3 semesters',
    targetBalance: 4,
    xp: 280,
    level: 2,
    teachingSkills: [
      { skillId: 'sk-spanish', name: 'Conversational Spanish', category: 'Languages', level: 'Intermediate', verificationStatus: 'Self-declared' },
      { skillId: 'sk-linalg', name: 'Linear Algebra', category: 'Academics', level: 'Advanced', verificationStatus: 'Verified', score: 90 },
    ],
    learningInterests: ['Python', 'Product Strategy', 'UI/UX Design'],
  },
  {
    suffix: 'rohan',
    displayName: 'Rohan Kapoor',
    initials: 'RK',
    color: '#8B5CF6',
    role: 'admin',
    bio: 'Product strategist & platform moderator. Helping student founders sharpen unit economics, GTM decks, and structured interviews.',
    experience: 'Case competition finalist & campus incubator mentor',
    targetBalance: 15,
    xp: 530,
    level: 4,
    teachingSkills: [
      { skillId: 'sk-pitch', name: 'Startup Pitching & GTM', category: 'Business', level: 'Intermediate', verificationStatus: 'Verified', score: 94 },
      { skillId: 'sk-excel', name: 'Unit Economics & Modeling', category: 'Business', level: 'Advanced', verificationStatus: 'Self-declared' },
    ],
    learningInterests: ['Three.js & WebGL', 'Audio Mixing', 'Spanish'],
  },
];

interface SeedOfferDef {
  code: string;
  mentorSuffix: string;
  title: string;
  description: string;
  category: string;
  level: SkillLevel;
  durationMinutes: 30 | 60;
  creditCost: number;
  artworkKey: string;
  initialRatings: number[];
  fullyBooked?: boolean;
  slotOffsetsMin: number[]; // future minutes from now
}

const SEED_OFFERS: SeedOfferDef[] = [
  {
    code: 'off-01',
    mentorSuffix: 'aarav',
    title: 'Build Your First Website with React & CSS Grid',
    description: 'Hands-on peer workshop covering semantic HTML, modern CSS Grid layouts, and interactive React components from scratch.',
    category: 'Programming',
    level: 'Beginner',
    durationMinutes: 60,
    creditCost: 3,
    artworkKey: 'programming',
    initialRatings: [5, 5, 4],
    slotOffsetsMin: [180, 1440, 2880, 4320],
  },
  {
    code: 'off-02',
    mentorSuffix: 'maya',
    title: 'Dark-Mode Design Systems & Token Architecture',
    description: 'Learn how to structure contrast-safe dark surfaces, typographic scales, and reusable Figma component variants.',
    category: 'Design',
    level: 'Intermediate',
    durationMinutes: 60,
    creditCost: 4,
    artworkKey: 'design',
    initialRatings: [5, 5, 5],
    slotOffsetsMin: [300, 1680, 3120, 5760],
  },
  {
    code: 'off-03',
    mentorSuffix: 'kabir',
    title: 'Acoustic Guitar Fingerpicking & Chord Voicings',
    description: 'Unlock clean transitions, thumb independence, and expressive 7th chord voicings for your favourite indie tracks.',
    category: 'Music',
    level: 'Beginner',
    durationMinutes: 30,
    creditCost: 2,
    artworkKey: 'music',
    initialRatings: [5, 4, 5],
    slotOffsetsMin: [240, 1560, 2940, 4600],
  },
  {
    code: 'off-04',
    mentorSuffix: 'zara',
    title: 'Linear Algebra Intuition for Machine Learning',
    description: 'Visual walkthrough of eigenvalues, matrix transformations, and SVD without getting lost in dry notation.',
    category: 'Academics',
    level: 'Advanced',
    durationMinutes: 60,
    creditCost: 5,
    artworkKey: 'academics',
    initialRatings: [5, 5, 4, 5],
    slotOffsetsMin: [420, 1920, 3360, 6200],
  },
  {
    code: 'off-05',
    mentorSuffix: 'rohan',
    title: 'Startup Pitch Decks & Unit Economics Review',
    description: 'Bring your deck or SaaS idea for a crisp 30-minute teardown on CAC/LTV math, positioning, and investor storytelling.',
    category: 'Business',
    level: 'Intermediate',
    durationMinutes: 30,
    creditCost: 3,
    artworkKey: 'business',
    initialRatings: [4, 5, 4],
    slotOffsetsMin: [360, 1800, 3240, 5040],
  },
  {
    code: 'off-06',
    mentorSuffix: 'aarav',
    title: 'Python APIs with FastAPI & PostgreSQL',
    description: 'Design typed REST endpoints, input validation schemas, and concurrency-safe transactions in Python.',
    category: 'Programming',
    level: 'Intermediate',
    durationMinutes: 60,
    creditCost: 4,
    artworkKey: 'programming',
    initialRatings: [5, 4],
    slotOffsetsMin: [540, 2160, 3600, 6480],
  },
  {
    code: 'off-07',
    mentorSuffix: 'maya',
    title: 'Editorial Typography & Grid Pairing Lab',
    description: 'Fast 30-minute critique on font pairing, line-measure math, and clean hierarchy for portfolios.',
    category: 'Design',
    level: 'Beginner',
    durationMinutes: 30,
    creditCost: 1,
    artworkKey: 'design',
    initialRatings: [4, 4, 5],
    slotOffsetsMin: [600, 2040, 3480, 5200],
  },
  {
    code: 'off-08',
    mentorSuffix: 'kabir',
    title: 'Bedroom Vocal Mixing & EQ Fundamentals',
    description: 'Clean up mud, tame sibilance, and balance compression on vocals using stock DAW plugins.',
    category: 'Music',
    level: 'Intermediate',
    durationMinutes: 60,
    creditCost: 3,
    artworkKey: 'music',
    initialRatings: [5, 4],
    slotOffsetsMin: [720, 2280, 4100],
  },
  {
    code: 'off-09',
    mentorSuffix: 'zara',
    title: 'Conversational Spanish Coffee Sprint',
    description: 'Low-pressure 30-minute spoken practice focused on everyday idioms, listening rhythm, and natural phrasing.',
    category: 'Languages',
    level: 'Beginner',
    durationMinutes: 30,
    creditCost: 1,
    artworkKey: 'academics',
    initialRatings: [5, 5, 4],
    slotOffsetsMin: [480, 1500, 2800, 4500],
  },
  {
    code: 'off-10',
    mentorSuffix: 'rohan',
    title: 'Case Interview & Product Sense Drills',
    description: 'Structured mock product-sense and metrics estimation interview with actionable rubric feedback.',
    category: 'Business',
    level: 'Advanced',
    durationMinutes: 60,
    creditCost: 5,
    artworkKey: 'business',
    initialRatings: [5, 5],
    slotOffsetsMin: [900, 2400, 3900, 6800],
  },
  {
    code: 'off-11',
    mentorSuffix: 'aarav',
    title: 'Graph Algorithms & Dynamic Programming Clinic',
    description: 'Step-by-step pattern breakdown for BFS/DFS, Dijkstra, and state transitions in coding interviews.',
    category: 'Programming',
    level: 'Advanced',
    durationMinutes: 60,
    creditCost: 5,
    artworkKey: 'programming',
    initialRatings: [5, 4, 5],
    fullyBooked: true,
    slotOffsetsMin: [1200], // single slot will be marked Booked so Fully Booked state is real!
  },
  {
    code: 'off-12',
    mentorSuffix: 'maya',
    title: 'Interactive Micro-Animations in React',
    description: 'Craft 60fps spring transitions and tactile hover choreography without bloating bundle size.',
    category: 'Design',
    level: 'Advanced',
    durationMinutes: 60,
    creditCost: 4,
    artworkKey: 'design',
    initialRatings: [5, 5],
    slotOffsetsMin: [840, 2520, 4800],
  },
  {
    code: 'off-13',
    mentorSuffix: 'zara',
    title: 'Calculus & Probability Exam Rescue',
    description: 'Targeted 30-minute problem solving on Bayes theorem, distributions, and multivariable derivatives.',
    category: 'Academics',
    level: 'Intermediate',
    durationMinutes: 30,
    creditCost: 2,
    artworkKey: 'academics',
    initialRatings: [4, 5],
    slotOffsetsMin: [660, 1980, 3720],
  },
  {
    code: 'off-14',
    mentorSuffix: 'kabir',
    title: 'Rhythm Pocket & Beat Composition Workshop',
    description: 'Build syncopated drum grooves, basslines, and chord stabs with live feedback.',
    category: 'Music',
    level: 'Advanced',
    durationMinutes: 60,
    creditCost: 4,
    artworkKey: 'music',
    initialRatings: [4, 4],
    slotOffsetsMin: [780, 2340, 4440],
  },
];

function seedNamespace(ns: Namespace) {
  const now = new Date().toISOString();
  const idPrefix = ns === 'demo' ? 'demo' : 'seed';

  for (const m of SEED_MEMBERS) {
    const memberId = `${idPrefix}-${m.suffix}`;
    const existing = db.prepare('SELECT id FROM members WHERE id = ?').get(memberId);
    if (!existing) {
      db.prepare(`
        INSERT INTO members (
          id, namespace, email, password_hash, role, display_name, avatar_initials, avatar_color,
          bio, experience, time_zone, teaching_skills_json, learning_interests_json,
          xp, level, reliability_score, mentor_cancellations, created_at
        ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 'Asia/Kolkata', ?, ?, ?, ?, 100, 0, ?)
      `).run(
        memberId,
        ns,
        ns === 'live' ? `${m.suffix}@skillswap.seed` : null,
        m.role,
        m.displayName,
        m.initials,
        m.color,
        m.bio,
        m.experience,
        JSON.stringify(m.teachingSkills),
        JSON.stringify(m.learningInterests),
        m.xp,
        m.level,
        now,
      );

      db.prepare(`
        INSERT INTO wallets (id, namespace, member_id, cached_balance, updated_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(`wal-${memberId}`, ns, memberId, m.targetBalance, now);

      db.prepare(`
        INSERT INTO credit_transactions (
          id, namespace, member_id, booking_id, type, direction, amount, status, idempotency_key, description, created_at
        ) VALUES (?, ?, ?, NULL, 'initial_grant', 'CREDIT', ?, 'POSTED', ?, ?, ?)
      `).run(
        `tx-init-${memberId}`,
        ns,
        memberId,
        m.targetBalance,
        `seed-init:${memberId}`,
        ns === 'demo'
          ? `Demo starting credit allocation (${m.targetBalance} credits)`
          : `Initial member credit grant (${m.targetBalance} credits)`,
        now,
      );
    }
  }

  // Seed 14 offers
  for (const off of SEED_OFFERS) {
    const offerId = `${idPrefix}-${off.code}`;
    const mentorId = `${idPrefix}-${off.mentorSuffix}`;
    const existingOffer = db.prepare('SELECT id FROM offers WHERE id = ?').get(offerId);
    if (!existingOffer) {
      db.prepare(`
        INSERT INTO offers (
          id, namespace, mentor_id, title, description, category, level, duration_minutes,
          credit_cost, status, artwork_key, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?, ?, ?)
      `).run(
        offerId,
        ns,
        mentorId,
        off.title,
        off.description,
        off.category,
        off.level,
        off.durationMinutes,
        off.creditCost,
        off.artworkKey,
        now,
        now,
      );

      off.slotOffsetsMin.forEach((offsetMin, idx) => {
        const slotId = `${offerId}-slot-${idx + 1}`;
        const startsAt = isoOffset(offsetMin);
        const endsAt = isoOffset(offsetMin + off.durationMinutes);
        const status = off.fullyBooked ? 'Booked' : 'Open';
        db.prepare(`
          INSERT INTO availability_slots (id, namespace, offer_id, mentor_id, starts_at, ends_at, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(slotId, ns, offerId, mentorId, startsAt, endsAt, status, now);

        if (off.fullyBooked && idx === 0) {
          // Attach a seeded booked session from Rohan so the offer genuinely has 0 open slots
          const bookingId = `${offerId}-bk-full`;
          const learnerId = `${idPrefix}-rohan`;
          db.prepare(`
            INSERT INTO bookings (
              id, public_booking_id, namespace, offer_id, learner_id, mentor_id, slot_id,
              credit_cost_snapshot, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Booked', ?)
          `).run(
            bookingId,
            ns === 'demo' ? 'SS-9101' : 'SS-8101',
            ns,
            offerId,
            learnerId,
            mentorId,
            slotId,
            off.creditCost,
            now,
          );
        }
      });

      // Seed historical reviews to populate initial ratings
      off.initialRatings.forEach((ratingVal, rIdx) => {
        const reviewerSuffix = SEED_MEMBERS.find((m) => m.suffix !== off.mentorSuffix)?.suffix || 'rohan';
        const reviewerId = `${idPrefix}-${reviewerSuffix}`;
        const histSlotId = `${offerId}-hist-slot-${rIdx + 1}`;
        const histBookingId = `${offerId}-hist-bk-${rIdx + 1}`;
        const histStart = isoOffset(-(4320 + rIdx * 1440));
        const histEnd = isoOffset(-(4320 + rIdx * 1440 - off.durationMinutes));

        db.prepare(`
          INSERT INTO availability_slots (id, namespace, offer_id, mentor_id, starts_at, ends_at, status, created_at)
          VALUES (?, ?, ?, ?, ?, ?, 'Booked', ?)
        `).run(histSlotId, ns, offerId, mentorId, histStart, histEnd, now);

        db.prepare(`
          INSERT INTO bookings (
            id, public_booking_id, namespace, offer_id, learner_id, mentor_id, slot_id,
            credit_cost_snapshot, status, created_at, completed_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Completed', ?, ?)
        `).run(
          histBookingId,
          `SS-${ns === 'demo' ? 'D' : 'L'}${off.code.slice(-2)}R${rIdx + 1}`,
          ns,
          offerId,
          reviewerId,
          mentorId,
          histSlotId,
          off.creditCost,
          histStart,
          histEnd,
        );

        const comments = [
          'Super clear explanations and practical exercises tailored to my level.',
          'Worth every credit — walked away with a working checklist and real confidence.',
          'Patient mentor, great pacing, and zero wasted time during the session.',
          'Sharp breakdown of tricky concepts. Highly recommend booking a slot.',
        ];
        db.prepare(`
          INSERT INTO reviews (id, namespace, booking_id, offer_id, mentor_id, learner_id, rating, comment, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          `rev-${histBookingId}`,
          ns,
          histBookingId,
          offerId,
          mentorId,
          reviewerId,
          ratingVal,
          comments[rIdx % comments.length],
          histEnd,
        );
      });
    }
  }

  // Seed initial Projects in both demo and live namespaces so Project Arena is populated
  if (!db.prepare('SELECT id FROM projects WHERE id = ?').get(`${idPrefix}-proj-1`)) {
    db.prepare(`
      INSERT INTO projects (id, namespace, creator_id, title, description, category, skills_used_json, external_url, created_at)
      VALUES
        (?, ?, ?, 'Obsidian UI Token Kit', 'Open-source dark theme design token system built after 3 peer typography critique sessions.', 'Design', '["Figma","CSS Variables","Typography"]', 'https://github.com/skillswap-demo/obsidian-tokens', ?),
        (?, ?, ?, 'FastAPI Async Task Queue', 'Lightweight task runner with retry backoff and idempotency keys crafted during mentor office hours.', 'Programming', '["Python","FastAPI","SQLite"]', 'https://github.com/skillswap-demo/fastapi-queue', ?),
        (?, ?, ?, 'Acoustic Loop Station Sketch', '4-track fingerstyle ambient loop mixed with clean dynamic EQ and room reverb.', 'Music', '["Guitar","Logic Pro","EQ"]', 'https://github.com/skillswap-demo/acoustic-loop', ?)
    `).run(
      `${idPrefix}-proj-1`, ns, `${idPrefix}-maya`, now,
      `${idPrefix}-proj-2`, ns, `${idPrefix}-aarav`, now,
      `${idPrefix}-proj-3`, ns, `${idPrefix}-kabir`, now,
    );
  }

  // Demo-specific assessment test fixtures
  if (ns === 'demo') {
    const aaravId = 'demo-aarav';
    const mayaId = 'demo-maya';
    const kabirId = 'demo-kabir';

    // 1. Pre-seeded early-cancel booking for Aarav (Kabir's Guitar offer, starts in 26 hours, cost 2)
    if (!db.prepare('SELECT id FROM bookings WHERE id = ?').get('demo-bk-early')) {
      const slotId = 'demo-slot-early-test';
      db.prepare(`
        INSERT INTO availability_slots (id, namespace, offer_id, mentor_id, starts_at, ends_at, status, created_at)
        VALUES (?, 'demo', 'demo-off-03', ?, ?, ?, 'Booked', ?)
      `).run(slotId, kabirId, isoOffset(26 * 60), isoOffset(26 * 60 + 30), now);

      db.prepare(`
        INSERT INTO bookings (
          id, public_booking_id, namespace, offer_id, learner_id, mentor_id, slot_id,
          credit_cost_snapshot, status, created_at
        ) VALUES ('demo-bk-early', 'SS-4012', 'demo', 'demo-off-03', ?, ?, ?, 2, 'Booked', ?)
      `).run(aaravId, kabirId, slotId, now);
    }

    // 2. Pre-seeded late-cancel booking for Aarav (Rohan's Pitch Deck offer, starts in 55 minutes, cost 3 -> late refund = floor(3*0.5) = 1)
    if (!db.prepare('SELECT id FROM bookings WHERE id = ?').get('demo-bk-late')) {
      const slotId = 'demo-slot-late-test';
      db.prepare(`
        INSERT INTO availability_slots (id, namespace, offer_id, mentor_id, starts_at, ends_at, status, created_at)
        VALUES (?, 'demo', 'demo-off-05', 'demo-rohan', ?, ?, 'Booked', ?)
      `).run(slotId, isoOffset(55), isoOffset(85), now);

      db.prepare(`
        INSERT INTO bookings (
          id, public_booking_id, namespace, offer_id, learner_id, mentor_id, slot_id,
          credit_cost_snapshot, status, created_at
        ) VALUES ('demo-bk-late', 'SS-4019', 'demo', 'demo-off-05', ?, 'demo-rohan', ?, 3, 'Booked', ?)
      `).run(aaravId, slotId, now);
    }

    // 3. Pre-seeded IN-PROGRESS booking where Maya Lin is mentor & slot started 20 mins ago (so Maya can immediately mark it Completed in Mentor Desk!)
    if (!db.prepare('SELECT id FROM bookings WHERE id = ?').get('demo-bk-ready-complete')) {
      const slotId = 'demo-slot-ready-complete';
      db.prepare(`
        INSERT INTO availability_slots (id, namespace, offer_id, mentor_id, starts_at, ends_at, status, created_at)
        VALUES (?, 'demo', 'demo-off-02', ?, ?, ?, 'Booked', ?)
      `).run(slotId, mayaId, isoOffset(-20), isoOffset(40), now);

      db.prepare(`
        INSERT INTO bookings (
          id, public_booking_id, namespace, offer_id, learner_id, mentor_id, slot_id,
          credit_cost_snapshot, status, created_at
        ) VALUES ('demo-bk-ready-complete', 'SS-4025', 'demo', 'demo-off-02', ?, ?, ?, 4, 'Booked', ?)
      `).run(kabirId, mayaId, slotId, isoOffset(-180));
    }

    // 4. Pre-seeded unrated Completed session for Aarav (so Aarav can immediately test Rating in My Sessions!)
    if (!db.prepare('SELECT id FROM bookings WHERE id = ?').get('demo-bk-to-rate')) {
      const slotId = 'demo-slot-to-rate';
      db.prepare(`
        INSERT INTO availability_slots (id, namespace, offer_id, mentor_id, starts_at, ends_at, status, created_at)
        VALUES (?, 'demo', 'demo-off-07', ?, ?, ?, 'Booked', ?)
      `).run(slotId, mayaId, isoOffset(-1500), isoOffset(-1470), isoOffset(-2000));

      db.prepare(`
        INSERT INTO bookings (
          id, public_booking_id, namespace, offer_id, learner_id, mentor_id, slot_id,
          credit_cost_snapshot, status, created_at, completed_at
        ) VALUES ('demo-bk-to-rate', 'SS-3988', 'demo', 'demo-off-07', ?, ?, ?, 1, 'Completed', ?, ?)
      `).run(aaravId, mayaId, slotId, isoOffset(-2000), isoOffset(-1470));
    }

    // Seed initial conversation between Aarav and Maya
    if (!db.prepare('SELECT id FROM conversations WHERE id = ?').get('demo-conv-1')) {
      db.prepare(`
        INSERT INTO conversations (id, namespace, participant_a, participant_b, created_at, updated_at)
        VALUES ('demo-conv-1', 'demo', 'demo-aarav', 'demo-maya', ?, ?)
      `).run(now, now);

      db.prepare(`
        INSERT INTO messages (id, namespace, conversation_id, sender_id, body, read_at, created_at)
        VALUES
          ('demo-msg-1', 'demo', 'demo-conv-1', 'demo-maya', 'Hey Aarav! Loved your Python FastAPI breakdown — excited to swap tips on dark-mode design tokens.', NULL, ?),
          ('demo-msg-2', 'demo', 'demo-conv-1', 'demo-aarav', 'Thanks Maya! Feel free to grab any open slot this week, and I just booked your Typography Lab.', NULL, ?)
      `).run(isoOffset(-90), isoOffset(-45));
    }

    // Seed welcome notification
    if (!db.prepare('SELECT id FROM notifications WHERE id = ?').get('demo-notif-1')) {
      db.prepare(`
        INSERT INTO notifications (id, namespace, recipient_id, type, message, related_entity_id, created_at)
        VALUES
          ('demo-notif-1', 'demo', 'demo-aarav', 'session_completed', 'Your session Editorial Typography & Grid Pairing Lab (SS-3988) was marked Completed. Leave a rating in My Sessions.', 'demo-bk-to-rate', ?),
          ('demo-notif-2', 'demo', 'demo-maya', 'booking_confirmed', 'Kabir Rao booked Dark-Mode Design Systems (SS-4025). Session started 20m ago — mark Completed in Mentor Desk to earn 4 credits.', 'demo-bk-ready-complete', ?)
      `).run(isoOffset(-120), isoOffset(-25));
    }

    // Seed recent game sessions so Continue Playing & Recently Played rails have real persisted history
    if (!db.prepare('SELECT id FROM game_sessions WHERE id = ?').get('demo-gs-1')) {
      db.prepare(`
        INSERT INTO game_sessions (id, namespace, member_id, game_id, difficulty, score, xp_awarded, created_at)
        VALUES
          ('demo-gs-1', 'demo', 'demo-aarav', 'code-arena', 'Medium', 88, 66, ?),
          ('demo-gs-2', 'demo', 'demo-aarav', 'word-quest', 'Easy', 92, 46, ?),
          ('demo-gs-3', 'demo', 'demo-aarav', 'rhythm-room', 'Medium', 80, 60, ?)
      `).run(isoOffset(-210), isoOffset(-95), isoOffset(-40));
    }
  }
}

export function ensureSeeded() {
  withTransaction(() => {
    seedNamespace('demo');
    seedNamespace('live');
  });
}

export function resetDemoNamespace() {
  withTransaction(() => {
    const tables = [
      'idempotency_cache',
      'audit_logs',
      'member_quest_progress',
      'project_comments',
      'project_likes',
      'projects',
      'verification_records',
      'member_achievements',
      'game_sessions',
      'messages',
      'conversations',
      'reports',
      'disputes',
      'notifications',
      'reviews',
      'credit_transactions',
      'wallets',
      'bookings',
      'availability_slots',
      'offers',
      'members',
    ];
    for (const t of tables) {
      if (t === 'project_likes' || t === 'project_comments') {
        db.prepare(`DELETE FROM ${t} WHERE project_id IN (SELECT id FROM projects WHERE namespace = 'demo')`).run();
      } else if (t === 'member_quest_progress') {
        db.prepare(`DELETE FROM member_quest_progress WHERE member_id IN (SELECT id FROM members WHERE namespace = 'demo')`).run();
      } else {
        db.prepare(`DELETE FROM ${t} WHERE namespace = 'demo'`).run();
      }
    }
    seedNamespace('demo');
  });
}

export function generatePublicBookingId(): string {
  const num = crypto.randomInt(1000, 9999);
  return `SS-${num}-${crypto.randomBytes(1).toString('hex').toUpperCase()}`;
}
