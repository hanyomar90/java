import { DestroyRef, inject, Injectable, signal } from '@angular/core';

/**
 * Server time, ticking twice a second. Every countdown reads now() from here, so the clock on a branch PC
 * that is a few minutes off cannot make a rate look valid when the server says it is not.
 */
@Injectable({ providedIn: 'root' })
export class ServerClock {
  /** Server time minus PC time, in milliseconds. */
  readonly offset = signal(0);
  readonly now = signal(Date.now());
  private timer: ReturnType<typeof setInterval>;

  constructor() {
    this.timer = setInterval(() => this.now.set(Date.now() + this.offset()), 500);
    inject(DestroyRef).onDestroy(() => clearInterval(this.timer));
  }

  /** Measures the offset against /api/branding/clock; keeps 0 if the server cannot be reached. */
  async sync(url = '/api/branding/clock'): Promise<void> {
    try {
      const t0 = Date.now();
      const res = await fetch(url, { cache: 'no-store' });
      const t1 = Date.now();
      if (!res.ok) return;
      const { now } = (await res.json()) as { now: number };
      this.offset.set(Math.round(now - (t0 + t1) / 2));
      this.now.set(Date.now() + this.offset());
    } catch {
      /* stay on PC time */
    }
  }
}
