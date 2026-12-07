import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import PrototypeApp from "./features/ux-prototype/prototype-app";
import "@fontsource-variable/inter";
import "./app/globals.css";

const root = document.getElementById("root");

if (!root) {
  throw new Error("Turbo QA Studio prototype could not find its application root.");
}

createRoot(root).render(
  <StrictMode>
    <PrototypeApp />
  </StrictMode>,
);
