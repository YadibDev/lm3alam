/** With live updates, a page still asks this often, in case a message was lost. */
const LIVE_EVERY_MS = 30_000;

const listeners = new Set<(jobId: number) => void>();
let live = false;

/** Live updates work, or not: then the pages ask the server often. Set by notifications/live.ts. */
export function setLive(on: boolean): void {
  live = on;
}

/** The server says that this job changed; 0 is "any job". */
export function jobChanged(jobId: number): void {
  for (const listener of [...listeners]) listener(jobId);
}

/** Never two at once. A call while it works makes it work once more, so the last change is always seen. */
export function oneAtATime(work: () => unknown): () => Promise<void> {
  let running = false;
  let again = false;
  return async () => {
    again = true;
    if (running) return;
    running = true;
    try {
      while (again) {
        again = false;
        await work();
      }
    } finally {
      running = false;
    }
  };
}

/**
 * Calls `changed` when the job may have changed: new offers, the maalem arrived, a final price...
 * `jobId` 0 listens to every job.
 *
 * The server tells the page at once (notifications/live.ts). Without that connection the page asks
 * every few seconds. Always once more when the page comes back.
 */
export function onJobChanged(
  jobId: number,
  changed: (jobId: number) => unknown,
  everyMs = 3000,
): () => void {
  let timer: ReturnType<typeof setInterval> | null = null;
  let asked = Date.now();
  const ask = oneAtATime(() => {
    asked = Date.now();
    return changed(jobId);
  });

  const start = () => {
    timer ??= setInterval(() => {
      if (!live || Date.now() - asked >= LIVE_EVERY_MS) void ask();
    }, everyMs);
  };
  const stop = () => {
    if (timer !== null) clearInterval(timer);
    timer = null;
  };
  const onVisibility = () => {
    if (document.visibilityState === 'visible') {
      void ask();
      start();
    } else {
      stop();
    }
  };
  const onLive = (id: number) => {
    if (document.visibilityState === 'visible' && (!id || !jobId || id === jobId)) void ask();
  };

  document.addEventListener('visibilitychange', onVisibility);
  listeners.add(onLive);
  if (document.visibilityState === 'visible') start();
  return () => {
    stop();
    listeners.delete(onLive);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
