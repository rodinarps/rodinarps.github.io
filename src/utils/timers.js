/** Wraps setInterval so callers never juggle raw timer ids. */
export class RepeatingTimer {
  id = null;

  start(callback, intervalMs) {
    this.stop();
    this.id = window.setInterval(callback, intervalMs);
  }

  stop() {
    if (this.id === null) return;
    window.clearInterval(this.id);
    this.id = null;
  }
}

/** Wraps setTimeout; scheduling again replaces the pending call. */
export class DelayedAction {
  id = null;

  schedule(callback, delayMs) {
    this.cancel();
    this.id = window.setTimeout(() => {
      this.id = null;
      callback();
    }, delayMs);
  }

  cancel() {
    if (this.id === null) return;
    window.clearTimeout(this.id);
    this.id = null;
  }
}
