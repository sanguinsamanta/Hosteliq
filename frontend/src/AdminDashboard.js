import { useEffect, useState } from "react";
import { db } from "./firebase";
import { collection, getDocs, doc, setDoc, getDoc } from "firebase/firestore";
import { calculateHPS, runAllocation } from "./utils/allocation";

export default function AdminDashboard() {

  const [apps, setApps] = useState([]);
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);

    // ---- Load Applications ----
    const snap = await getDocs(collection(db, "applications"));
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    setApps(list);

    try {

  const root = await getDocs(collection(db, "config"));

  console.log("DOCS INSIDE 'config':", root.docs.map(d => d.id));

  if (root.docs.length === 0) {
    console.log("NO DOCUMENT AT ALL INSIDE config COLLECTION");
  } else {

    const firstId = root.docs[0].id;
    console.log("USING CONFIG DOCUMENT:", firstId);

    const cfgSnap = await getDoc(doc(db, "config", firstId));

    console.log("cfgSnap.exists() =", cfgSnap.exists());

    if (cfgSnap.exists()) {

      const raw = cfgSnap.data();

      const fixedConfig = {
  totalRooms: raw.totalRooms,
  weights: raw.weights
};

      console.log("NORMALIZED CONFIG:", fixedConfig);

      setConfig(fixedConfig);

    }
  }

} catch (e) {
  console.log("CONFIG ERROR:", e);
}

    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const allocate = async () => {

    console.log("RAW APPS FROM FIRESTORE:", apps);
    console.log("RAW CONFIG:", config);

    if (loading) {
      alert("Data still loading, wait 1 second");
      return;
    }

    if (!apps || apps.length === 0) {
      alert("No student applications found!");
      return;
    }

    if (!config) {
      alert("Config not loaded!");
      return;
    }

    const result = runAllocation(apps, config);

    console.log("ALLOCATION RESULT:", result);

    for (let r of result) {
      await setDoc(doc(db, "applications", r.id), r, { merge: true });
    }

    alert("Allocation complete!");
    await load();
  };

  return (
    <div style={{ marginTop: 40 }}>
      <h2>Admin Dashboard</h2>

      {loading && <p>Loading data...</p>}

      <button onClick={allocate}>Run Allocation</button>

      <table border="1" cellPadding="6" style={{ marginTop: 20 }}>
        <thead>
          <tr>
            <th>UID</th>
            <th>Score</th>
            <th>Status</th>
            <th>Room</th>
          </tr>
        </thead>

        <tbody>
          {apps.map(a => (
            <tr key={a.id}>
              <td>{a.id}</td>
              <td>{a.hpsScore || "-"}</td>
              <td>{a.status || "pending"}</td>
              <td>{a.roomNumber || "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

