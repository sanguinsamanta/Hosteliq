import { signInAnonymously } from "firebase/auth";
import { auth } from "./firebase";
import { useEffect, useState } from "react";
import StudentForm from "./StudentForm";
import AdminDashboard from "./AdminDashboard";

function App() {
  const [user, setUser] = useState(null);
  const [mode, setMode] = useState("student");

  useEffect(() => {
    signInAnonymously(auth).then((res) => {
      setUser(res.user);
    });
  }, []);

  return (
    <div style={{ padding: 40 }}>
      <h1>HOSTELIQ</h1>

      {/* Switch buttons */}
      <div style={{ marginBottom: 20 }}>
        <button onClick={() => setMode("student")}>Student View</button>
        <button onClick={() => setMode("admin")}>Admin View</button>
      </div>

      {user && mode === "student" && <StudentForm user={user} />}
      {mode === "admin" && <AdminDashboard />}
    </div>
  );
}

export default App;
