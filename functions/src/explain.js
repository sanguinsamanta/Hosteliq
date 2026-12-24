const LABELS = {
  distance: "distance from home",
  year: "year of study",
  medical: "medical need",
  income: "family income",
  pastUsage: "not having had a hostel room before",
};

const ORDINAL = ["", "first", "second", "third"];

/** A factual explanation built only from the stored result. */
export function plainExplanation(result) {
  const best = [...result.breakdown].sort((a, b) => b.points - a.points).filter((r) => r.points > 0);
  const unconfirmed = result.breakdown.filter((r) => !r.confirmed);
  const parts = [
    `You scored ${result.score} out of 100 and ranked ${result.rank} of ${result.groupSize} in the ${result.hostelType}' hostel group.`,
  ];
  if (best.length > 0) {
    parts.push(
      `Most of your points came from ${best
        .slice(0, 2)
        .map((r) => `${LABELS[r.key]} (${r.points} of ${r.max})`)
        .join(" and ")}.`,
    );
  }
  if (unconfirmed.length > 0) {
    parts.push(
      `The hostel office did not confirm your ${unconfirmed
        .map((r) => LABELS[r.key])
        .join(", ")}, so that earned no points.`,
    );
  }
  if (result.status === "allocated") {
    parts.push(
      result.kept
        ? "You kept the room you already had."
        : `Your room is a ${result.roomType}, your ${ORDINAL[result.preferenceRank]} choice.`,
    );
  } else {
    parts.push(
      result.cutoffScore === null
        ? "All the beds were already taken when this allocation ran."
        : `The last bed went to a student who scored ${result.cutoffScore}.`,
      `You are number ${result.waitlistPosition} on the waiting list.`,
    );
  }
  return parts.join(" ");
}

/** Only points and outcome go to Gemini: no name, email, roll number or room. */
export function buildPrompt(result) {
  const facts = {
    outcome: result.status,
    score: result.score,
    rank: result.rank,
    studentsInGroup: result.groupSize,
    lowestScoreGivenABed: result.cutoffScore,
    waitingListPosition: result.waitlistPosition,
    roomChoiceReceived: result.preferenceRank,
    keptExistingRoom: result.kept,
    points: result.breakdown.map((r) => ({
      criterion: LABELS[r.key],
      points: r.points,
      outOf: r.max,
      confirmedByOffice: r.confirmed,
    })),
  };
  return [
    "Explain a college hostel allocation result to the student it belongs to.",
    "Use only the facts below. Do not guess at reasons, promise a room, or suggest an appeal.",
    "Write 2 to 4 short, kind, plain sentences, addressed to the student as 'you'. No headings or lists.",
    JSON.stringify(facts),
  ].join("\n\n");
}

export async function askGemini({ apiKey, model, result, fetchImpl = fetch }) {
  const response = await fetchImpl(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: buildPrompt(result) }] }] }),
      signal: AbortSignal.timeout(20_000),
    },
  );
  if (!response.ok) throw new Error(`Gemini returned ${response.status}`);
  const body = await response.json();
  const text = (body.candidates?.[0]?.content?.parts ?? [])
    .filter((part) => !part.thought && part.text)
    .map((part) => part.text)
    .join("")
    .trim();
  if (!text) throw new Error("Gemini returned no text");
  return text.slice(0, 1500);
}
