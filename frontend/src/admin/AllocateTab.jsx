import { useState } from "react";
import { previewAllocation, publishAllocation, setWithdrawn } from "../lib/api";
import { HOSTEL_TYPES, ROOM_TYPES } from "../lib/constants";
import { useAction } from "../lib/hooks";
import { Problem } from "../lib/ui";

function ResultTable({ rows, nameOf, onWithdraw, busy }) {
  return Object.entries(HOSTEL_TYPES).map(([type, label]) => {
    const group = rows.filter((r) => r.hostelType === type).sort((a, b) => a.rank - b.rank);
    if (group.length === 0) return null;
    return (
      <section key={type} className="scroll">
        <table className="results">
          <caption>{label}</caption>
          <thead>
            <tr>
              <th scope="col" className="num">Rank</th><th scope="col">Student</th>
              <th scope="col" className="num">Score</th><th scope="col">Room</th><th scope="col">Type</th>
              {onWithdraw && <th scope="col"><span className="sr-only">Action</span></th>}
            </tr>
          </thead>
          <tbody>
            {group.map((r) => (
              <tr key={r.uid} className={`row-${r.status}`}>
                <td className="num">{r.rank}</td>
                <td>{nameOf(r.uid)}</td>
                <td className="num">{r.score}</td>
                <td>{r.status === "allocated" ? `${r.hostelName} ${r.roomNumber}` : r.status === "withdrawn" ? "Withdrawn" : `Waiting, number ${r.waitlistPosition}`}</td>
                <td>{r.roomType ? ROOM_TYPES[r.roomType].label : ""}{r.kept ? " (kept)" : ""}</td>
                {onWithdraw && (
                  <td>
                    <button className="button-link" disabled={busy} onClick={() => onWithdraw(r)}>
                      {r.status === "withdrawn" ? "Let back in" : "Withdraw"}
                      <span className="sr-only"> {nameOf(r.uid)}</span>
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    );
  });
}

export default function AllocateTab({ applications, results }) {
  const [keepExisting, setKeepExisting] = useState(true);
  const [preview, setPreview] = useState(null);
  const [message, setMessage] = useState(null);
  const { busy, error, run } = useAction();
  const names = new Map(applications.map((a) => [a.id, a.name]));
  const nameOf = (uid) => names.get(uid) ?? "Unknown student";
  const hasResults = results.length > 0;
  const redraw = hasResults && !keepExisting;

  const showPreview = () => run(async () => {
    setMessage(null);
    setPreview(null);
    setPreview(await previewAllocation({ keepExisting }));
  });
  const publish = () => {
    if (redraw && !window.confirm("This redraws every room and can move students who already have one. Publish it?")) return;
    run(async () => {
      const { published } = await publishAllocation({ keepExisting, fingerprint: preview.fingerprint });
      setPreview(null);
      setMessage(`Published results for ${published} students. They can see them now.`);
    });
  };
  const withdraw = (r) => {
    const leaving = r.status !== "withdrawn";
    if (leaving && !window.confirm(`Withdraw ${nameOf(r.uid)}? Their bed goes to the waiting list at the next allocation.`)) return;
    run(async () => {
      setPreview(null);
      await setWithdrawn({ uid: r.uid, withdrawn: leaving });
      setMessage(leaving ? `${nameOf(r.uid)} has been withdrawn.` : `${nameOf(r.uid)} will be included in the next allocation.`);
    });
  };

  return (
    <>
      <h1>Allocation</h1>
      <p>Preview first. Students see nothing until you publish.</p>
      {hasResults && (
        <label className="check check-lead">
          <input type="checkbox" checked={keepExisting}
            onChange={(e) => { setKeepExisting(e.target.checked); setPreview(null); }} />
          <span>Keep students in the rooms they already have</span>
        </label>
      )}
      <div className="actions">
        <button className="button button-main" disabled={busy} onClick={showPreview}>
          {busy ? "Working…" : "Preview allocation"}
        </button>
      </div>
      <Problem>{error}</Problem>
      {message && <p className="notice" role="status">{message}</p>}

      {preview && (
        <section className="preview" aria-label="Preview">
          <h2>Preview, not published</h2>
          <ul className="tally">
            {Object.entries(preview.groups).map(([type, g]) => (
              <li key={type}>
                <strong>{HOSTEL_TYPES[type]}</strong>
                <span>{g.applicants} students, {g.beds} beds, {g.allocated} placed, {g.waitlisted} waiting</span>
              </li>
            ))}
          </ul>
          {preview.returned > 0 && (
            <p className="notice notice-warn">
              {preview.returned} {preview.returned === 1 ? "application was" : "applications were"} sent back and not corrected yet, so {preview.returned === 1 ? "it is" : "they are"} left out.
            </p>
          )}
          {preview.blockers.length > 0 ? (
            <div className="notice notice-warn">
              <strong>You can’t publish yet</strong>
              <ul>{preview.blockers.map((b) => <li key={b}>{b}</li>)}</ul>
            </div>
          ) : (
            <button className="button button-key" disabled={busy} onClick={publish}>Publish results to students</button>
          )}
          <ResultTable rows={preview.results} nameOf={nameOf} />
        </section>
      )}

      {hasResults && !preview && (
        <section>
          <h2>Published results</h2>
          <ResultTable rows={results} nameOf={nameOf} onWithdraw={withdraw} busy={busy} />
        </section>
      )}
    </>
  );
}
