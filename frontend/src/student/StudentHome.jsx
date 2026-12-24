import { useMemo, useState } from "react";
import { signOut, watchApplication, watchResult, watchSettings } from "../lib/api";
import { CRITERIA, DEFAULT_SETTINGS, emailAllowed, HOSTEL_TYPES, INCOME, ROOM_TYPES, YEARS } from "../lib/constants";
import { useLive } from "../lib/hooks";
import { Loading } from "../lib/ui";
import ApplicationForm from "./ApplicationForm";
import ResultPage from "./ResultPage";

function Summary({ application }) {
  const rows = [
    ["Hostel", HOSTEL_TYPES[application.hostelType]],
    ["Year", YEARS[application.year]],
    ["Distance from home", `${application.distanceKm} km`],
    ["Medical need", application.medical ? "Yes" : "No"],
    ["Family income", INCOME[application.incomeBand]],
    ["Had a hostel room before", application.pastUsage ? "Yes" : "No"],
    ["Room choices", application.roomPreferences.map((t) => ROOM_TYPES[t].label).join(", then ")],
  ];
  return (
    <dl className="facts">
      {rows.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

function Weights({ settings }) {
  return (
    <aside className="weights">
      <h2>How rooms are decided</h2>
      <p>Applications are scored out of 100. The highest score chooses first.</p>
      <ul>
        {Object.entries(CRITERIA).map(([key, label]) => (
          <li key={key}><span>{label}</span><strong>{settings.weights[key]}</strong></li>
        ))}
      </ul>
      <p className="quiet">
        Points for distance reach their maximum at {settings.maxDistanceKm} km. The hostel office
        checks each claim, and a claim it can’t confirm earns no points.
      </p>
    </aside>
  );
}

export default function StudentHome({ user }) {
  const watchMine = useMemo(() => watchApplication(user.uid), [user.uid]);
  const watchMyResult = useMemo(() => watchResult(user.uid), [user.uid]);
  const settingsLive = useLive(watchSettings);
  const applicationLive = useLive(watchMine);
  const resultLive = useLive(watchMyResult);
  const [editing, setEditing] = useState(false);

  const error = settingsLive.error || applicationLive.error || resultLive.error;
  if ([settingsLive, applicationLive, resultLive].some((l) => l.value === undefined) || error) {
    return <main className="page"><Loading error={error} /></main>;
  }

  const settings = settingsLive.value ?? DEFAULT_SETTINGS;
  const application = applicationLive.value;
  const result = resultLive.value;

  if (result) return <main className="page"><ResultPage result={result} /></main>;

  if (!emailAllowed(user.email, settings)) {
    return (
      <main className="page">
        <h1>Use your college account</h1>
        <p>Applications need an address ending in @{settings.collegeDomain}. You’re signed in as {user.email}.</p>
        <button className="button" onClick={signOut}>Sign out and switch account</button>
      </main>
    );
  }

  const returned = application?.status === "returned";
  const mayEdit = settings.applicationsOpen || returned;

  if (!application && !mayEdit) {
    return (
      <main className="page">
        <h1>Applications are closed</h1>
        <p>The hostel office isn’t taking applications right now. Contact them if you think this is wrong.</p>
      </main>
    );
  }

  if (!application || returned || editing) {
    return (
      <main className="page page-split">
        <div>
          <h1>{application ? "Change your application" : "Apply for a room"}</h1>
          {returned && (
            <div className="notice notice-warn">
              <strong>The hostel office needs you to correct something.</strong>
              <p>{application.reviewNote}</p>
            </div>
          )}
          <ApplicationForm
            user={user}
            existing={application}
            onDone={() => setEditing(false)}
            onCancel={editing && !returned ? () => setEditing(false) : null}
          />
        </div>
        <Weights settings={settings} />
      </main>
    );
  }

  return (
    <main className="page page-split">
      <div>
        <h1>{application.status === "reviewed" ? "Your application has been checked" : "Your application is in"}</h1>
        <p>
          {application.status === "reviewed"
            ? "Your result will appear here once rooms are allocated."
            : "The hostel office will check your details next. Your result will appear here."}
        </p>
        <Summary application={application} />
        {mayEdit && (
          <>
            <button className="button" onClick={() => setEditing(true)}>Change application</button>
            <p className="quiet">You can make changes until applications close. The office will check it again.</p>
          </>
        )}
      </div>
      <Weights settings={settings} />
    </main>
  );
}
