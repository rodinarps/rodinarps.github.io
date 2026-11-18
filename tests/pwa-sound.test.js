import { afterEach, describe, expect, it, vi } from "vitest";
import { setUpInstallButton } from "../src/pwa.js";

afterEach(() => {
  delete globalThis.window;
});

describe("installing the app", () => {
  function setUp() {
    const listeners = {};
    globalThis.window = { addEventListener: (type, handler) => (listeners[type] = handler) };
    const button = { hidden: true, addEventListener: vi.fn() };
    const onInstalled = vi.fn();
    setUpInstallButton(button, onInstalled);
    return { listeners, button, onInstalled };
  }

  it("tells the game when the browser reports that the app was installed, and hides the button", () => {
    const { listeners, button, onInstalled } = setUp();
    listeners.beforeinstallprompt({ preventDefault() {} });
    expect(button.hidden).toBe(false);

    listeners.appinstalled();
    expect(onInstalled).toHaveBeenCalledTimes(1);
    expect(button.hidden).toBe(true);
  });

  it("still works without a callback", () => {
    const listeners = {};
    globalThis.window = { addEventListener: (type, handler) => (listeners[type] = handler) };
    setUpInstallButton({ hidden: false, addEventListener: vi.fn() });
    expect(() => listeners.appinstalled()).not.toThrow();
  });
});
