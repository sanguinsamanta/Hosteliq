// The whole allocation decision lives here, as plain functions with no database
// access, so every rule can be tested and explained.

export const CRITERIA = ["distance", "year", "medical", "income", "pastUsage"];

export const ROOM_CAPACITY = { single: 1, double: 2, triple: 3 };

export const DEFAULT_SETTINGS = {
  applicationsOpen: false,
  collegeDomain: "",
  maxDistanceKm: 500,
  weights: { distance: 30, year: 20, medical: 20, income: 20, pastUsage: 10 },
};

const YEAR_SHARE = { 1: 1, 2: 0.8, 3: 0.6, 4: 0.4 };
const INCOME_SHARE = { low: 1, mid: 0.5, high: 0 };

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/** What fraction (0 to 1) of a criterion's weight this application earns. */
function shareOf(criterion, application, settings) {
  switch (criterion) {
    case "distance": {
      const km = Number(application.distanceKm);
      if (!Number.isFinite(km) || km <= 0) return 0;
      return Math.min(km / settings.maxDistanceKm, 1);
    }
    case "year":
      return YEAR_SHARE[application.year] ?? 0;
    case "medical":
      return application.medical === true ? 1 : 0;
    case "income":
      return INCOME_SHARE[application.incomeBand] ?? 0;
    case "pastUsage":
      return application.pastUsage === false ? 1 : 0;
    default:
      return 0;
  }
}

/**
 * Score out of 100. A claim the hostel office has not confirmed earns nothing,
 * so nobody gains by claiming something they cannot support.
 */
export function scoreApplication(application, settings) {
  const breakdown = CRITERIA.map((key) => {
    const max = settings.weights[key];
    const confirmed = application.review?.[key] === true;
    const points = confirmed ? round2(max * shareOf(key, application, settings)) : 0;
    return { key, points, max, confirmed };
  });
  const score = round2(breakdown.reduce((sum, row) => sum + row.points, 0));
  return { score, breakdown };
}

const pointsFor = (entry, key) => entry.breakdown.find((row) => row.key === key).points;

/**
 * Highest score first. Ties: medical points, then distance from home, then who
 * applied first. The id comes last only so the order never depends on chance.
 */
export function compareEntries(a, b) {
  return (
    b.score - a.score ||
    pointsFor(b, "medical") - pointsFor(a, "medical") ||
    pointsFor(b, "distance") - pointsFor(a, "distance") ||
    a.createdAtMs - b.createdAtMs ||
    (a.uid < b.uid ? -1 : 1)
  );
}

const byNumber = new Intl.Collator("en", { numeric: true }).compare;

/**
 * Places students of one group (boys or girls) into that group's rooms.
 * In rank order, each student gets the first room type on their own list that
 * still has a bed.
 */
function allocateGroup(entries, rooms, existingByUid, keepExisting) {
  const free = new Map(rooms.map((room) => [room.id, ROOM_CAPACITY[room.type]]));
  const roomById = new Map(rooms.map((room) => [room.id, room]));
  const ranked = [...entries].sort(compareEntries);

  const kept = new Set();
  if (keepExisting) {
    for (const entry of ranked) {
      const previous = existingByUid.get(entry.uid);
      if (previous?.status === "allocated" && (free.get(previous.roomId) ?? 0) > 0) {
        free.set(previous.roomId, free.get(previous.roomId) - 1);
        kept.add(entry.uid);
      }
    }
  }

  const results = [];
  let waitlistPosition = 0;
  let cutoffScore = null;

  ranked.forEach((entry, index) => {
    const base = {
      uid: entry.uid,
      score: entry.score,
      breakdown: entry.breakdown,
      rank: index + 1,
      groupSize: ranked.length,
      hostelType: entry.hostelType,
      kept: false,
    };

    let room = null;
    if (kept.has(entry.uid)) {
      room = roomById.get(existingByUid.get(entry.uid).roomId);
      base.kept = true;
    } else {
      for (const type of entry.roomPreferences) {
        room = rooms.find((r) => r.type === type && free.get(r.id) > 0) ?? null;
        if (room) break;
      }
      if (room) {
        free.set(room.id, free.get(room.id) - 1);
        cutoffScore = entry.score;
      }
    }

    if (room) {
      results.push({
        ...base,
        status: "allocated",
        roomId: room.id,
        roomNumber: room.number,
        roomType: room.type,
        hostelId: room.hostelId,
        hostelName: room.hostelName,
        preferenceRank: entry.roomPreferences.indexOf(room.type) + 1,
        waitlistPosition: null,
      });
    } else {
      waitlistPosition += 1;
      results.push({
        ...base,
        status: "waitlisted",
        roomId: null,
        roomNumber: null,
        roomType: null,
        hostelId: null,
        hostelName: null,
        preferenceRank: null,
        waitlistPosition,
      });
    }
  });

  return { results: results.map((r) => ({ ...r, cutoffScore })), cutoffScore };
}

/**
 * @param {object} input
 * @param {object[]} input.applications each with uid and createdAtMs
 * @param {object[]} input.hostels {id, name, type: "boys" | "girls"}
 * @param {object[]} input.rooms {id, hostelId, number, type}
 * @param {object[]} input.existing results already published
 * @param {boolean} input.keepExisting leave housed students where they are
 */
export function allocate({
  applications,
  hostels,
  rooms,
  settings,
  existing = [],
  keepExisting = true,
}) {
  const existingByUid = new Map(existing.map((r) => [r.uid, r]));
  const hostelById = new Map(hostels.map((h) => [h.id, h]));

  const active = applications.filter((a) => existingByUid.get(a.uid)?.status !== "withdrawn");
  const reviewed = active.filter((a) => a.status === "reviewed");
  const awaitingReview = active.filter((a) => a.status === "submitted").length;
  const returned = active.filter((a) => a.status === "returned").length;

  const usableRooms = rooms
    .filter((room) => hostelById.has(room.hostelId) && ROOM_CAPACITY[room.type])
    .map((room) => ({
      ...room,
      hostelName: hostelById.get(room.hostelId).name,
      hostelType: hostelById.get(room.hostelId).type,
    }))
    .sort(
      (a, b) =>
        byNumber(a.hostelName, b.hostelName) ||
        byNumber(a.number, b.number) ||
        (a.id < b.id ? -1 : 1),
    );

  const results = [];
  const groups = {};
  for (const type of ["boys", "girls"]) {
    const entries = reviewed
      .filter((a) => a.hostelType === type)
      .map((a) => ({
        uid: a.uid,
        createdAtMs: a.createdAtMs,
        hostelType: type,
        roomPreferences: a.roomPreferences,
        ...scoreApplication(a, settings),
      }));
    const groupRooms = usableRooms.filter((room) => room.hostelType === type);
    const outcome = allocateGroup(entries, groupRooms, existingByUid, keepExisting);
    results.push(...outcome.results);
    groups[type] = {
      applicants: entries.length,
      beds: groupRooms.reduce((sum, room) => sum + ROOM_CAPACITY[room.type], 0),
      allocated: outcome.results.filter((r) => r.status === "allocated").length,
      waitlisted: outcome.results.filter((r) => r.status === "waitlisted").length,
      cutoffScore: outcome.cutoffScore,
    };
  }

  const blockers = [];
  if (settings.applicationsOpen) {
    blockers.push("Applications are still open. Close them in Rules first.");
  }
  if (awaitingReview > 0) {
    blockers.push(
      `${awaitingReview} ${awaitingReview === 1 ? "application is" : "applications are"} waiting for review.`,
    );
  }
  if (reviewed.length === 0) blockers.push("There are no reviewed applications.");
  if (usableRooms.length === 0) blockers.push("No rooms have been added.");

  return { results, groups, awaitingReview, returned, blockers };
}
