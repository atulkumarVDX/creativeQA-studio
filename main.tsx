import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import Home from "./app/page";
import "@fontsource-variable/inter";
import "./app/globals.css";

const root = document.getElementById("root");

if (!root) {
  throw new Error("Turbo QA Studio could not find its application root.");
}

createRoot(root).render(
  <StrictMode>
    <Home />
  </StrictMode>,
);
