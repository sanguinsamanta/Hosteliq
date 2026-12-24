import { useState } from "react";
import { submitApplication } from "../lib/api";
import { HOSTEL_TYPES, INCOME, ROOM_TYPES, YEARS } from "../lib/constants";
import { useAction } from "../lib/hooks";
import { Beds, Problem } from "../lib/ui";

// Choices that affect the score start empty, so nothing is ever chosen for the student.
const blank = (user) => ({
  name: user.name, rollNumber: "", hostelType: "", year: "", distanceKm: "",
  medical: null, incomeBand: "", pastUsage: null, roomPreferences: ["single", "double", "triple"],
});

function Choice({ legend, name, options, value, onChange, hint }) {
  return (
    <fieldset>
      <legend>{legend}</legend>
      {hint && <p className="hint">{hint}</p>}
      <div className="choices">
        {options.map(([key, label]) => (
          <label key={String(key)} className="choice">
            <input type="radio" name={name} required checked={value === key} onChange={() => onChange(key)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function ApplicationForm({ user, existing, onDone, onCancel }) {
  const [form, setForm] = useState(() => ({ ...blank(user), ...existing }));
  const { busy, error, run } = useAction();
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  const move = (index, by) =>
    setForm((f) => {
      const list = [...f.roomPreferences];
      [list[index], list[index + by]] = [list[index + by], list[index]];
      return { ...f, roomPreferences: list };
    });

  async function submit(event) {
    event.preventDefault();
    if (await run(() => submitApplication(user, form, existing))) onDone();
  }

  const yesNo = [[true, "Yes"], [false, "No"]];
  return (
    <form onSubmit={submit} className="form">
      <label className="field">
        <span>Full name</span>
        <input value={form.name} onChange={(e) => set("name")(e.target.value)} required pattern=".*\S.*" maxLength={100} autoComplete="name" />
      </label>
      <label className="field">
        <span>Roll number</span>
        <input value={form.rollNumber} onChange={(e) => set("rollNumber")(e.target.value)} required pattern=".*\S.*" maxLength={40} />
      </label>
      <Choice legend="Which hostel are you applying to?" name="hostelType"
        options={Object.entries(HOSTEL_TYPES)} value={form.hostelType} onChange={set("hostelType")} />
      <Choice legend="Year of study" name="year" options={Object.entries(YEARS).map(([k, v]) => [Number(k), v])}
        value={form.year} onChange={set("year")} />
      <label className="field field-short">
        <span>Distance from home to campus, in km</span>
        <input type="number" inputMode="decimal" min="0" max="20000" step="any" required
          value={form.distanceKm} onChange={(e) => set("distanceKm")(e.target.value)} />
      </label>
      <Choice legend="Family income" name="incomeBand" options={Object.entries(INCOME)}
        value={form.incomeBand} onChange={set("incomeBand")} hint="Keep your income certificate ready for the hostel office." />
      <Choice legend="Do you have a medical need for a hostel room?" name="medical" options={yesNo}
        value={form.medical} onChange={set("medical")}
        hint="The office will ask you for proof in person. Don’t write any medical details here." />
      <Choice legend="Have you had a hostel room before?" name="pastUsage" options={yesNo}
        value={form.pastUsage} onChange={set("pastUsage")} />

      <fieldset>
        <legend>Your room choices, favourite first</legend>
        <ol className="ranking">
          {form.roomPreferences.map((type, i) => (
            <li key={type}>
              <Beds type={type} />
              <span className="ranking-name">{ROOM_TYPES[type].label}</span>
              <button type="button" className="button-small" disabled={i === 0} onClick={() => move(i, -1)}
                aria-label={`Move ${ROOM_TYPES[type].label} up`}>Up</button>
              <button type="button" className="button-small" disabled={i === 2} onClick={() => move(i, 1)}
                aria-label={`Move ${ROOM_TYPES[type].label} down`}>Down</button>
            </li>
          ))}
        </ol>
      </fieldset>

      <Problem>{error}</Problem>
      <div className="actions">
        <button className="button button-main" disabled={busy}>
          {busy ? "Sending…" : existing ? "Send changes" : "Send application"}
        </button>
        {onCancel && <button type="button" className="button" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
