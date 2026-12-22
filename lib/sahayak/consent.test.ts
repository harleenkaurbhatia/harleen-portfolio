import { test } from "node:test";
import assert from "node:assert/strict";
import { isYes, ConsentGate } from "./consent.ts";

test("clear yes in Hindi, Hinglish and English", () => {
  for (const a of ["haan", "haan ji kar do", "हाँ", "ok book karo", "yes please", "kar do na"]) assert.ok(isYes(a), a);
});

test("any no beats any yes", () => {
  for (const a of ["mat karo", "theek nahi hai", "not ok", "नहीं", "haan lekin pehle time badlo", "kitna hai?", "rehne do", "", "na"])
    assert.ok(!isYes(a), a);
});

test("commit buttons stay locked until a yes to a commit question", () => {
  const g = new ConsentGate();
  assert.match(g.check("Book Mini ₹182") ?? "", /Blocked/);
  g.onAnswer("Mini cab ₹182 mein mil rahi hai. Book kar doon?", "haan");
  assert.equal(g.check("Book Mini ₹182"), null);
  assert.match(g.check("Book Mini ₹182") ?? "", /Blocked/, "a yes works once");
});

test("a no unlocks nothing", () => {
  const g = new ConsentGate();
  g.onAnswer("Book kar doon? ₹182", "mat karo");
  assert.match(g.check("Book Mini ₹182") ?? "", /Blocked/);
});

test("an amount not read out stays blocked", () => {
  const g = new ConsentGate();
  g.onAnswer("Cab book kar doon?", "haan");
  assert.match(g.check("Book Premium ₹389") ?? "", /389/);
});

test("a yes to a non-commit question unlocks nothing", () => {
  const g = new ConsentGate();
  g.onAnswer("Kaunsa hospital, DMC?", "haan");
  assert.match(g.check("Submit proposal") ?? "", /Blocked/);
});

test("ordinary buttons need no consent", () => {
  const g = new ConsentGate();
  // A ride card is only a choice; the Book button is what commits.
  for (const b of ["Next", "Continue", "Dayanand Medical College Hospital (DMC)", "Mini ₹182"]) assert.equal(g.check(b), null, b);
});
