import { useState } from "react";
import { watchApplications, watchHostels, watchResults, watchRooms, watchSettings } from "../lib/api";
import { DEFAULT_SETTINGS } from "../lib/constants";
import { useLive } from "../lib/hooks";
import { Loading } from "../lib/ui";
import AllocateTab from "./AllocateTab";
import HostelsTab from "./HostelsTab";
import ReviewTab from "./ReviewTab";
import RulesTab from "./RulesTab";

const TABS = { review: "Applications", hostels: "Hostels", rules: "Rules", allocate: "Allocation" };

export default function AdminHome() {
  const [tab, setTab] = useState("review");
  const applications = useLive(watchApplications);
  const results = useLive(watchResults);
  const hostels = useLive(watchHostels);
  const rooms = useLive(watchRooms);
  const settings = useLive(watchSettings);

  const all = [applications, results, hostels, rooms, settings];
  const error = all.find((l) => l.error)?.error;
  const ready = !error && all.every((l) => l.value !== undefined);
  const data = ready && {
    applications: applications.value,
    results: results.value,
    hostels: [...hostels.value].sort((a, b) => a.name.localeCompare(b.name)),
    rooms: rooms.value,
    settings: settings.value ?? DEFAULT_SETTINGS,
  };
  const waiting = ready ? data.applications.filter((a) => a.status === "submitted").length : 0;

  return (
    <>
      <nav className="tabs" aria-label="Hostel office">
        {Object.entries(TABS).map(([key, label]) => (
          <button key={key} aria-current={tab === key ? "page" : undefined} onClick={() => setTab(key)}>
            {label}
            {key === "review" && waiting > 0 && <span className="count">{waiting}<span className="sr-only"> to review</span></span>}
          </button>
        ))}
      </nav>
      <main className="page page-wide">
        {!ready && <Loading error={error} />}
        {ready && tab === "review" && <ReviewTab {...data} />}
        {ready && tab === "hostels" && <HostelsTab {...data} />}
        {ready && tab === "rules" && <RulesTab settings={data.settings} saved={settings.value !== null} />}
        {ready && tab === "allocate" && <AllocateTab {...data} />}
      </main>
    </>
  );
}
