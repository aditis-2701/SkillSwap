import crypto from 'node:crypto';
import { db, withTransaction } from './db.ts';
import { ACHIEVEMENTS_CATALOG, QUESTS_CATALOG, generatePublicBookingId } from './seed.ts';
import type {
  Booking,
  CreditTransaction,
  Member,
  Namespace,
  Offer,
  OfferStatus,
  SkillLevel,
  WalletSummary,
} from '../src/types.ts';

export class AppError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const SESSION_SECRET = process.env.SESSION_SECRET || 'skillswap-dev-signing-secret-2026';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const hashBuf = Buffer.from(hash, 'hex');
  if (derived.length !== hashBuf.length) return false;
  return crypto.timingSafeEqual(derived, hashBuf);
}

export function signToken(payload: { memberId: string; namespace: Namespace; role: string }): string {
  const body = Buffer.from(JSON.stringify({ ...payload, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyToken(token: string): { memberId: string; namespace: Namespace; role: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

export function computeLedgerBalance(memberId: string): {
  balance: number;
  totalEarned: number;
  totalSpent: number;
  totalRefunded: number;
} {
  const rows = db
    .prepare(
      `SELECT type, direction, amount FROM credit_transactions WHERE member_id = ? AND status = 'POSTED'`,
    )
    .all(memberId) as Array<{ type: string; direction: string; amount: number }>;

  let creditsIn = 0;
  let creditsOut = 0;
  let totalEarned = 0;
  let totalSpent = 0;
  let totalRefunded = 0;

  for (const r of rows) {
    if (r.direction === 'CREDIT') {
      creditsIn += r.amount;
      if (r.type === 'mentor_earning') totalEarned += r.amount;
      if (r.type === 'cancellation_refund' || r.type === 'mentor_cancellation_refund') {
        totalRefunded += r.amount;
      }
    } else {
      creditsOut += r.amount;
      if (r.type === 'booking_deduction') totalSpent += r.amount;
    }
  }

  return {
    balance: creditsIn - creditsOut,
    totalEarned,
    totalSpent,
    totalRefunded,
  };
}

export function syncWalletCache(memberId: string): number {
  const { balance } = computeLedgerBalance(memberId);
  db.prepare(`UPDATE wallets SET cached_balance = ?, updated_at = ? WHERE member_id = ?`).run(
    balance,
    new Date().toISOString(),
    memberId,
  );
  return balance;
}

export function mapMemberRow(row: Record<string, unknown>, includeBalance = false): Member {
  const m: Member = {
    id: String(row.id),
    namespace: row.namespace as Namespace,
    role: row.role as 'member' | 'admin',
    displayName: String(row.display_name),
    avatarInitials: String(row.avatar_initials),
    avatarColor: String(row.avatar_color),
    bio: String(row.bio ?? ''),
    experience: String(row.experience ?? ''),
    timeZone: String(row.time_zone ?? 'Asia/Kolkata'),
    teachingSkills: JSON.parse(String(row.teaching_skills_json || '[]')),
    learningInterests: JSON.parse(String(row.learning_interests_json || '[]')),
    privacy: JSON.parse(String(row.privacy_json || '{}')),
    xp: Number(row.xp ?? 0),
    level: Number(row.level ?? 1),
    reliabilityScore: Number(row.reliability_score ?? 100),
    mentorCancellations: Number(row.mentor_cancellations ?? 0),
    createdAt: String(row.created_at),
  };
  if (includeBalance) {
    m.balance = computeLedgerBalance(m.id).balance;
  }
  return m;
}

function logAudit(namespace: Namespace, actorId: string, action: string, entityType: string, entityId: string, metadata: unknown = {}) {
  db.prepare(`
    INSERT INTO audit_logs (id, namespace, actor_id, action, entity_type, entity_id, metadata_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    crypto.randomUUID(),
    namespace,
    actorId,
    action,
    entityType,
    entityId,
    JSON.stringify(metadata),
    new Date().toISOString(),
  );
}

function addNotification(namespace: Namespace, recipientId: string, type: string, message: string, relatedEntityId?: string) {
  db.prepare(`
    INSERT INTO notifications (id, namespace, recipient_id, type, message, related_entity_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(crypto.randomUUID(), namespace, recipientId, type, message, relatedEntityId ?? null, new Date().toISOString());
}

export function grantInitialCredits(memberId: string, namespace: Namespace): number {
  const idempotencyKey = `initial-grant:${memberId}`;
  const existingTx = db.prepare(`SELECT id FROM credit_transactions WHERE idempotency_key = ?`).get(idempotencyKey);
  if (!existingTx) {
    const now = new Date().toISOString();
    const existingWallet = db.prepare(`SELECT id FROM wallets WHERE member_id = ?`).get(memberId);
    if (!existingWallet) {
      db.prepare(`INSERT INTO wallets (id, namespace, member_id, cached_balance, updated_at) VALUES (?, ?, ?, 10, ?)`).run(
        crypto.randomUUID(),
        namespace,
        memberId,
        now,
      );
    }
    db.prepare(`
      INSERT INTO credit_transactions (
        id, namespace, member_id, booking_id, type, direction, amount, status, idempotency_key, description, created_at
      ) VALUES (?, ?, ?, NULL, 'initial_grant', 'CREDIT', 10, 'POSTED', ?, 'Welcome allocation — 10 initial learning credits', ?)
    `).run(crypto.randomUUID(), namespace, memberId, idempotencyKey, now);
  }
  return syncWalletCache(memberId);
}

export function registerMember(input: {
  displayName: string;
  email: string;
  password: string;
  bio?: string;
  teachingSkill?: string;
  learningInterest?: string;
}): { member: Member; token: string } {
  const displayName = input.displayName.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password;

  if (!displayName || displayName.length < 2) {
    throw new AppError(400, 'INVALID_NAME', 'Please enter your full name (at least 2 characters).');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError(400, 'INVALID_EMAIL', 'Please provide a valid email address.');
  }
  if (!password || password.length < 6) {
    throw new AppError(400, 'WEAK_PASSWORD', 'Password must be at least 6 characters.');
  }

  return withTransaction(() => {
    const existing = db.prepare(`SELECT id FROM members WHERE namespace = 'live' AND email = ?`).get(email);
    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email address already exists.');
    }

    const memberId = `usr-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const parts = displayName.split(/\s+/);
    const initials = (parts[0][0] + (parts[1]?.[0] || parts[0][1] || '')).toUpperCase();
    const colors = ['#D97706', '#0EA5E9', '#10B981', '#F43F5E', '#8B5CF6'];
    const color = colors[Math.floor(Math.random() * colors.length)];

    const teachingSkills = input.teachingSkill?.trim()
      ? [
          {
            skillId: `sk-${Date.now()}`,
            name: input.teachingSkill.trim(),
            category: 'Programming',
            level: 'Intermediate',
            verificationStatus: 'Self-declared',
          },
        ]
      : [];

    const learningInterests = input.learningInterest?.trim() ? [input.learningInterest.trim()] : [];

    db.prepare(`
      INSERT INTO members (
        id, namespace, email, password_hash, role, display_name, avatar_initials, avatar_color,
        bio, experience, time_zone, teaching_skills_json, learning_interests_json,
        xp, level, reliability_score, mentor_cancellations, created_at
      ) VALUES (?, 'live', ?, ?, 'member', ?, ?, ?, ?, '', 'Asia/Kolkata', ?, ?, 0, 1, 100, 0, ?)
    `).run(
      memberId,
      email,
      hashPassword(password),
      displayName,
      initials,
      color,
      (input.bio || '').trim(),
      JSON.stringify(teachingSkills),
      JSON.stringify(learningInterests),
      now,
    );

    grantInitialCredits(memberId, 'live');
    addNotification('live', memberId, 'initial_credits', 'Welcome to SkillSwap! 10 initial learning credits have been credited to your wallet.');
    logAudit('live', memberId, 'MEMBER_REGISTERED', 'member', memberId, { email });

    const row = db.prepare(`SELECT * FROM members WHERE id = ?`).get(memberId) as Record<string, unknown>;
    const member = mapMemberRow(row, true);
    const token = signToken({ memberId: member.id, namespace: 'live', role: member.role });
    return { member, token };
  });
}

export function loginMember(emailInput: string, password: string): { member: Member; token: string } {
  const email = emailInput.trim().toLowerCase();
  const row = db.prepare(`SELECT * FROM members WHERE namespace = 'live' AND email = ?`).get(email) as
    | Record<string, unknown>
    | undefined;
  if (!row || !row.password_hash || !verifyPassword(password, String(row.password_hash))) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }
  const member = mapMemberRow(row, true);
  const token = signToken({ memberId: member.id, namespace: 'live', role: member.role });
  return { member, token };
}

export function listOffers(params: {
  namespace: Namespace;
  q?: string;
  category?: string;
  level?: string;
  sort?: string;
  includeInactive?: boolean;
}): Offer[] {
  const rows = db
    .prepare(`
      SELECT
        o.*,
        m.display_name AS mentor_name,
        m.avatar_initials AS mentor_initials,
        m.avatar_color AS mentor_color,
        m.teaching_skills_json AS mentor_skills_json
      FROM offers o
      JOIN members m ON m.id = o.mentor_id
      WHERE o.namespace = ?
      ${params.includeInactive ? '' : "AND o.status = 'Active'"}
    `)
    .all(params.namespace) as Array<Record<string, unknown>>;

  const nowIso = new Date().toISOString();

  let offers: Offer[] = rows.map((r) => {
    const revStats = db
      .prepare(`SELECT COUNT(*) AS cnt, AVG(rating) AS avg_rating FROM reviews WHERE offer_id = ?`)
      .get(String(r.id)) as { cnt: number; avg_rating: number | null };

    const slotCounts = db
      .prepare(`
        SELECT
          COUNT(*) AS total_cnt,
          SUM(CASE WHEN status = 'Open' AND starts_at > ? THEN 1 ELSE 0 END) AS open_cnt
        FROM availability_slots
        WHERE offer_id = ?
      `)
      .get(nowIso, String(r.id)) as { total_cnt: number; open_cnt: number | null };

    const skills = JSON.parse(String(r.mentor_skills_json || '[]')) as Array<{ verificationStatus?: string }>;
    const mentorVerified = skills.some((s) => s.verificationStatus === 'Verified');

    return {
      id: String(r.id),
      namespace: r.namespace as Namespace,
      mentorId: String(r.mentor_id),
      mentorName: String(r.mentor_name),
      mentorInitials: String(r.mentor_initials),
      mentorColor: String(r.mentor_color),
      mentorVerified,
      title: String(r.title),
      description: String(r.description),
      category: String(r.category),
      level: r.level as SkillLevel,
      durationMinutes: Number(r.duration_minutes) as 30 | 60,
      creditCost: Number(r.credit_cost),
      status: r.status as OfferStatus,
      artworkKey: String(r.artwork_key || 'programming'),
      averageRating: revStats.avg_rating ? Number(Number(revStats.avg_rating).toFixed(2)) : 0,
      reviewCount: Number(revStats.cnt || 0),
      openSlotCount: Number(slotCounts.open_cnt || 0),
      totalSlotCount: Number(slotCounts.total_cnt || 0),
      createdAt: String(r.created_at),
    };
  });

  const q = (params.q || '').trim().toLowerCase();
  if (q) {
    offers = offers.filter(
      (o) =>
        o.title.toLowerCase().includes(q) ||
        o.mentorName.toLowerCase().includes(q) ||
        o.category.toLowerCase().includes(q),
    );
  }
  if (params.category && params.category !== 'All') {
    offers = offers.filter((o) => o.category === params.category);
  }
  if (params.level && params.level !== 'All') {
    offers = offers.filter((o) => o.level === params.level);
  }

  switch (params.sort) {
    case 'cost_asc':
      offers.sort((a, b) => a.creditCost - b.creditCost || b.averageRating - a.averageRating);
      break;
    case 'cost_desc':
      offers.sort((a, b) => b.creditCost - a.creditCost || b.averageRating - a.averageRating);
      break;
    case 'rating_asc':
      offers.sort((a, b) => a.averageRating - b.averageRating);
      break;
    case 'rating_desc':
    default:
      offers.sort((a, b) => b.averageRating - a.averageRating || b.reviewCount - a.reviewCount);
      break;
  }

  return offers;
}

export function getOfferDetail(offerId: string, namespace: Namespace) {
  const offerList = listOffers({ namespace, includeInactive: true });
  const offer = offerList.find((o) => o.id === offerId);
  if (!offer) {
    throw new AppError(404, 'OFFER_NOT_FOUND', 'Offer not found.');
  }

  const nowIso = new Date().toISOString();
  const slots = db
    .prepare(`
      SELECT id, offer_id, mentor_id, starts_at, ends_at, status
      FROM availability_slots
      WHERE offer_id = ? AND starts_at > ?
      ORDER BY starts_at ASC
    `)
    .all(offerId, nowIso)
    .map((s: Record<string, unknown>) => ({
      id: String(s.id),
      offerId: String(s.offer_id),
      mentorId: String(s.mentor_id),
      startsAt: String(s.starts_at),
      endsAt: String(s.ends_at),
      status: s.status as 'Open' | 'Booked' | 'Cancelled',
    }));

  const reviews = db
    .prepare(`
      SELECT r.*, m.display_name AS learner_name
      FROM reviews r
      JOIN members m ON m.id = r.learner_id
      WHERE r.offer_id = ?
      ORDER BY r.created_at DESC
    `)
    .all(offerId)
    .map((r: Record<string, unknown>) => ({
      id: String(r.id),
      bookingId: String(r.booking_id),
      offerId: String(r.offer_id),
      mentorId: String(r.mentor_id),
      learnerId: String(r.learner_id),
      learnerName: String(r.learner_name),
      rating: Number(r.rating),
      comment: String(r.comment),
      createdAt: String(r.created_at),
    }));

  const mentorRow = db.prepare(`SELECT * FROM members WHERE id = ?`).get(offer.mentorId) as Record<string, unknown>;
  const mentor = mapMemberRow(mentorRow, false);

  return { offer: { ...offer, slots }, reviews, mentor };
}

export function createBooking(input: {
  namespace: Namespace;
  learnerId: string;
  offerId: string;
  slotId: string;
  idempotencyKey?: string;
}): { booking: Booking; updatedBalance: number } {
  const idemKey = (input.idempotencyKey || `bk-${crypto.randomUUID()}`).trim();

  return withTransaction(() => {
    const cached = db
      .prepare(`SELECT response_json FROM idempotency_cache WHERE idempotency_key = ? AND member_id = ? AND operation = 'createBooking'`)
      .get(idemKey, input.learnerId) as { response_json: string } | undefined;
    if (cached) {
      return JSON.parse(cached.response_json);
    }

    const now = new Date();
    const nowIso = now.toISOString();

    const offer = db
      .prepare(`SELECT * FROM offers WHERE id = ? AND namespace = ?`)
      .get(input.offerId, input.namespace) as Record<string, unknown> | undefined;

    if (!offer) {
      throw new AppError(404, 'OFFER_NOT_FOUND', 'The selected offer does not exist.');
    }
    if (offer.status !== 'Active') {
      throw new AppError(400, 'OFFER_INACTIVE', 'This offer is currently paused or closed.');
    }
    if (String(offer.mentor_id) === input.learnerId) {
      throw new AppError(400, 'SELF_BOOKING_FORBIDDEN', 'You cannot book your own teaching offer.');
    }

    const slot = db
      .prepare(`SELECT * FROM availability_slots WHERE id = ? AND offer_id = ? AND namespace = ?`)
      .get(input.slotId, input.offerId, input.namespace) as Record<string, unknown> | undefined;

    if (!slot) {
      throw new AppError(404, 'SLOT_NOT_FOUND', 'Selected time slot was not found.');
    }
    if (slot.status !== 'Open') {
      throw new AppError(409, 'SLOT_UNAVAILABLE', 'This slot is already booked or unavailable.');
    }
    if (new Date(String(slot.starts_at)).getTime() <= now.getTime()) {
      throw new AppError(400, 'PAST_SLOT_FORBIDDEN', 'Cannot book a time slot that has already started or is in the past.');
    }

    // Active booking limit: max 3 Booked sessions per learner
    const activeCountRow = db
      .prepare(`SELECT COUNT(*) AS cnt FROM bookings WHERE namespace = ? AND learner_id = ? AND status = 'Booked'`)
      .get(input.namespace, input.learnerId) as { cnt: number };

    if (Number(activeCountRow.cnt) >= 3) {
      throw new AppError(
        400,
        'BOOKING_LIMIT_REACHED',
        'Active booking limit reached (maximum 3 active Booked sessions allowed at a time).',
      );
    }

    // Time overlap detection: new_start < existing_end AND new_end > existing_start
    const newStart = String(slot.starts_at);
    const newEnd = String(slot.ends_at);
    const overlapping = db
      .prepare(`
        SELECT b.public_booking_id, s.starts_at, s.ends_at
        FROM bookings b
        JOIN availability_slots s ON s.id = b.slot_id
        WHERE b.namespace = ? AND b.learner_id = ? AND b.status = 'Booked'
          AND ? < s.ends_at AND ? > s.starts_at
      `)
      .get(input.namespace, input.learnerId, newStart, newEnd) as
      | { public_booking_id: string; starts_at: string; ends_at: string }
      | undefined;

    if (overlapping) {
      throw new AppError(
        409,
        'OVERLAPPING_SESSION',
        `This slot overlaps with your existing session (${overlapping.public_booking_id}).`,
      );
    }

    // Wallet sufficiency check from authoritative ledger
    const cost = Number(offer.credit_cost);
    const { balance } = computeLedgerBalance(input.learnerId);
    if (balance < cost) {
      throw new AppError(
        400,
        'INSUFFICIENT_CREDITS',
        `Insufficient credits: this session costs ${cost} credits, but your balance is ${balance}.`,
      );
    }

    // Atomic slot reservation
    const slotUpdate = db
      .prepare(`UPDATE availability_slots SET status = 'Booked' WHERE id = ? AND status = 'Open'`)
      .run(input.slotId);
    if (slotUpdate.changes !== 1) {
      throw new AppError(409, 'SLOT_UNAVAILABLE', 'This slot was just claimed by another learner.');
    }

    const bookingId = crypto.randomUUID();
    const publicBookingId = generatePublicBookingId();

    db.prepare(`
      INSERT INTO bookings (
        id, public_booking_id, namespace, offer_id, learner_id, mentor_id, slot_id,
        credit_cost_snapshot, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Booked', ?)
    `).run(
      bookingId,
      publicBookingId,
      input.namespace,
      input.offerId,
      input.learnerId,
      String(offer.mentor_id),
      input.slotId,
      cost,
      nowIso,
    );

    db.prepare(`
      INSERT INTO credit_transactions (
        id, namespace, member_id, booking_id, type, direction, amount, status, idempotency_key, description, created_at
      ) VALUES (?, ?, ?, ?, 'booking_deduction', 'DEBIT', ?, 'POSTED', ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      input.namespace,
      input.learnerId,
      bookingId,
      cost,
      `debit:${bookingId}`,
      `Booked "${String(offer.title)}" (${publicBookingId})`,
      nowIso,
    );

    const updatedBalance = syncWalletCache(input.learnerId);

    const learnerRow = db.prepare(`SELECT display_name FROM members WHERE id = ?`).get(input.learnerId) as { display_name: string };
    addNotification(
      input.namespace,
      String(offer.mentor_id),
      'booking_confirmed',
      `${learnerRow.display_name} booked "${String(offer.title)}" (${publicBookingId}).`,
      bookingId,
    );
    addNotification(
      input.namespace,
      input.learnerId,
      'booking_confirmed',
      `Booking ${publicBookingId} confirmed for "${String(offer.title)}". ${cost} credit${cost > 1 ? 's' : ''} deducted.`,
      bookingId,
    );
    logAudit(input.namespace, input.learnerId, 'BOOKING_CREATED', 'booking', bookingId, {
      publicBookingId,
      offerId: input.offerId,
      slotId: input.slotId,
      cost,
    });

    const booking = getBookingById(bookingId, input.namespace);
    const result = { booking, updatedBalance };

    db.prepare(`
      INSERT INTO idempotency_cache (idempotency_key, namespace, member_id, operation, response_json, created_at)
      VALUES (?, ?, ?, 'createBooking', ?, ?)
    `).run(idemKey, input.namespace, input.learnerId, JSON.stringify(result), nowIso);

    return result;
  });
}

export function getBookingById(bookingId: string, namespace: Namespace): Booking {
  const row = db
    .prepare(`
      SELECT
        b.*,
        o.title AS offer_title,
        o.category AS offer_category,
        o.level AS offer_level,
        o.duration_minutes AS duration_minutes,
        l.display_name AS learner_name,
        m.display_name AS mentor_name,
        s.starts_at AS starts_at,
        s.ends_at AS ends_at,
        rev.rating AS review_rating,
        d.status AS dispute_status
      FROM bookings b
      JOIN offers o ON o.id = b.offer_id
      JOIN members l ON l.id = b.learner_id
      JOIN members m ON m.id = b.mentor_id
      JOIN availability_slots s ON s.id = b.slot_id
      LEFT JOIN reviews rev ON rev.booking_id = b.id
      LEFT JOIN disputes d ON d.booking_id = b.id
      WHERE b.id = ? AND b.namespace = ?
    `)
    .get(bookingId, namespace) as Record<string, unknown> | undefined;

  if (!row) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found.');
  }

  return {
    id: String(row.id),
    publicBookingId: String(row.public_booking_id),
    namespace: row.namespace as Namespace,
    offerId: String(row.offer_id),
    offerTitle: String(row.offer_title),
    offerCategory: String(row.offer_category),
    offerLevel: row.offer_level as SkillLevel,
    durationMinutes: Number(row.duration_minutes) as 30 | 60,
    learnerId: String(row.learner_id),
    learnerName: String(row.learner_name),
    mentorId: String(row.mentor_id),
    mentorName: String(row.mentor_name),
    slotId: String(row.slot_id),
    startsAt: String(row.starts_at),
    endsAt: String(row.ends_at),
    creditCostSnapshot: Number(row.credit_cost_snapshot),
    status: row.status as 'Booked' | 'Completed' | 'Cancelled',
    createdAt: String(row.created_at),
    completedAt: row.completed_at ? String(row.completed_at) : null,
    cancelledAt: row.cancelled_at ? String(row.cancelled_at) : null,
    cancelledBy: row.cancelled_by as 'learner' | 'mentor' | 'admin' | null,
    cancellationReason: row.cancellation_reason ? String(row.cancellation_reason) : null,
    hasReview: row.review_rating !== null && row.review_rating !== undefined,
    reviewRating: row.review_rating !== null && row.review_rating !== undefined ? Number(row.review_rating) : undefined,
    hasDispute: Boolean(row.dispute_status),
    disputeStatus: (row.dispute_status as Booking['disputeStatus']) ?? null,
  };
}

export function listMemberBookings(memberId: string, namespace: Namespace, role: 'learner' | 'mentor'): Booking[] {
  const col = role === 'learner' ? 'b.learner_id' : 'b.mentor_id';
  const rows = db
    .prepare(`
      SELECT
        b.*,
        o.title AS offer_title,
        o.category AS offer_category,
        o.level AS offer_level,
        o.duration_minutes AS duration_minutes,
        l.display_name AS learner_name,
        m.display_name AS mentor_name,
        s.starts_at AS starts_at,
        s.ends_at AS ends_at,
        rev.rating AS review_rating,
        d.status AS dispute_status
      FROM bookings b
      JOIN offers o ON o.id = b.offer_id
      JOIN members l ON l.id = b.learner_id
      JOIN members m ON m.id = b.mentor_id
      JOIN availability_slots s ON s.id = b.slot_id
      LEFT JOIN reviews rev ON rev.booking_id = b.id
      LEFT JOIN disputes d ON d.booking_id = b.id
      WHERE b.namespace = ? AND ${col} = ?
      ORDER BY s.starts_at ASC
    `)
    .all(namespace, memberId) as Array<Record<string, unknown>>;

  return rows.map((row) => ({
    id: String(row.id),
    publicBookingId: String(row.public_booking_id),
    namespace: row.namespace as Namespace,
    offerId: String(row.offer_id),
    offerTitle: String(row.offer_title),
    offerCategory: String(row.offer_category),
    offerLevel: row.offer_level as SkillLevel,
    durationMinutes: Number(row.duration_minutes) as 30 | 60,
    learnerId: String(row.learner_id),
    learnerName: String(row.learner_name),
    mentorId: String(row.mentor_id),
    mentorName: String(row.mentor_name),
    slotId: String(row.slot_id),
    startsAt: String(row.starts_at),
    endsAt: String(row.ends_at),
    creditCostSnapshot: Number(row.credit_cost_snapshot),
    status: row.status as 'Booked' | 'Completed' | 'Cancelled',
    createdAt: String(row.created_at),
    completedAt: row.completed_at ? String(row.completed_at) : null,
    cancelledAt: row.cancelled_at ? String(row.cancelled_at) : null,
    cancelledBy: row.cancelled_by as 'learner' | 'mentor' | 'admin' | null,
    cancellationReason: row.cancellation_reason ? String(row.cancellation_reason) : null,
    hasReview: row.review_rating !== null && row.review_rating !== undefined,
    reviewRating: row.review_rating !== null && row.review_rating !== undefined ? Number(row.review_rating) : undefined,
    hasDispute: Boolean(row.dispute_status),
    disputeStatus: (row.dispute_status as Booking['disputeStatus']) ?? null,
  }));
}

export function cancelBooking(input: {
  namespace: Namespace;
  actorId: string;
  bookingId: string;
  reason?: string;
  idempotencyKey?: string;
}): { booking: Booking; refundAmount: number; policyApplied: string; updatedBalance: number } {
  const idemKey = (input.idempotencyKey || `cancel-${crypto.randomUUID()}`).trim();

  return withTransaction(() => {
    const cached = db
      .prepare(`SELECT response_json FROM idempotency_cache WHERE idempotency_key = ? AND member_id = ? AND operation = 'cancelBooking'`)
      .get(idemKey, input.actorId) as { response_json: string } | undefined;
    if (cached) {
      return JSON.parse(cached.response_json);
    }

    const row = db
      .prepare(`
        SELECT b.*, s.starts_at, o.title AS offer_title, o.status AS offer_status
        FROM bookings b
        JOIN availability_slots s ON s.id = b.slot_id
        JOIN offers o ON o.id = b.offer_id
        WHERE b.id = ? AND b.namespace = ?
      `)
      .get(input.bookingId, input.namespace) as Record<string, unknown> | undefined;

    if (!row) {
      throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found.');
    }

    const isLearner = String(row.learner_id) === input.actorId;
    const isMentor = String(row.mentor_id) === input.actorId;
    if (!isLearner && !isMentor) {
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to cancel this booking.');
    }
    if (row.status !== 'Booked') {
      throw new AppError(400, 'INVALID_STATUS_TRANSITION', `Cannot cancel a booking that is already ${String(row.status)}.`);
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const startsAtMs = new Date(String(row.starts_at)).getTime();
    const cost = Number(row.credit_cost_snapshot);

    let refundAmount = 0;
    let txType: 'cancellation_refund' | 'mentor_cancellation_refund' = 'cancellation_refund';
    let policyApplied = '';

    if (isMentor) {
      // Product decision: Mentor cancellation -> full refund regardless of timing
      refundAmount = cost;
      txType = 'mentor_cancellation_refund';
      policyApplied = 'Mentor cancellation — 100% full refund to learner';
    } else {
      const twoHoursMs = 2 * 60 * 60 * 1000;
      const msUntilStart = startsAtMs - nowMs;
      if (msUntilStart >= twoHoursMs) {
        refundAmount = cost;
        policyApplied = 'Early learner cancellation (>= 2h before start) — 100% refund';
      } else {
        refundAmount = Math.floor(cost * 0.5);
        policyApplied = 'Late learner cancellation (< 2h before start) — 50% rounded down';
      }
    }

    db.prepare(`
      UPDATE bookings
      SET status = 'Cancelled', cancelled_at = ?, cancelled_by = ?, cancellation_reason = ?
      WHERE id = ? AND status = 'Booked'
    `).run(nowIso, isMentor ? 'mentor' : 'learner', (input.reason || '').trim() || policyApplied, input.bookingId);

    // Release slot if offer is active and slot is still in future
    if (row.offer_status === 'Active' && startsAtMs > nowMs) {
      db.prepare(`UPDATE availability_slots SET status = 'Open' WHERE id = ?`).run(String(row.slot_id));
    }

    // Insert refund ledger transaction (separate ledger entry, never overwrites original debit)
    db.prepare(`
      INSERT INTO credit_transactions (
        id, namespace, member_id, booking_id, type, direction, amount, status, idempotency_key, description, created_at
      ) VALUES (?, ?, ?, ?, ?, 'CREDIT', ?, 'POSTED', ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      input.namespace,
      String(row.learner_id),
      input.bookingId,
      txType,
      refundAmount,
      `refund:${input.bookingId}`,
      `${policyApplied} (${String(row.public_booking_id)})`,
      nowIso,
    );

    if (isMentor) {
      db.prepare(`
        UPDATE members
        SET mentor_cancellations = mentor_cancellations + 1,
            reliability_score = MAX(50, reliability_score - 5)
        WHERE id = ?
      `).run(String(row.mentor_id));
      addNotification(
        input.namespace,
        String(row.learner_id),
        'booking_cancelled',
        `Mentor cancelled "${String(row.offer_title)}" (${String(row.public_booking_id)}). Full refund of ${refundAmount} credits posted.`,
        input.bookingId,
      );
      addNotification(
        input.namespace,
        String(row.mentor_id),
        'booking_cancelled',
        `Cancellation recorded for ${String(row.public_booking_id)}. Learner received a full refund of ${refundAmount} credits.`,
        input.bookingId,
      );
    } else {
      addNotification(
        input.namespace,
        String(row.mentor_id),
        'booking_cancelled',
        `Learner cancelled session "${String(row.offer_title)}" (${String(row.public_booking_id)}). Slot reopened.`,
        input.bookingId,
      );
    }

    const updatedBalance = syncWalletCache(String(row.learner_id));
    logAudit(input.namespace, input.actorId, 'BOOKING_CANCELLED', 'booking', input.bookingId, {
      cancelledBy: isMentor ? 'mentor' : 'learner',
      refundAmount,
      policyApplied,
    });

    const booking = getBookingById(input.bookingId, input.namespace);
    const result = { booking, refundAmount, policyApplied, updatedBalance };

    db.prepare(`
      INSERT INTO idempotency_cache (idempotency_key, namespace, member_id, operation, response_json, created_at)
      VALUES (?, ?, ?, 'cancelBooking', ?, ?)
    `).run(idemKey, input.namespace, input.actorId, JSON.stringify(result), nowIso);

    return result;
  });
}

export function completeSession(input: {
  namespace: Namespace;
  mentorId: string;
  bookingId: string;
  idempotencyKey?: string;
}): { booking: Booking; earnedCredits: number; updatedBalance: number } {
  const idemKey = (input.idempotencyKey || `complete-${crypto.randomUUID()}`).trim();

  return withTransaction(() => {
    const cached = db
      .prepare(`SELECT response_json FROM idempotency_cache WHERE idempotency_key = ? AND member_id = ? AND operation = 'completeSession'`)
      .get(idemKey, input.mentorId) as { response_json: string } | undefined;
    if (cached) {
      return JSON.parse(cached.response_json);
    }

    const row = db
      .prepare(`
        SELECT b.*, s.starts_at, o.title AS offer_title
        FROM bookings b
        JOIN availability_slots s ON s.id = b.slot_id
        JOIN offers o ON o.id = b.offer_id
        WHERE b.id = ? AND b.namespace = ?
      `)
      .get(input.bookingId, input.namespace) as Record<string, unknown> | undefined;

    if (!row) {
      throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found.');
    }
    if (String(row.mentor_id) !== input.mentorId) {
      throw new AppError(403, 'FORBIDDEN', 'Only the owning mentor can mark this session completed.');
    }
    if (row.status !== 'Booked') {
      throw new AppError(
        400,
        'INVALID_STATUS_TRANSITION',
        `Cannot complete a session whose status is ${String(row.status)}.`,
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const startsAtMs = new Date(String(row.starts_at)).getTime();

    if (nowMs < startsAtMs) {
      throw new AppError(
        400,
        'SESSION_NOT_STARTED',
        'A session cannot be marked completed before its scheduled start time.',
      );
    }

    const earnedCredits = Number(row.credit_cost_snapshot);

    const upd = db
      .prepare(`UPDATE bookings SET status = 'Completed', completed_at = ? WHERE id = ? AND status = 'Booked'`)
      .run(nowIso, input.bookingId);
    if (upd.changes !== 1) {
      throw new AppError(409, 'ALREADY_COMPLETED', 'Session has already been completed.');
    }

    db.prepare(`
      INSERT INTO credit_transactions (
        id, namespace, member_id, booking_id, type, direction, amount, status, idempotency_key, description, created_at
      ) VALUES (?, ?, ?, ?, 'mentor_earning', 'CREDIT', ?, 'POSTED', ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      input.namespace,
      input.mentorId,
      input.bookingId,
      earnedCredits,
      `earn:${input.bookingId}`,
      `Completed teaching "${String(row.offer_title)}" (${String(row.public_booking_id)})`,
      nowIso,
    );

    const updatedBalance = syncWalletCache(input.mentorId);

    addNotification(
      input.namespace,
      String(row.learner_id),
      'session_completed',
      `Your session "${String(row.offer_title)}" (${String(row.public_booking_id)}) is now Completed. You can leave a rating in My Sessions.`,
      input.bookingId,
    );
    logAudit(input.namespace, input.mentorId, 'SESSION_COMPLETED', 'booking', input.bookingId, { earnedCredits });

    const booking = getBookingById(input.bookingId, input.namespace);
    const result = { booking, earnedCredits, updatedBalance };

    db.prepare(`
      INSERT INTO idempotency_cache (idempotency_key, namespace, member_id, operation, response_json, created_at)
      VALUES (?, ?, ?, 'completeSession', ?, ?)
    `).run(idemKey, input.namespace, input.mentorId, JSON.stringify(result), nowIso);

    return result;
  });
}

export function submitReview(input: {
  namespace: Namespace;
  learnerId: string;
  bookingId: string;
  rating: number;
  comment: string;
}) {
  const rating = Math.round(Number(input.rating));
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new AppError(400, 'INVALID_RATING', 'Rating must be an integer between 1 and 5.');
  }

  return withTransaction(() => {
    const booking = db
      .prepare(`SELECT * FROM bookings WHERE id = ? AND namespace = ?`)
      .get(input.bookingId, input.namespace) as Record<string, unknown> | undefined;

    if (!booking) {
      throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found.');
    }
    if (String(booking.learner_id) !== input.learnerId) {
      throw new AppError(403, 'FORBIDDEN', 'Only the learner who attended this session may rate it.');
    }
    if (booking.status !== 'Completed') {
      throw new AppError(400, 'NOT_COMPLETED', 'Only completed sessions can be rated.');
    }

    const existing = db.prepare(`SELECT id FROM reviews WHERE booking_id = ?`).get(input.bookingId);
    if (existing) {
      throw new AppError(409, 'DUPLICATE_REVIEW', 'You have already submitted a review for this session.');
    }

    const now = new Date().toISOString();
    const reviewId = crypto.randomUUID();

    db.prepare(`
      INSERT INTO reviews (id, namespace, booking_id, offer_id, mentor_id, learner_id, rating, comment, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      reviewId,
      input.namespace,
      input.bookingId,
      String(booking.offer_id),
      String(booking.mentor_id),
      input.learnerId,
      rating,
      input.comment.trim().slice(0, 600),
      now,
    );

    addNotification(
      input.namespace,
      String(booking.mentor_id),
      'new_review',
      `You received a ${rating}-star review for session ${String(booking.public_booking_id)}.`,
      String(booking.offer_id),
    );
    logAudit(input.namespace, input.learnerId, 'REVIEW_SUBMITTED', 'review', reviewId, {
      bookingId: input.bookingId,
      rating,
    });

    const stats = db
      .prepare(`SELECT COUNT(*) AS cnt, AVG(rating) AS avg_rating FROM reviews WHERE offer_id = ?`)
      .get(String(booking.offer_id)) as { cnt: number; avg_rating: number };

    return {
      reviewId,
      offerAverageRating: Number(Number(stats.avg_rating).toFixed(2)),
      offerReviewCount: Number(stats.cnt),
    };
  });
}

export function createOffer(input: {
  namespace: Namespace;
  mentorId: string;
  title: string;
  description: string;
  category: string;
  level: SkillLevel;
  durationMinutes: number;
  creditCost: number;
  slots: Array<{ startsAt: string }>;
}): Offer {
  const title = input.title.trim();
  const description = input.description.trim();
  const category = input.category.trim();
  const validLevels: SkillLevel[] = ['Beginner', 'Intermediate', 'Advanced'];

  if (!title) throw new AppError(400, 'INVALID_TITLE', 'Offer title is required.');
  if (!description) throw new AppError(400, 'INVALID_DESCRIPTION', 'Offer description is required.');
  if (!category) throw new AppError(400, 'INVALID_CATEGORY', 'Category is required.');
  if (!validLevels.includes(input.level)) throw new AppError(400, 'INVALID_LEVEL', 'Invalid skill level.');
  if (input.durationMinutes !== 30 && input.durationMinutes !== 60) {
    throw new AppError(400, 'INVALID_DURATION', 'Duration must be 30 or 60 minutes.');
  }
  if (!Number.isInteger(input.creditCost) || input.creditCost < 1 || input.creditCost > 5) {
    throw new AppError(400, 'INVALID_COST', 'Credit cost must be a whole number from 1 to 5.');
  }
  if (!Array.isArray(input.slots) || input.slots.length === 0) {
    throw new AppError(400, 'MISSING_SLOTS', 'At least one valid future availability slot is required.');
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const validatedSlots = input.slots.map((s) => {
    const startMs = new Date(s.startsAt).getTime();
    if (Number.isNaN(startMs) || startMs <= nowMs) {
      throw new AppError(400, 'INVALID_SLOT', 'All availability slots must be valid future timestamps.');
    }
    const endMs = startMs + input.durationMinutes * 60_000;
    return {
      startsAt: new Date(startMs).toISOString(),
      endsAt: new Date(endMs).toISOString(),
    };
  });

  const artworkMap: Record<string, string> = {
    Programming: 'programming',
    Design: 'design',
    Music: 'music',
    Languages: 'academics',
    Academics: 'academics',
    Business: 'business',
  };

  return withTransaction(() => {
    const offerId = `${input.namespace}-off-${crypto.randomUUID().slice(0, 6)}`;
    db.prepare(`
      INSERT INTO offers (
        id, namespace, mentor_id, title, description, category, level, duration_minutes,
        credit_cost, status, artwork_key, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?, ?, ?)
    `).run(
      offerId,
      input.namespace,
      input.mentorId,
      title,
      description,
      category,
      input.level,
      input.durationMinutes,
      input.creditCost,
      artworkMap[category] || 'programming',
      nowIso,
      nowIso,
    );

    for (const s of validatedSlots) {
      db.prepare(`
        INSERT INTO availability_slots (id, namespace, offer_id, mentor_id, starts_at, ends_at, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'Open', ?)
      `).run(crypto.randomUUID(), input.namespace, offerId, input.mentorId, s.startsAt, s.endsAt, nowIso);
    }

    logAudit(input.namespace, input.mentorId, 'OFFER_CREATED', 'offer', offerId, { title, creditCost: input.creditCost });
    return getOfferDetail(offerId, input.namespace).offer;
  });
}

export function updateOfferStatus(input: {
  namespace: Namespace;
  mentorId: string;
  offerId: string;
  status: OfferStatus;
}) {
  const allowed: OfferStatus[] = ['Active', 'Paused', 'Closed'];
  if (!allowed.includes(input.status)) {
    throw new AppError(400, 'INVALID_STATUS', 'Status must be Active, Paused, or Closed.');
  }
  const offer = db
    .prepare(`SELECT * FROM offers WHERE id = ? AND namespace = ?`)
    .get(input.offerId, input.namespace) as Record<string, unknown> | undefined;
  if (!offer) throw new AppError(404, 'OFFER_NOT_FOUND', 'Offer not found.');
  if (String(offer.mentor_id) !== input.mentorId) {
    throw new AppError(403, 'FORBIDDEN', 'You can only manage your own offers.');
  }
  db.prepare(`UPDATE offers SET status = ?, updated_at = ? WHERE id = ?`).run(
    input.status,
    new Date().toISOString(),
    input.offerId,
  );
  return getOfferDetail(input.offerId, input.namespace).offer;
}

export function addSlotToOffer(input: {
  namespace: Namespace;
  mentorId: string;
  offerId: string;
  startsAt: string;
}) {
  const offer = db
    .prepare(`SELECT * FROM offers WHERE id = ? AND namespace = ?`)
    .get(input.offerId, input.namespace) as Record<string, unknown> | undefined;
  if (!offer) throw new AppError(404, 'OFFER_NOT_FOUND', 'Offer not found.');
  if (String(offer.mentor_id) !== input.mentorId) {
    throw new AppError(403, 'FORBIDDEN', 'You can only add slots to your own offers.');
  }
  const startMs = new Date(input.startsAt).getTime();
  if (Number.isNaN(startMs) || startMs <= Date.now()) {
    throw new AppError(400, 'INVALID_SLOT', 'Slot start time must be in the future.');
  }
  const endMs = startMs + Number(offer.duration_minutes) * 60_000;
  const slotId = crypto.randomUUID();
  db.prepare(`
    INSERT INTO availability_slots (id, namespace, offer_id, mentor_id, starts_at, ends_at, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'Open', ?)
  `).run(slotId, input.namespace, input.offerId, input.mentorId, new Date(startMs).toISOString(), new Date(endMs).toISOString(), new Date().toISOString());
  return getOfferDetail(input.offerId, input.namespace).offer;
}

export function getWalletSummary(memberId: string, namespace: Namespace): WalletSummary {
  const ledger = computeLedgerBalance(memberId);
  const walletRow = db.prepare(`SELECT cached_balance FROM wallets WHERE member_id = ?`).get(memberId) as
    | { cached_balance: number }
    | undefined;
  const cached = walletRow ? Number(walletRow.cached_balance) : ledger.balance;

  const txs = db
    .prepare(`
      SELECT t.*, b.public_booking_id
      FROM credit_transactions t
      LEFT JOIN bookings b ON b.id = t.booking_id
      WHERE t.member_id = ? AND t.namespace = ?
      ORDER BY t.created_at DESC
    `)
    .all(memberId, namespace)
    .map((t: Record<string, unknown>) => ({
      id: String(t.id),
      namespace: t.namespace as Namespace,
      memberId: String(t.member_id),
      bookingId: t.booking_id ? String(t.booking_id) : null,
      publicBookingId: t.public_booking_id ? String(t.public_booking_id) : null,
      type: t.type as CreditTransaction['type'],
      direction: t.direction as 'CREDIT' | 'DEBIT',
      amount: Number(t.amount),
      status: 'POSTED' as const,
      idempotencyKey: String(t.idempotency_key),
      description: String(t.description),
      createdAt: String(t.created_at),
    }));

  return {
    memberId,
    balance: cached,
    reconciledBalance: ledger.balance,
    isReconciled: cached === ledger.balance,
    totalEarned: ledger.totalEarned,
    totalSpent: ledger.totalSpent,
    totalRefunded: ledger.totalRefunded,
    transactions: txs,
  };
}

export function createDispute(input: {
  namespace: Namespace;
  reporterId: string;
  bookingId: string;
  category: string;
  description: string;
  evidenceRef?: string;
}) {
  return withTransaction(() => {
    const booking = db
      .prepare(`SELECT * FROM bookings WHERE id = ? AND namespace = ?`)
      .get(input.bookingId, input.namespace) as Record<string, unknown> | undefined;
    if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found.');
    const isParticipant = String(booking.learner_id) === input.reporterId || String(booking.mentor_id) === input.reporterId;
    if (!isParticipant) {
      throw new AppError(403, 'FORBIDDEN', 'Only session participants can submit a no-show or dispute report.');
    }

    const existing = db.prepare(`SELECT id FROM disputes WHERE booking_id = ?`).get(input.bookingId);
    if (existing) {
      throw new AppError(409, 'DISPUTE_EXISTS', 'A dispute is already logged for this booking.');
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO disputes (id, namespace, booking_id, reporter_id, category, description, evidence_ref, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'Open', ?)
    `).run(id, input.namespace, input.bookingId, input.reporterId, input.category, input.description.trim(), (input.evidenceRef || '').trim(), now);

    const counterpart = String(booking.learner_id) === input.reporterId ? String(booking.mentor_id) : String(booking.learner_id);
    addNotification(
      input.namespace,
      counterpart,
      'dispute_update',
      `A ${input.category} report was filed for booking ${String(booking.public_booking_id)} and is awaiting Admin Review.`,
      id,
    );
    logAudit(input.namespace, input.reporterId, 'DISPUTE_CREATED', 'dispute', id, { bookingId: input.bookingId });
    return { id, status: 'Open' };
  });
}

export function resolveDispute(input: {
  namespace: Namespace;
  adminId: string;
  disputeId: string;
  outcome: 'refund_learner' | 'pay_mentor' | 'reject';
  adminNotes: string;
}) {
  return withTransaction(() => {
    const admin = db.prepare(`SELECT role FROM members WHERE id = ? AND namespace = ?`).get(input.adminId, input.namespace) as
      | { role: string }
      | undefined;
    if (!admin || admin.role !== 'admin') {
      throw new AppError(403, 'ADMIN_REQUIRED', 'Explicit administrator privileges are required to resolve disputes.');
    }

    const dispute = db
      .prepare(`
        SELECT d.*, b.learner_id, b.mentor_id, b.credit_cost_snapshot, b.public_booking_id
        FROM disputes d
        JOIN bookings b ON b.id = d.booking_id
        WHERE d.id = ? AND d.namespace = ?
      `)
      .get(input.disputeId, input.namespace) as Record<string, unknown> | undefined;

    if (!dispute) throw new AppError(404, 'DISPUTE_NOT_FOUND', 'Dispute not found.');
    if (dispute.status === 'Resolved' || dispute.status === 'Rejected') {
      throw new AppError(409, 'ALREADY_RESOLVED', 'This dispute has already been closed.');
    }

    const now = new Date().toISOString();
    const cost = Number(dispute.credit_cost_snapshot);

    if (input.outcome === 'refund_learner') {
      db.prepare(`
        INSERT INTO credit_transactions (
          id, namespace, member_id, booking_id, type, direction, amount, status, idempotency_key, description, created_at
        ) VALUES (?, ?, ?, ?, 'admin_adjustment', 'CREDIT', ?, 'POSTED', ?, ?, ?)
      `).run(
        crypto.randomUUID(),
        input.namespace,
        String(dispute.learner_id),
        String(dispute.booking_id),
        cost,
        `dispute-adj:${input.disputeId}`,
        `Admin dispute resolution refund (${String(dispute.public_booking_id)})`,
        now,
      );
      syncWalletCache(String(dispute.learner_id));
      db.prepare(`UPDATE bookings SET status = 'Cancelled', cancelled_at = ?, cancelled_by = 'admin' WHERE id = ?`).run(
        now,
        String(dispute.booking_id),
      );
    } else if (input.outcome === 'pay_mentor') {
      db.prepare(`
        INSERT INTO credit_transactions (
          id, namespace, member_id, booking_id, type, direction, amount, status, idempotency_key, description, created_at
        ) VALUES (?, ?, ?, ?, 'admin_adjustment', 'CREDIT', ?, 'POSTED', ?, ?, ?)
      `).run(
        crypto.randomUUID(),
        input.namespace,
        String(dispute.mentor_id),
        String(dispute.booking_id),
        cost,
        `dispute-adj:${input.disputeId}`,
        `Admin dispute resolution mentor payout (${String(dispute.public_booking_id)})`,
        now,
      );
      syncWalletCache(String(dispute.mentor_id));
    }

    const newStatus = input.outcome === 'reject' ? 'Rejected' : 'Resolved';
    db.prepare(`
      UPDATE disputes SET status = ?, resolution = ?, admin_notes = ?, resolved_at = ?
      WHERE id = ?
    `).run(newStatus, input.outcome, input.adminNotes.trim(), now, input.disputeId);

    addNotification(
      input.namespace,
      String(dispute.learner_id),
      'dispute_update',
      `Admin resolved dispute for ${String(dispute.public_booking_id)}: ${input.outcome.replace('_', ' ')}.`,
      input.disputeId,
    );
    addNotification(
      input.namespace,
      String(dispute.mentor_id),
      'dispute_update',
      `Admin resolved dispute for ${String(dispute.public_booking_id)}: ${input.outcome.replace('_', ' ')}.`,
      input.disputeId,
    );
    logAudit(input.namespace, input.adminId, 'DISPUTE_RESOLVED', 'dispute', input.disputeId, { outcome: input.outcome });
    return { id: input.disputeId, status: newStatus };
  });
}

export function submitGameResult(input: {
  namespace: Namespace;
  memberId: string;
  gameId: 'code-arena' | 'rhythm-room' | 'design-studio' | 'word-quest' | 'mind-lab';
  difficulty: SkillLevel | 'Easy' | 'Medium' | 'Hard' | 'Expert';
  rawScore: number;
}) {
  const validGames = ['code-arena', 'rhythm-room', 'design-studio', 'word-quest', 'mind-lab'];
  if (!validGames.includes(input.gameId)) {
    throw new AppError(400, 'INVALID_GAME', 'Unsupported game identifier.');
  }
  const validDiffs = ['Easy', 'Medium', 'Hard', 'Expert'];
  if (!validDiffs.includes(input.difficulty)) {
    throw new AppError(400, 'INVALID_DIFFICULTY', 'Invalid difficulty.');
  }
  const score = Math.max(0, Math.min(100, Math.round(input.rawScore)));
  const diffMultiplier: Record<string, number> = { Easy: 1, Medium: 1.4, Hard: 1.8, Expert: 2.3 };
  const xpAwarded = Math.max(15, Math.round((score * 0.8) * (diffMultiplier[input.difficulty] || 1)));

  return withTransaction(() => {
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO game_sessions (id, namespace, game_id, member_id, difficulty, score, xp_awarded, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'Completed', ?)
    `).run(crypto.randomUUID(), input.namespace, input.gameId, input.memberId, input.difficulty, score, xpAwarded, now);

    db.prepare(`UPDATE members SET xp = xp + ? WHERE id = ?`).run(xpAwarded, input.memberId);
    const updated = db.prepare(`SELECT xp FROM members WHERE id = ?`).get(input.memberId) as { xp: number };
    const newLevel = Math.max(1, Math.floor(updated.xp / 200) + 1);
    db.prepare(`UPDATE members SET level = ? WHERE id = ?`).run(newLevel, input.memberId);

    const unlocked: string[] = [];
    const unlockIfEligible = (achId: string, cond: boolean) => {
      if (!cond) return;
      const exists = db
        .prepare(`SELECT id FROM member_achievements WHERE member_id = ? AND achievement_id = ?`)
        .get(input.memberId, achId);
      if (!exists) {
        db.prepare(`
          INSERT INTO member_achievements (id, namespace, member_id, achievement_id, earned_at)
          VALUES (?, ?, ?, ?, ?)
        `).run(crypto.randomUUID(), input.namespace, input.memberId, achId, now);
        const ach = ACHIEVEMENTS_CATALOG.find((a) => a.id === achId);
        if (ach) {
          unlocked.push(ach.title);
          addNotification(input.namespace, input.memberId, 'achievement', `Achievement unlocked: ${ach.title}`, achId);
        }
      }
    };

    unlockIfEligible('ach-first-challenge', true);
    unlockIfEligible('ach-debugging-rookie', input.gameId === 'code-arena' && score >= 80);
    unlockIfEligible('ach-rhythm-master', input.gameId === 'rhythm-room' && score >= 85);
    unlockIfEligible('ach-design-explorer', input.gameId === 'design-studio' && score >= 80);
    unlockIfEligible(
      'ach-logic-legend',
      input.gameId === 'mind-lab' && (input.difficulty === 'Hard' || input.difficulty === 'Expert') && score >= 80,
    );

    // Explicitly NEVER touches wallets or credit_transactions!
    return {
      score,
      xpAwarded,
      totalXp: updated.xp,
      newLevel,
      unlockedAchievements: unlocked,
    };
  });
}

// Server-side skill verification quiz grading
const SKILL_QUIZ_ANSWER_KEY: Record<string, number[]> = {
  Programming: [1, 2, 0],
  Design: [0, 2, 1],
  Music: [2, 1, 0],
  Academics: [1, 0, 2],
  Business: [2, 0, 1],
  Languages: [0, 1, 2],
};

export function submitSkillVerification(input: {
  namespace: Namespace;
  memberId: string;
  skillName: string;
  category: string;
  answers: number[];
}) {
  const key = SKILL_QUIZ_ANSWER_KEY[input.category] || SKILL_QUIZ_ANSWER_KEY.Programming;
  if (!Array.isArray(input.answers) || input.answers.length !== key.length) {
    throw new AppError(400, 'INVALID_ANSWERS', 'All assessment questions must be answered.');
  }
  let correct = 0;
  key.forEach((expected, idx) => {
    if (input.answers[idx] === expected) correct++;
  });
  const score = Math.round((correct / key.length) * 100);
  const passingThreshold = 66;
  const passed = score >= passingThreshold;
  const status = passed ? 'Verified' : 'Assessment not passed';

  return withTransaction(() => {
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO verification_records (id, namespace, member_id, skill_name, score, passing_threshold, status, completed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(crypto.randomUUID(), input.namespace, input.memberId, input.skillName, score, passingThreshold, status, now);

    const mRow = db.prepare(`SELECT teaching_skills_json FROM members WHERE id = ?`).get(input.memberId) as {
      teaching_skills_json: string;
    };
    const skills = JSON.parse(mRow.teaching_skills_json || '[]') as Array<{
      skillId: string;
      name: string;
      category: string;
      level: SkillLevel;
      verificationStatus: string;
      score?: number;
    }>;

    const existing = skills.find((s) => s.name.toLowerCase() === input.skillName.toLowerCase());
    if (existing) {
      existing.verificationStatus = status;
      existing.score = score;
    } else {
      skills.push({
        skillId: `sk-${Date.now()}`,
        name: input.skillName,
        category: input.category,
        level: 'Intermediate',
        verificationStatus: status,
        score,
      });
    }

    db.prepare(`UPDATE members SET teaching_skills_json = ? WHERE id = ?`).run(JSON.stringify(skills), input.memberId);

    if (passed) {
      const exists = db
        .prepare(`SELECT id FROM member_achievements WHERE member_id = ? AND achievement_id = 'ach-verified-mentor'`)
        .get(input.memberId);
      if (!exists) {
        db.prepare(`
          INSERT INTO member_achievements (id, namespace, member_id, achievement_id, earned_at)
          VALUES (?, ?, ?, 'ach-verified-mentor', ?)
        `).run(crypto.randomUUID(), input.namespace, input.memberId, now);
      }
    }

    return { score, passingThreshold, status };
  });
}

export function getMemberQuests(memberId: string) {
  const progressRows = db
    .prepare(`SELECT quest_id, stage_id FROM member_quest_progress WHERE member_id = ?`)
    .all(memberId) as Array<{ quest_id: string; stage_id: string }>;
  const doneSet = new Set(progressRows.map((r) => `${r.quest_id}:${r.stage_id}`));
  return QUESTS_CATALOG.map((q) => ({
    ...q,
    stages: q.stages.map((s) => ({
      ...s,
      completed: doneSet.has(`${q.id}:${s.id}`),
    })),
  }));
}
