import { ROOM_TYPES } from "./constants";

export function Beds({ type, taken = 0, mine = false }) {
  const { beds, label } = ROOM_TYPES[type];
  return (
    <span className={`beds${mine ? " beds-mine" : ""}`} role="img"
      aria-label={mine ? `${label}, one bed is yours` : `${label}, ${taken} of ${beds} beds taken`}>
      {Array.from({ length: beds }, (_, i) => (
        <span key={i} className={`bed${i < (mine ? 1 : taken) ? " bed-taken" : ""}`} />
      ))}
    </span>
  );
}

export function Problem({ children }) {
  return children ? <p className="notice notice-bad" role="alert">{children}</p> : null;
}

export function Loading({ error }) {
  return error ? <Problem>{error}</Problem> : <p className="quiet" role="status">Loading…</p>;
}
