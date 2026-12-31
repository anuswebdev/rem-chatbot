import marinaImg from '../assets/images/prop_marina_apt_1798701301701.jpg'
import jvcAptImg from '../assets/images/prop_jvc_apt_1798701301217.jpg'
import jvcTownhouseImg from '../assets/images/prop_jvc_townhouse_1798701301546.jpg'
import downtownImg from '../assets/images/prop_downtown_apt_1798701301487.jpg'
import ranchesImg from '../assets/images/prop_ranches_villa_1798701302212.jpg'
import businessBayImg from '../assets/images/prop_business_bay_studio_1798701301310.jpg'
import type { IntentPlan } from '../mock/intents'
import type { WidgetLang } from '../types'

export interface Property {
  id: string
  title: string
  area: string
  city: string
  type: 'apartment' | 'villa' | 'townhouse'
  price: number
  beds: number
  size: string
  image: string
  imageAlt: string
}

export interface PropertyMatch {
  property: Property
  score: number
}

// Sample listings and generated architectural sample photos for this frontend demo.
export const PROPERTIES: Property[] = [
  {
    id: 'p1',
    title: 'Marina View Apartment',
    area: 'Dubai Marina',
    city: 'Dubai',
    type: 'apartment',
    price: 2_100_000,
    beds: 2,
    size: '1,250 sq ft',
    image: marinaImg,
    imageAlt: 'Bright modern living room overlooking Dubai Marina yachts and skyline',
  },
  {
    id: 'p2',
    title: 'Garden Court Apartment',
    area: 'Jumeirah Village Circle',
    city: 'Dubai',
    type: 'apartment',
    price: 950_000,
    beds: 1,
    size: '780 sq ft',
    image: jvcAptImg,
    imageAlt: 'Contemporary 1-bedroom apartment opening onto a sunlit garden balcony',
  },
  {
    id: 'p3',
    title: 'Family Townhouse',
    area: 'Jumeirah Village Circle',
    city: 'Dubai',
    type: 'townhouse',
    price: 2_600_000,
    beds: 3,
    size: '2,400 sq ft',
    image: jvcTownhouseImg,
    imageAlt: 'Modern white and wood Dubai townhouse with shaded terrace and garden',
  },
  {
    id: 'p4',
    title: 'Skyline Residence',
    area: 'Downtown Dubai',
    city: 'Dubai',
    type: 'apartment',
    price: 3_800_000,
    beds: 3,
    size: '1,900 sq ft',
    image: downtownImg,
    imageAlt: 'High-rise living room with panoramic Downtown Dubai sunset views',
  },
  {
    id: 'p5',
    title: 'Ranch Villa',
    area: 'Arabian Ranches',
    city: 'Dubai',
    type: 'villa',
    price: 5_400_000,
    beds: 4,
    size: '3,600 sq ft',
    image: ranchesImg,
    imageAlt: 'Spacious Dubai villa with private swimming pool and palm-lined patio',
  },
  {
    id: 'p6',
    title: 'Canal Studio',
    area: 'Business Bay',
    city: 'Dubai',
    type: 'apartment',
    price: 820_000,
    beds: 0,
    size: '450 sq ft',
    image: businessBayImg,
    imageAlt: 'Sleek studio apartment overlooking the Business Bay canal',
  },
]

// The website sends this event to open the chat with a question ready to send.
export const ASK_EVENT = 'rem-chat-ask'

export function findProperty(id: string): Property | undefined {
  return PROPERTIES.find((item) => item.id === id)
}

export function formatPrice(price: number): string {
  if (price >= 1_000_000) return `AED ${Number((price / 1_000_000).toFixed(2))}M`
  return `AED ${Math.round(price / 1000)}K`
}

const AREAS: Array<[RegExp, string]> = [
  [/marina|مرینہ/, 'Dubai Marina'],
  [/jvc|jumeirah village/, 'Jumeirah Village Circle'],
  [/downtown/, 'Downtown Dubai'],
  [/arabian ranches|ranches/, 'Arabian Ranches'],
  [/business bay/, 'Business Bay'],
]

function readPreferences(text: string) {
  const value = text.toLowerCase().replaceAll(',', '')
  const beds = value.match(/(\d+)\s*-?\s*(?:bed|br\b|بیڈ)/)
  const budget = value.match(/(\d+(?:\.\d+)?)\s*(million|m\b|k\b|ملین)/)
  const full = value.match(/(?:aed|under|budget)\s*(\d{5,})/)
  const type = /\bvillas?\b|ولا/.test(value)
    ? 'villa'
    : /townhouse/.test(value)
      ? 'townhouse'
      : /flat|apartment|studio|فلیٹ|اپارٹمنٹ/.test(value)
        ? 'apartment'
        : null
  return {
    beds: beds ? Number(beds[1]) : /studio/.test(value) ? 0 : null,
    budget: budget
      ? Number(budget[1]) * (budget[2] === 'k' ? 1000 : 1_000_000)
      : full
        ? Number(full[1])
        : null,
    type,
    area: AREAS.find(([pattern]) => pattern.test(value))?.[1] ?? null,
  }
}

export function rankProperties(text: string): PropertyMatch[] {
  const want = readPreferences(text)
  return PROPERTIES.map((property) => {
    let score = 98
    if (want.area && property.area !== want.area) score -= 25
    if (want.type && property.type !== want.type) score -= 35
    if (want.beds != null) score -= Math.abs(property.beds - want.beds) * 12
    if (want.budget && property.price > want.budget) {
      score -= Math.min(45, Math.round((property.price / want.budget - 1) * 100) + 5)
    }
    return { property, score: Math.max(5, score) }
  }).sort((a, b) => b.score - a.score)
}

export function matchFromText(text: string): PropertyMatch[] | null {
  const looksLikeSearch =
    /\b(house|houses|home|homes|flat|flats|apartment|apartments|studio|townhouse|villa|villas|property|properties|bedroom|bed|beds|marina|jvc|downtown|ranches)\b|business bay|گھر|فلیٹ|اپارٹمنٹ|ولا|مکان/i.test(
      text,
    )
  if (!looksLikeSearch) return null
  if (Object.values(readPreferences(text)).every((value) => value == null)) return null
  const ranked = rankProperties(text)
  const good = ranked.filter((item) => item.score >= 55)
  return (good.length ? good : ranked).slice(0, 3)
}

export function propertyPlan(matches: PropertyMatch[], lang: WidgetLang): IntentPlan {
  const best = matches[0]
  const urdu = lang === 'ur'
  return {
    intent: 'general',
    steps: urdu
      ? ['آپ کی ضرورت سمجھ رہے ہیں', 'لسٹنگز تلاش کر رہے ہیں', 'بہترین میچ ترتیب دے رہے ہیں']
      : ['Understanding your requirements', 'Searching listings', 'Ranking the best matches'],
    reply: urdu
      ? `آپ کے لیے ${matches.length} آپشن ملے ہیں۔ سب سے قریبی میچ ${best.property.title} ہے (${best.score}%)۔ وزٹ بک کرنے کے لیے کارڈ پر بٹن دبائیں۔`
      : `I found ${matches.length} ${matches.length === 1 ? 'option' : 'options'} for you. The closest is ${best.property.title} in ${best.property.area} (${best.score}% match). Tap a card to book a site visit.`,
    summaryHint: `Looking for property. Best match: ${best.property.title}, ${best.property.area}.`,
    suggestedReplies: urdu
      ? [`کیا میں ${best.property.title} کا وزٹ رکھ دوں؟`, 'آپ کا بجٹ کتنا ہے؟']
      : [`Shall I arrange a visit to the ${best.property.title}?`, 'What budget should I keep in mind?'],
    nextStage: 'qualified',
    nextScore: 'hot',
  }
}
