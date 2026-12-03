/**
 * Détection des films d'une page (version 0.1 : JSON-LD Movie, puis Open Graph video.movie).
 *
 * Cette fonction est injectée telle quelle par chrome.scripting.executeScript({ func }) :
 * elle doit rester AUTONOME (aucune variable ni import extérieur) et renvoyer des données sérialisables.
 *
 * @param {Document} [doc]
 * @returns {{ titre: string, titreOriginal?: string, autresTitres?: string[], annee?: number, imdbId?: string, affiche?: string }[]}
 */
export function detecterFilms(doc = document) {
  const films = [];
  const vus = new Set();

  const texte = (v) =>
    typeof v === 'string'
      ? v
          .replace(/&apos;|&#0?39;/g, '’')
          .replace(/&quot;/g, '"')
          .replace(/&amp;/g, '&')
          .replace(/\s+/g, ' ')
          .trim()
      : '';
  const liste = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
  const estDeType = (noeud, type) => liste(noeud['@type']).some((t) => String(t).replace(/^.*[/:]/, '') === type);
  const imdbDe = (...valeurs) => {
    for (const v of valeurs.flatMap(liste)) {
      const m = String(typeof v === 'object' && v ? v['@id'] ?? v.url ?? '' : v).match(/imdb\.com\/title\/(tt\d{5,})/);
      if (m) return m[1];
    }
    return undefined;
  };
  const imageDe = (v) => {
    const premiere = liste(v)[0];
    const url = typeof premiere === 'string' ? premiere : premiere?.url ?? premiere?.contentUrl;
    return typeof url === 'string' && /^https?:\/\//.test(url) ? url : undefined;
  };
  const anneeDe = (...valeurs) => {
    for (const v of valeurs) {
      const m = String(v ?? '').match(/\b(18[89]\d|19\d\d|20\d\d)\b/);
      if (m) return Number(m[1]);
    }
    return undefined;
  };

  const ajouter = (film) => {
    if (!film.titre) return;
    const cle = film.imdbId || `${film.titre.toLowerCase()}|${film.annee ?? ''}`;
    if (vus.has(cle)) return;
    vus.add(cle);
    films.push(film);
  };

  const parcourir = (noeud, profondeur = 0) => {
    if (!noeud || typeof noeud !== 'object' || profondeur > 8) return;
    if (Array.isArray(noeud)) {
      noeud.forEach((n) => parcourir(n, profondeur + 1));
      return;
    }
    if (estDeType(noeud, 'Movie')) {
      const autres = liste(noeud.alternateName).map(texte).filter(Boolean);
      ajouter({
        titre: texte(noeud.name),
        titreOriginal: autres[0],
        autresTitres: autres.length ? autres : undefined,
        annee: anneeDe(noeud.datePublished, noeud.dateCreated, noeud.releasedEvent?.startDate),
        imdbId: imdbDe(noeud.sameAs, noeud.url, noeud['@id']),
        affiche: imageDe(noeud.image),
      });
    }
    for (const cle of ['@graph', 'itemListElement', 'item', 'mainEntity', 'workFeatured', 'about']) {
      if (noeud[cle]) parcourir(noeud[cle], profondeur + 1);
    }
  };

  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      parcourir(JSON.parse(script.textContent ?? ''));
    } catch {
      // JSON-LD invalide : ignoré sans bruit.
    }
  }

  if (!films.length) {
    const meta = (nom) =>
      doc.querySelector(`meta[property="${nom}"], meta[name="${nom}"]`)?.getAttribute('content')?.trim() ?? '';
    if (/^video\.movie$/i.test(meta('og:type'))) {
      const brut = texte(meta('og:title'));
      const annee = anneeDe(brut.match(/\((\d{4})\)/)?.[1]);
      // « Titre (2010) ⭐ 8.8 | … » : tout ce qui suit l'année tombe ; sans année, seul le nom du site après « | ».
      const titre = (annee ? brut.replace(/\s*\(\d{4}\).*$/, '') : brut.replace(/\s+\|\s+[^|]+$/, '')).trim();
      ajouter({ titre, annee, imdbId: imdbDe(meta('og:url'), doc.location?.href), affiche: imageDe(meta('og:image')) });
    }
  }

  return films.slice(0, 60);
}
