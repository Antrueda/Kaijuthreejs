const TRIED_KEY = 'kaiju_brawler_updated_to';

const mainScript = (page: Document) =>
  page.querySelector('script[type="module"][src]')?.getAttribute('src')?.split('/').pop();

/**
 * A tab left open keeps the game it loaded even after a new one is published. If that has happened,
 * loads the published one with the online screen open, and returns true.
 */
export async function updateIfOutdated(roomCode: string): Promise<boolean> {
  try {
    const answer = await fetch(window.location.pathname, { cache: 'no-store', signal: AbortSignal.timeout(4000) });
    if (!answer.ok) return false;
    const latest = mainScript(new DOMParser().parseFromString(await answer.text(), 'text/html'));
    // Trying each version once avoids reloading forever if a cache keeps serving the old page.
    if (!latest || latest === mainScript(document) || sessionStorage.getItem(TRIED_KEY) === latest) return false;
    sessionStorage.setItem(TRIED_KEY, latest);
    // The extra parameter gets past caches that hold the old page.
    window.location.replace(`${window.location.pathname}?sala=${roomCode}&v=${encodeURIComponent(latest)}`);
    return true;
  } catch (error) {
    console.warn('[Kaiju Brawler] No se ha podido comprobar si hay una versión nueva.', error);
    return false;
  }
}
