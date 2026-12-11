import { createRoot } from "react-dom/client";
import { Suspense } from "react";
import "./index.css";
import App from "./App.tsx";
import ThemeProvider from "./providers/ThemeProvider.tsx";
import "./i18n";
import "./styles/globals.css";
import "./styles/platform.css";

createRoot(document.getElementById("root")!).render(<ThemeProvider><Suspense><App /></Suspense></ThemeProvider>);
