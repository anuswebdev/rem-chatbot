import { formatPrice, PROPERTIES } from '../lib/properties'
import type { AttentionReason, BotStep, LeadScore, LeadStage, WidgetLang } from '../types'

export type Intent =
  | 'pricing'
  | 'visit'
  | 'human'
  | 'upset'
  | 'process'
  | 'hours'
  | 'general'

export interface IntentPlan {
  intent: Intent
  steps: string[]
  reply: string
  summaryHint: string
  suggestedReplies: string[]
  nextStage?: LeadStage
  nextScore?: LeadScore
  attention?: AttentionReason
}

const PRICES = PROPERTIES.map((item) => item.price)
const LOWEST = formatPrice(Math.min(...PRICES))
const HIGHEST = formatPrice(Math.max(...PRICES))

const PRICING: IntentPlan = {
  intent: 'pricing',
  steps: [
    'Understanding your question',
    'Checking current listings',
    'Comparing prices by area',
    'Writing a reply',
  ],
  reply: `Our current homes range from ${LOWEST} to ${HIGHEST}. The price depends mostly on the area, the size, and the number of bedrooms. Tell me your budget and preferred area, and I will show you the closest matches.`,
  summaryHint: 'Asked about property prices.',
  suggestedReplies: [
    'What budget are you comfortable with? I will send homes that fit.',
    'Is the area or the size more important to you?',
    'Would a short call help you compare a few areas?',
  ],
  nextStage: 'contacted',
  nextScore: 'warm',
}

const VISIT: IntentPlan = {
  intent: 'visit',
  steps: [
    'Understanding your question',
    'Checking which homes can be visited',
    'Looking at visit times',
    'Writing a reply',
  ],
  reply:
    'I can help you book a site visit. Tell me the area, the number of bedrooms, and your budget, and I will show matching homes. You can then pick a visit time on the home you like, and our team will confirm it.',
  summaryHint: 'Wants to book a site visit.',
  suggestedReplies: [
    'Which home would you like to see first?',
    'I can hold tomorrow at 11:00 or 16:00. Which works better?',
    'Will anyone else be joining you for the visit?',
  ],
  nextStage: 'qualified',
  nextScore: 'hot',
  attention: 'ready_to_buy',
}

const HUMAN: IntentPlan = {
  intent: 'human',
  steps: [
    'Understanding your request',
    'Checking who is available',
    'Flagging this chat for the team',
    'Writing a reply',
  ],
  reply:
    'Of course. I have asked a teammate to join this chat. You can keep typing here, and someone from our team will take over shortly.',
  summaryHint: 'Customer asked to speak with a person.',
  suggestedReplies: [
    'Hi, this is Sara from the REM team. I am here now. How can I help?',
    'Thanks for waiting. I have the full chat in front of me.',
    'Would you like to continue here, or should I call you?',
  ],
  nextStage: 'contacted',
  attention: 'human_requested',
}

const UPSET: IntentPlan = {
  intent: 'upset',
  steps: [
    'Understanding your concern',
    'Reviewing this conversation',
    'Flagging it for the team',
    'Writing a reply',
  ],
  reply:
    'I am sorry this has been frustrating. I have flagged the conversation so a teammate can look at it with you. If you tell me what went wrong, I will pass that along right away.',
  summaryHint: 'Customer is unhappy and needs a careful reply.',
  suggestedReplies: [
    'I am sorry about this. I am looking into it personally now.',
    'Thank you for explaining. I will stay with you until this is sorted.',
    'Which home or visit is this about, so I can check faster?',
  ],
  attention: 'upset',
}

const PROCESS: IntentPlan = {
  intent: 'process',
  steps: [
    'Understanding your question',
    'Reviewing the buying steps',
    'Checking what you need first',
    'Writing a reply',
  ],
  reply:
    'Buying with REM usually goes like this: 1) share your area, budget, and bedrooms, 2) visit the homes you like, 3) make an offer, 4) complete the paperwork with our team. The documents and payment options depend on the home, so a teammate will confirm the exact list for you.',
  summaryHint: 'Asked how buying a home works.',
  suggestedReplies: [
    'Are you planning to pay in cash or with a mortgage?',
    'I can send you the document list for the home you choose.',
    'Is this your first time buying a home?',
  ],
  nextStage: 'contacted',
}

const HOURS: IntentPlan = {
  intent: 'hours',
  steps: [
    'Understanding your question',
    'Checking team hours',
    'Looking up response times',
    'Writing a reply',
  ],
  reply:
    'Our team is online Monday to Friday, 9:00 to 18:00. Outside those hours I can still answer common questions, and a teammate will follow up on the next working day.',
  summaryHint: 'Asked about office hours.',
  suggestedReplies: [
    'I can leave a note for the team to contact you tomorrow morning.',
    'If this is urgent, share your phone number and we will call when we are back.',
    'Is there anything I can help with while you wait?',
  ],
}

const GENERAL: IntentPlan = {
  intent: 'general',
  steps: [
    'Understanding your question',
    'Looking at what we offer',
    'Choosing the next step',
    'Writing a reply',
  ],
  reply:
    'Thanks for contacting REM. I can find homes that match your needs, share prices, book a site visit, or connect you with a teammate. Which area are you interested in?',
  summaryHint: 'Started a general conversation with the assistant.',
  suggestedReplies: [
    'Happy to help. Are you buying to live in or to invest?',
    'Which area and how many bedrooms do you have in mind?',
    'I can connect you with a teammate if you prefer.',
  ],
}

export function classify(text: string): IntentPlan {
  const value = text.toLowerCase()
  if (
    /(human|person|agent|admin|someone|representative|talk to|speak to|speak with|talk with|real person|team member|live chat|insaan|insan|شخص|انسان|ٹیم|ایڈمن)/.test(
      value,
    )
  ) {
    return HUMAN
  }
  if (/(angry|upset|terrible|worst|refund|complaint|frustrated|broken|hate|شکایت|خراب)/.test(value)) {
    return UPSET
  }
  if (
    /(how (do|does|can|to)\b.*\b(buy|buying|purchase|work|works)|process|document|paperwork|mortgage|payment plan|installment|کاغذات|طریقہ|خریدنے|قسط)/.test(
      value,
    )
  ) {
    return PROCESS
  }
  if (/(visit|viewing|tour|book|meeting|call me|وزٹ|ملاقات)/.test(value)) {
    return VISIT
  }
  if (/(price|pricing|cost|how much|budget|قیمت|بجٹ)/.test(value)) {
    return PRICING
  }
  if (/(hour|open|available|when.*reply|response time|اوقات)/.test(value)) {
    return HOURS
  }
  return GENERAL
}

const URDU: Record<
  Intent,
  { steps: string[]; reply: string; summaryHint: string; suggestedReplies: string[] }
> = {
  pricing: {
    steps: ['آپ کا سوال سمجھ رہے ہیں', 'موجودہ لسٹنگز دیکھ رہے ہیں', 'علاقوں کی قیمتیں دیکھ رہے ہیں', 'جواب لکھ رہے ہیں'],
    reply: `ہمارے موجودہ گھروں کی قیمت ${LOWEST} سے ${HIGHEST} تک ہے۔ قیمت زیادہ تر علاقے، سائز اور بیڈ رومز پر منحصر ہے۔ اپنا بجٹ اور پسندیدہ علاقہ بتا دیں، میں قریب ترین آپشن دکھا دوں گا۔`,
    summaryHint: 'پراپرٹی کی قیمتوں کے بارے میں پوچھا۔',
    suggestedReplies: [
      'آپ کا بجٹ کتنا ہے؟ میں اس کے مطابق گھر بھیج دیتی ہوں۔',
      'آپ کے لیے علاقہ زیادہ اہم ہے یا سائز؟',
    ],
  },
  visit: {
    steps: ['آپ کا سوال سمجھ رہے ہیں', 'دستیاب گھر دیکھ رہے ہیں', 'وزٹ کے اوقات دیکھ رہے ہیں', 'جواب لکھ رہے ہیں'],
    reply:
      'میں وزٹ بک کرنے میں مدد کر سکتا ہوں۔ علاقہ، بیڈ رومز کی تعداد اور بجٹ بتا دیں، میں مناسب گھر دکھا دوں گا۔ پھر اپنی پسند کے گھر پر وزٹ کا وقت چنیں، ہماری ٹیم اس کی تصدیق کر دے گی۔',
    summaryHint: 'گھر کا وزٹ بک کرنا چاہتے ہیں۔',
    suggestedReplies: [
      'آپ سب سے پہلے کون سا گھر دیکھنا چاہیں گے؟',
      'میں کل 11 بجے یا 4 بجے کا وقت رکھ سکتی ہوں۔ کون سا بہتر ہے؟',
    ],
  },
  human: {
    steps: ['آپ کی درخواست سمجھ رہے ہیں', 'دستیاب افراد چیک کر رہے ہیں', 'چیٹ ٹیم کے لیے نشان زد کر رہے ہیں', 'جواب لکھ رہے ہیں'],
    reply:
      'بالکل۔ میں نے ٹیم کے ایک فرد سے اس چیٹ میں شامل ہونے کو کہا ہے۔ آپ یہاں لکھتے رہیں، جلد کوئی آپ سے بات کرے گا۔',
    summaryHint: 'کسٹمر نے کسی شخص سے بات کرنے کو کہا۔',
    suggestedReplies: [
      'السلام علیکم، میں سارہ ہوں۔ میں اب یہاں ہوں۔ میں کیسے مدد کر سکتی ہوں؟',
      'انتظار کا شکریہ۔ پوری چیٹ میرے سامنے ہے۔',
    ],
  },
  upset: {
    steps: ['آپ کی فکر سمجھ رہے ہیں', 'یہ گفتگو دیکھ رہے ہیں', 'ٹیم کو اطلاع دے رہے ہیں', 'جواب لکھ رہے ہیں'],
    reply:
      'اس پریشانی کے لیے معذرت۔ میں نے یہ گفتگو نشان زد کر دی ہے تاکہ ٹیم آپ کے ساتھ دیکھ سکے۔ اگر آپ بتائیں کیا ہوا تو میں فوراً آگے پہنچا دوں گا۔',
    summaryHint: 'کسٹمر ناخوش ہے اور محتاط جواب چاہیے۔',
    suggestedReplies: [
      'اس کے لیے معذرت۔ میں خود اس معاملے کو دیکھ رہی ہوں۔',
      'وضاحت کا شکریہ۔ جب تک مسئلہ حل نہ ہو میں آپ کے ساتھ رہوں گی۔',
    ],
  },
  process: {
    steps: ['آپ کا سوال سمجھ رہے ہیں', 'خریداری کے مراحل دیکھ رہے ہیں', 'ضروری چیزیں چیک کر رہے ہیں', 'جواب لکھ رہے ہیں'],
    reply:
      'REM کے ساتھ گھر خریدنے کے عام مراحل یہ ہیں: 1) علاقہ، بجٹ اور بیڈ رومز بتائیں، 2) پسند کے گھر دیکھیں، 3) آفر دیں، 4) ہماری ٹیم کے ساتھ کاغذات مکمل کریں۔ کاغذات اور ادائیگی کے طریقے ہر گھر کے لیے مختلف ہو سکتے ہیں، اس لیے ٹیم آپ کو مکمل فہرست بتا دے گی۔',
    summaryHint: 'گھر خریدنے کے طریقے کے بارے میں پوچھا۔',
    suggestedReplies: [
      'کیا آپ نقد ادائیگی کریں گے یا مارگیج لیں گے؟',
      'کیا آپ پہلی بار گھر خرید رہے ہیں؟',
    ],
  },
  hours: {
    steps: ['آپ کا سوال سمجھ رہے ہیں', 'ٹیم کے اوقات چیک کر رہے ہیں', 'جواب کے وقت دیکھ رہے ہیں', 'جواب لکھ رہے ہیں'],
    reply:
      'ہماری ٹیم پیر تا جمعہ صبح 9 سے شام 6 بجے تک آن لائن ہوتی ہے۔ ان اوقات کے بعد میں عام سوالات کے جواب دے سکتا ہوں، اور ٹیم اگلے کام والے دن رابطہ کرے گی۔',
    summaryHint: 'دفتری اوقات پوچھے۔',
    suggestedReplies: [
      'میں ٹیم کے لیے نوٹ چھوڑ سکتی ہوں کہ کل صبح آپ سے رابطہ کریں۔',
      'اگر یہ ضروری ہے تو فون نمبر بتا دیں، ہم واپس آ کر کال کریں گے۔',
    ],
  },
  general: {
    steps: ['آپ کا سوال سمجھ رہے ہیں', 'ہماری سہولتیں دیکھ رہے ہیں', 'اگلا قدم چن رہے ہیں', 'جواب لکھ رہے ہیں'],
    reply:
      'REM سے رابطے کا شکریہ۔ میں آپ کی ضرورت کے مطابق گھر تلاش کر سکتا ہوں، قیمتیں بتا سکتا ہوں، وزٹ بک کر سکتا ہوں، یا ٹیم سے ملا سکتا ہوں۔ آپ کو کون سا علاقہ پسند ہے؟',
    summaryHint: 'اسسٹنٹ سے عام گفتگو شروع کی۔',
    suggestedReplies: [
      'مدد کے لیے حاضر ہوں۔ آپ رہنے کے لیے گھر دیکھ رہے ہیں یا سرمایہ کاری کے لیے؟',
      'اگر آپ چاہیں تو میں آپ کو ٹیم کے فرد سے ملا سکتی ہوں۔',
    ],
  },
}

export function localizePlan(plan: IntentPlan, lang: WidgetLang): IntentPlan {
  if (lang !== 'ur') return plan
  const localized = URDU[plan.intent]
  return {
    ...plan,
    steps: localized.steps,
    reply: localized.reply,
    summaryHint: localized.summaryHint,
    suggestedReplies: localized.suggestedReplies,
  }
}

export function stepsFromLabels(labels: string[]): BotStep[] {
  return labels.map((label, index) => ({
    id: `step_${index}`,
    label,
    status: index === 0 ? 'active' : 'waiting',
  }))
}

export function isStillWantHuman(text: string): boolean {
  const value = text.toLowerCase().trim()
  return /(still|admin|human|person|agent|connect me|transfer|not solved|didn't help|did not help|doesn't help|does not help|no thanks|nope|^no\b|^nahi\b|^nahin\b|abhi bhi|kisi se baat|baat karni|insaan|insan|ایڈمن|نہیں|شخص|انسان|ابھی بھی)/.test(
    value,
  )
}

export function isProblemSolved(text: string): boolean {
  const value = text.toLowerCase().trim()
  return /(solved|that helped|got it|all good|thank you|thanks|^yes\b|no need|never mind|shukriya|theek hai|ho gaya|مسئلہ حل|شکریہ|ٹھیک ہے)/.test(
    value,
  )
}

export function askQueryPlan(lang: WidgetLang): IntentPlan {
  if (lang === 'ur') {
    return {
      intent: 'human',
      steps: [
        'آپ کی درخواست سمجھ رہے ہیں',
        'تفصیل اکٹھی کرنے کی تیاری کر رہے ہیں',
        'جواب لکھ رہے ہیں',
      ],
      reply:
        'جی بالکل، میں آپ کو ہماری ٹیم سے ملا سکتا ہوں۔ درخواست بھیجنے سے پہلے براہِ کرم اپنا سوال یا ضرورت بتا دیں (مثلاً علاقہ، بجٹ، وزٹ یا کوئی مسئلہ)۔ ممکن ہے میں خود فوراً مدد کر دوں، ورنہ آپ کی پوری تفصیل ایڈمن کو بھیج دوں گا۔',
      summaryHint: 'کسی شخص سے بات کرنے کی درخواست کی؛ اسسٹنٹ پہلے سوال پوچھ رہا ہے۔',
      suggestedReplies: [
        'آپ کا سوال موصول ہو گیا ہے، میں ابھی دیکھ لیتی ہوں۔',
        'میں تفصیل دیکھ رہی ہوں، جلد جواب دیتی ہوں۔',
      ],
      nextStage: 'contacted',
    }
  }
  return {
    intent: 'human',
    steps: [
      'Understanding your request',
      'Preparing to capture your query',
      'Writing a reply',
    ],
    reply:
      "Sure, I can connect you with our team. Before I send the request to an admin, could you share your question or what you need help with (for example: area, budget, visit, or a specific issue)? I may be able to solve it right away — otherwise I'll pass your details straight to our team.",
    summaryHint: 'Asked for a human; bot is collecting their query first.',
    suggestedReplies: [
      'Hi, I am happy to jump in and help with your question.',
      'I have your details here and am ready to assist.',
    ],
    nextStage: 'contacted',
  }
}

export function resolvedAfterQueryPlan(lang: WidgetLang): IntentPlan {
  if (lang === 'ur') {
    return {
      intent: 'general',
      steps: ['آپ کا پیغام سمجھ رہے ہیں', 'جواب لکھ رہے ہیں'],
      reply:
        'خوشی ہوئی کہ میں مدد کر سکا! اگر مزید کوئی سوال ہو یا آپ پھر بھی ٹیم سے بات کرنا چاہیں تو بے جھجھک بتا دیں۔',
      summaryHint: 'اسسٹنٹ نے کسٹمر کا سوال حل کر دیا۔',
      suggestedReplies: [
        'اگر مزید مدد چاہیے تو میں حاضر ہوں۔',
      ],
    }
  }
  return {
    intent: 'general',
    steps: ['Reading your reply', 'Writing a reply'],
    reply:
      "Glad I could help! If anything else comes up or you'd still like to speak with a team member, just let me know.",
    summaryHint: 'Bot resolved the customer query without needing escalation.',
    suggestedReplies: [
      'Let me know if you need anything else.',
    ],
  }
}

export function escalateToAdminPlan(lang: WidgetLang, query: string): IntentPlan {
  const shortQuery = query.trim().length > 140 ? `${query.trim().slice(0, 140)}…` : query.trim()
  if (lang === 'ur') {
    return {
      intent: 'human',
      steps: [
        'آپ کا سوال جانچ رہے ہیں',
        'تفصیل ایڈمن کے لیے تیار کر رہے ہیں',
        'ایڈمن کو نوٹیفکیشن بھیج رہے ہیں',
        'جواب لکھ رہے ہیں',
      ],
      reply:
        'میں یہ سوال خود مکمل طور پر حل نہیں کر سکا، اس لیے میں نے آپ کی تفصیل کے ساتھ ایڈمن کو درخواست بھیج دی ہے۔ ہماری ٹیم کا ایک فرد جلد اس چیٹ میں شامل ہو کر بات سنبھال لے گا۔',
      summaryHint: shortQuery
        ? `ایڈمن کی مدد درکار — سوال: "${shortQuery}"`
        : 'کسٹمر نے ایڈمن/ٹیم کے فرد سے بات کرنے کی درخواست کی۔',
      suggestedReplies: [
        'السلام علیکم، میں سارہ ہوں۔ میں نے آپ کا سوال دیکھ لیا ہے، ابھی مدد کرتی ہوں۔',
        'انتظار کا شکریہ۔ پوری چیٹ میرے سامنے ہے۔',
      ],
      nextStage: 'contacted',
      attention: 'human_requested',
    }
  }
  return {
    intent: 'human',
    steps: [
      'Checking your query',
      'Packaging details for the team',
      'Sending alert to admin',
      'Writing a reply',
    ],
    reply:
      "I couldn't fully resolve that on my own, so I've sent a request to our admin with your query. A human teammate will join this chat and take over shortly.",
    summaryHint: shortQuery
      ? `Human requested — query: "${shortQuery}"`
      : 'Customer asked to speak with an admin.',
    suggestedReplies: [
      'Hi, this is Sara from the REM team. I read your question and am here to help.',
      'Thanks for waiting — I have your full query in front of me.',
      'Would you like to continue here, or should I give you a quick call?',
    ],
    nextStage: 'contacted',
    attention: 'human_requested',
  }
}

export function stillNeedAdminSuffix(lang: WidgetLang): string {
  return lang === 'ur'
    ? '\n\nکیا اس سے آپ کا سوال حل ہو گیا؟ اگر نہیں، تو بتا دیں — میں فوراً ایڈمن کو درخواست بھیج دوں گا۔'
    : "\n\nDid that answer your question? If not, just let me know and I'll send a request to our admin to join right away."
}
