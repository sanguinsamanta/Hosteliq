import { useEffect, useState } from "react";
import AdminHome from "./admin/AdminHome";
import { signIn, signOut, watchUser } from "./lib/api";
import { useAction } from "./lib/hooks";
import { Loading, Problem } from "./lib/ui";
import StudentHome from "./student/StudentHome";

function SignIn() {
  const { busy, error, run } = useAction();
  return (
    <main className="welcome">
      <div className="welcome-copy">
        <h1>Your hostel room, decided in the open</h1>
        <p>Apply once, list the rooms you’d like, and see every point behind the decision.</p>
        <button className="button button-key" disabled={busy} onClick={() => run(signIn)}>
          {busy ? "Opening Google…" : "Sign in with Google"}
        </button>
        <p className="quiet">Use your college account if you have one.</p>
        <Problem>{error}</Problem>
      </div>
    </main>
  );
}

export default function App() {
  const [user, setUser] = useState(undefined);
  useEffect(() => watchUser(setUser), []);

  return (
    <>
      <header className="masthead">
        <span className="wordmark">HostelIQ</span>
        {user && (
          <div className="account">
            <span className="account-email">{user.email}</span>
            <button className="button-link" onClick={signOut}>Sign out</button>
          </div>
        )}
      </header>
      {user === undefined && <main className="page"><Loading /></main>}
      {user === null && <SignIn />}
      {user && (user.isAdmin ? <AdminHome key={user.uid} /> : <StudentHome key={user.uid} user={user} />)}
    </>
  );
}
