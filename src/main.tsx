import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { restoreTheme } from "./theme";

void restoreTheme();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
