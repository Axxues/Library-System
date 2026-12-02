// Retry helper for the API's designed back-pressure: a full database queue answers 503
// "server busy, try again", and the right client behaviour is to wait and try again.
export const BUSY_MESSAGE = 'server busy, try again';

export const isBusyError = (e) => Boolean(e) && e.message === BUSY_MESSAGE;

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function withBusyRetry(
  fn,
  { attempts = 6, delaysMs = [500, 1000, 2000, 4000, 8000], onBusy, sleep = defaultSleep } = {}
) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (!isBusyError(e) || attempt >= attempts) throw e;
      const retryInMs = delaysMs[Math.min(attempt - 1, delaysMs.length - 1)];
      if (onBusy) onBusy({ attempt, retryInMs });
      await sleep(retryInMs);
    }
  }
}
