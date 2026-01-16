import { useState } from "react";
import { db } from "./firebase";
import { doc, setDoc } from "firebase/firestore";
import "./App.css";

export default function StudentForm({ user }) {

  const [form, setForm] = useState({
    distance: "",
    year: 1,
    medical: false,
    socioEconomic: "mid",
    pastUsage: false
  });

  const submit = async (e) => {
    e.preventDefault();

    await setDoc(doc(db, "applications", user.uid), {
      ...form,
      uid: user.uid,
      status: "pending",
      createdAt: new Date()
    });

    alert("Application Submitted Successfully!");
  };

  return (
    <div className="page">
      <div className="glass-card">

        <h1 className="title">🎓 HOSTELIQ</h1>
        <p className="subtitle">
          Smart & Fair Hostel Allocation powered by AI
        </p>

        <form onSubmit={submit} className="form">

          <label>📍 Distance from Campus (km)</label>
          <input
            className="input"
            type="number"
            required
            onChange={e =>
              setForm({ ...form, distance: e.target.value })
            }
          />

          <label>📚 Year of Study</label>
          <select
            className="input"
            onChange={e =>
              setForm({ ...form, year: Number(e.target.value) })
            }
          >
            <option value={1}>1st Year</option>
            <option value={2}>2nd Year</option>
            <option value={3}>3rd Year</option>
            <option value={4}>4th Year</option>
          </select>

          <div className="row">
            <label className="check">
              <input
                type="checkbox"
                onChange={e =>
                  setForm({ ...form, medical: e.target.checked })
                }
              />
              🩺 Medical Priority
            </label>

            <label className="check">
              <input
                type="checkbox"
                onChange={e =>
                  setForm({ ...form, pastUsage: e.target.checked })
                }
              />
              Used Hostel Before
            </label>
          </div>

          <label>💼 Socio-Economic Category</label>
          <select
            className="input"
            onChange={e =>
              setForm({ ...form, socioEconomic: e.target.value })
            }
          >
            <option value="low">Low Income (High Priority)</option>
            <option value="mid">Middle Income</option>
            <option value="high">High Income</option>
          </select>

          <button className="primary">
            🚀 Submit Application
          </button>

          <div className="ai-note">
            🤖 You will receive an AI explanation after allocation
          </div>

        </form>
      </div>
    </div>
  );
}
