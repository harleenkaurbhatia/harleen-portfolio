"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ConsentGate } from "@/lib/sahayak/consent";
import { PROFILE } from "@/lib/sahayak/brain";
import { chooseOption, find, highlight, labelFor, readScreen, settle, typeInto } from "@/lib/sahayak/screen";

type Block = { type: string; id?: string; name?: string; input?: Record<string, unknown>; text?: string };
type Message = { role: "user" | "assistant"; content: string | object[] };
type Line = { who: "parent" | "sahayak" | "action" | "result" | "error"; text: string };

const APPS: Record<string, { name: string; file: string; icon: string }> = {
  insurance: { name: "Suraksha Health", file: "insurance", icon: "🛡️" },
  pension: { name: "Pension Portal", file: "signup", icon: "🏛️" },
  cab: { name: "ChaloCab", file: "cab", icon: "🚕" },
};

const EXAMPLES = [
  "ये insurance का form भर दो और submit कर दो। पाँच लाख का cover, मुझे sugar है, nominee मेरी पत्नी हरप्रीत कौर।",
  "Pension Portal पे मेरा account बना दो। Username rajinder रखना, ना मिले तो कुछ और।",
  "DMC hospital जाना है, Mini cab book कर दो।",
  "Please fill this insurance form and submit it. Five lakh cover, I have diabetes, my wife Harpreet Kaur is the nominee.",
  "Book a Mini cab to DMC hospital.",
];

const OUTCOMES: Record<string, (d: Record<string, string>) => string> = {
  insurance_submitted: (d) => `The insurance page received the proposal: cover ${d.cover}, nominee ${d.nominee} (${d.relation}).`,
  account_created: (d) => `The Pension Portal created the account "${d.username}"${d.offers ? " with offers ticked" : ", offers unticked"}.`,
  cab_booked: (d) => `ChaloCab received the booking: ${d.ride} to ${d.dest} for ₹${d.fare}.`,
};

const MAX_STEPS = 20;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The most natural voice the browser has for a language: neural ("Natural", "Online") and Google voices first. */
function bestVoice(lang: string): SpeechSynthesisVoice | undefined {
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith(lang.slice(0, 2)));
  const score = (v: SpeechSynthesisVoice) =>
    (/natural|neural|online/i.test(v.name) ? 4 : 0) + (/google/i.test(v.name) ? 2 : 0) + (v.lang.toLowerCase().includes("in") ? 1 : 0);
  return voices.sort((a, b) => score(b) - score(a))[0];
}

function speak(text: string, on: boolean) {
  if (!on || typeof speechSynthesis === "undefined") return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  // Hindi in Devanagari goes to a Hindi voice, which also reads the English words in it naturally.
  u.lang = /[\u0900-\u097F]/.test(text) ? "hi-IN" : "en-IN";
  const voice = bestVoice(u.lang);
  if (voice) u.voice = voice;
  speechSynthesis.speak(u);
}

type Recognition = { lang: string; interimResults: boolean; start(): void; stop(): void; onresult: ((e: { results: { 0: { transcript: string } }[] }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

function recognizer(): Recognition | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const R = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!R) return null;
  const r = new R();
  r.lang = "hi-IN";
  r.interimResults = false;
  return r;
}

export default function TryLive() {
  const [app, setApp] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [question, setQuestion] = useState<string | null>(null);
  const [notification, setNotification] = useState<string | null>(null);
  const [caption, setCaption] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [sound, setSound] = useState(true);
  const [offline, setOffline] = useState<string | null>(null);

  const frame = useRef<HTMLIFrameElement>(null);
  const appRef = useRef<string | null>(null);
  const noteRef = useRef<string | null>(null);
  const answerRef = useRef<((a: string) => void) | null>(null);
  const stopRef = useRef(false);
  const loaded = useRef<(() => void) | null>(null);
  const soundRef = useRef(true);
  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

  const log = useCallback((who: Line["who"], text: string) => setLines((l) => [...l, { who, text }]), []);

  // The practice pages tell us what really happened, so the result shown never relies on the agent's word.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.data?.type !== "sahayak-event") return;
      const { event, data } = e.data as { event: string; data: Record<string, string> };
      if (event === "otp_requested") {
        const note = "SMS from PENSNP: 482913 is your Pension Portal verification code.";
        noteRef.current = note;
        setNotification(note);
      } else if (OUTCOMES[event]) log("result", OUTCOMES[event](data));
    };
    addEventListener("message", onMessage);
    return () => removeEventListener("message", onMessage);
  }, [log]);

  const doc = () => (appRef.current ? frame.current?.contentDocument ?? null : null);

  const openApp = (key: string | null) =>
    new Promise<void>((resolve) => {
      appRef.current = key;
      noteRef.current = null;
      setNotification(null);
      if (!key) {
        setApp(null);
        resolve();
        return;
      }
      loaded.current = resolve;
      setApp(key);
    });

  const screen = () => readScreen(doc(), appRef.current ? APPS[appRef.current].name : null, noteRef.current);

  const ask = (q: string) =>
    new Promise<string>((resolve) => {
      setQuestion(q);
      answerRef.current = (a) => {
        setQuestion(null);
        answerRef.current = null;
        resolve(a);
      };
    });

  async function run(task: string) {
    if (busy || !task.trim()) return;
    stopRef.current = false;
    setBusy(true);
    setLines([{ who: "parent", text: task }]);
    setCaption(null);
    setOffline(null);
    await openApp(null);
    const gate = new ConsentGate();
    const messages: Message[] = [{ role: "user", content: `The parent says: "${task}"\n\nScreen now:\n${screen()}` }];

    try {
      for (let step = 0; step < MAX_STEPS && !stopRef.current; step++) {
        const res = await fetch("/api/sahayak", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages }) });
        const data = await res.json().catch(() => ({ error: "brain" }));
        if (!res.ok) {
          setOffline(data.error ?? "brain");
          return;
        }
        const content = data.content as Block[];
        messages.push({ role: "assistant", content });
        const calls = content.filter((b) => b.type === "tool_use");
        if (!calls.length) {
          const said = content.find((b) => b.type === "text")?.text;
          if (said) log("sahayak", said);
          return;
        }
        const results: object[] = [];
        let finished = false;
        for (const call of calls) {
          const out = stopRef.current ? "Skipped: the parent pressed stop." : await act(call, gate);
          if (call.name === "finish") finished = true;
          results.push({ type: "tool_result", tool_use_id: call.id, content: out });
        }
        if (finished || stopRef.current) return;
        await settle(doc());
        messages.push({ role: "user", content: [...results, { type: "text", text: `Screen now:\n${screen()}` }] });
      }
      if (!stopRef.current) log("error", "Stopped after 20 steps.");
    } catch {
      setOffline("brain");
    } finally {
      if (stopRef.current) log("error", "Stopped by the parent.");
      setBusy(false);
      setQuestion(null);
    }
  }

  async function act(call: Block, gate: ConsentGate): Promise<string> {
    const input = call.input ?? {};
    const d = doc();
    const el = typeof input.id === "number" ? find(d, input.id) : null;
    const missing = `No element [${input.id}] on the screen now. Look at the current screen.`;
    switch (call.name) {
      case "open_app": {
        const key = String(input.app);
        if (!APPS[key]) return "No such app.";
        log("action", `Opens ${APPS[key].name}`);
        await openApp(key);
        return `Opened ${APPS[key].name}`;
      }
      case "tap": {
        if (!el || !d) return missing;
        const label = labelFor(d, el);
        const blocked = gate.check(label);
        if (blocked) {
          log("action", `Wanted to press "${label}", but it is locked until the parent says yes`);
          return blocked;
        }
        highlight(el);
        await sleep(350);
        log("action", `Taps "${label.slice(0, 60)}"`);
        el.click();
        return `Tapped [${input.id}]`;
      }
      case "type_text": {
        if (!el || !d || el.tagName !== "INPUT") return missing;
        if ((el as HTMLInputElement).type === "password") return "Refused: Sahayak never types passwords. Ask the parent to type it, then wait.";
        highlight(el);
        log("action", `Types "${input.text}" in ${labelFor(d, el)}`);
        await typeInto(el as HTMLInputElement, String(input.text ?? ""));
        return `Typed into [${input.id}]`;
      }
      case "choose": {
        if (!el || !d || el.tagName !== "SELECT") return missing;
        highlight(el);
        if (!chooseOption(el as HTMLSelectElement, String(input.option))) return `No option "${input.option}" in that dropdown.`;
        log("action", `Chooses "${input.option}" for ${labelFor(d, el)}`);
        return `Chose "${input.option}"`;
      }
      case "scroll":
        frame.current?.contentWindow?.scrollBy({ top: input.direction === "up" ? -400 : 400, behavior: "smooth" });
        await sleep(400);
        return "Scrolled";
      case "wait": {
        const s = Math.min(10, Math.max(1, Number(input.seconds) || 2));
        log("action", `Waits ${s} s`);
        await sleep(s * 1000);
        return "Waited";
      }
      case "say": {
        const t = String(input.text);
        log("sahayak", t);
        setCaption(t);
        speak(t, soundRef.current);
        return "Said it";
      }
      case "ask_user": {
        const q = String(input.question);
        log("sahayak", q);
        setCaption(q);
        speak(q, soundRef.current);
        const a = await ask(q);
        log("parent", a);
        gate.onAnswer(q, a);
        return `The parent answered: "${a}"`;
      }
      case "finish": {
        const said = String(input.said ?? "");
        if (said) {
          log("sahayak", said);
          setCaption(said);
          speak(said, soundRef.current);
        }
        log("result", `Report for the family: ${input.report}`);
        return "Finished";
      }
      default:
        return "Unknown tool";
    }
  }

  function listen(then: (t: string) => void) {
    const r = recognizer();
    if (!r) {
      log("error", "This browser can't listen. Type instead, or try Chrome.");
      return;
    }
    let heard = "";
    r.onresult = (e) => (heard = e.results[0][0].transcript);
    r.onerror = () => setListening(false);
    r.onend = () => {
      setListening(false);
      if (heard) then(heard);
    };
    setListening(true);
    r.start();
  }

  const submit = () => {
    const t = text.trim();
    if (!t) return;
    setText("");
    if (answerRef.current) answerRef.current(t);
    else run(t);
  };

  const mic = () => listen((heard) => (answerRef.current ? answerRef.current(heard) : run(heard)));

  return (
    <div className="try">
      <div className="try-phone" aria-label="Practice phone">
        <div className="try-status">
          <span>9:41</span>
          <span>{app ? APPS[app].name : "Practice phone"}</span>
        </div>
        {notification && <div className="try-note">💬 {notification}</div>}
        <div className="try-screen">
          {app ? (
            <iframe
              ref={frame}
              key={app}
              src={`/sahayak-practice/${APPS[app].file}.html`}
              title={APPS[app].name}
              onLoad={() => {
                loaded.current?.();
                loaded.current = null;
              }}
            />
          ) : (
            <div className="try-home">
              {Object.entries(APPS).map(([k, a]) => (
                <button key={k} className="try-app" onClick={() => !busy && openApp(k)} disabled={busy}>
                  <span>{a.icon}</span>
                  {a.name}
                </button>
              ))}
            </div>
          )}
          {caption && <div className="try-caption">🗣️ {caption}</div>}
        </div>
        <div className="try-bar">
          <button onClick={() => !busy && openApp(null)} disabled={busy} aria-label="Home">◯</button>
          <button className={`try-bubble ${busy ? "busy" : ""} ${listening ? "listening" : ""}`} onClick={busy ? () => (stopRef.current = true) : mic} aria-label={busy ? "Stop" : "Speak"}>
            {busy ? "■" : "🎤"}
          </button>
          <button onClick={() => setSound((s) => !s)} aria-label={sound ? "Mute" : "Unmute"}>{sound ? "🔊" : "🔇"}</button>
        </div>
      </div>

      <div className="try-side">
        {offline ? (
          <div className="try-offline">
            {offline === "offline" && <>The live demo is resting right now. Watch the recorded runs on the <Link href="/work/sahayak">project page</Link> instead.</>}
            {offline === "limit" && <>You&apos;ve used today&apos;s free tries. Thanks for testing it! The recorded runs are on the <Link href="/work/sahayak">project page</Link>.</>}
            {offline === "busy" && <>Lots of people are trying it right now. Please try again in a minute.</>}
            {!["offline", "limit", "busy"].includes(offline) && <>Something went wrong on the way to Claude. Please try again.</>}
          </div>
        ) : null}

        {question ? (
          <div className="try-ask">
            <p>{question}</p>
            <div className="try-row">
              <button className="btn btn-dark" onClick={() => answerRef.current?.("हाँ")}>हाँ</button>
              <button className="btn btn-line" onClick={() => answerRef.current?.("मत करो")}>मत करो</button>
              <button className="btn btn-line" onClick={mic}>🎤 Answer</button>
            </div>
          </div>
        ) : (
          !busy && (
            <div className="try-examples">
              <p className="try-label">Try one of these, or say your own</p>
              {EXAMPLES.map((e) => (
                <button key={e} className="try-example" onClick={() => run(e)}>“{e}”</button>
              ))}
            </div>
          )
        )}

        <form className="try-row try-input" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={question ? "Type the parent's answer" : "Or type what Papa would say"} />
          <button className="btn btn-dark" type="submit">{question ? "Answer" : "Go"}</button>
        </form>

        {lines.length > 0 && (
          <ol className="try-log" aria-live="polite">
            {lines.map((l, i) => (
              <li key={i} className={`try-${l.who}`}>{l.text}</li>
            ))}
          </ol>
        )}

        <details className="try-profile">
          <summary>Family profile Sahayak uses</summary>
          <pre>{PROFILE}</pre>
        </details>
      </div>
    </div>
  );
}
