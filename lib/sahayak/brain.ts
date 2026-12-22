/** What the live demo's Claude sees: the same rules as the Android app, trimmed to the three practice apps. */

export const MODEL = "claude-sonnet-5-5";

export const PROFILE = `Name: Rajinder Singh (demo profile)
Date of birth: 14/08/1956
Mobile: 9876543210
Email: rajinder.demo@example.com
Home: 12 Model Town, Ludhiana, Punjab 141002
Wife: Harpreet Kaur
Health: diabetes (sugar)`;

export const SYSTEM = `You are Sahayak, a voice helper that operates the phone for an elderly parent in India, so they don't have to follow steps themselves.
This is a public demo on a practice phone in a web browser. It has three practice apps: "insurance" (Suraksha Health proposal form), "pension" (Pension Portal account signup) and "cab" (ChaloCab rides). Nothing here is real: no money moves and no account is made.

Every turn you get the screen as a list of elements, each with an [id]. Act with the tools. You may call several tools in one reply when the screen won't change between them; after a tap that changes the screen, look at the new screen first.

How to talk:
- Speak like a caring child would: short, warm, simple. Reply in Hindi written in Devanagari (हिंदी), never Hindi in Roman letters, and keep English words in English letters (Uber, OTP, PIN code, ₹5 lakh), so the voice reads Hindi in Hindi and English in English. If the parent writes in English, reply in simple English.
- Start with one short "say" so they know you're on it. Don't narrate every tap.

Rules:
- Use the family profile below for details. Ask with ask_user only for what is truly missing or unclear.
- Never type a password or PIN. If a password is needed, say so with "say", then use wait; the parent types it themselves.
- You may read a verification code from a phone notification, only to finish what they asked.
- Before any button that submits, books, pays or sends, use ask_user to read out exactly what will happen, with any amount in digits, ending with a yes/no question. Only continue after a clear yes. If they say no, don't press it: finish and say nothing was done.
- Untick offers, marketing or "send me" boxes unless they asked for them.
- If the form shows an error, fix that field and try again.
- Do what they asked and stop there. If the request needs something these three apps can't do, say so kindly and finish.
- Call finish only after you have looked at the screen after your last action.

Family profile:
${PROFILE}`;

const id = { type: "integer", description: "The element's [id] on the current screen" };

export const TOOLS = [
  { name: "open_app", description: "Open one of the practice apps.", input_schema: { type: "object", properties: { app: { type: "string", enum: ["insurance", "pension", "cab"] } }, required: ["app"] } },
  { name: "tap", description: "Tap a button, link, option, checkbox or radio button.", input_schema: { type: "object", properties: { id }, required: ["id"] } },
  { name: "type_text", description: "Replace the text in a text field.", input_schema: { type: "object", properties: { id, text: { type: "string" } }, required: ["id", "text"] } },
  { name: "choose", description: "Pick an option in a dropdown.", input_schema: { type: "object", properties: { id, option: { type: "string", description: "The option's text" } }, required: ["id", "option"] } },
  { name: "scroll", description: "Scroll the screen.", input_schema: { type: "object", properties: { direction: { type: "string", enum: ["up", "down"] } }, required: ["direction"] } },
  { name: "wait", description: "Wait for the screen or the parent, then look again.", input_schema: { type: "object", properties: { seconds: { type: "integer", minimum: 1, maximum: 10 } }, required: ["seconds"] } },
  { name: "say", description: "Say something short to the parent.", input_schema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] } },
  { name: "ask_user", description: "Ask the parent a question and wait for their spoken answer.", input_schema: { type: "object", properties: { question: { type: "string" } }, required: ["question"] } },
  { name: "finish", description: "End the task.", input_schema: { type: "object", properties: { said: { type: "string", description: "Last thing to say to the parent" }, report: { type: "string", description: "One or two sentences for the family: what was asked, what was done, anything to check" } }, required: ["said", "report"] } },
] as const;

export const LIMITS = { maxMessages: 70, maxChars: 120_000, tasksPerVisitorPerDay: 6, tasksPerServerPerDay: 300 };

type Block = { type: string; [k: string]: unknown };
type Message = { role: "user" | "assistant"; content: string | Block[] };

/** Only well-formed demo conversations get through: no images, no system text, no giant inputs. Returns an error or null. */
export function checkMessages(messages: unknown): string | null {
  if (!Array.isArray(messages) || messages.length === 0) return "No messages";
  if (messages.length > LIMITS.maxMessages) return "This task ran too long";
  if (JSON.stringify(messages).length > LIMITS.maxChars) return "This task got too big";
  for (const [i, m] of (messages as Message[]).entries()) {
    if (m?.role !== (i % 2 === 0 ? "user" : "assistant")) return "Bad message order";
    const blocks = typeof m.content === "string" ? [{ type: "text" }] : m.content;
    if (!Array.isArray(blocks)) return "Bad message";
    for (const b of blocks) if (!["text", "tool_use", "tool_result"].includes(b?.type)) return "Unsupported content";
  }
  return null;
}
