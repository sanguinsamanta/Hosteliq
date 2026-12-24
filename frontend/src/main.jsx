import "@fontsource-variable/anek-latin/wdth.css";
import "./styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

const root = createRoot(document.getElementById("root"));

// Loaded this way so a missing Firebase config shows a message, not a blank page.
import("./App.jsx")
  .then(({ default: App }) => root.render(<StrictMode><App /></StrictMode>))
  .catch((error) => {
    console.error(error);
    root.render(
      <main className="page"><h1>HostelIQ couldn’t start</h1><p>{error.message}</p></main>,
    );
  });
