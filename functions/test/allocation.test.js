import assert from "node:assert/strict";
import { test } from "node:test";
import { allocate, DEFAULT_SETTINGS, scoreApplication } from "../src/allocation.js";

const settings = { ...DEFAULT_SETTINGS, applicationsOpen: false };
const allConfirmed = { distance: true, year: true, medical: true, income: true, pastUsage: true };
let clock = 0;
const student = (uid, over = {}) => ({
  uid, hostelType: "boys", year: 1, distanceKm: 100, medical: false, incomeBand: "mid",
  pastUsage: false, roomPreferences: ["single", "double", "triple"], status: "reviewed",
  review: allConfirmed, createdAtMs: ++clock, ...over,
});
const hostels = [{ id: "b", name: "Nilgiri", type: "boys" }, { id: "g", name: "Kaveri", type: "girls" }];
const room = (hostelId, number, type) => ({ id: `${hostelId}_${number}`, hostelId, number, type });
const run = (over) => allocate({ applications: [], hostels, rooms: [], settings, ...over });
const byUid = (outcome) => Object.fromEntries(outcome.results.map((r) => [r.uid, r]));

test("scores the same student the way the original formula did", () => {
  // 30*0.2 + 20*1 + 0 + 20*0.5 + 10*1
  assert.equal(scoreApplication(student("a"), settings).score, 46);
  assert.equal(scoreApplication(student("a", { incomeBand: "low" }), settings).score, 56);
});

test("the maximum is 100 and bad distances never push a score below zero", () => {
  const top = student("a", { distanceKm: 9999, medical: true, incomeBand: "low" });
  assert.equal(scoreApplication(top, settings).score, 100);
  for (const distanceKm of [-5000, NaN, undefined, "abc"]) {
    const { breakdown } = scoreApplication(student("a", { distanceKm }), settings);
    assert.equal(breakdown.find((r) => r.key === "distance").points, 0);
  }
});

test("a claim the office did not confirm earns nothing", () => {
  const claimed = student("a", { medical: true, review: { ...allConfirmed, medical: false } });
  assert.equal(scoreApplication(claimed, settings).score, 46);
});

test("boys and girls are only placed in their own hostels", () => {
  const outcome = run({
    applications: [student("b1"), student("b2"), student("g1", { hostelType: "girls" })],
    rooms: [room("b", "1", "single"), room("g", "1", "triple")],
  });
  const r = byUid(outcome);
  assert.equal(r.b1.hostelName, "Nilgiri");
  assert.equal(r.b2.status, "waitlisted"); // even though the girls' hostel has free beds
  assert.equal(r.g1.hostelName, "Kaveri");
});

test("single, double and triple rooms hold one, two and three students", () => {
  const applications = Array.from({ length: 8 }, (_, i) => student(`s${i}`));
  const outcome = run({
    applications,
    rooms: [room("b", "1", "single"), room("b", "2", "double"), room("b", "3", "triple")],
  });
  const count = (n) => outcome.results.filter((r) => r.roomNumber === n).length;
  assert.deepEqual([count("1"), count("2"), count("3")], [1, 2, 3]);
  assert.equal(outcome.groups.boys.beds, 6);
  assert.deepEqual(
    outcome.results.filter((r) => r.status === "waitlisted").map((r) => r.waitlistPosition), [1, 2]);
});

test("higher scores choose first, then fall back through their own list", () => {
  const outcome = run({
    applications: [
      student("low", { year: 4, roomPreferences: ["single", "triple", "double"] }),
      student("high", { roomPreferences: ["single", "double", "triple"] }),
    ],
    rooms: [room("b", "1", "single"), room("b", "2", "double"), room("b", "3", "triple")],
  });
  const r = byUid(outcome);
  assert.equal(r.high.roomType, "single");
  assert.equal(r.low.roomType, "triple");
  assert.equal(r.low.preferenceRank, 2);
});

test("ties break by medical, distance, then first to apply, whatever the input order", () => {
  const weights = { distance: 20, year: 20, medical: 20, income: 20, pastUsage: 20 };
  const list = [
    student("late", { distanceKm: 0, createdAtMs: 20 }),
    student("early", { distanceKm: 0, createdAtMs: 10 }),
    student("far", { distanceKm: 500, year: 1, incomeBand: "high", createdAtMs: 30 }), // 20+20+20
    student("medical", { distanceKm: 0, medical: true, incomeBand: "high", createdAtMs: 40 }), // 20+20+20
  ];
  const order = (applications) =>
    run({ applications, settings: { ...settings, weights }, rooms: [room("b", "1", "single")] })
      .results.map((r) => r.uid);
  const expected = ["medical", "far", "early", "late"];
  assert.deepEqual(order(list), expected);
  assert.deepEqual(order([...list].reverse()), expected);
});

test("rerunning keeps housed students and fills a freed bed from the waiting list", () => {
  const rooms = [room("b", "1", "single"), room("b", "2", "single")];
  const applications = [student("a", { year: 1 }), student("b", { year: 2 }), student("c", { year: 3 })];
  const first = run({ applications, rooms });
  assert.equal(byUid(first).c.status, "waitlisted");

  const existing = first.results.map((r) => (r.uid === "a" ? { ...r, status: "withdrawn", roomId: null } : r));
  const newcomer = student("star", { medical: true });
  const second = byUid(run({ applications: [...applications, newcomer], rooms, existing }));
  assert.equal(second.a, undefined);
  assert.equal(second.b.roomNumber, byUid(first).b.roomNumber);
  assert.equal(second.b.kept, true);
  assert.equal(second.star.status, "allocated");
  assert.equal(second.c.status, "waitlisted");

  const fresh = byUid(run({ applications: [...applications, newcomer], rooms, existing, keepExisting: false }));
  assert.equal(fresh.star.rank, 1);
  assert.equal(fresh.b.kept, false);
});

test("a student whose room was removed is placed again", () => {
  const applications = [student("a")];
  const existing = run({ applications, rooms: [room("b", "1", "single")] }).results;
  const again = byUid(run({ applications, rooms: [room("b", "9", "double")], existing }));
  assert.equal(again.a.roomNumber, "9");
  assert.equal(again.a.kept, false);
});

test("publishing is blocked until applications are closed and all reviewed", () => {
  const outcome = run({
    applications: [student("a"), student("b", { status: "submitted", review: null }), student("c", { status: "returned", review: null })],
    settings: { ...settings, applicationsOpen: true },
    rooms: [room("b", "1", "single")],
  });
  assert.equal(outcome.blockers.length, 2);
  assert.equal(outcome.results.length, 1);
  assert.equal(outcome.returned, 1);
  assert.match(run({}).blockers.join(" "), /no reviewed.*No rooms/);
});

test("room numbers fill in natural order", () => {
  const outcome = run({
    applications: [student("a"), student("b")],
    rooms: [room("b", "10", "single"), room("b", "9", "single")],
  });
  assert.deepEqual(outcome.results.map((r) => r.roomNumber), ["9", "10"]);
});
