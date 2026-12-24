import { createHash } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { logger, setGlobalOptions } from "firebase-functions/v2";
import { defineSecret } from "firebase-functions/params";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { allocate, DEFAULT_SETTINGS } from "./src/allocation.js";
import { askGemini, plainExplanation } from "./src/explain.js";

initializeApp();
const db = getFirestore();

// Keep in step with VITE_FUNCTIONS_REGION in the frontend.
setGlobalOptions({ region: "asia-south1", maxInstances: 10 });

const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const MAX_AI_ATTEMPTS = 3;

function requireAdmin(request) {
  if (request.auth?.token.admin !== true) {
    throw new HttpsError("permission-denied", "Only hostel office admins can do this.");
  }
}

function requireUid(data) {
  const uid = data?.uid;
  if (typeof uid !== "string" || !uid || uid.length > 128 || uid.includes("/")) {
    throw new HttpsError("invalid-argument", "Choose a student.");
  }
  return uid;
}

/** Reads everything and works out the allocation. `read` lets a transaction do the reading. */
async function computeAllocation(read, keepExisting) {
  const [applications, hostels, rooms, results, settings] = await Promise.all([
    read(db.collection("applications")),
    read(db.collection("hostels")),
    read(db.collection("rooms")),
    read(db.collection("results")),
    read(db.doc("settings/allocation")),
  ]);
  const withId = (snap) => snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  const outcome = allocate({
    applications: applications.docs.map((d) => ({
      ...d.data(),
      uid: d.id,
      createdAtMs: d.data().createdAt.toMillis(),
    })),
    hostels: withId(hostels),
    rooms: withId(rooms),
    settings: settings.exists ? settings.data() : DEFAULT_SETTINGS,
    existing: results.docs.map((d) => ({ ...d.data(), uid: d.id })),
    keepExisting,
  });
  const fingerprint = createHash("sha256")
    .update(JSON.stringify([keepExisting, outcome.results]))
    .digest("hex");
  return { ...outcome, fingerprint };
}

/** Works out the allocation and shows it. Saves nothing. */
export const previewAllocation = onCall(async (request) => {
  requireAdmin(request);
  return computeAllocation((ref) => ref.get(), request.data?.keepExisting !== false);
});

/** Saves the allocation, only if it is still exactly what the admin previewed. */
export const publishAllocation = onCall({ timeoutSeconds: 120 }, async (request) => {
  requireAdmin(request);
  const keepExisting = request.data?.keepExisting !== false;

  return db.runTransaction(async (tx) => {
    const outcome = await computeAllocation((ref) => tx.get(ref), keepExisting);
    if (outcome.blockers.length > 0) {
      throw new HttpsError("failed-precondition", outcome.blockers.join(" "));
    }
    if (outcome.fingerprint !== request.data?.fingerprint) {
      throw new HttpsError(
        "aborted",
        "Something changed since this preview. Preview again before publishing.",
      );
    }
    const run = db.collection("runs").doc();
    for (const result of outcome.results) {
      tx.set(db.doc(`results/${result.uid}`), {
        ...result,
        explanation: plainExplanation(result),
        aiExplanation: null,
        aiAttempts: 0,
        runId: run.id,
        publishedAt: FieldValue.serverTimestamp(),
      });
    }
    tx.set(run, {
      publishedBy: request.auth.token.email ?? request.auth.uid,
      publishedAt: FieldValue.serverTimestamp(),
      keepExisting,
      groups: outcome.groups,
    });
    return { runId: run.id, published: outcome.results.length };
  });
});

/** Takes a student out of allocation, or lets them back in for the next run. */
export const setWithdrawn = onCall(async (request) => {
  requireAdmin(request);
  const uid = requireUid(request.data);
  const withdrawn = request.data.withdrawn === true;
  const ref = db.doc(`results/${uid}`);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "This student has no result yet.");
    if (!withdrawn) {
      if (snap.data().status === "withdrawn") tx.delete(ref);
      return;
    }
    tx.update(ref, {
      status: "withdrawn",
      roomId: null,
      roomNumber: null,
      roomType: null,
      hostelId: null,
      hostelName: null,
      preferenceRank: null,
      waitlistPosition: null,
      aiExplanation: null,
      explanation: "The hostel office has withdrawn you from allocation. Contact them if this is wrong.",
    });
  });
  return { ok: true };
});

/** Rewrites the caller's own result in friendlier words. Saved, so it is paid for once. */
export const explainMyResult = onCall({ secrets: [GEMINI_API_KEY] }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const ref = db.doc(`results/${request.auth.uid}`);

  const result = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "You have no result yet.");
    const data = snap.data();
    if (data.status === "withdrawn") {
      throw new HttpsError("failed-precondition", "There is no allocation to explain.");
    }
    if (!data.aiExplanation) {
      if (data.aiAttempts >= MAX_AI_ATTEMPTS) {
        throw new HttpsError("resource-exhausted", "The AI explanation is not available for this result.");
      }
      tx.update(ref, { aiAttempts: FieldValue.increment(1) });
    }
    return data;
  });
  if (result.aiExplanation) return { text: result.aiExplanation };

  let text;
  try {
    text = await askGemini({ apiKey: GEMINI_API_KEY.value(), model: GEMINI_MODEL, result });
  } catch (error) {
    logger.error("Gemini explanation failed", { message: error.message });
    throw new HttpsError("unavailable", "The AI explanation is not available right now. Try again later.");
  }

  // A new allocation may have been published while Gemini was writing.
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists && snap.data().runId === result.runId && snap.data().status === result.status) {
      tx.update(ref, { aiExplanation: text });
    }
  });
  return { text };
});
