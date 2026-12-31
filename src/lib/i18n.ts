import type { WidgetLang } from '../types'

export const URDU_GREETING =
  'السلام علیکم۔ میں گھر تلاش کرنے، قیمت بتانے، یا وزٹ بک کرنے میں مدد کر سکتا ہوں۔ آپ کو کون سا علاقہ پسند ہے؟'

const en = {
  openChat: 'Open chat',
  openChatUnread: (count: number) => `Open chat, ${count} unread messages`,
  closeChat: 'Close chat',
  usuallyWait: 'Usually replies in a few seconds',
  working: 'Working on your question',
  teammateTalking: 'A teammate is talking with you now',
  teammateBanner: (name: string) => `${name} from our team is talking with you now.`,
  welcome: (company: string) => `Welcome to ${company}`,
  yourName: 'Your name',
  email: 'Email',
  phone: 'Phone',
  optional: 'optional',
  startChat: 'Start chat',
  captureTitle: 'Share your details',
  captureHint: 'This helps our team follow up with the right homes.',
  saveDetails: 'Save details',
  skipDetails: 'Skip for now',
  talkHuman: 'Talk to a human',
  sendToAdminNow: 'Send request to admin now',
  humanRequestSent: 'Request sent to admin · waiting for a teammate',
  requestSentBanner: 'Your request has been sent to our admin. A team member will join and take over shortly.',
  writeMessage: 'Write a message',
  send: 'Send message',
  ratingTitle: 'How was this chat?',
  ratingHint: 'Your rating helps the team improve support.',
  ratingComment: 'Optional comment',
  sendRating: 'Send rating',
  botWorking: 'REM Assist is working',
  typing: (name: string) => `${name} is typing...`,
  language: 'Language',
  english: 'EN',
  urdu: 'اردو',
  attach: 'Attach file',
  emoji: 'Emoji',
  reply: 'Reply',
  cancelReply: 'Cancel reply',
  dropFile: 'Drop a file here',
  fileTooBig: 'Files must be 2 MB or smaller.',
  offline: 'Our team is offline right now. Leave a message and we will reply in office hours.',
  proactive: 'Need help finding a home?',
  download: 'Download',
  beds: (count: number) => `${count} ${count === 1 ? 'bed' : 'beds'}`,
  bookVisit: 'Book a visit',
  visitRequested: 'Visit requested',
  slots: {} as Record<string, string>,
  quick: [
    'Show me 2 bed apartments in Dubai Marina',
    'What are your prices?',
    'I want to book a site visit',
    'How does buying a home work?',
    'I want to talk to a person',
  ],
}

const ur: typeof en = {
  openChat: 'چیٹ کھولیں',
  openChatUnread: (count: number) => `چیٹ کھولیں، ${count} نئے پیغام`,
  closeChat: 'چیٹ بند کریں',
  usuallyWait: 'عام طور پر چند سیکنڈ میں جواب ملتا ہے',
  working: 'آپ کے سوال پر کام ہو رہا ہے',
  teammateTalking: 'اب ہماری ٹیم کا فرد آپ سے بات کر رہا ہے',
  teammateBanner: (name: string) => `${name} ہماری ٹیم سے اب آپ سے بات کر رہے ہیں۔`,
  welcome: (company: string) => `${company} میں خوش آمدید`,
  yourName: 'آپ کا نام',
  email: 'ای میل',
  phone: 'فون',
  optional: 'اختیاری',
  startChat: 'چیٹ شروع کریں',
  captureTitle: 'اپنی تفصیل شیئر کریں',
  captureHint: 'اس سے ہماری ٹیم صحیح گھروں کے ساتھ رابطہ کر سکے گی۔',
  saveDetails: 'تفصیل محفوظ کریں',
  skipDetails: 'ابھی چھوڑ دیں',
  talkHuman: 'کسی شخص سے بات کریں',
  sendToAdminNow: 'ابھی ایڈمن کو درخواست بھیجیں',
  humanRequestSent: 'ایڈمن کو درخواست بھیج دی گئی ہے · ٹیم کے فرد کا انتظار ہے',
  requestSentBanner: 'آپ کی درخواست ہمارے ایڈمن کو بھیج دی گئی ہے۔ ٹیم کا فرد جلد شامل ہو کر بات سنبھال لے گا۔',
  writeMessage: 'پیغام لکھیں',
  send: 'پیغام بھیجیں',
  ratingTitle: 'یہ چیٹ کیسی رہی؟',
  ratingHint: 'آپ کی ریٹنگ سپورٹ بہتر بنانے میں مدد کرتی ہے۔',
  ratingComment: 'اختیاری تبصرہ',
  sendRating: 'ریٹنگ بھیجیں',
  botWorking: 'REM Assist کام کر رہا ہے',
  typing: (name: string) => `${name} لکھ رہے ہیں...`,
  language: 'زبان',
  english: 'EN',
  urdu: 'اردو',
  attach: 'فائل منسلک کریں',
  emoji: 'ایموجی',
  reply: 'جواب دیں',
  cancelReply: 'جواب منسوخ کریں',
  dropFile: 'فائل یہاں چھوڑیں',
  fileTooBig: 'فائل 2 MB سے چھوٹی ہونی چاہیے۔',
  offline: 'ہماری ٹیم ابھی آف لائن ہے۔ پیغام چھوڑ دیں، ہم دفتری اوقات میں جواب دیں گے۔',
  proactive: 'گھر تلاش کرنے میں مدد چاہیے؟',
  download: 'ڈاؤن لوڈ',
  beds: (count: number) => `${count} بیڈ`,
  bookVisit: 'وزٹ بک کریں',
  visitRequested: 'وزٹ کی درخواست بھیج دی گئی',
  slots: {
    'Tomorrow 11:00': 'کل 11:00',
    'Tomorrow 16:00': 'کل 16:00',
    'Saturday 12:00': 'ہفتہ 12:00',
  },
  quick: [
    'مجھے دبئی مرینہ میں 2 بیڈ فلیٹ دکھائیں',
    'آپ کی قیمتیں کیا ہیں؟',
    'مجھے گھر کا وزٹ بک کرنا ہے',
    'گھر خریدنے کا طریقہ کیا ہے؟',
    'میں کسی شخص سے بات کرنا چاہتا ہوں',
  ],
}

export function t(lang: WidgetLang) {
  return lang === 'ur' ? ur : en
}

// Old key name, kept so returning visitors keep their language.
export const LANG_KEY = 'lumen-widget-lang'

export function readLang(): WidgetLang {
  const value = localStorage.getItem(LANG_KEY)
  return value === 'ur' ? 'ur' : 'en'
}

export function saveLang(lang: WidgetLang) {
  localStorage.setItem(LANG_KEY, lang)
}
