// One admission season from start to finish, using the app's own data layer.
import { GoogleAuthProvider, signInWithCredential } from "firebase/auth";
import { beforeAll, expect, test } from "vitest";
import { auth } from "../src/firebase";
import * as api from "../src/lib/api";
import { DEFAULT_SETTINGS } from "../src/lib/constants";

const PROJECT = "demo-hosteliq";
const confirmed = { distance: true, year: true, medical: true, income: true, pastUsage: true };

async function signInAs(name) {
  const email = `${name}@college.test`;
  await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: name, email, email_verified: true, name })));
  return { uid: auth.currentUser.uid, email, name };
}
async function makeAdmin(uid) {
  const res = await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:update`, {
    method: "POST",
    headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({ localId: uid, customAttributes: JSON.stringify({ admin: true }) }),
  });
  expect(res.ok).toBe(true);
  await auth.currentUser.getIdToken(true);
}
/** Waits until live data satisfies `test`. */
const until = (watch, check = () => true) =>
  new Promise((resolve, reject) => {
    const stop = watch((value) => {
      if (value && check(value)) { setTimeout(() => stop()); resolve(value); }
    }, reject);
  });
const form = (over) => ({
  name: "Student", rollNumber: "24CS001", hostelType: "girls", year: 1, distanceKm: "100", medical: false,
  incomeBand: "mid", pastUsage: false, roomPreferences: ["single", "double", "triple"], ...over,
});

beforeAll(async () => {
  for (const url of [
    `http://127.0.0.1:8081/emulator/v1/projects/${PROJECT}/databases/(default)/documents`,
    `http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`,
  ]) await fetch(url, { method: "DELETE" });
});

test("apply, review, allocate, publish, withdraw, reallocate", async () => {
  // The office sets things up.
  const office = await signInAs("office");
  await expect(api.previewAllocation({})).rejects.toMatchObject({ code: "functions/permission-denied" });
  await makeAdmin(office.uid);
  await api.saveSettings({ ...DEFAULT_SETTINGS, applicationsOpen: true, collegeDomain: "college.test" });
  await api.addHostel("Kaveri", "girls");
  const [hostel] = await until(api.watchHostels, (h) => h.length === 1);
  await api.addRooms(hostel.id, ["101"], "single");

  // Two students apply for one bed. Asha scores higher.
  const bina = await signInAs("bina");
  await api.submitApplication(bina, form({ name: "Bina", year: 4 }));
  const asha = await signInAs("asha");
  await api.submitApplication(asha, form({ name: "Asha", incomeBand: "low" }));
  await expect(api.publishAllocation({ fingerprint: "x" })).rejects.toMatchObject({ code: "functions/permission-denied" });

  // Publishing is refused until the season is ready.
  await signInAs("office");
  const early = await api.previewAllocation({ keepExisting: true });
  expect(early.blockers).toHaveLength(3);
  await expect(api.publishAllocation({ keepExisting: true, fingerprint: early.fingerprint }))
    .rejects.toMatchObject({ code: "functions/failed-precondition" });

  await api.returnApplication(asha.uid, "Check your roll number");
  await signInAs("asha");
  const sentBack = await until(api.watchApplication(asha.uid), (a) => a.status === "returned");
  await api.submitApplication(asha, { ...sentBack, rollNumber: "24CS777" }, sentBack);

  await signInAs("office");
  await api.reviewApplication(asha.uid, confirmed);
  await api.reviewApplication(bina.uid, confirmed);
  await api.saveSettings({ ...DEFAULT_SETTINGS, applicationsOpen: false, collegeDomain: "college.test" });

  // A preview that has gone stale cannot be published.
  const stale = await api.previewAllocation({ keepExisting: true });
  expect(stale.blockers).toEqual([]);
  await api.reviewApplication(bina.uid, { ...confirmed, income: false });
  await expect(api.publishAllocation({ keepExisting: true, fingerprint: stale.fingerprint }))
    .rejects.toMatchObject({ code: "functions/aborted" });
  const fresh = await api.previewAllocation({ keepExisting: true });
  expect(await api.publishAllocation({ keepExisting: true, fingerprint: fresh.fingerprint })).toMatchObject({ published: 2 });

  await signInAs("asha");
  const won = await until(api.watchResult(asha.uid));
  expect(won).toMatchObject({ status: "allocated", roomNumber: "101", score: 56, hostelName: "Kaveri" });
  await signInAs("bina");
  const waiting = await until(api.watchResult(bina.uid));
  expect(waiting).toMatchObject({ status: "waitlisted", waitlistPosition: 1, cutoffScore: 56 });
  expect(waiting.explanation).toContain("did not confirm your family income");

  // Asha leaves, so the next run gives Bina the bed.
  await signInAs("office");
  await api.setWithdrawn({ uid: asha.uid, withdrawn: true });
  const next = await api.previewAllocation({ keepExisting: true });
  await api.publishAllocation({ keepExisting: true, fingerprint: next.fingerprint });
  await signInAs("bina");
  expect(await until(api.watchResult(bina.uid), (r) => r.status === "allocated")).toMatchObject({ roomNumber: "101" });
});
