// Schedule only after completion, with a hard watchdog timeout so a dead overnight socket can never freeze polling.
export function pollAfterCompletion(
  action,
  {
    intervalMs = 60000,
    maxRunMs = 20000,
    schedule = setTimeout,
    cancel = clearTimeout,
    visibility = globalThis.document,
  } = {},
) {
  let stopped = false;
  let timer;
  let running = false;
  let runSeq = 0;

  const visible = () => !visibility || visibility.visibilityState !== 'hidden';

  const run = async () => {
    if (stopped || running || !visible()) return;
    running = true;
    const seq = ++runSeq;
    let watchdog;
    try {
      const task = action();
      if (maxRunMs > 0) {
        await Promise.race([
          task,
          new Promise((resolve) => {
            watchdog = setTimeout(() => resolve('WATCHDOG_TIMEOUT'), maxRunMs);
            watchdog.unref?.();
          }),
        ]);
      } else {
        await task;
      }
    } catch {
      // Caller handles its own errors; never wedge the polling loop
    } finally {
      clearTimeout(watchdog);
      if (runSeq === seq) {
        running = false;
        if (!stopped && visible()) timer = schedule(run, intervalMs);
      }
    }
  };

  const changed = () => {
    cancel(timer);
    if (visible()) run();
  };

  visibility?.addEventListener('visibilitychange', changed);
  run();
  return () => {
    stopped = true;
    cancel(timer);
    visibility?.removeEventListener('visibilitychange', changed);
  };
}
