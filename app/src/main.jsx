import { createRoot } from "react-dom/client";
import "./global.css";
import App from "./App.jsx";
import { installerMiseAJour } from "./lib/miseAJour.js";

createRoot(document.getElementById("root")).render(<App />);

/* Pas de service worker en développement : il servirait des fichiers en cache
   par-dessus le rechargement à chaud. */
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    installerMiseAJour({ sw: navigator.serviceWorker, doc: document, storage: localStorage, recharger: () => location.reload() });
  });
}
