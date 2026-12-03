// Version chargée contre version du dossier (extension non empaquetée).
// Brave garde la version installée tant qu'on ne recharge pas l'extension, mais relit les pages
// (popup, options) sur le disque : nouvelles pages, ancien service worker, anciennes autorisations.

/**
 * @returns {Promise<{ chargee: string, disque: string } | null>} les deux versions si elles diffèrent
 */
export async function versionPerimee() {
  try {
    const disque = await (await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' })).json();
    const chargee = chrome.runtime.getManifest().version;
    return disque?.version && disque.version !== chargee ? { chargee, disque: disque.version } : null;
  } catch {
    return null;
  }
}
