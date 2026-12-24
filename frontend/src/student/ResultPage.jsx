import { explainMyResult } from "../lib/api";
import { CRITERIA, ORDINAL, ROOM_TYPES } from "../lib/constants";
import { useAction } from "../lib/hooks";
import { Beds, Problem } from "../lib/ui";

export function Breakdown({ result }) {
  return (
    <table className="breakdown">
      <thead><tr><th scope="col">What counted</th><th scope="col">Points</th></tr></thead>
      <tbody>
        {result.breakdown.map((row) => (
          <tr key={row.key}>
            <th scope="row">
              {CRITERIA[row.key]}
              {!row.confirmed && <span className="tag tag-warn">Not confirmed</span>}
              <span className="meter" aria-hidden="true">
                <span style={{ width: `${row.max ? (row.points / row.max) * 100 : 0}%` }} />
              </span>
            </th>
            <td>{row.points} <span className="quiet">of {row.max}</span></td>
          </tr>
        ))}
      </tbody>
      <tfoot><tr><th scope="row">Total</th><td>{result.score} <span className="quiet">of 100</span></td></tr></tfoot>
    </table>
  );
}

function Outcome({ result }) {
  if (result.status === "allocated") {
    return (
      <section className="door" aria-label="Your room">
        <p className="door-hostel">{result.hostelName}</p>
        <h1 className="door-number"><span className="sr-only">Room </span>{result.roomNumber}</h1>
        <Beds type={result.roomType} mine />
        <p>
          {ROOM_TYPES[result.roomType].label}
          {result.kept ? ". You kept this room." : `, your ${ORDINAL[result.preferenceRank]} choice`}
        </p>
      </section>
    );
  }
  if (result.status === "waitlisted") {
    return (
      <section className="door door-waiting">
        <h1 className="door-number"><span className="sr-only">Waiting list number </span>{result.waitlistPosition}</h1>
        <p>Your place on the waiting list. This page updates if a bed becomes free.</p>
      </section>
    );
  }
  return <h1>You’ve been withdrawn</h1>;
}

export default function ResultPage({ result }) {
  const { busy, error, run } = useAction();
  const decided = result.status !== "withdrawn";
  return (
    <div className="result">
      <Outcome result={result} />
      <div>
        <h2>{decided ? "Why this was the result" : "What this means"}</h2>
        <p>{result.explanation}</p>
        {decided && (
          <>
            {result.aiExplanation ? (
              <div className="notice">
                <p>{result.aiExplanation}</p>
                <p className="quiet">Written by AI from the points below. The points are what count.</p>
              </div>
            ) : (
              <button className="button" disabled={busy} onClick={() => run(() => explainMyResult())}>
                {busy ? "Writing…" : "Explain it more simply with AI"}
              </button>
            )}
            <Problem>{error}</Problem>
            <Breakdown result={result} />
          </>
        )}
      </div>
    </div>
  );
}
