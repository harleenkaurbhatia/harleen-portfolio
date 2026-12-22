import { checkMessages, LIMITS, MODEL, SYSTEM, TOOLS } from "@/lib/sahayak/brain";

// One Claude call per agent step. The key stays on the server; the prompt, tools and model are fixed here.
// Counters live in memory, so they are a soft limit per server instance: the hard limit is the spend cap in the Claude Console.
const perVisitor = new Map<string, number>();
let day = new Date().toDateString();
let today = 0;

function newDay() {
  const d = new Date().toDateString();
  if (d !== day) {
    day = d;
    today = 0;
    perVisitor.clear();
  }
}

export async function POST(request: Request) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return Response.json({ error: "offline" }, { status: 503 });

  let body: { messages?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Bad request" }, { status: 400 });
  }
  const problem = checkMessages(body.messages);
  if (problem) return Response.json({ error: problem }, { status: 400 });

  // A new task starts with a single message; only that counts against the limits.
  const messages = body.messages as unknown[];
  if (messages.length === 1) {
    newDay();
    const visitor = (request.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim();
    const used = perVisitor.get(visitor) ?? 0;
    if (used >= LIMITS.tasksPerVisitorPerDay || today >= LIMITS.tasksPerServerPerDay)
      return Response.json({ error: "limit" }, { status: 429 });
    perVisitor.set(visitor, used + 1);
    today++;
  }

  // SAHAYAK_API_URL only exists to point local tests at a stand-in; production uses the real API.
  const res = await fetch(`${process.env.SAHAYAK_API_URL ?? "https://api.anthropic.com"}/v1/messages`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: MODEL, max_tokens: 1024, cache_control: { type: "ephemeral" }, system: SYSTEM, tools: TOOLS, messages }),
  });
  if (!res.ok) {
    console.error("sahayak demo:", res.status, (await res.text()).slice(0, 300));
    return Response.json({ error: res.status === 429 ? "busy" : "brain" }, { status: 502 });
  }
  const data = await res.json();
  return Response.json({ content: data.content, stop_reason: data.stop_reason });
}
