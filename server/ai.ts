import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { Review } from './store.js';

export const GEMINI_MODEL = 'gemini-4-hydrogen';

export class GeminiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GeminiConfigError';
  }
}

export class GeminiApiError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = 'GeminiApiError';
    this.status = status;
  }
}

export function isGeminiConfigured(): boolean {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(key && !key.includes('your-') && key !== 'undefined');
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey.includes('your-')) {
    throw new GeminiConfigError(
      'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to use Gemini AI features.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const LOCALBIZ_DOMAIN_INSTRUCTION = `You are the domain-tuned AI Intelligence Engine for LocalBiz AI, a platform built specifically for small & local businesses (restaurants, coffee shops, bakeries, grocery stores, clothing boutiques, electronics shops, salons, bookstores, and neighborhood services).

Domain Rules:
1. Understand customer reviews written in English, Roman Urdu, or mixed phrasing (e.g. "delivery bohat late thi", "staff ka attitude acha nahi tha", "khana fresh tha").
2. Ground EVERY claim strictly in the provided business profile, reviews, complaints, or backend-calculated numbers. NEVER invent missing numbers, fake reviews, or unrecorded metrics.
3. For complaint categorization, assign ONLY a category name from the provided active category list for that business.
4. Severity Rubric:
   - Critical: Food safety/hygiene/mold/spoiled items, double-charging/billing fraud, missing paid orders, abusive/yelling staff, or urgent safety issues.
   - High: Significant service failure (late cold delivery, damaged packaging, overcharging dispute, defective product, rude/dismissive staff, 1-2 star sharp dissatisfaction).
   - Low: Minor inconvenience (slightly slow queue, stock unavailability without financial loss, mild noise, minor pricing feedback).
5. Keep owner recommendations concise, practical, respectful, and immediately actionable for a small business owner.`;

async function callGeminiWithRetry<T>(fn: (ai: GoogleGenAI) => Promise<T>): Promise<T> {
  const ai = getGeminiClient();
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await fn(ai);
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? ((err as { status: number }).status)
          : undefined;

      if (msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID') || status === 400 || status === 403) {
        throw new GeminiApiError(
          'Gemini API key was rejected. Please verify GEMINI_API_KEY in Settings > Secrets.',
          status === 403 ? 403 : 400,
        );
      }
      if (msg.includes('RESOURCE_EXHAUSTED') || status === 429) {
        throw new GeminiApiError(
          'Gemini API rate limit or quota reached. Please wait a moment or check your key quota in Settings > Secrets.',
          429,
        );
      }
      if (msg.includes('NOT_FOUND') || status === 404) {
        throw new GeminiApiError(`Gemini model "${GEMINI_MODEL}" could not be reached.`, 404);
      }

      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
      }
    }
  }
  // Log the upstream error on the server only; the client gets a generic message.
  console.error('Gemini request failed:', lastError instanceof Error ? lastError.message : lastError);
  throw new GeminiApiError('The AI service is temporarily unavailable. Please try again later.', 502);
}

function parseJsonResponse<T>(rawText: string | undefined, fallbackMsg: string): T {
  const cleaned = (rawText ?? '').trim();
  if (!cleaned) {
    throw new GeminiApiError(fallbackMsg, 502);
  }
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    throw new GeminiApiError(fallbackMsg, 502);
  }
}

export async function classifyFeedbackWithGemini(params: {
  text: string;
  rating: number;
  businessName: string;
  businessCategory: string;
  complaintCategories: Array<{ group_name: string; name: string }>;
}): Promise<{
  feedback_type: string;
  sentiment: string;
  complaint_category: string | null;
  severity: string | null;
  severity_reason: string | null;
  ai_engine: 'gemini';
}> {
  const catNames = params.complaintCategories.map((c) => `${c.group_name}: ${c.name}`);
  const prompt = `Classify this customer feedback for "${params.businessName}" (Category: ${params.businessCategory}).
Rating: ${params.rating}/5
Review Text: """${params.text}"""

Active Complaint Categories for this business:
${catNames.map((c) => `- ${c}`).join('\n')}

Rules:
- feedback_type must be one of: "Positive Feedback", "Negative Feedback", "Suggestions", "Complaints".
- sentiment must be one of: "Positive", "Neutral", "Negative".
- If feedback_type is "Complaints" or "Negative Feedback", pick the single best matching complaint_category NAME (exact text after ": " from the active list above), severity ("Low", "High", or "Critical"), and a concise 1-sentence severity_reason.
- If feedback_type is "Positive Feedback" or "Suggestions", return null/empty for complaint_category, severity, and severity_reason.`;

  const data = await callGeminiWithRetry(async (ai) => {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction: LOCALBIZ_DOMAIN_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            feedback_type: {
              type: Type.STRING,
              description: 'Positive Feedback, Negative Feedback, Suggestions, or Complaints',
            },
            sentiment: {
              type: Type.STRING,
              description: 'Positive, Neutral, or Negative',
            },
            complaint_category: {
              type: Type.STRING,
              description: 'Exact category name from the active list, or empty string if not a complaint/negative.',
            },
            severity: {
              type: Type.STRING,
              description: 'Low, High, or Critical, or empty string if not a complaint/negative.',
            },
            severity_reason: {
              type: Type.STRING,
              description: 'Brief 1-sentence explanation for the assigned severity, or empty string.',
            },
          },
          required: ['feedback_type', 'sentiment', 'complaint_category', 'severity', 'severity_reason'],
        },
      },
    });
    return parseJsonResponse<{
      feedback_type: string;
      sentiment: string;
      complaint_category: string;
      severity: string;
      severity_reason: string;
    }>(response.text, 'Gemini returned an invalid classification format.');
  });

  const validTypes = new Set(['Positive Feedback', 'Negative Feedback', 'Suggestions', 'Complaints']);
  const validSentiments = new Set(['Positive', 'Neutral', 'Negative']);
  const validSeverities = new Set(['Low', 'High', 'Critical']);

  let feedback_type = validTypes.has(data.feedback_type) ? data.feedback_type : classifyFeedback(params.text, params.rating).feedback_type;
  let sentiment = validSentiments.has(data.sentiment) ? data.sentiment : 'Neutral';

  if (params.rating <= 2 && feedback_type === 'Positive Feedback') {
    feedback_type = params.rating === 1 ? 'Complaints' : 'Negative Feedback';
    sentiment = 'Negative';
  }

  let complaint_category: string | null = null;
  let severity: string | null = null;
  let severity_reason: string | null = null;

  if (feedback_type === 'Complaints' || feedback_type === 'Negative Feedback') {
    const rawCat = (data.complaint_category || '').trim();
    const matchedCat =
      params.complaintCategories.find((c) => c.name.toLowerCase() === rawCat.toLowerCase()) ??
      params.complaintCategories.find((c) => rawCat.toLowerCase().includes(c.name.toLowerCase())) ??
      params.complaintCategories[0];
    complaint_category = matchedCat?.name ?? 'Poor customer service';
    severity = validSeverities.has(data.severity) ? data.severity : params.rating === 1 ? 'High' : 'Low';
    severity_reason = (data.severity_reason || '').trim() || SEVERITY_REASONS[severity] || SEVERITY_REASONS.Low;
  }

  return {
    feedback_type,
    sentiment,
    complaint_category,
    severity,
    severity_reason,
    ai_engine: 'gemini',
  };
}

export async function analyzeFeedbackBatchWithGemini(params: {
  businessName: string;
  businessCategory: string;
  reviews: Review[];
  topComplaints: Array<{ category: string; count: number }>;
}): Promise<{
  executive_summary: string[];
  recurring_issues: Array<{ issue: string; frequency: string; severity: string; recommended_fix: string }>;
  top_strengths: Array<{ strength: string; evidence: string }>;
  action_plan: string[];
  model: string;
}> {
  const sampleReviews = params.reviews.slice(0, 40).map((r) => ({
    rating: r.rating,
    type: r.feedback_type,
    source: r.source || 'qr',
    date: r.created_at.slice(0, 10),
    text: r.content,
  }));

  const prompt = `Analyze customer feedback for "${params.businessName}" (Category: ${params.businessCategory}).
Total Reviews: ${params.reviews.length}
Complaint Category Counts: ${JSON.stringify(params.topComplaints)}
Reviews JSON:
${JSON.stringify(sampleReviews)}

Provide:
1. executive_summary: 3-4 concise insight bullets summarizing overall customer satisfaction, rating trends, and top patterns.
2. recurring_issues: recurring problems found in the reviews/complaints (with frequency label like "Mentioned 2 times", severity, and a practical recommended_fix). Return empty array if none.
3. top_strengths: up to 4 most appreciated aspects with brief evidence from reviews.
4. action_plan: 3 prioritized immediate actions the business owner should take this week.`;

  const parsed = await callGeminiWithRetry(async (ai) => {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction: LOCALBIZ_DOMAIN_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            executive_summary: { type: Type.ARRAY, items: { type: Type.STRING } },
            recurring_issues: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  issue: { type: Type.STRING },
                  frequency: { type: Type.STRING },
                  severity: { type: Type.STRING },
                  recommended_fix: { type: Type.STRING },
                },
                required: ['issue', 'frequency', 'severity', 'recommended_fix'],
              },
            },
            top_strengths: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  strength: { type: Type.STRING },
                  evidence: { type: Type.STRING },
                },
                required: ['strength', 'evidence'],
              },
            },
            action_plan: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['executive_summary', 'recurring_issues', 'top_strengths', 'action_plan'],
        },
      },
    });
    return parseJsonResponse<{
      executive_summary: string[];
      recurring_issues: Array<{ issue: string; frequency: string; severity: string; recommended_fix: string }>;
      top_strengths: Array<{ strength: string; evidence: string }>;
      action_plan: string[];
    }>(response.text, 'Gemini returned an invalid feedback analysis response.');
  });

  return { ...parsed, model: GEMINI_MODEL };
}

export async function draftComplaintResolutionWithGemini(params: {
  businessName: string;
  businessCategory: string;
  description: string;
  categoryGroup: string;
  categoryName: string;
  severity: string;
  status: string;
  source: string;
  authorName: string | null;
}): Promise<{
  customer_reply: string;
  root_cause: string;
  internal_action_steps: string[];
  recommended_status: string;
  model: string;
}> {
  const prompt = `Draft a complaint resolution plan for "${params.businessName}" (Category: ${params.businessCategory}).
Complaint Details:
- Customer: ${params.authorName || 'Customer'}
- Source: ${params.source === 'google' ? 'Google Maps Review' : 'QR Feedback'}
- Category: ${params.categoryGroup} / ${params.categoryName}
- Severity: ${params.severity}
- Current Status: ${params.status}
- Description: """${params.description}"""

Generate:
1. customer_reply: Polite, empathetic, ready-to-send reply from ${params.businessName} acknowledging the specific issue and inviting resolution (under 90 words, no fake compensation promises unless generic apology/follow-up).
2. root_cause: Likely operational root cause (1 sentence).
3. internal_action_steps: 2-4 concrete checklist steps for staff/owner.
4. recommended_status: One of "Under Review", "In Progress", or "Resolved".`;

  const parsed = await callGeminiWithRetry(async (ai) => {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction: LOCALBIZ_DOMAIN_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            customer_reply: { type: Type.STRING },
            root_cause: { type: Type.STRING },
            internal_action_steps: { type: Type.ARRAY, items: { type: Type.STRING } },
            recommended_status: { type: Type.STRING },
          },
          required: ['customer_reply', 'root_cause', 'internal_action_steps', 'recommended_status'],
        },
      },
    });
    return parseJsonResponse<{
      customer_reply: string;
      root_cause: string;
      internal_action_steps: string[];
      recommended_status: string;
    }>(response.text, 'Gemini returned an invalid complaint resolution response.');
  });

  return { ...parsed, model: GEMINI_MODEL };
}

export async function adviseFinancialsWithGemini(params: {
  businessName: string;
  businessCategory: string;
  metrics: {
    current_month_income: number;
    current_month_expenses: number;
    net_profit: number;
    prev_month_income: number;
    prev_month_expenses: number;
    budget_limit: number | null;
    budget_utilization_pct: number | null;
    alert_threshold: number;
    expense_breakdown: Array<{ category: string; total: number }>;
    prev_expense_breakdown: Array<{ category: string; total: number }>;
    category_budget_statuses: Array<{ category_name: string; spent: number; limit_amount: number; utilization_pct: number }>;
  };
}): Promise<{
  health_verdict: string;
  key_observations: string[];
  budget_risks: string[];
  cost_saving_actions: string[];
  model: string;
}> {
  const prompt = `Interpret the verified backend financial metrics for "${params.businessName}" (Category: ${params.businessCategory}).
STRICT RULE: Use ONLY the numbers provided below. Do NOT invent or estimate missing numbers.
Verified Metrics JSON:
${JSON.stringify(params.metrics)}

Provide:
1. health_verdict: 1 clear sentence summarizing financial health this month based strictly on net_profit, income vs expenses, and budget utilization.
2. key_observations: 3-4 bullets comparing this month vs last month and top spending categories.
3. budget_risks: Warnings about overall budget or any category limits close to or over threshold (empty array if within safe limits or no budget set).
4. cost_saving_actions: 3 practical cost-control or revenue suggestions tailored to a ${params.businessCategory}.`;

  const parsed = await callGeminiWithRetry(async (ai) => {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction: LOCALBIZ_DOMAIN_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            health_verdict: { type: Type.STRING },
            key_observations: { type: Type.ARRAY, items: { type: Type.STRING } },
            budget_risks: { type: Type.ARRAY, items: { type: Type.STRING } },
            cost_saving_actions: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['health_verdict', 'key_observations', 'budget_risks', 'cost_saving_actions'],
        },
      },
    });
    return parseJsonResponse<{
      health_verdict: string;
      key_observations: string[];
      budget_risks: string[];
      cost_saving_actions: string[];
    }>(response.text, 'Gemini returned an invalid financial advisory response.');
  });

  return { ...parsed, model: GEMINI_MODEL };
}

export async function suggestPartnershipsWithGemini(params: {
  businessName: string;
  businessCategory: string;
  businessDescription: string | null;
  productsServices: string[];
  candidates: Array<{
    id: string;
    name: string;
    category_name: string;
    description: string | null;
    address: string | null;
    avg_rating: number;
  }>;
}): Promise<{
  matches: Array<{
    business_id: string;
    match_reason: string;
    suggested_reward_terms: string;
    cross_promo_idea: string;
  }>;
  model: string;
}> {
  if (params.candidates.length === 0) {
    return { matches: [], model: GEMINI_MODEL };
  }

  const prompt = `Suggest complementary local business partnerships for "${params.businessName}" (Category: ${params.businessCategory}, Offerings: ${params.productsServices.join(', ') || 'General'}).
Description: ${params.businessDescription || 'Local business'}

Available Non-Partner Registered Businesses JSON:
${JSON.stringify(params.candidates)}

Pick up to 3 best complementary businesses from the JSON above (using their exact "id" as business_id) and propose mutually beneficial customer-referral reward terms and a cross-promotion idea.`;

  const parsed = await callGeminiWithRetry(async (ai) => {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction: LOCALBIZ_DOMAIN_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            matches: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  business_id: { type: Type.STRING },
                  match_reason: { type: Type.STRING },
                  suggested_reward_terms: { type: Type.STRING },
                  cross_promo_idea: { type: Type.STRING },
                },
                required: ['business_id', 'match_reason', 'suggested_reward_terms', 'cross_promo_idea'],
              },
            },
          },
          required: ['matches'],
        },
      },
    });
    return parseJsonResponse<{
      matches: Array<{
        business_id: string;
        match_reason: string;
        suggested_reward_terms: string;
        cross_promo_idea: string;
      }>;
    }>(response.text, 'Gemini returned an invalid partnership match response.');
  });

  const validIds = new Set(params.candidates.map((c) => c.id));
  return {
    matches: (parsed.matches || []).filter((m) => validIds.has(m.business_id)),
    model: GEMINI_MODEL,
  };
}

// Local TF-IDF baseline classifier (used when GEMINI_API_KEY is not configured for public QR ingestion)
type TrainingSample = [
  text: string,
  feedback_type: string,
  sentiment: string,
  complaint_category: string | null,
  severity: string | null,
];

const TRAINING_DATA: TrainingSample[] = [
  ['Amazing coffee and friendly staff, will definitely come back!', 'Positive Feedback', 'Positive', null, null],
  ['Great quality products at reasonable prices. Loved the experience.', 'Positive Feedback', 'Positive', null, null],
  ['Fast delivery and neat packaging. Everything arrived fresh.', 'Positive Feedback', 'Positive', null, null],
  ['Best bakery in town! Fresh bread and warm service.', 'Positive Feedback', 'Positive', null, null],
  ['Very clean shop and helpful employees. Highly recommend.', 'Positive Feedback', 'Positive', null, null],
  ['Excellent haircut and relaxing atmosphere.', 'Positive Feedback', 'Positive', null, null],
  ['Good value for money, quick checkout.', 'Positive Feedback', 'Positive', null, null],
  ['Super satisfied with my purchase, works great.', 'Positive Feedback', 'Positive', null, null],
  ['Love the ambiance and pastries here.', 'Positive Feedback', 'Positive', null, null],
  ['Polite staff and great customer care.', 'Positive Feedback', 'Positive', null, null],

  ['It would be great if you stayed open until 10pm on weekends.', 'Suggestions', 'Neutral', null, null],
  ['Please add more vegan and sugar-free options to the menu.', 'Suggestions', 'Neutral', null, null],
  ['You should accept mobile wallet payments like JazzCash or Easypaisa.', 'Suggestions', 'Neutral', null, null],
  ['Could you add online ordering on your website?', 'Suggestions', 'Neutral', null, null],
  ['A loyalty card for regular customers would be nice.', 'Suggestions', 'Neutral', null, null],
  ['More seating near the window would improve the cafe.', 'Suggestions', 'Neutral', null, null],
  ['Consider offering smaller portion sizes for kids.', 'Suggestions', 'Neutral', null, null],
  ['It would help if prices were clearly labeled on shelves.', 'Suggestions', 'Neutral', null, null],

  ['Not impressed with the selection today, expected better.', 'Negative Feedback', 'Negative', 'Product availability', 'Low'],
  ['The place was a bit too noisy and crowded.', 'Negative Feedback', 'Negative', 'Poor customer service', 'Low'],
  ['Coffee was lukewarm and took a while.', 'Negative Feedback', 'Negative', 'Product quality', 'Low'],
  ['Slightly overpriced for the portion size.', 'Negative Feedback', 'Negative', 'Pricing issues', 'Low'],
  ['Items were out of stock again when I visited.', 'Negative Feedback', 'Negative', 'Product availability', 'Low'],
  ['The queue was slow and unorganized.', 'Negative Feedback', 'Negative', 'Poor customer service', 'Low'],

  ['The food was stale and tasted terrible. Completely inedible.', 'Complaints', 'Negative', 'Product quality', 'Critical'],
  ['Found mold on the bread I bought today. Health hazard!', 'Complaints', 'Negative', 'Product quality', 'Critical'],
  ['Product broke on the first day, defective quality.', 'Complaints', 'Negative', 'Product quality', 'High'],
  ['You overcharged me on the bill and refused to fix the price.', 'Complaints', 'Negative', 'Billing problems', 'High'],
  ['Charged twice on my card for the same order, need refund immediately.', 'Complaints', 'Negative', 'Billing problems', 'Critical'],
  ['Receipt had wrong items and extra tax added.', 'Complaints', 'Negative', 'Billing problems', 'High'],
  ['Prices are way too high compared to what was advertised.', 'Complaints', 'Negative', 'Pricing issues', 'High'],
  ['Hidden charges added at checkout without telling me.', 'Complaints', 'Negative', 'Pricing issues', 'High'],
  ['Half the items listed on the menu were unavailable.', 'Complaints', 'Negative', 'Product availability', 'Low'],
  ['Ordered online because it showed in stock, then told it is unavailable.', 'Complaints', 'Negative', 'Product availability', 'High'],

  ['My delivery arrived two hours late and the food was cold.', 'Complaints', 'Negative', 'Late deliveries', 'High'],
  ['Delivery was delayed by 3 days with zero updates.', 'Complaints', 'Negative', 'Delivery delays', 'High'],
  ['Two items were missing from my order when it arrived.', 'Complaints', 'Negative', 'Missing orders', 'High'],
  ['Never received my order at all even though it shows delivered.', 'Complaints', 'Negative', 'Missing orders', 'Critical'],
  ['The box was crushed and liquid spilled everywhere due to bad packaging.', 'Complaints', 'Negative', 'Packaging problems', 'High'],
  ['Packaging was torn open and items were damaged.', 'Complaints', 'Negative', 'Packaging problems', 'High'],
  ['Driver arrived very late without calling.', 'Complaints', 'Negative', 'Late deliveries', 'Low'],
  ['Shipping delay ruined the gift for my event.', 'Complaints', 'Negative', 'Delivery delays', 'High'],

  ['The cashier was extremely rude and yelled at me in front of customers.', 'Complaints', 'Negative', 'Rude staff behavior', 'Critical'],
  ['Staff member insulted me and refused to help.', 'Complaints', 'Negative', 'Rude staff behavior', 'Critical'],
  ['Terrible customer service, nobody bothered to assist us for 20 minutes.', 'Complaints', 'Negative', 'Poor customer service', 'High'],
  ['Manager was dismissive and unprofessional when I raised an issue.', 'Complaints', 'Negative', 'Unprofessional communication', 'High'],
  ['Staff ignored my calls and gave unprofessional replies on WhatsApp.', 'Complaints', 'Negative', 'Unprofessional communication', 'High'],
  ['The waiter had a bad attitude and rolled his eyes at our table.', 'Complaints', 'Negative', 'Staff attitude', 'High'],
  ['Employee seemed annoyed and had a poor attitude at the counter.', 'Complaints', 'Negative', 'Staff attitude', 'Low'],
];

const SEVERITY_REASONS: Record<string, string> = {
  Low: 'Minor operational or convenience issue that can be addressed during routine review.',
  High: 'Significant customer dissatisfaction or service failure impacting business reputation.',
  Critical: 'Severe issue (safety, billing error, missing order, or abusive behavior) requiring immediate attention.',
};

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'he',
  'in', 'is', 'it', 'its', 'of', 'on', 'that', 'the', 'to', 'was', 'were',
  'will', 'with', 'i', 'my', 'me', 'we', 'our', 'you', 'your', 'they', 'them',
  'this', 'there', 'had', 'have', 'been', 'when', 'what', 'who', 'if', 'or',
  'very', 'really', 'so', 'too', 'here', 'always', 'every', 'back', 'come', 'definitely',
]);

function tokenize(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
  const tokens = [...words];
  for (let i = 0; i < words.length - 1; i++) {
    tokens.push(`${words[i]}_${words[i + 1]}`);
  }
  return tokens;
}

class TfidfClassifier {
  private idf = new Map<string, number>();
  private samples: Array<{ vec: Map<string, number>; norm: number; label: string }> = [];
  private classCounts = new Map<string, number>();

  constructor(rows: Array<[string, string]>) {
    const docFreq = new Map<string, number>();
    const tokenized = rows.map(([text, label]) => {
      const tokens = tokenize(text);
      const unique = new Set(tokens);
      for (const t of unique) {
        docFreq.set(t, (docFreq.get(t) ?? 0) + 1);
      }
      this.classCounts.set(label, (this.classCounts.get(label) ?? 0) + 1);
      return { tokens, label };
    });

    const n = rows.length;
    for (const [term, df] of docFreq.entries()) {
      this.idf.set(term, Math.log((1 + n) / (1 + df)) + 1);
    }

    for (const { tokens, label } of tokenized) {
      const { vec, norm } = this.vectorize(tokens);
      this.samples.push({ vec, norm, label });
    }
  }

  private vectorize(tokens: string[]): { vec: Map<string, number>; norm: number } {
    const tf = new Map<string, number>();
    for (const t of tokens) {
      tf.set(t, (tf.get(t) ?? 0) + 1);
    }
    const vec = new Map<string, number>();
    let sq = 0;
    for (const [term, count] of tf.entries()) {
      const idf = this.idf.get(term) ?? 1;
      const w = (1 + Math.log(count)) * idf;
      vec.set(term, w);
      sq += w * w;
    }
    return { vec, norm: Math.sqrt(sq) || 1 };
  }

  predict(text: string): string {
    const tokens = tokenize(text);
    const { vec, norm } = this.vectorize(tokens);
    const scores = new Map<string, number>();

    for (const sample of this.samples) {
      let dot = 0;
      for (const [term, w] of vec.entries()) {
        const sw = sample.vec.get(term);
        if (sw) dot += w * sw;
      }
      const sim = dot / (norm * sample.norm);
      const classWeight = 1 / Math.sqrt(this.classCounts.get(sample.label) ?? 1);
      scores.set(sample.label, (scores.get(sample.label) ?? 0) + sim * classWeight);
    }

    let bestLabel = this.samples[0]?.label ?? '';
    let bestScore = -1;
    for (const [label, score] of scores.entries()) {
      if (score > bestScore) {
        bestScore = score;
        bestLabel = label;
      }
    }
    return bestLabel;
  }
}

const typeClassifier = new TfidfClassifier(TRAINING_DATA.map(([t, ft]) => [t, ft]));
const sentimentClassifier = new TfidfClassifier(TRAINING_DATA.map(([t, , s]) => [t, s]));
const complaintRows = TRAINING_DATA.filter((r) => r[3] !== null);
const categoryClassifier = new TfidfClassifier(complaintRows.map(([t, , , c]) => [t, c!]));
const severityClassifier = new TfidfClassifier(complaintRows.map(([t, , , , sev]) => [t, sev!]));

export function classifyFeedback(text: string, rating: number) {
  let feedback_type = typeClassifier.predict(text);
  let sentiment = sentimentClassifier.predict(text);

  if (rating <= 2 && feedback_type === 'Positive Feedback') {
    feedback_type = rating === 1 ? 'Complaints' : 'Negative Feedback';
    sentiment = 'Negative';
  } else if (rating >= 4 && feedback_type === 'Negative Feedback') {
    feedback_type = 'Positive Feedback';
    sentiment = 'Positive';
  }

  let complaint_category: string | null = null;
  let severity: string | null = null;
  let severity_reason: string | null = null;

  if (feedback_type === 'Complaints' || feedback_type === 'Negative Feedback') {
    complaint_category = categoryClassifier.predict(text);
    severity = severityClassifier.predict(text);
    if (rating === 1 && severity === 'Low') {
      severity = 'High';
    }
    severity_reason = SEVERITY_REASONS[severity] ?? SEVERITY_REASONS.Low;
  }

  return {
    feedback_type,
    sentiment,
    complaint_category,
    severity,
    severity_reason,
  };
}

const POSITIVE_FEATURE_KEYWORDS: Array<[RegExp, string]> = [
  [/\b(staff|employees|waiter|barista|cashier|team|people)\b/i, 'Friendly & helpful staff'],
  [/\b(service|care|checkout|fast|quick)\b/i, 'Fast & attentive service'],
  [/\b(coffee|espresso|latte|bread|pastry|pastries|food|menu|fresh|taste)\b/i, 'Product & food quality'],
  [/\b(ambiance|atmosphere|cozy|clean|seating|quiet|relaxing)\b/i, 'Welcoming ambiance & cleanliness'],
  [/\b(price|value|reasonable|affordable)\b/i, 'Fair pricing & value'],
  [/\b(delivery|packaging|neat)\b/i, 'Reliable delivery & packaging'],
  [/\b(wi-fi|wifi|workspace|selection|curated)\b/i, 'Workspace & curated selection'],
];

export function extractAppreciatedFeatures(reviews: Review[]): Array<{ feature: string; mentions: number }> {
  const positiveReviews = reviews.filter((r) => r.sentiment === 'Positive' || r.rating >= 4);
  const counts = new Map<string, number>();
  for (const r of positiveReviews) {
    for (const [pattern, label] of POSITIVE_FEATURE_KEYWORDS) {
      if (pattern.test(r.content)) {
        counts.set(label, (counts.get(label) ?? 0) + 1);
      }
    }
  }
  return Array.from(counts.entries())
    .map(([feature, mentions]) => ({ feature, mentions }))
    .sort((a, b) => b.mentions - a.mentions)
    .slice(0, 5);
}

export function generateFinancialInsights(
  currentIncome: number,
  currentExpenses: number,
  prevIncome: number,
  prevExpenses: number,
  expenseByCategory: Array<{ category: string; total: number }>,
  prevExpenseByCategory: Array<{ category: string; total: number }>,
  budgetLimit: number | null,
  alertThreshold = 80,
): string[] {
  const insights: string[] = [];

  if (currentIncome === 0 && currentExpenses === 0) {
    return ['No income or expenses recorded for the current month yet.'];
  }

  const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const net = currentIncome - currentExpenses;
  if (net > 0) {
    insights.push(`You have a net profit of ${fmt(net)} this month.`);
  } else if (net < 0) {
    insights.push(`Expenses exceed income by ${fmt(Math.abs(net))} this month.`);
  }

  if (prevExpenses > 0) {
    const diffPct = ((currentExpenses - prevExpenses) / prevExpenses) * 100;
    if (diffPct >= 10) {
      insights.push(`Monthly expenses are ${Math.round(diffPct)}% higher than last month.`);
    } else if (diffPct <= -10) {
      insights.push(`Monthly expenses decreased by ${Math.round(Math.abs(diffPct))}% compared to last month.`);
    }
  }

  if (prevIncome > 0 && currentIncome > prevIncome * 1.1) {
    const incPct = ((currentIncome - prevIncome) / prevIncome) * 100;
    insights.push(`Income grew by ${Math.round(incPct)}% compared to last month.`);
  }

  if (expenseByCategory.length > 0) {
    const top = expenseByCategory.reduce((a, b) => (b.total > a.total ? b : a));
    insights.push(`Highest spending category this month: ${top.category} (${fmt(top.total)}).`);
  }

  const prevCatMap = new Map(prevExpenseByCategory.map((c) => [c.category, c.total]));
  for (const cur of expenseByCategory) {
    const prevTotal = prevCatMap.get(cur.category);
    if (prevTotal && prevTotal > 0) {
      const pctChange = ((cur.total - prevTotal) / prevTotal) * 100;
      if (pctChange >= 15) {
        insights.push(`Your ${cur.category} expenses increased by ${Math.round(pctChange)}% compared to last month.`);
      }
    }
  }

  if (budgetLimit && budgetLimit > 0) {
    const util = (currentExpenses / budgetLimit) * 100;
    if (util >= 100) {
      insights.push(`Budget exceeded: you have spent ${Math.round(util)}% of your monthly budget.`);
    } else if (util >= alertThreshold) {
      insights.push(`You are close to your monthly budget limit (${Math.round(util)}% used).`);
    }
  }

  return insights;
}
