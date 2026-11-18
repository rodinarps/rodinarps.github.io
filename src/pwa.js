const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/**
 * The offline worker stays off on your own computer (localhost), so nothing is stored under your feet while you
 * edit the game. Add ?sw to the address to try it there. Everywhere else (the real website) it is on.
 */
export function shouldRegisterServiceWorker({ hostname, search }) {
  const developing = LOCAL_HOSTS.includes(hostname);
  return !developing || new URLSearchParams(search).has("sw");
}

/**
 * Lets the game work without internet. It silently gives up where the browser has no service workers:
 * the game works the same, just online only.
 */
export function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;

  if (!shouldRegisterServiceWorker(window.location)) {
    // Remove a worker left over from an earlier ?sw test, so edits show up on a normal reload.
    void navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => registrations.forEach((registration) => void registration.unregister()))
      .catch(() => {});
    return;
  }

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {
      // Offline support is a bonus; the game itself does not depend on it.
    });
  });
}

/**
 * Shows an "Install app" button when the browser says the game can be installed (Chrome, Edge, Android).
 * Safari has no such event: there, Share -> Add to Home Screen does the same job.
 * `onInstalled` is called once the browser reports that the game was installed.
 */
export function setUpInstallButton(button, onInstalled = () => {}) {
  let offer = null;

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    offer = event;
    button.hidden = false;
  });

  window.addEventListener("appinstalled", () => {
    offer = null;
    button.hidden = true;
    onInstalled();
  });

  button.addEventListener("click", () => {
    const pending = offer;
    if (!pending) return;
    offer = null; // an offer can only be used once
    button.hidden = true;
    void pending.prompt();
  });
}
