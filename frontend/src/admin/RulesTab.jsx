import { useState } from "react";
import { saveSettings } from "../lib/api";
import { CRITERIA } from "../lib/constants";
import { useAction } from "../lib/hooks";
import { Problem } from "../lib/ui";

export default function RulesTab({ settings, saved }) {
  const [draft, setDraft] = useState(settings);
  const [done, setDone] = useState(false);
  const { busy, error, run } = useAction();
  const change = (fields) => { setDone(false); setDraft((d) => ({ ...d, ...fields })); };
  const total = Object.values(draft.weights).reduce((sum, w) => sum + Number(w), 0);

  async function submit(event) {
    event.preventDefault();
    const ok = await run(() => saveSettings({
      applicationsOpen: draft.applicationsOpen,
      collegeDomain: draft.collegeDomain.trim().toLowerCase().replace(/^@/, ""),
      maxDistanceKm: Number(draft.maxDistanceKm),
      weights: Object.fromEntries(Object.entries(draft.weights).map(([k, v]) => [k, Number(v)])),
    }));
    setDone(ok);
  }

  return (
    <>
      <h1>Rules</h1>
      {!saved && <p className="notice notice-warn">These are suggested rules. Students can’t apply until you save them with applications open.</p>}
      <form className="form" onSubmit={submit}>
        <label className="check check-lead">
          <input type="checkbox" checked={draft.applicationsOpen} onChange={(e) => change({ applicationsOpen: e.target.checked })} />
          <span>Applications are open</span>
        </label>
        <label className="field">
          <span>College email domain</span>
          <input value={draft.collegeDomain} onChange={(e) => change({ collegeDomain: e.target.value })}
            placeholder="college.ac.in" pattern="\s*@?[A-Za-z0-9\-]+(\.[A-Za-z0-9\-]+)+\s*" />
          <span className="hint">Leave empty to accept any Google account. Once set, only this domain can apply.</span>
        </label>
        <fieldset>
          <legend>Points for each criterion</legend>
          {Object.entries(CRITERIA).map(([key, label]) => (
            <label key={key} className="weight">
              <span>{label}</span>
              <input type="number" min="0" max="100" step="1" required value={draft.weights[key]}
                onChange={(e) => change({ weights: { ...draft.weights, [key]: e.target.value } })} />
            </label>
          ))}
          <p className={total === 100 ? "quiet" : "wrong"} role="status">
            {total === 100 ? "Adds up to 100." : `Adds up to ${total}. It needs to be exactly 100.`}
          </p>
        </fieldset>
        <label className="field field-short">
          <span>Distance that earns full points, in km</span>
          <input type="number" min="1" max="20000" required value={draft.maxDistanceKm}
            onChange={(e) => change({ maxDistanceKm: e.target.value })} />
        </label>
        <Problem>{error}</Problem>
        <div className="actions">
          <button className="button button-main" disabled={busy || total !== 100}>{busy ? "Saving…" : "Save rules"}</button>
          {done && <span role="status">Rules saved.</span>}
        </div>
      </form>
    </>
  );
}
