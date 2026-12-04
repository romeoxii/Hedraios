import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { ErrorBoundary } from "./components/ErrorBoundary.tsx";
import { setToken } from "./lib/apiClient";

const hash = window.location.hash;
if (hash.startsWith("#token=")) {
    setToken(decodeURIComponent(hash.slice("#token=".length)));
    window.location.replace("/");
}

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <ErrorBoundary>
            <App />
        </ErrorBoundary>
    </StrictMode>,
);
