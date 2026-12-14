import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { AppError, listOffers } from './engine.ts';
import type { Member, Namespace } from '../src/types.ts';

export interface LumiHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface LumiAction {
  label: string;
  path: string;
}

export interface LumiChatResult {
  reply: string;
  actions: LumiAction[];
}

const ALLOWED_STATIC_PATHS = new Set([
  '/',
  '/explore',
  '/wallet',
  '/sessions',
  '/mentor-desk',
  '/games',
  '/matchmaker',
  '/quests',
  '/projects',
  '/messages',
  '/notifications',
  '/profile',
  '/admin',
]);

function isSafeAppPath(raw: string): boolean {
  const pathOnly = raw.split('?')[0];
  if (ALLOWED_STATIC_PATHS.has(pathOnly)) return true;
  if (/^\/offers\/[a-zA-Z0-9_-]+$/.test(pathOnly)) return true;
  if (/^\/members\/[a-zA-Z0-9_-]+$/.test(pathOnly)) return true;
  return false;
}

let cachedClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new AppError(
      503,
      'GEMINI_UNAVAILABLE',
      'Lumi AI is unavailable because GEMINI_API_KEY is not configured in Settings > Secrets.',
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export async function askLumiAssistant(params: {
  namespace: Namespace;
  mode: 'guest' | 'demo' | 'live';
  member: Member | null;
  message: string;
  currentPath?: string;
  history?: LumiHistoryTurn[];
}): Promise<LumiChatResult> {
  const cleanMessage = params.message.trim().slice(0, 800);
  if (!cleanMessage) {
    throw new AppError(400, 'EMPTY_MESSAGE', 'Please type a question for Lumi.');
  }

  const offers = listOffers({ namespace: params.namespace });
  const offersDigest = offers.slice(0, 18).map((o) => ({
    id: o.id,
    title: o.title,
    mentor: o.mentorName,
    category: o.category,
    level: o.level,
    durationMin: o.durationMinutes,
    credits: o.creditCost,
    openSlots: o.openSlotCount,
    rating: o.reviewCount > 0 ? Number(o.averageRating.toFixed(1)) : 'New',
  }));

  const memberContext = params.member
    ? {
        mode: params.mode,
        name: params.member.displayName,
        role: params.member.role,
        credits: params.member.walletBalance,
        level: params.member.level,
        xp: params.member.xp,
        learningInterests: params.member.learningInterests,
        teachingSkills: params.member.teachingSkills.map((s) => `${s.name} (${s.verificationStatus})`),
      }
    : {
        mode: 'guest',
        note: 'Visitor is browsing as Guest. Can explore offers & 3D showcase, or enter Demo Mode / Sign In to book sessions or save XP.',
      };

  const systemInstruction = `You are Lumi, the official 3D peer-learning companion inside SkillSwap ("Teach what you know. Learn what you don't.").
Keep answers concise, warm, accurate, and grounded ONLY in the live SkillSwap data provided below (never invent offers, prices, or rules).
Target 2–4 crisp sentences (or up to 3 short bullet lines) so your reply reads comfortably inside a compact chat drawer.

SkillSwap Platform Rules:
- Credits: Internal learning credits (1–5 credits per offer). Cannot be exchanged for cash. Earned by teaching and completing sessions; spent atomically when booking.
- Cancellation Policy: >= 2 hours before start = 100% credit refund; < 2 hours before start = 50% rounded down (Math.floor(cost * 0.5)). If a mentor cancels, the learner always gets a 100% refund.
- Active Booking Limit: Maximum 3 concurrent upcoming ('Booked') learner sessions per member, and overlapping time slots are prevented.
- Game Zone (/games): 5 skill arenas (Code Arena, Word Quest, Design Studio, Rhythm Room, Mind Lab). Awards XP & Skill Passport badges only — 0 wallet credits are spent or minted in Game Zone.
- Key Routes: "/" (Home + 3D Studio Showcase), "/explore" (Skill Marketplace, supports ?category=Programming|Design|Music|Languages|Academics|Business), "/offers/<id>" (Offer booking page), "/wallet" (Credit Wallet & CSV export), "/sessions" (My Sessions & Ratings), "/mentor-desk" (Publish offers & mark sessions Completed), "/games" (Game Zone), "/matchmaker" (Skill Matchmaker), "/quests" (Learning Quests), "/projects" (Project Arena), "/messages" (In-App Chat), "/profile" (Skill Passport & Skill Verification).
- Creator Credit: Built by Aditi Singh (Roll Number: 2601070057).

Current User Context:
${JSON.stringify(memberContext)}

Current Page Path: ${params.currentPath || '/'}

Live Active Offers Catalog (${offersDigest.length} offers):
${JSON.stringify(offersDigest)}

Return JSON with:
- "reply": helpful, concise answer directly addressing the user's request.
- "actions": 0 to 3 relevant clickable navigation shortcuts from the valid routes above (e.g. "/explore?category=Design", "/offers/demo-off-01", "/wallet", "/games"). Only include paths that actually exist in SkillSwap.`;

  const historyLines = (params.history || [])
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'User' : 'Lumi'}: ${h.text.slice(0, 300)}`)
    .join('\n');

  const prompt = historyLines
    ? `Recent conversation:\n${historyLines}\n\nLatest user message: ${cleanMessage}`
    : cleanMessage;

  const ai = getGeminiClient();

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description: 'Concise, friendly answer grounded in SkillSwap data.',
            },
            actions: {
              type: Type.ARRAY,
              description: 'Up to 3 helpful navigation buttons inside SkillSwap.',
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  path: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const rawText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawText) as {
      reply?: string;
      actions?: Array<{ label?: string; path?: string }>;
    };

    const reply =
      typeof parsed.reply === 'string' && parsed.reply.trim()
        ? parsed.reply.trim()
        : 'I can help you find peer mentors, check credit rules, or jump to any SkillSwap workspace.';

    const actions = Array.isArray(parsed.actions)
      ? parsed.actions
          .filter(
            (a): a is { label: string; path: string } =>
              Boolean(a && typeof a.label === 'string' && typeof a.path === 'string' && isSafeAppPath(a.path)),
          )
          .slice(0, 3)
          .map((a) => ({ label: a.label.trim().slice(0, 32), path: a.path.trim() }))
      : [];

    return { reply, actions };
  } catch (err) {
    if (err instanceof AppError) throw err;
    const message = err instanceof Error ? err.message : 'Unable to reach Gemini right now.';
    if (/API_KEY_INVALID|PERMISSION_DENIED/i.test(message)) {
      throw new AppError(
        403,
        'GEMINI_KEY_ERROR',
        'Lumi could not authenticate with Gemini. Please check GEMINI_API_KEY in Settings > Secrets.',
      );
    }
    if (/RESOURCE_EXHAUSTED|429/i.test(message)) {
      throw new AppError(429, 'GEMINI_RATE_LIMIT', 'Lumi is busy right now. Please wait a moment and try again.');
    }
    throw new AppError(502, 'GEMINI_ERROR', 'Lumi had trouble generating a response. Please try again.');
  }
}
