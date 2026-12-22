/**
 * Did the parent really agree? A port of the Android app's Consent.kt, so the browser demo keeps the same rules.
 * Everything leans towards "no": a wrong "no" costs one more question, a wrong "yes" can cost money.
 */

const DIGITS: Record<string, string> = {};
for (let i = 0; i < 10; i++) {
  DIGITS[String.fromCharCode(0x0966 + i)] = String(i); // Devanagari
  DIGITS[String.fromCharCode(0x0a66 + i)] = String(i); // Gurmukhi
}

/** Lowercase, Indic digits to 0-9, nukta dropped and nasal marks unified, so spellings compare equal. */
function normalize(s: string): string {
  return s
    .normalize("NFD")
    .toLowerCase()
    .replace(/\u093C|\u0A3C/g, "")
    .replace(/\u0901/g, "\u0902")
    .replace(/[\u0966-\u096F\u0A66-\u0A6F]/g, (d) => DIGITS[d])
    .replace(/(?<=\d),(?=\d)/g, "");
}

const words = (s: string) => normalize(s).replace(/['’]/g, "").match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const norm = (...s: string[]) => new Set(s.map(normalize));
const plain = (n: string) => String(Number(n));
const numbers = (s: string) => new Set((s.match(/\d+(\.\d+)?/g) ?? []).map(plain));
const amounts = (s: string) => [...s.matchAll(/(?:₹|\brs\.?|\binr)\s*(\d+(?:\.\d+)?)/g)].map((m) => plain(m[1]));

const YES = norm("yes", "yeah", "yep", "haan", "han", "haa", "ha", "haanji", "ok", "okay", "theek", "thik", "sahi", "karo", "kardo",
  "sure", "bilkul", "हाँ", "हा", "हांजी", "ठीक", "सही", "करो", "बिल्कुल", "ओके", "यस", "ਹਾਂ", "ਹਾਂਜੀ", "ਠੀਕ", "ਕਰੋ");
const YES_PHRASES = norm("kar do", "kar dijiye", "kar dein", "bhej do", "bhej dijiye", "कर दो", "कर दीजिए", "कर दीजिये",
  "भेज दो", "भेज दीजिए", "ਕਰ ਦਿਓ", "ਕਰ ਦੋ", "ਭੇਜ ਦਿਓ");
/** Refusals, plus questions and conditions ("yes but change the time"), which need another round, not a tap. */
const BLOCKERS = norm("no", "not", "nope", "nah", "na", "naa", "nahi", "nahin", "nai", "mat", "dont", "never", "cancel", "stop", "wait",
  "ruko", "rukiye", "ruk", "chhodo", "chodo", "galat", "wrong", "नहीं", "नही", "ना", "न", "मत", "रुको", "रुकिए", "रुक", "छोड़ो", "गलत", "कैंसल", "कैंसिल",
  "ਨਹੀਂ", "ਨਹੀ", "ਨਾ", "ਮਤ", "ਰੁਕੋ", "ਗਲਤ",
  "kya", "kyun", "kyu", "kitna", "kitne", "kitni", "kaun", "what", "why", "who", "which", "how", "क्या", "क्यों", "कितना", "कितने", "कितनी", "कौन", "ਕੀ", "ਕਿੰਨੇ",
  "lekin", "magar", "but", "pehle", "badal", "badlo", "change", "instead", "लेकिन", "मगर", "पहले", "बदल", "बदलो", "ਪਰ", "ਪਹਿਲਾਂ");
const BLOCKER_PHRASES = norm("rehne do", "band karo", "रहने दो", "बंद करो", "ਰਹਿਣ ਦਿਓ");
const EMPHATIC_NA = norm("na", "ना");
const BEFORE_EMPHATIC_NA = norm("do", "haan", "han", "दो", "हाँ");

const alt = (...s: string[]) => [...norm(...s)].join("|");
const COMMIT_LABEL = new RegExp(
  String.raw`\b(pay|send|transfer|book|buy|order now|place order|checkout|submit|request|confirm|proceed to pay|pay now)\b|` +
    alt("भेजें", "भेजो", "भुगतान", "पैसे भेज", "बुक करें", "ऑर्डर करें", "जमा करें", "सबमिट", "पुष्टि", "खरीदें", "ਭੇਜੋ", "ਭੁਗਤਾਨ", "ਬੁੱਕ", "ਜਮ੍ਹਾਂ ਕਰੋ"));
const COMMIT_QUESTION = new RegExp(
  String.raw`\b(pay|payment|send|transfer|book|booking|buy|order|submit|request|confirm|bhej\w*|jama|kharid\w*)\b|` +
    alt("भेज", "भुगतान", "पेमेंट", "पे कर", "बुक", "ऑर्डर", "आर्डर", "जमा", "सबमिट", "खरीद", "कन्फर्म", "ट्रांसफर",
      "ਭੇਜ", "ਭੁਗਤਾਨ", "ਪੇਮੈਂਟ", "ਬੁੱਕ", "ਆਰਡਰ", "ਜਮ੍ਹਾ", "ਸਬਮਿਟ", "ਖਰੀਦ"));
const ONLY_AMOUNT = /^(₹|rs\.?|inr)\s*\d+(\.\d+)?$/;

export function isYes(answer: string | null | undefined): boolean {
  const all = words(answer ?? "");
  // "haan na" / "kar do na" is an emphatic yes; any other "na" is a no.
  const said = all.filter((w, i) => !(EMPHATIC_NA.has(w) && i > 0 && BEFORE_EMPHATIC_NA.has(all[i - 1])));
  const phrase = ` ${said.join(" ")} `;
  if (said.some((w) => BLOCKERS.has(w)) || [...BLOCKER_PHRASES].some((p) => phrase.includes(` ${p} `))) return false;
  return said.some((w) => YES.has(w)) || [...YES_PHRASES].some((p) => phrase.includes(` ${p} `));
}

/**
 * Buttons that can't be undone (pay, send, book, submit) stay locked until the parent says yes to a question
 * about exactly that. One yes opens one button, and only if any amount on it was in the question.
 */
export class ConsentGate {
  private agreedTo: string | null = null;

  onAnswer(question: string, answer: string | null | undefined) {
    this.agreedTo = isYes(answer) && COMMIT_QUESTION.test(normalize(question)) ? question : null;
  }

  /** Null when the button may be pressed, otherwise the reason it is blocked (written for the model). */
  check(label: string): string | null {
    const text = normalize(label);
    if (!COMMIT_LABEL.test(text) && !ONLY_AMOUNT.test(text.trim())) return null;
    const question = this.agreedTo;
    if (!question)
      return "Blocked: this button sends, pays, books or submits something. First use ask_user to read out exactly what will happen, " +
        "naming the action (send, pay, book, submit), the recipient, date or message text, and any amount in digits. Continue only after a yes.";
    this.agreedTo = null;
    const read = numbers(normalize(question));
    const unread = amounts(text).filter((a) => !read.has(a));
    if (unread.length)
      return `Blocked: the button says ₹${unread[0]} but that amount was not in your question. Use ask_user again with the exact amount in digits.`;
    return null;
  }
}
