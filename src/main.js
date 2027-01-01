import { App } from "./app.js";
import { registerServiceWorker, setUpInstallButton } from "./pwa.js";
import { getBrowserStorage } from "./storage/browserStorage.js";
import { HistoryStore } from "./storage/historyStore.js";
import { SudokuHistoryStore } from "./storage/sudokuHistoryStore.js";
import { UltimateHistoryStore } from "./storage/ultimateHistoryStore.js";
import { XoHistoryStore } from "./storage/xoHistoryStore.js";
import { PreferencesStore } from "./storage/preferences.js";
import { requireElement } from "./ui/dom.js";
import { HistoryView } from "./ui/historyView.js";
import { hydrateIcons } from "./ui/icons.js";
import { applyLanguage } from "./ui/language.js";
import { blockSelection } from "./ui/noSelection.js";
import { SettingsDialog } from "./ui/settingsDialog.js";
import { bindTapSounds, SoundPlayer } from "./ui/sound.js";
import { SoundToggle } from "./ui/soundToggle.js";
import { SudokuScreen } from "./ui/sudokuScreen.js";
import { UltimateScreen } from "./ui/ultimateScreen.js";
import { XoScreen } from "./ui/xoScreen.js";
import { GameView } from "./ui/view.js";

const storage = getBrowserStorage();
const preferencesStore = new PreferencesStore(storage);
const preferences = preferencesStore.load();

blockSelection();
applyLanguage(preferences.language);
hydrateIcons();

// Sound starts only at the first click or key press (browsers keep audio locked until then), and only if it is on.
const sound = new SoundPlayer({ enabled: preferences.sound });
sound.unlockOnFirstGesture();
bindTapSounds(sound);
if (preferences.sound) void sound.preload();

new App(
  new GameView(),
  new SettingsDialog(),
  new HistoryView(),
  new HistoryStore(storage),
  preferencesStore,
  preferences,
  sound,
  new SoundToggle(),
  [
    new XoScreen({ sound, history: new XoHistoryStore(storage) }),
    new UltimateScreen({ sound, history: new UltimateHistoryStore(storage) }),
    new SudokuScreen({ sound, history: new SudokuHistoryStore(storage) }),
  ],
).start();

// The page is translated and drawn: show it (see early-language.js).
document.documentElement.removeAttribute("data-language-pending");

setUpInstallButton(requireElement("#install-button"), () => sound.play("success"));
registerServiceWorker();
