export type Namespace = 'demo' | 'live';
export type SkillLevel = 'Beginner' | 'Intermediate' | 'Advanced';
export type OfferStatus = 'Draft' | 'Active' | 'Paused' | 'Closed';
export type SlotStatus = 'Open' | 'Booked' | 'Cancelled';
export type BookingStatus = 'Booked' | 'Completed' | 'Cancelled';
export type DisputeStatus = 'Open' | 'Under Review' | 'Resolved' | 'Rejected';
export type VerificationStatus = 'Self-declared' | 'Assessment attempted' | 'Verified' | 'Assessment not passed';

export interface MemberPrivacy {
  bio: boolean;
  teachingSkills: boolean;
  learningInterests: boolean;
  achievements: boolean;
  gameStats: boolean;
  activityHistory: boolean;
}

export interface MemberSkillItem {
  skillId: string;
  name: string;
  category: string;
  level: SkillLevel;
  verificationStatus: VerificationStatus;
  score?: number;
}

export interface Member {
  id: string;
  namespace: Namespace;
  role: 'member' | 'admin';
  displayName: string;
  avatarInitials: string;
  avatarColor: string;
  bio: string;
  experience: string;
  timeZone: string;
  teachingSkills: MemberSkillItem[];
  learningInterests: string[];
  privacy: MemberPrivacy;
  xp: number;
  level: number;
  reliabilityScore: number;
  mentorCancellations: number;
  createdAt: string;
  balance?: number;
}

export interface AvailabilitySlot {
  id: string;
  offerId: string;
  mentorId: string;
  startsAt: string;
  endsAt: string;
  status: SlotStatus;
}

export interface Offer {
  id: string;
  namespace: Namespace;
  mentorId: string;
  mentorName: string;
  mentorInitials: string;
  mentorColor: string;
  mentorVerified: boolean;
  title: string;
  description: string;
  category: string;
  level: SkillLevel;
  durationMinutes: 30 | 60;
  creditCost: number;
  status: OfferStatus;
  artworkKey: string;
  averageRating: number;
  reviewCount: number;
  openSlotCount: number;
  totalSlotCount: number;
  slots?: AvailabilitySlot[];
  createdAt: string;
}

export interface Review {
  id: string;
  bookingId: string;
  offerId: string;
  mentorId: string;
  learnerId: string;
  learnerName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface Booking {
  id: string;
  publicBookingId: string;
  namespace: Namespace;
  offerId: string;
  offerTitle: string;
  offerCategory: string;
  offerLevel: SkillLevel;
  durationMinutes: 30 | 60;
  learnerId: string;
  learnerName: string;
  mentorId: string;
  mentorName: string;
  slotId: string;
  startsAt: string;
  endsAt: string;
  creditCostSnapshot: number;
  status: BookingStatus;
  createdAt: string;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelledBy: 'learner' | 'mentor' | 'admin' | null;
  cancellationReason: string | null;
  hasReview: boolean;
  reviewRating?: number;
  hasDispute?: boolean;
  disputeStatus?: DisputeStatus | null;
}

export interface CreditTransaction {
  id: string;
  namespace: Namespace;
  memberId: string;
  bookingId: string | null;
  publicBookingId?: string | null;
  type:
    | 'initial_grant'
    | 'booking_deduction'
    | 'cancellation_refund'
    | 'mentor_earning'
    | 'mentor_cancellation_refund'
    | 'admin_adjustment';
  direction: 'CREDIT' | 'DEBIT';
  amount: number;
  status: 'POSTED';
  idempotencyKey: string;
  description: string;
  createdAt: string;
}

export interface WalletSummary {
  memberId: string;
  balance: number;
  reconciledBalance: number;
  isReconciled: boolean;
  totalEarned: number;
  totalSpent: number;
  totalRefunded: number;
  transactions: CreditTransaction[];
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  type: string;
  message: string;
  relatedEntityId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface DisputeItem {
  id: string;
  bookingId: string;
  publicBookingId: string;
  offerTitle: string;
  reporterId: string;
  reporterName: string;
  learnerId: string;
  learnerName: string;
  mentorId: string;
  mentorName: string;
  creditCostSnapshot: number;
  category: string;
  description: string;
  evidenceRef: string;
  status: DisputeStatus;
  resolution: string | null;
  adminNotes: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface ConversationSummary {
  id: string;
  otherMemberId: string;
  otherMemberName: string;
  otherMemberInitials: string;
  otherMemberColor: string;
  lastMessage: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  body: string;
  createdAt: string;
  readAt: string | null;
}

export interface AchievementItem {
  id: string;
  title: string;
  description: string;
  criteria: string;
  category: string;
  earned: boolean;
  earnedAt: string | null;
}

export interface GameLeaderboardEntry {
  memberId: string;
  displayName: string;
  avatarInitials: string;
  avatarColor: string;
  gameId: string;
  bestScore: number;
  totalXp: number;
  level: number;
}

export interface ProjectItem {
  id: string;
  creatorId: string;
  creatorName: string;
  title: string;
  description: string;
  category: string;
  skillsUsed: string[];
  externalUrl: string;
  likesCount: number;
  likedByMe: boolean;
  createdAt: string;
  comments: Array<{
    id: string;
    authorName: string;
    body: string;
    createdAt: string;
  }>;
}

export interface QuestItem {
  id: string;
  title: string;
  description: string;
  category: string;
  difficulty: SkillLevel;
  stages: Array<{
    id: string;
    position: number;
    title: string;
    description: string;
    recommendedCategory: string;
    recommendedGameId: string;
    completed: boolean;
  }>;
}
