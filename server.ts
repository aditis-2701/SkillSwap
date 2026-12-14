import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { db } from './server/db.ts';
import { ensureSeeded, resetDemoNamespace, ACHIEVEMENTS_CATALOG } from './server/seed.ts';
import {
  AppError,
  addSlotToOffer,
  cancelBooking,
  completeSession,
  createBooking,
  createDispute,
  createOffer,
  getMemberQuests,
  getOfferDetail,
  getWalletSummary,
  listMemberBookings,
  listOffers,
  loginMember,
  mapMemberRow,
  registerMember,
  resolveDispute,
  submitGameResult,
  submitReview,
  submitSkillVerification,
  updateOfferStatus,
  verifyToken,
} from './server/engine.ts';
import { askLumiAssistant } from './server/lumi.ts';
import type { Member, Namespace, OfferStatus, SkillLevel } from './src/types.ts';

ensureSeeded();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.secure || proto === 'https';
}

function getCookieOptions(req: Request, httpOnly: boolean) {
  const https = isHttpsRequest(req);
  return {
    httpOnly,
    sameSite: https ? ('none' as const) : ('lax' as const),
    secure: https,
    maxAge: 7 * 86400_000,
    path: '/',
  };
}

function getClearCookieOptions(req: Request, httpOnly: boolean) {
  const https = isHttpsRequest(req);
  return {
    httpOnly,
    sameSite: https ? ('none' as const) : ('lax' as const),
    secure: https,
    path: '/',
  };
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie || '';
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      out[k] = v;
    }
  }
  return out;
}

interface AuthContext {
  mode: 'guest' | 'demo' | 'live';
  namespace: Namespace;
  member: Member | null;
}

function resolveContext(req: Request): AuthContext {
  const cookies = parseCookies(req);
  const token = cookies['ss_session'] || (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : '');

  if (token) {
    const decoded = verifyToken(token);
    if (decoded && decoded.namespace === 'live') {
      const row = db
        .prepare(`SELECT * FROM members WHERE id = ? AND namespace = 'live'`)
        .get(decoded.memberId) as Record<string, unknown> | undefined;
      if (row) {
        return {
          mode: 'live',
          namespace: 'live',
          member: mapMemberRow(row, true),
        };
      }
    }
  }

  const demoHeader = String(req.headers['x-demo-member'] || cookies['ss_demo_member'] || '');
  if (demoHeader && demoHeader !== 'guest') {
    const row = db
      .prepare(`SELECT * FROM members WHERE id = ? AND namespace = 'demo'`)
      .get(demoHeader) as Record<string, unknown> | undefined;
    if (row) {
      return {
        mode: 'demo',
        namespace: 'demo',
        member: mapMemberRow(row, true),
      };
    }
  }

  return { mode: 'guest', namespace: 'demo', member: null };
}

function requireMember(req: Request): { namespace: Namespace; member: Member; mode: 'demo' | 'live' } {
  const ctx = resolveContext(req);
  if (!ctx.member || ctx.mode === 'guest') {
    throw new AppError(401, 'AUTH_REQUIRED', 'Please enter Demo Mode or sign in to perform this action.');
  }
  return { namespace: ctx.namespace, member: ctx.member, mode: ctx.mode };
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, serverTime: new Date().toISOString() });
});

// Session & Demo Switcher
app.get('/api/session', (req, res) => {
  const ctx = resolveContext(req);
  const demoMembers = db
    .prepare(`SELECT * FROM members WHERE namespace = 'demo' ORDER BY created_at ASC, display_name ASC`)
    .all()
    .map((r: Record<string, unknown>) => mapMemberRow(r, true));

  const unreadNotifications = ctx.member
    ? (
        db
          .prepare(`SELECT COUNT(*) AS cnt FROM notifications WHERE recipient_id = ? AND read_at IS NULL`)
          .get(ctx.member.id) as { cnt: number }
      ).cnt
    : 0;

  res.json({
    mode: ctx.mode,
    namespace: ctx.namespace,
    member: ctx.member,
    demoMembers,
    unreadNotifications,
    serverTime: new Date().toISOString(),
  });
});

app.post('/api/demo/select', (req, res) => {
  const { memberId } = req.body as { memberId?: string };
  if (!memberId) {
    res.clearCookie('ss_demo_member', getClearCookieOptions(req, false));
    res.clearCookie('ss_session', getClearCookieOptions(req, true));
    return res.json({ ok: true, mode: 'guest' });
  }
  const row = db.prepare(`SELECT * FROM members WHERE id = ? AND namespace = 'demo'`).get(memberId) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    throw new AppError(404, 'DEMO_MEMBER_NOT_FOUND', 'Demo member not found.');
  }
  res.clearCookie('ss_session', getClearCookieOptions(req, true));
  res.cookie('ss_demo_member', memberId, getCookieOptions(req, false));
  res.json({ ok: true, member: mapMemberRow(row, true) });
});

app.post('/api/demo/reset', (req, res) => {
  resetDemoNamespace();
  res.clearCookie('ss_session', getClearCookieOptions(req, true));
  res.cookie('ss_demo_member', 'demo-aarav', getCookieOptions(req, false));
  res.json({ ok: true, message: 'Demo environment reset to initial assessment state.' });
});

// Auth (Live Registered Users)
app.post('/api/auth/register', (req, res) => {
  const { member, token } = registerMember(req.body || {});
  res.clearCookie('ss_demo_member', getClearCookieOptions(req, false));
  res.cookie('ss_session', token, getCookieOptions(req, true));
  res.status(201).json({ member, token });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const { member, token } = loginMember(String(email || ''), String(password || ''));
  res.clearCookie('ss_demo_member', getClearCookieOptions(req, false));
  res.cookie('ss_session', token, getCookieOptions(req, true));
  res.json({ member, token });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('ss_session', getClearCookieOptions(req, true));
  res.clearCookie('ss_demo_member', getClearCookieOptions(req, false));
  res.json({ ok: true });
});

// Marketplace & Offers
app.get('/api/offers', (req, res) => {
  const ctx = resolveContext(req);
  const { q, category, level, sort } = req.query as Record<string, string | undefined>;
  const offers = listOffers({
    namespace: ctx.namespace,
    q,
    category,
    level,
    sort,
  });
  res.json({ offers, namespace: ctx.namespace });
});

app.get('/api/offers/:id', (req, res) => {
  const ctx = resolveContext(req);
  const detail = getOfferDetail(req.params.id, ctx.namespace);
  res.json(detail);
});

app.post('/api/offers', (req, res) => {
  const { namespace, member } = requireMember(req);
  const offer = createOffer({
    namespace,
    mentorId: member.id,
    title: String(req.body.title || ''),
    description: String(req.body.description || ''),
    category: String(req.body.category || ''),
    level: req.body.level as SkillLevel,
    durationMinutes: Number(req.body.durationMinutes),
    creditCost: Number(req.body.creditCost),
    slots: Array.isArray(req.body.slots) ? req.body.slots : [],
  });
  res.status(201).json({ offer });
});

app.patch('/api/offers/:id/status', (req, res) => {
  const { namespace, member } = requireMember(req);
  const offer = updateOfferStatus({
    namespace,
    mentorId: member.id,
    offerId: req.params.id,
    status: req.body.status as OfferStatus,
  });
  res.json({ offer });
});

app.post('/api/offers/:id/slots', (req, res) => {
  const { namespace, member } = requireMember(req);
  const offer = addSlotToOffer({
    namespace,
    mentorId: member.id,
    offerId: req.params.id,
    startsAt: String(req.body.startsAt || ''),
  });
  res.status(201).json({ offer });
});

// Bookings & Sessions
app.post('/api/bookings', (req, res) => {
  const { namespace, member } = requireMember(req);
  const result = createBooking({
    namespace,
    learnerId: member.id,
    offerId: String(req.body.offerId || ''),
    slotId: String(req.body.slotId || ''),
    idempotencyKey: req.body.idempotencyKey ? String(req.body.idempotencyKey) : undefined,
  });
  res.status(201).json(result);
});

app.get('/api/sessions', (req, res) => {
  const { namespace, member } = requireMember(req);
  const bookings = listMemberBookings(member.id, namespace, 'learner');
  res.json({ bookings, serverTime: new Date().toISOString() });
});

app.get('/api/mentor/desk', (req, res) => {
  const { namespace, member } = requireMember(req);
  const myOffers = listOffers({ namespace, includeInactive: true }).filter((o) => o.mentorId === member.id);
  const mentorBookings = listMemberBookings(member.id, namespace, 'mentor');
  const wallet = getWalletSummary(member.id, namespace);

  const completedCount = mentorBookings.filter((b) => b.status === 'Completed').length;
  const upcomingCount = mentorBookings.filter((b) => b.status === 'Booked').length;
  const ratedOffers = myOffers.filter((o) => o.reviewCount > 0);
  const avgRating =
    ratedOffers.length > 0
      ? Number((ratedOffers.reduce((s, o) => s + o.averageRating, 0) / ratedOffers.length).toFixed(2))
      : 0;

  res.json({
    offers: myOffers,
    bookings: mentorBookings,
    stats: {
      activeOffers: myOffers.filter((o) => o.status === 'Active').length,
      pausedOffers: myOffers.filter((o) => o.status === 'Paused').length,
      totalBookings: mentorBookings.length,
      upcomingSessions: upcomingCount,
      completedSessions: completedCount,
      totalCreditsEarned: wallet.totalEarned,
      averageRating: avgRating,
    },
    serverTime: new Date().toISOString(),
  });
});

app.post('/api/bookings/:id/cancel', (req, res) => {
  const { namespace, member } = requireMember(req);
  const result = cancelBooking({
    namespace,
    actorId: member.id,
    bookingId: req.params.id,
    reason: req.body?.reason ? String(req.body.reason) : undefined,
    idempotencyKey: req.body?.idempotencyKey ? String(req.body.idempotencyKey) : undefined,
  });
  res.json(result);
});

app.post('/api/bookings/:id/complete', (req, res) => {
  const { namespace, member } = requireMember(req);
  const result = completeSession({
    namespace,
    mentorId: member.id,
    bookingId: req.params.id,
    idempotencyKey: req.body?.idempotencyKey ? String(req.body.idempotencyKey) : undefined,
  });
  res.json(result);
});

app.post('/api/bookings/:id/review', (req, res) => {
  const { namespace, member } = requireMember(req);
  const result = submitReview({
    namespace,
    learnerId: member.id,
    bookingId: req.params.id,
    rating: Number(req.body.rating),
    comment: String(req.body.comment || ''),
  });
  res.status(201).json(result);
});

// Wallet & Ledger
app.get('/api/wallet', (req, res) => {
  const { namespace, member } = requireMember(req);
  const summary = getWalletSummary(member.id, namespace);
  res.json(summary);
});

app.get('/api/wallet/export', (req, res) => {
  const { namespace, member } = requireMember(req);
  const summary = getWalletSummary(member.id, namespace);
  const header = 'Transaction ID,Date,Type,Direction,Amount,Status,Booking Ref,Description\n';
  const lines = summary.transactions.map((t) =>
    [
      t.id,
      t.createdAt,
      t.type,
      t.direction,
      t.amount,
      t.status,
      t.publicBookingId || '',
      `"${t.description.replace(/"/g, '""')}"`,
    ].join(','),
  );
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="skillswap-ledger-${member.id}.csv"`);
  res.send(header + lines.join('\n'));
});

// Profiles & Skill Passport
app.get('/api/members', (req, res) => {
  const ctx = resolveContext(req);
  const rows = db
    .prepare(`SELECT * FROM members WHERE namespace = ? ORDER BY xp DESC`)
    .all(ctx.namespace) as Array<Record<string, unknown>>;
  const members = rows.map((r) => {
    const m = mapMemberRow(r, false);
    const teachCompleted = (
      db
        .prepare(`SELECT COUNT(*) AS cnt FROM bookings WHERE mentor_id = ? AND status = 'Completed'`)
        .get(m.id) as { cnt: number }
    ).cnt;
    const rev = db
      .prepare(`SELECT AVG(rating) AS avg_r, COUNT(*) AS cnt FROM reviews WHERE mentor_id = ?`)
      .get(m.id) as { avg_r: number | null; cnt: number };
    return {
      ...m,
      completedTeaching: teachCompleted,
      averageRating: rev.avg_r ? Number(Number(rev.avg_r).toFixed(2)) : 0,
      reviewCount: rev.cnt,
    };
  });
  res.json({ members });
});

app.get('/api/members/:id', (req, res) => {
  const ctx = resolveContext(req);
  const row = db
    .prepare(`SELECT * FROM members WHERE id = ? AND namespace = ?`)
    .get(req.params.id, ctx.namespace) as Record<string, unknown> | undefined;
  if (!row) {
    throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member profile not found.');
  }
  const isOwner = ctx.member?.id === req.params.id;
  const member = mapMemberRow(row, false);

  const teachStats = db
    .prepare(`
      SELECT COUNT(*) AS cnt, COALESCE(SUM(o.duration_minutes), 0) AS mins
      FROM bookings b JOIN offers o ON o.id = b.offer_id
      WHERE b.mentor_id = ? AND b.status = 'Completed'
    `)
    .get(member.id) as { cnt: number; mins: number };

  const learnStats = db
    .prepare(`
      SELECT COUNT(*) AS cnt, COALESCE(SUM(o.duration_minutes), 0) AS mins
      FROM bookings b JOIN offers o ON o.id = b.offer_id
      WHERE b.learner_id = ? AND b.status = 'Completed'
    `)
    .get(member.id) as { cnt: number; mins: number };

  const revStats = db
    .prepare(`SELECT COUNT(*) AS cnt, AVG(rating) AS avg_r FROM reviews WHERE mentor_id = ?`)
    .get(member.id) as { cnt: number; avg_r: number | null };

  const earnedRows = db
    .prepare(`SELECT achievement_id, earned_at FROM member_achievements WHERE member_id = ?`)
    .all(member.id) as Array<{ achievement_id: string; earned_at: string }>;
  const earnedMap = new Map(earnedRows.map((e) => [e.achievement_id, e.earned_at]));

  const achievements = ACHIEVEMENTS_CATALOG.map((a) => ({
    ...a,
    earned: earnedMap.has(a.id),
    earnedAt: earnedMap.get(a.id) ?? null,
  }));

  const offers = listOffers({ namespace: ctx.namespace }).filter((o) => o.mentorId === member.id);

  // Enforce privacy controls for non-owners
  const sanitizedMember = {
    ...member,
    bio: isOwner || member.privacy.bio ? member.bio : 'This section is hidden by member privacy settings.',
    teachingSkills: isOwner || member.privacy.teachingSkills ? member.teachingSkills : [],
    learningInterests: isOwner || member.privacy.learningInterests ? member.learningInterests : [],
  };

  res.json({
    member: sanitizedMember,
    isOwner,
    stats: {
      completedTeachingSessions: teachStats.cnt,
      teachingHours: Number((teachStats.mins / 60).toFixed(1)),
      averageRating: revStats.avg_r ? Number(Number(revStats.avg_r).toFixed(2)) : 0,
      reviewCount: revStats.cnt,
      completedLearningSessions: learnStats.cnt,
      learningHours: Number((learnStats.mins / 60).toFixed(1)),
      gamesPlayed: (
        db.prepare(`SELECT COUNT(*) AS cnt FROM game_sessions WHERE member_id = ?`).get(member.id) as { cnt: number }
      ).cnt,
    },
    achievements: isOwner || member.privacy.achievements ? achievements : [],
    offers,
  });
});

app.patch('/api/profile', (req, res) => {
  const { namespace, member } = requireMember(req);
  const { bio, experience, timeZone, learningInterests, privacy, addTeachingSkill } = req.body || {};
  let updatedSkills = member.teachingSkills;
  if (addTeachingSkill && addTeachingSkill.name?.trim()) {
    updatedSkills = [
      ...updatedSkills,
      {
        skillId: `sk-${Date.now()}`,
        name: String(addTeachingSkill.name).trim(),
        category: String(addTeachingSkill.category || 'Programming'),
        level: (addTeachingSkill.level as SkillLevel) || 'Intermediate',
        verificationStatus: 'Self-declared',
      },
    ];
  }

  db.prepare(`
    UPDATE members
    SET bio = ?, experience = ?, time_zone = ?, learning_interests_json = ?, privacy_json = ?, teaching_skills_json = ?
    WHERE id = ? AND namespace = ?
  `).run(
    typeof bio === 'string' ? bio.trim().slice(0, 600) : member.bio,
    typeof experience === 'string' ? experience.trim().slice(0, 300) : member.experience,
    typeof timeZone === 'string' ? timeZone : member.timeZone,
    Array.isArray(learningInterests) ? JSON.stringify(learningInterests) : JSON.stringify(member.learningInterests),
    privacy ? JSON.stringify({ ...member.privacy, ...privacy }) : JSON.stringify(member.privacy),
    JSON.stringify(updatedSkills),
    member.id,
    namespace,
  );

  const row = db.prepare(`SELECT * FROM members WHERE id = ?`).get(member.id) as Record<string, unknown>;
  res.json({ member: mapMemberRow(row, true) });
});

app.post('/api/profile/verify-skill', (req, res) => {
  const { namespace, member } = requireMember(req);
  const result = submitSkillVerification({
    namespace,
    memberId: member.id,
    skillName: String(req.body.skillName || ''),
    category: String(req.body.category || 'Programming'),
    answers: Array.isArray(req.body.answers) ? req.body.answers.map(Number) : [],
  });
  res.json(result);
});

// Disputes & Moderation
app.post('/api/disputes', (req, res) => {
  const { namespace, member } = requireMember(req);
  const result = createDispute({
    namespace,
    reporterId: member.id,
    bookingId: String(req.body.bookingId || ''),
    category: String(req.body.category || 'No-show'),
    description: String(req.body.description || ''),
    evidenceRef: String(req.body.evidenceRef || ''),
  });
  res.status(201).json(result);
});

app.get('/api/admin/disputes', (req, res) => {
  const { namespace, member } = requireMember(req);
  if (member.role !== 'admin') {
    throw new AppError(403, 'ADMIN_REQUIRED', 'Administrator authorization is required.');
  }
  const rows = db
    .prepare(`
      SELECT
        d.*,
        b.public_booking_id, b.learner_id, b.mentor_id, b.credit_cost_snapshot,
        o.title AS offer_title,
        rep.display_name AS reporter_name,
        lrn.display_name AS learner_name,
        mnt.display_name AS mentor_name
      FROM disputes d
      JOIN bookings b ON b.id = d.booking_id
      JOIN offers o ON o.id = b.offer_id
      JOIN members rep ON rep.id = d.reporter_id
      JOIN members lrn ON lrn.id = b.learner_id
      JOIN members mnt ON mnt.id = b.mentor_id
      WHERE d.namespace = ?
      ORDER BY d.created_at DESC
    `)
    .all(namespace) as Array<Record<string, unknown>>;

  const disputes = rows.map((r) => ({
    id: String(r.id),
    bookingId: String(r.booking_id),
    publicBookingId: String(r.public_booking_id),
    offerTitle: String(r.offer_title),
    reporterId: String(r.reporter_id),
    reporterName: String(r.reporter_name),
    learnerId: String(r.learner_id),
    learnerName: String(r.learner_name),
    mentorId: String(r.mentor_id),
    mentorName: String(r.mentor_name),
    creditCostSnapshot: Number(r.credit_cost_snapshot),
    category: String(r.category),
    description: String(r.description),
    evidenceRef: String(r.evidence_ref || ''),
    status: r.status,
    resolution: r.resolution ? String(r.resolution) : null,
    adminNotes: r.admin_notes ? String(r.admin_notes) : null,
    createdAt: String(r.created_at),
    resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
  }));

  const auditLogs = db
    .prepare(`SELECT * FROM audit_logs WHERE namespace = ? ORDER BY created_at DESC LIMIT 30`)
    .all(namespace);

  res.json({ disputes, auditLogs });
});

app.post('/api/admin/disputes/:id/resolve', (req, res) => {
  const { namespace, member } = requireMember(req);
  const result = resolveDispute({
    namespace,
    adminId: member.id,
    disputeId: req.params.id,
    outcome: req.body.outcome,
    adminNotes: String(req.body.adminNotes || ''),
  });
  res.json(result);
});

app.post('/api/reports', (req, res) => {
  const { namespace, member } = requireMember(req);
  db.prepare(`
    INSERT INTO reports (id, namespace, reporter_id, target_type, target_id, reason, description, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'Open', ?)
  `).run(
    crypto.randomUUID(),
    namespace,
    member.id,
    String(req.body.targetType || 'offer'),
    String(req.body.targetId || ''),
    String(req.body.reason || 'Inappropriate content'),
    String(req.body.description || '').slice(0, 500),
    new Date().toISOString(),
  );
  res.status(201).json({ ok: true });
});

// Game Zone
app.get('/api/games/overview', (req, res) => {
  const ctx = resolveContext(req);
  const leaderboard = db
    .prepare(`
      SELECT
        m.id AS member_id, m.display_name, m.avatar_initials, m.avatar_color, m.xp, m.level,
        COALESCE(MAX(g.score), 0) AS best_score
      FROM members m
      LEFT JOIN game_sessions g ON g.member_id = m.id
      WHERE m.namespace = ?
      GROUP BY m.id
      ORDER BY m.xp DESC, best_score DESC
      LIMIT 10
    `)
    .all(ctx.namespace)
    .map((r: Record<string, unknown>) => ({
      memberId: String(r.member_id),
      displayName: String(r.display_name),
      avatarInitials: String(r.avatar_initials),
      avatarColor: String(r.avatar_color),
      bestScore: Number(r.best_score),
      totalXp: Number(r.xp),
      level: Number(r.level),
    }));

  const recentSessions = ctx.member
    ? db
        .prepare(`SELECT * FROM game_sessions WHERE member_id = ? ORDER BY created_at DESC LIMIT 8`)
        .all(ctx.member.id)
    : [];

  res.json({ leaderboard, recentSessions, achievementsCatalog: ACHIEVEMENTS_CATALOG });
});

app.post('/api/games/submit', (req, res) => {
  const { namespace, member } = requireMember(req);
  const result = submitGameResult({
    namespace,
    memberId: member.id,
    gameId: req.body.gameId,
    difficulty: req.body.difficulty,
    rawScore: Number(req.body.score),
  });
  res.status(201).json(result);
});

// Notifications
app.get('/api/notifications', (req, res) => {
  const { member } = requireMember(req);
  const items = db
    .prepare(`SELECT * FROM notifications WHERE recipient_id = ? ORDER BY created_at DESC LIMIT 40`)
    .all(member.id)
    .map((n: Record<string, unknown>) => ({
      id: String(n.id),
      recipientId: String(n.recipient_id),
      type: String(n.type),
      message: String(n.message),
      relatedEntityId: n.related_entity_id ? String(n.related_entity_id) : null,
      readAt: n.read_at ? String(n.read_at) : null,
      createdAt: String(n.created_at),
    }));
  res.json({ notifications: items });
});

app.post('/api/notifications/read-all', (req, res) => {
  const { member } = requireMember(req);
  db.prepare(`UPDATE notifications SET read_at = ? WHERE recipient_id = ? AND read_at IS NULL`).run(
    new Date().toISOString(),
    member.id,
  );
  res.json({ ok: true });
});

// In-App Messaging
app.get('/api/messages/conversations', (req, res) => {
  const { namespace, member } = requireMember(req);
  const convRows = db
    .prepare(`
      SELECT c.*,
        CASE WHEN c.participant_a = ? THEN c.participant_b ELSE c.participant_a END AS other_id
      FROM conversations c
      WHERE c.namespace = ? AND (c.participant_a = ? OR c.participant_b = ?)
      ORDER BY c.updated_at DESC
    `)
    .all(member.id, namespace, member.id, member.id) as Array<Record<string, unknown>>;

  const conversations = convRows
    .map((c) => {
      const other = db
        .prepare(`SELECT id, display_name, avatar_initials, avatar_color FROM members WHERE id = ?`)
        .get(String(c.other_id)) as Record<string, unknown> | undefined;
      if (!other) return null;
      const lastMsg = db
        .prepare(`SELECT body, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at DESC LIMIT 1`)
        .get(String(c.id)) as { body: string; created_at: string } | undefined;
      const unread = db
        .prepare(`SELECT COUNT(*) AS cnt FROM messages WHERE conversation_id = ? AND sender_id != ? AND read_at IS NULL`)
        .get(String(c.id), member.id) as { cnt: number };
      return {
        id: String(c.id),
        otherMemberId: String(other.id),
        otherMemberName: String(other.display_name),
        otherMemberInitials: String(other.avatar_initials),
        otherMemberColor: String(other.avatar_color),
        lastMessage: lastMsg?.body ?? null,
        lastMessageAt: lastMsg?.created_at ?? null,
        unreadCount: unread.cnt,
      };
    })
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  res.json({ conversations });
});

app.post('/api/messages/conversations', (req, res) => {
  const { namespace, member } = requireMember(req);
  const targetId = String(req.body.targetMemberId || '');
  if (!targetId || targetId === member.id) {
    throw new AppError(400, 'INVALID_PARTICIPANT', 'Valid recipient member is required.');
  }
  const target = db.prepare(`SELECT id FROM members WHERE id = ? AND namespace = ?`).get(targetId, namespace);
  if (!target) throw new AppError(404, 'MEMBER_NOT_FOUND', 'Recipient member not found.');

  const [a, b] = [member.id, targetId].sort();
  let conv = db
    .prepare(`SELECT id FROM conversations WHERE namespace = ? AND participant_a = ? AND participant_b = ?`)
    .get(namespace, a, b) as { id: string } | undefined;

  if (!conv) {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO conversations (id, namespace, participant_a, participant_b, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, namespace, a, b, now, now);
    conv = { id };
  }
  res.json({ conversationId: conv.id });
});

app.get('/api/messages/conversations/:id', (req, res) => {
  const { namespace, member } = requireMember(req);
  const conv = db
    .prepare(`SELECT * FROM conversations WHERE id = ? AND namespace = ?`)
    .get(req.params.id, namespace) as Record<string, unknown> | undefined;
  if (!conv || (conv.participant_a !== member.id && conv.participant_b !== member.id)) {
    throw new AppError(403, 'FORBIDDEN', 'You are not a participant in this conversation.');
  }

  db.prepare(`UPDATE messages SET read_at = ? WHERE conversation_id = ? AND sender_id != ? AND read_at IS NULL`).run(
    new Date().toISOString(),
    req.params.id,
    member.id,
  );

  const messages = db
    .prepare(`
      SELECT msg.*, m.display_name AS sender_name
      FROM messages msg JOIN members m ON m.id = msg.sender_id
      WHERE msg.conversation_id = ?
      ORDER BY msg.created_at ASC
    `)
    .all(req.params.id)
    .map((m: Record<string, unknown>) => ({
      id: String(m.id),
      conversationId: String(m.conversation_id),
      senderId: String(m.sender_id),
      senderName: String(m.sender_name),
      body: String(m.body),
      createdAt: String(m.created_at),
      readAt: m.read_at ? String(m.read_at) : null,
    }));

  res.json({ messages });
});

app.post('/api/messages/conversations/:id', (req, res) => {
  const { namespace, member } = requireMember(req);
  const conv = db
    .prepare(`SELECT * FROM conversations WHERE id = ? AND namespace = ?`)
    .get(req.params.id, namespace) as Record<string, unknown> | undefined;
  if (!conv || (conv.participant_a !== member.id && conv.participant_b !== member.id)) {
    throw new AppError(403, 'FORBIDDEN', 'You cannot post to a conversation you do not belong to.');
  }
  const body = String(req.body.body || '').trim().slice(0, 1000);
  if (!body) throw new AppError(400, 'EMPTY_MESSAGE', 'Message cannot be empty.');

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  db.prepare(`
    INSERT INTO messages (id, namespace, conversation_id, sender_id, body, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, namespace, req.params.id, member.id, body, now);
  db.prepare(`UPDATE conversations SET updated_at = ? WHERE id = ?`).run(now, req.params.id);

  res.status(201).json({
    message: {
      id,
      conversationId: req.params.id,
      senderId: member.id,
      senderName: member.displayName,
      body,
      createdAt: now,
      readAt: null,
    },
  });
});

// Matchmaker, Quests & Projects
app.get('/api/matchmaker', (req, res) => {
  const { namespace, member } = requireMember(req);
  const allMembers = db
    .prepare(`SELECT * FROM members WHERE namespace = ? AND id != ?`)
    .all(namespace, member.id)
    .map((r: Record<string, unknown>) => mapMemberRow(r, false));

  const allOffers = listOffers({ namespace });
  const myTeachCats = new Set(member.teachingSkills.map((s) => s.category.toLowerCase()));
  const myTeachNames = member.teachingSkills.map((s) => s.name.toLowerCase());
  const myLearn = member.learningInterests.map((i) => i.toLowerCase());

  const matches = allMembers
    .map((other) => {
      const theyTeachMe = other.teachingSkills.filter((ts) =>
        myLearn.some((li) => ts.name.toLowerCase().includes(li) || li.includes(ts.category.toLowerCase()) || ts.category.toLowerCase().includes(li)),
      );
      const iTeachThem = other.learningInterests.filter(
        (li) =>
          myTeachCats.has(li.toLowerCase()) ||
          myTeachNames.some((tn) => tn.includes(li.toLowerCase()) || li.toLowerCase().includes(tn)),
      );
      const score = theyTeachMe.length * 40 + iTeachThem.length * 40 + (other.teachingSkills.length > 0 ? 15 : 0);
      const suggestedOffers = allOffers.filter((o) => o.mentorId === other.id && o.openSlotCount > 0);
      return {
        member: other,
        theyCanTeachYou: theyTeachMe.map((s) => s.name),
        youCanTeachThem: iTeachThem,
        matchScore: Math.min(99, Math.max(45, score)),
        suggestedOffers,
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore);

  res.json({ matches });
});

app.get('/api/quests', (req, res) => {
  const ctx = resolveContext(req);
  const quests = ctx.member ? getMemberQuests(ctx.member.id) : getMemberQuests('guest-none');
  res.json({ quests });
});

app.post('/api/quests/:questId/stages/:stageId/toggle', (req, res) => {
  const { member } = requireMember(req);
  const existing = db
    .prepare(`SELECT 1 FROM member_quest_progress WHERE member_id = ? AND quest_id = ? AND stage_id = ?`)
    .get(member.id, req.params.questId, req.params.stageId);
  if (existing) {
    db.prepare(`DELETE FROM member_quest_progress WHERE member_id = ? AND quest_id = ? AND stage_id = ?`).run(
      member.id,
      req.params.questId,
      req.params.stageId,
    );
  } else {
    db.prepare(`INSERT INTO member_quest_progress (member_id, quest_id, stage_id, completed_at) VALUES (?, ?, ?, ?)`).run(
      member.id,
      req.params.questId,
      req.params.stageId,
      new Date().toISOString(),
    );
  }
  res.json({ quests: getMemberQuests(member.id) });
});

app.get('/api/projects', (req, res) => {
  const ctx = resolveContext(req);
  const rows = db
    .prepare(`
      SELECT p.*, m.display_name AS creator_name
      FROM projects p JOIN members m ON m.id = p.creator_id
      WHERE p.namespace = ?
      ORDER BY p.created_at DESC
    `)
    .all(ctx.namespace) as Array<Record<string, unknown>>;

  const projects = rows.map((r) => {
    const likesCount = (
      db.prepare(`SELECT COUNT(*) AS cnt FROM project_likes WHERE project_id = ?`).get(String(r.id)) as { cnt: number }
    ).cnt;
    const likedByMe = ctx.member
      ? Boolean(
          db
            .prepare(`SELECT 1 FROM project_likes WHERE project_id = ? AND member_id = ?`)
            .get(String(r.id), ctx.member.id),
        )
      : false;
    const comments = db
      .prepare(`
        SELECT c.id, c.body, c.created_at, m.display_name AS author_name
        FROM project_comments c JOIN members m ON m.id = c.author_id
        WHERE c.project_id = ?
        ORDER BY c.created_at ASC
      `)
      .all(String(r.id))
      .map((c: Record<string, unknown>) => ({
        id: String(c.id),
        authorName: String(c.author_name),
        body: String(c.body),
        createdAt: String(c.created_at),
      }));

    return {
      id: String(r.id),
      creatorId: String(r.creator_id),
      creatorName: String(r.creator_name),
      title: String(r.title),
      description: String(r.description),
      category: String(r.category),
      skillsUsed: JSON.parse(String(r.skills_used_json || '[]')),
      externalUrl: String(r.external_url || ''),
      likesCount,
      likedByMe,
      createdAt: String(r.created_at),
      comments,
    };
  });

  res.json({ projects });
});

app.post('/api/projects', (req, res) => {
  const { namespace, member } = requireMember(req);
  const title = String(req.body.title || '').trim();
  const description = String(req.body.description || '').trim();
  const category = String(req.body.category || 'Programming').trim();
  const externalUrl = String(req.body.externalUrl || '').trim();
  if (!title || !description) throw new AppError(400, 'INVALID_PROJECT', 'Project title and description are required.');
  if (externalUrl && !/^https?:\/\//i.test(externalUrl)) {
    throw new AppError(400, 'INVALID_URL', 'External link must begin with http:// or https://');
  }
  const skills = Array.isArray(req.body.skillsUsed)
    ? req.body.skillsUsed.map(String)
    : String(req.body.skillsUsed || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

  const id = crypto.randomUUID();
  db.prepare(`
    INSERT INTO projects (id, namespace, creator_id, title, description, category, skills_used_json, external_url, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, namespace, member.id, title, description, category, JSON.stringify(skills), externalUrl, new Date().toISOString());
  res.status(201).json({ id });
});

app.post('/api/projects/:id/like', (req, res) => {
  const { member } = requireMember(req);
  const exists = db
    .prepare(`SELECT 1 FROM project_likes WHERE project_id = ? AND member_id = ?`)
    .get(req.params.id, member.id);
  if (exists) {
    db.prepare(`DELETE FROM project_likes WHERE project_id = ? AND member_id = ?`).run(req.params.id, member.id);
  } else {
    db.prepare(`INSERT INTO project_likes (project_id, member_id) VALUES (?, ?)`).run(req.params.id, member.id);
  }
  res.json({ liked: !exists });
});

app.post('/api/projects/:id/comments', (req, res) => {
  const { member } = requireMember(req);
  const body = String(req.body.body || '').trim().slice(0, 500);
  if (!body) throw new AppError(400, 'EMPTY_COMMENT', 'Comment cannot be empty.');
  db.prepare(`INSERT INTO project_comments (id, project_id, author_id, body, created_at) VALUES (?, ?, ?, ?, ?)`).run(
    crypto.randomUUID(),
    req.params.id,
    member.id,
    body,
    new Date().toISOString(),
  );
  res.status(201).json({ ok: true });
});

// Lumi AI Companion
app.post('/api/lumi/chat', async (req, res, next) => {
  try {
    const ctx = resolveContext(req);
    const result = await askLumiAssistant({
      namespace: ctx.namespace,
      mode: ctx.mode,
      member: ctx.member,
      message: String(req.body?.message || ''),
      currentPath: typeof req.body?.currentPath === 'string' ? req.body.currentPath : '/',
      history: Array.isArray(req.body?.history) ? req.body.history : [],
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Error middleware
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const requestId = crypto.randomUUID().slice(0, 8);
  if (err instanceof AppError) {
    return res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
        requestId,
      },
    });
  }
  console.error(`[${requestId}] Unexpected server error:`, err);
  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred. Please retry.',
      requestId,
    },
  });
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist'));

  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SkillSwap server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
