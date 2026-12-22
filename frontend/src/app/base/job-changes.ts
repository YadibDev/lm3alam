/**
 * Calls `changed` when the job may have changed: new offers, the maalem arrived,
 * a final price...
 *
 * STAND-IN: until person 2 sends live updates, it asks the server every 3 seconds
 * while the page is visible, and once more when the page comes back. Pages only
 * use this function, so the real live updates can replace it without touching them.
 */
export function onJobChanged(
  jobId: number,
  changed: (jobId: number) => void,
  everyMs = 3000,
): () => void {
  let timer: ReturnType<typeof setInterval> | null = null;

  const start = () => {
    if (timer === null) timer = setInterval(() => changed(jobId), everyMs);
  };
  const stop = () => {
    if (timer !== null) clearInterval(timer);
    timer = null;
  };
  const onVisibility = () => {
    if (document.visibilityState === 'visible') {
      changed(jobId);
      start();
    } else {
      stop();
    }
  };

  document.addEventListener('visibilitychange', onVisibility);
  if (document.visibilityState === 'visible') start();
  return () => {
    stop();
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
