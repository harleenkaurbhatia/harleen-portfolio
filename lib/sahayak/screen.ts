/**
 * The browser version of the Android app's ScreenReader and PhoneActions: turns a practice app's page into the
 * numbered element list Claude reads, and carries out taps and typing on it.
 */

let nextId = 1;

function visible(el: Element): boolean {
  const h = el as HTMLElement;
  if (h.closest(".hide")) return false;
  const r = h.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

function labelOf(el: Element, doc: Document): string {
  const h = el as HTMLInputElement;
  if (h.id) {
    const l = doc.querySelector(`label[for="${h.id}"]`);
    if (l) return l.textContent!.trim();
  }
  const wrap = el.closest("label");
  if (wrap) return wrap.textContent!.trim();
  return (h.getAttribute("aria-label") ?? h.placeholder ?? h.textContent ?? "").trim();
}

const idOf = (el: Element) => {
  const h = el as HTMLElement;
  if (!h.dataset.sid) h.dataset.sid = String(nextId++);
  return h.dataset.sid;
};

/** The screen as Claude sees it. Element ids stay the same while an element stays on screen. */
export function readScreen(doc: Document | null, appName: string | null, notification: string | null): string {
  const lines: string[] = [];
  if (notification) lines.push(`Notification: ${notification}`);
  if (!doc) {
    lines.push("Home screen. Apps: insurance (Suraksha Health), pension (Pension Portal), cab (ChaloCab). Use open_app.");
    return lines.join("\n");
  }
  lines.push(`App: ${appName}`);
  const interactive = "input, select, button, [role=button], a[href]";
  for (const el of Array.from(doc.body.querySelectorAll("h1, h2, p, " + interactive))) {
    if (!visible(el)) continue;
    const tag = el.tagName.toLowerCase();
    if (/^(h1|h2|p)$/.test(tag)) {
      const t = el.textContent!.trim();
      if (t) lines.push(tag === "p" && el.classList.contains("err") ? `Error: ${t}` : t);
      continue;
    }
    const id = idOf(el);
    if (tag === "input") {
      const i = el as HTMLInputElement;
      if (i.type === "checkbox" || i.type === "radio") lines.push(`[${id}] ${i.type} "${labelOf(el, doc)}" ${i.checked ? "(checked)" : "(not checked)"}`);
      else if (i.type === "password") lines.push(`[${id}] password field "${labelOf(el, doc)}" ${i.value ? "(filled by the parent)" : "(empty: the parent must type it)"}`);
      else lines.push(`[${id}] text field "${labelOf(el, doc)}" = "${i.value}"`);
    } else if (tag === "select") {
      const s = el as HTMLSelectElement;
      const options = Array.from(s.options).map((o) => o.text).join(" | ");
      lines.push(`[${id}] dropdown "${labelOf(el, doc)}" = "${s.selectedOptions[0]?.text ?? ""}" (options: ${options})`);
    } else {
      lines.push(`[${id}] button "${el.textContent!.trim()}"`);
    }
  }
  return lines.join("\n");
}

export function find(doc: Document | null, id: number): HTMLElement | null {
  const el = doc?.querySelector<HTMLElement>(`[data-sid="${id}"]`) ?? null;
  return el && visible(el) ? el : null;
}

export function labelFor(doc: Document, el: HTMLElement): string {
  return el.tagName === "INPUT" || el.tagName === "SELECT" ? labelOf(el, doc) : el.textContent!.trim();
}

/** Briefly ring the element so a visitor can follow what Sahayak touches. */
export function highlight(el: HTMLElement) {
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  const before = el.style.outline;
  el.style.outline = "3px solid #f59e0b";
  el.style.outlineOffset = "2px";
  setTimeout(() => (el.style.outline = before), 900);
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function setValue(el: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

/** Types a few characters at a time, so it looks like typing without being slow. */
export async function typeInto(el: HTMLInputElement, text: string) {
  setValue(el, "");
  for (let i = 0; i < text.length; i += 3) {
    setValue(el, text.slice(0, i + 3));
    await sleep(25);
  }
}

export function chooseOption(el: HTMLSelectElement, option: string): boolean {
  const want = option.trim().toLowerCase();
  const match = Array.from(el.options).find((o) => o.text.trim().toLowerCase() === want) ??
    Array.from(el.options).find((o) => o.text.toLowerCase().includes(want) && o.value);
  if (!match) return false;
  setValue(el, match.value);
  return true;
}

/** Wait until the page stops changing (or a cap), instead of a fixed sleep. */
export function settle(doc: Document | null, quietMs = 300, capMs = 2500): Promise<void> {
  if (!doc) return sleep(300).then(() => undefined);
  return new Promise((resolve) => {
    let quiet: ReturnType<typeof setTimeout>;
    const done = () => { observer.disconnect(); clearTimeout(cap); resolve(); };
    const observer = new MutationObserver(() => { clearTimeout(quiet); quiet = setTimeout(done, quietMs); });
    observer.observe(doc.body, { subtree: true, childList: true, attributes: true, characterData: true });
    quiet = setTimeout(done, quietMs);
    const cap = setTimeout(done, capMs);
  });
}
