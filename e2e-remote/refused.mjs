// The web host refused a part of the app. Its gateway answers a burst of
// requests with HTTP 429 now and then; the app tries again by itself, and when
// that does not help it asks for a reload, since a browser keeps a module that
// failed as failed for the life of the page. A person waits a moment and
// reloads, and so does the run: it is no sync failure, and a run that ends
// with it says so.

/** How long to wait before each reload: the gateway's limit needs time to pass. */
export const RELOAD_WAITS_MS = Object.freeze([10_000, 30_000, 60_000]);

/**
 * Whether a text – the app's own words (`chunk.offline`, German and English)
 * or the browser's – says that a part of the app did not arrive.
 *
 * @param {unknown} text
 */
export const isRefusedPart = (text) =>
  /Ein Teil der App kam auch nach mehreren Versuchen nicht an|part of the app did not arrive|Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError/i.test(
    String(text ?? ""),
  );

/** A step that failed because the web host refused a part of the app. */
export class RefusedPartError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message);
    this.name = "RefusedPartError";
  }
}

/**
 * Take a step; when it failed because a part of the app was refused, wait and
 * take `again` instead, which starts with a reload. Any other failure is
 * passed on at once.
 *
 * @template T
 * @param {() => Promise<T>} step
 * @param {{
 *   again: () => Promise<T>,
 *   waits?: readonly number[],
 *   onWait?: (ms: number, attempt: number) => void,
 *   sleep?: (ms: number) => Promise<unknown>
 * }} options
 * @returns {Promise<T>}
 */
export async function pastRefusals(
  step,
  {
    again,
    waits = RELOAD_WAITS_MS,
    onWait = () => {},
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  },
) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await (attempt === 0 ? step() : again());
    } catch (error) {
      if (!(error instanceof RefusedPartError) || attempt >= waits.length)
        throw error;
      onWait(waits[attempt], attempt + 1);
      await sleep(waits[attempt]);
    }
  }
}
