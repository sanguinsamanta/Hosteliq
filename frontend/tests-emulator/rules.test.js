// What each kind of person may and may not do to the database directly.
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import {
  collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, test } from "vitest";

const settings = {
  applicationsOpen: true, collegeDomain: "college.test", maxDistanceKm: 500,
  weights: { distance: 30, year: 20, medical: 20, income: 20, pastUsage: 10 },
};
const review = { distance: true, year: true, medical: false, income: true, pastUsage: true };
const form = (uid, over = {}) => ({
  uid, name: "Meera", email: `${uid}@college.test`, rollNumber: "24CS010", hostelType: "girls", year: 2,
  distanceKm: 120, medical: false, incomeBand: "low", pastUsage: false,
  roomPreferences: ["single", "double", "triple"], status: "submitted", review: null, reviewNote: "",
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
});

let env;
const as = (uid, claims = {}) =>
  env.authenticatedContext(uid, { email: `${uid}@college.test`, email_verified: true, ...claims }).firestore();
const admin = () => as("office", { admin: true });
const seed = (path, data) => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), path), data));
const seedApplication = (uid, over) =>
  seed(`applications/${uid}`, form(uid, { createdAt: Timestamp.now(), updatedAt: Timestamp.now(), ...over }));

beforeAll(async () => {
  // Its own project id, so clearing data here cannot disturb the flow test.
  env = await initializeTestEnvironment({
    projectId: "demo-hosteliq-rules",
    firestore: { host: "127.0.0.1", port: 8081, rules: readFileSync("../firestore.rules", "utf8") },
  });
});
afterAll(() => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await seed("settings/allocation", settings);
});

describe("applying", () => {
  test("a college student can apply for themselves", () =>
    assertSucceeds(setDoc(doc(as("meera"), "applications/meera"), form("meera"))));

  test("not signed out, unverified, from another domain, or for someone else", async () => {
    await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), "applications/meera"), form("meera")));
    await assertFails(setDoc(doc(as("meera", { email_verified: false }), "applications/meera"), form("meera")));
    await assertFails(setDoc(doc(as("meera", { email: "meera@gmail.com" }), "applications/meera"), form("meera", { email: "meera@gmail.com" })));
    await assertFails(setDoc(doc(as("rohan"), "applications/meera"), form("meera")));
  });

  test("any Google account when no domain is set", async () => {
    await seed("settings/allocation", { ...settings, collegeDomain: "" });
    await assertSucceeds(setDoc(doc(as("meera", { email: "meera@gmail.com" }), "applications/meera"), form("meera", { email: "meera@gmail.com" })));
  });

  test.each([
    ["a negative distance", { distanceKm: -5000 }],
    ["a review they wrote", { status: "reviewed", review }],
    ["a score", { score: 100 }],
    ["a backdated time", { createdAt: Timestamp.fromMillis(1) }],
    ["repeated room choices", { roomPreferences: ["single", "single", "single"] }],
    ["an unknown year", { year: 0 }],
  ])("not with %s", (_name, over) =>
    assertFails(setDoc(doc(as("meera"), "applications/meera"), form("meera", over))));

  test("editing stops when applications close, unless it was sent back", async () => {
    const createdAt = Timestamp.now();
    await seed("settings/allocation", { ...settings, applicationsOpen: false });
    await assertFails(setDoc(doc(as("meera"), "applications/meera"), form("meera")));
    await seedApplication("meera", { createdAt });
    await assertFails(setDoc(doc(as("meera"), "applications/meera"), form("meera", { createdAt })));
    await seedApplication("meera", { createdAt, status: "returned", reviewNote: "Fix year" });
    await assertSucceeds(setDoc(doc(as("meera"), "applications/meera"), form("meera", { createdAt })));
  });

  test("editing stops once there is a result", async () => {
    const createdAt = Timestamp.now();
    await seedApplication("meera", { createdAt });
    await assertSucceeds(setDoc(doc(as("meera"), "applications/meera"), form("meera", { createdAt })));
    await seed("results/meera", { status: "waitlisted" });
    await assertFails(setDoc(doc(as("meera"), "applications/meera"), form("meera", { createdAt })));
  });
});

describe("privacy", () => {
  test("students read only their own application and result", async () => {
    await seedApplication("meera");
    await seed("results/meera", { status: "allocated" });
    await assertSucceeds(getDoc(doc(as("meera"), "applications/meera")));
    await assertSucceeds(getDoc(doc(as("meera"), "results/meera")));
    await assertFails(getDoc(doc(as("rohan"), "applications/meera")));
    await assertFails(getDoc(doc(as("rohan"), "results/meera")));
    await assertFails(getDocs(collection(as("rohan"), "applications")));
    await assertFails(getDocs(collection(as("rohan"), "results")));
    await assertSucceeds(getDocs(collection(admin(), "applications")));
  });
});

describe("hostel office", () => {
  const reviewed = (over = {}) => ({
    status: "reviewed", review, reviewNote: "", reviewedAt: serverTimestamp(), reviewedBy: "office@college.test", ...over,
  });

  test("admins review; students cannot", async () => {
    await seedApplication("meera");
    await assertFails(updateDoc(doc(as("meera"), "applications/meera"), reviewed({ reviewedBy: "meera@college.test" })));
    await assertSucceeds(updateDoc(doc(admin(), "applications/meera"), reviewed()));
  });

  test("admins cannot rewrite what a student claimed", async () => {
    await seedApplication("meera");
    await assertFails(updateDoc(doc(admin(), "applications/meera"), reviewed({ distanceKm: 9999 })));
  });

  test("sending back needs a note", async () => {
    await seedApplication("meera");
    await assertFails(updateDoc(doc(admin(), "applications/meera"), reviewed({ status: "returned", review: null })));
    await assertSucceeds(updateDoc(doc(admin(), "applications/meera"), reviewed({ status: "returned", review: null, reviewNote: "Check your year" })));
  });

  test("nobody writes results directly, admins included", async () => {
    await assertFails(setDoc(doc(as("meera"), "results/meera"), { status: "allocated" }));
    await assertFails(setDoc(doc(admin(), "results/meera"), { status: "allocated" }));
  });

  test("only admins manage hostels, rooms and rules, and only validly", async () => {
    const room = { hostelId: "k", number: "101", type: "triple" };
    await assertFails(setDoc(doc(as("meera"), "hostels/k"), { name: "Kaveri", type: "girls" }));
    await assertSucceeds(setDoc(doc(admin(), "hostels/k"), { name: "Kaveri", type: "girls" }));
    await assertSucceeds(setDoc(doc(admin(), "rooms/k_101"), room));
    await assertFails(setDoc(doc(admin(), "rooms/other"), room));
    await assertFails(setDoc(doc(admin(), "rooms/k_102"), { ...room, number: "102", type: "dorm" }));
    await assertFails(deleteDoc(doc(as("meera"), "rooms/k_101")));
    await assertFails(setDoc(doc(as("meera"), "settings/allocation"), settings));
    await assertSucceeds(setDoc(doc(admin(), "settings/allocation"), settings));
    await assertFails(setDoc(doc(admin(), "settings/allocation"), { ...settings, weights: { ...settings.weights, distance: 90 } }));
  });
});
