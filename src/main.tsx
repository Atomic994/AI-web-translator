import { createRoot } from "react-dom/client";
import { Suspense } from "react";
import "./index.css";
import App from "./App.tsx";
import ThemeProvider from "./providers/ThemeProvider.tsx";
import "./i18n";
import "./styles/globals.css";
import "./styles/platform.css";
import "./styles/v3.css";
import "./styles/workspace.css";

createRoot(document.getElementById("root")!).render(<ThemeProvider><Suspense><App /></Suspense></ThemeProvider>);
