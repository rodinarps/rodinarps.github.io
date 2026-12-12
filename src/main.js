import { App } from "./app.js";
import { registerServiceWorker, setUpInstallButton } from "./pwa.js";
import { getBrowserStorage } from "./storage/browserStorage.js";
import { HistoryStore } from "./storage/historyStore.js";
import { PreferencesStore } from "./storage/preferences.js";
import { requireElement } from "./ui/dom.js";
import { HistoryView } from "./ui/historyView.js";
import { hydrateIcons } from "./ui/icons.js";
import { applyLanguage } from "./ui/language.js";
import { blockSelection } from "./ui/noSelection.js";
import { SettingsDialog } from "./ui/settingsDialog.js";
import { GameView } from "./ui/view.js";

const storage = getBrowserStorage();
const preferencesStore = new PreferencesStore(storage);
const preferences = preferencesStore.load();

blockSelection();
applyLanguage(preferences.language);
hydrateIcons();

new App(
  new GameView(),
  new SettingsDialog(),
  new HistoryView(),
  new HistoryStore(storage),
  preferencesStore,
  preferences,
).start();

// The page is translated and drawn: show it (see public/early-language.js).
document.documentElement.removeAttribute("data-language-pending");

setUpInstallButton(requireElement("#install-button"));
registerServiceWorker();
