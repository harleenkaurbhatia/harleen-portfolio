import { test } from "node:test";
import assert from "node:assert/strict";
import { checkMessages, LIMITS } from "./brain.ts";

const user = (t: string) => ({ role: "user", content: t });
const bot = { role: "assistant", content: [{ type: "tool_use", id: "a", name: "say", input: { text: "ji" } }] };

test("a normal demo conversation passes", () => {
  assert.equal(checkMessages([user("cab book karo"), bot, { role: "user", content: [{ type: "tool_result", tool_use_id: "a", content: "ok" }] }]), null);
});
test("images are refused, so the endpoint can't be used for anything else", () => {
  assert.ok(checkMessages([{ role: "user", content: [{ type: "image", source: {} }] }]));
});
test("wrong order, empty and oversized conversations are refused", () => {
  assert.ok(checkMessages([]));
  assert.ok(checkMessages([bot]));
  assert.ok(checkMessages([user("x".repeat(LIMITS.maxChars + 1))]));
  assert.ok(checkMessages(Array.from({ length: LIMITS.maxMessages + 1 }, (_, i) => (i % 2 ? bot : user("a")))));
});
