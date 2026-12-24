import { useState } from "react";
import { addHostel, addRooms, deleteHostel, deleteRoom } from "../lib/api";
import { HOSTEL_TYPES, ROOM_TYPES } from "../lib/constants";
import { useAction } from "../lib/hooks";
import { Beds, Problem } from "../lib/ui";

const MAX_ROOMS = 100;

/** "101-104, 201, G2" becomes a list of room numbers. Throws a message for people. */
export function parseRoomNumbers(text) {
  const numbers = new Set();
  for (const part of text.split(",").map((p) => p.trim()).filter(Boolean)) {
    const range = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (range) {
      const [from, to] = [Number(range[1]), Number(range[2])];
      if (to < from) throw new Error(`${part} runs backwards.`);
      if (to - from >= MAX_ROOMS) throw new Error(`Add up to ${MAX_ROOMS} rooms at a time.`);
      for (let n = from; n <= to; n++) numbers.add(String(n).padStart(range[1].length, "0"));
    } else if (/^[A-Za-z0-9-]{1,12}$/.test(part)) {
      numbers.add(part);
    } else {
      throw new Error(`“${part}” isn’t a room number. Use letters, digits and hyphens.`);
    }
  }
  if (numbers.size === 0) throw new Error("Enter at least one room number.");
  if (numbers.size > MAX_ROOMS) throw new Error(`Add up to ${MAX_ROOMS} rooms at a time.`);
  return [...numbers];
}

function AddRooms({ hostel, rooms }) {
  const [text, setText] = useState("");
  const [type, setType] = useState("double");
  const [invalid, setInvalid] = useState(null);
  const { busy, error, run } = useAction();

  async function submit(event) {
    event.preventDefault();
    setInvalid(null);
    let numbers;
    try {
      numbers = parseRoomNumbers(text);
    } catch (e) {
      return setInvalid(e.message);
    }
    const existing = numbers.filter((n) => rooms.some((r) => r.number === n));
    if (existing.length) return setInvalid(`Already added: ${existing.join(", ")}.`);
    if (await run(() => addRooms(hostel.id, numbers, type))) setText("");
  }

  return (
    <form className="toolbar" onSubmit={submit}>
      <label className="field">
        <span>Room numbers for {hostel.name}</span>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="101-110, 201" />
      </label>
      <label className="field">
        <span>Type</span>
        <select value={type} onChange={(e) => setType(e.target.value)}>
          {Object.entries(ROOM_TYPES).map(([key, t]) => <option key={key} value={key}>{t.label}</option>)}
        </select>
      </label>
      <button className="button" disabled={busy}>{busy ? "Adding…" : "Add rooms"}</button>
      <Problem>{invalid ?? error}</Problem>
    </form>
  );
}

function Hostel({ hostel, rooms, taken }) {
  const { busy, error, run } = useAction();
  const beds = rooms.reduce((sum, r) => sum + ROOM_TYPES[r.type].beds, 0);
  const filled = rooms.reduce((sum, r) => sum + (taken.get(r.id) ?? 0), 0);
  return (
    <section className="hostel">
      <header>
        <h2>{hostel.name}</h2>
        <p className="quiet">{HOSTEL_TYPES[hostel.type]}, {filled} of {beds} beds taken</p>
        {rooms.length === 0 && (
          <button className="button-link" disabled={busy} onClick={() => run(() => deleteHostel(hostel.id))}>Remove hostel</button>
        )}
      </header>
      <ul className="corridor">
        {rooms.map((room) => {
          const used = taken.get(room.id) ?? 0;
          return (
            <li key={room.id} className="room">
              <strong>{room.number}</strong>
              <Beds type={room.type} taken={used} />
              {used === 0 && (
                <button className="room-remove" disabled={busy} onClick={() => run(() => deleteRoom(room.id))}
                  aria-label={`Remove room ${room.number}`}>×</button>
              )}
            </li>
          );
        })}
      </ul>
      <Problem>{error}</Problem>
      <AddRooms hostel={hostel} rooms={rooms} />
    </section>
  );
}

export default function HostelsTab({ hostels, rooms, results }) {
  const [name, setName] = useState("");
  const [type, setType] = useState("boys");
  const { busy, error, run } = useAction();
  const taken = new Map();
  for (const r of results) if (r.roomId) taken.set(r.roomId, (taken.get(r.roomId) ?? 0) + 1);
  const order = (a, b) => a.number.localeCompare(b.number, "en", { numeric: true });

  return (
    <>
      <h1>Hostels</h1>
      {hostels.length === 0 && <p>Add your first hostel, then add its rooms.</p>}
      {hostels.map((h) => (
        <Hostel key={h.id} hostel={h} rooms={rooms.filter((r) => r.hostelId === h.id).sort(order)} taken={taken} />
      ))}
      <form className="toolbar toolbar-new" onSubmit={async (e) => {
        e.preventDefault();
        if (await run(() => addHostel(name, type))) setName("");
      }}>
        <label className="field">
          <span>New hostel name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required pattern=".*\S.*" maxLength={60} />
        </label>
        <label className="field">
          <span>For</span>
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="boys">Boys</option>
            <option value="girls">Girls</option>
          </select>
        </label>
        <button className="button" disabled={busy}>Add hostel</button>
        <Problem>{error}</Problem>
      </form>
    </>
  );
}
