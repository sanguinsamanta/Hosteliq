import { useEffect, useRef, useState } from "react";
import { returnApplication, reviewApplication } from "../lib/api";
import { CRITERIA, HOSTEL_TYPES, INCOME, YEARS } from "../lib/constants";
import { useAction } from "../lib/hooks";
import { Problem } from "../lib/ui";

const STATUS = { submitted: "To review", reviewed: "Reviewed", returned: "Sent back" };

const claims = (a) => ({
  distance: `${a.distanceKm} km`,
  year: YEARS[a.year],
  medical: a.medical ? "Yes" : "No",
  income: INCOME[a.incomeBand],
  pastUsage: a.pastUsage ? "Has had a room" : "Has not had a room",
});

function Review({ application, locked }) {
  // Starts unticked: the office confirms each claim on purpose.
  const [review, setReview] = useState(
    application.review ?? { distance: false, year: false, medical: false, income: false, pastUsage: false },
  );
  const [note, setNote] = useState(application.reviewNote);
  const [returning, setReturning] = useState(false);
  const { busy, error, run } = useAction();
  const values = claims(application);
  const panel = useRef(null);
  // On a phone the panel sits above the list, so bring it into view.
  useEffect(() => { panel.current.scrollIntoView?.({ block: "nearest" }); }, []);
  const allTicked = Object.values(review).every(Boolean);

  return (
    <section ref={panel} className="review" aria-label={`Review ${application.name}`}>
      <h2>{application.name}</h2>
      <p className="quiet">{application.rollNumber}<br />{application.email}<br />{HOSTEL_TYPES[application.hostelType]}</p>
      {locked && <p className="notice">This student has a result, so the application can’t be changed.</p>}
      <fieldset disabled={locked || busy}>
        <legend>Tick what you’ve confirmed</legend>
        <p className="hint">Anything left unticked earns no points.</p>
        {Object.entries(CRITERIA).map(([key]) => (
          <label key={key} className="check">
            <input type="checkbox" checked={review[key]} onChange={(e) => setReview({ ...review, [key]: e.target.checked })} />
            <span>{key === "pastUsage" ? "Hostel room before" : CRITERIA[key]}</span>
            <strong>{values[key]}</strong>
          </label>
        ))}
        <button type="button" className="button-link"
          onClick={() => setReview(Object.fromEntries(Object.keys(CRITERIA).map((k) => [k, !allTicked])))}>
          {allTicked ? "Untick all" : "Tick all"}
        </button>
      </fieldset>
      <Problem>{error}</Problem>
      {!locked && !returning && (
        <div className="actions">
          <button className="button button-main" disabled={busy}
            onClick={() => run(() => reviewApplication(application.id, review))}>
            {busy ? "Saving…" : application.status === "reviewed" ? "Save changes" : "Mark as reviewed"}
          </button>
          <button className="button" disabled={busy} onClick={() => setReturning(true)}>Send back</button>
        </div>
      )}
      {!locked && returning && (
        <form className="form" onSubmit={async (e) => {
          e.preventDefault();
          if (await run(() => returnApplication(application.id, note))) setReturning(false);
        }}>
          <label className="field">
            <span>What does the student need to correct?</span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} required maxLength={500} rows={3} />
          </label>
          <div className="actions">
            <button className="button button-main" disabled={busy || !note.trim()}>Send back to student</button>
            <button type="button" className="button" onClick={() => setReturning(false)}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  );
}

export default function ReviewTab({ applications, results }) {
  const [filter, setFilter] = useState("submitted");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState(null);
  const withResult = new Set(results.map((r) => r.id));
  const needle = search.trim().toLowerCase();

  const shown = applications
    .filter((a) => (filter === "all" || a.status === filter) &&
      (!needle || `${a.name} ${a.rollNumber} ${a.email}`.toLowerCase().includes(needle)))
    .sort((a, b) => a.createdAt.toMillis() - b.createdAt.toMillis());
  // Stays open after a review moves it out of the current filter.
  const open = applications.find((a) => a.id === openId);
  const count = (status) => applications.filter((a) => a.status === status).length;

  return (
    <>
      <h1>Applications</h1>
      <div className="toolbar">
        <label className="field">
          <span>Show</span>
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            {Object.entries(STATUS).map(([key, label]) => <option key={key} value={key}>{label} ({count(key)})</option>)}
            <option value="all">All ({applications.length})</option>
          </select>
        </label>
        <label className="field">
          <span>Find a student</span>
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, roll number or email" />
        </label>
      </div>
      <div className="review-layout">
        <ul className="people">
          {shown.length === 0 && (
            <li className="empty">{needle ? "No student matches that search." : filter === "submitted" ? "Nothing is waiting for review." : "No applications here yet."}</li>
          )}
          {shown.map((a) => (
            <li key={a.id}>
              <button aria-pressed={openId === a.id} onClick={() => setOpenId(a.id)}>
                <span><strong>{a.name}</strong><span className="quiet">{a.rollNumber}</span></span>
                <span className={`tag tag-${a.status}`}>{STATUS[a.status]}</span>
              </button>
            </li>
          ))}
        </ul>
        {open
          ? <Review key={`${open.id}-${open.status}-${open.updatedAt?.toMillis()}`} application={open} locked={withResult.has(open.id)} />
          : <p className="quiet">Choose a student to check their details.</p>}
      </div>
    </>
  );
}
