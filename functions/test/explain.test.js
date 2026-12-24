import assert from "node:assert/strict";
import { test } from "node:test";
import { askGemini, buildPrompt, plainExplanation } from "../src/explain.js";

const result = {
  uid: "secret-uid", status: "waitlisted", score: 46, rank: 5, groupSize: 9, hostelType: "boys",
  cutoffScore: 51.5, waitlistPosition: 2, preferenceRank: null, kept: false, roomNumber: null,
  breakdown: [
    { key: "distance", points: 6, max: 30, confirmed: true },
    { key: "year", points: 20, max: 20, confirmed: true },
    { key: "medical", points: 0, max: 20, confirmed: false },
    { key: "income", points: 10, max: 20, confirmed: true },
    { key: "pastUsage", points: 10, max: 10, confirmed: true },
  ],
};

test("the plain explanation states score, rank, cutoff and unconfirmed claims", () => {
  const text = plainExplanation(result);
  for (const part of ["46 out of 100", "5 of 9", "51.5", "number 2", "did not confirm your medical need"]) {
    assert.ok(text.includes(part), `missing: ${part}`);
  }
});

test("the prompt carries no identity", () => {
  const prompt = buildPrompt({ ...result, name: "Asha", email: "asha@college.test", roomNumber: "B-204" });
  assert.doesNotMatch(prompt, /secret-uid|Asha|college\.test|B-204/);
});

test("Gemini: the key goes in a header, thoughts are dropped, failures throw", async () => {
  let seen;
  const ok = async (url, init) => {
    seen = { url, init };
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: "hmm", thought: true }, { text: "Hello." }] } }] }) };
  };
  assert.equal(await askGemini({ apiKey: "k", model: "m", result, fetchImpl: ok }), "Hello.");
  assert.ok(!seen.url.includes("key="));
  assert.equal(seen.init.headers["x-goog-api-key"], "k");
  await assert.rejects(askGemini({ apiKey: "k", model: "m", result, fetchImpl: async () => ({ ok: false, status: 429 }) }));
  await assert.rejects(askGemini({ apiKey: "k", model: "m", result, fetchImpl: async () => ({ ok: true, json: async () => ({}) }) }));
});
