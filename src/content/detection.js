/*
 * Détection des films d'une page (specs 001, 002, 004).
 *
 * Script CLASSIQUE et AUTONOME : aucun import ni export. Il est injecté dans les pages par
 * chrome.scripting (popup) ou par les scripts enregistrés (mode pastilles), et importé pour
 * ses fonctions pures par le popup, le service worker et les tests. Il expose globalThis.__verdict,
 * qui vit dans le monde isolé de l'extension : la page ne le voit pas.
 */
(() => {
  const VERSION = 6;
  if (globalThis.__verdict?.version === VERSION) return;

  const ANNEE_MAX = new Date().getFullYear() + 2;
  const LIMITE = 60;

  /* ---------- Outils de texte ---------- */

  /** @param {unknown} v */
  const texte = (v) =>
    typeof v === 'string'
      ? v
          .replace(/&apos;|&#0?39;/g, '’')
          .replace(/&quot;/g, '"')
          .replace(/&amp;/g, '&')
          .replace(/\s+/g, ' ')
          .trim()
      : '';

  /** Clé de regroupement : minuscules, sans accents ni ponctuation. @param {string} t */
  const cleTitre = (t) =>
    t
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();

  /** @param {unknown} v */
  const anneeValide = (v) => {
    const n = Number(v);
    return Number.isInteger(n) && n >= 1888 && n <= ANNEE_MAX ? n : undefined;
  };

  /** Première année plausible d'un texte. @param {...unknown} valeurs */
  const anneeDe = (...valeurs) => {
    for (const v of valeurs) {
      for (const m of String(v ?? '').matchAll(/\b(18[89]\d|19\d\d|20\d\d)\b/g)) {
        const a = anneeValide(m[1]);
        if (a) return a;
      }
    }
    return undefined;
  };

  /* ---------- Séries (spec 005) ---------- */

  const SAISON = /\s*(?:[-–—:,|]\s*)?\(?\b(?:saison|season|staffel|temporada)\s*(\d{1,2})\b\)?(?:\s*(?:[-–—:,]\s*)?(?:[ée]pisode|ep\.?)\s*\d{1,3})?\s*$/i;
  const SXX = /\s*(?:[-–—:]\s*)?\bS(\d{1,2})(?:\s*E\d{1,3})?\s*$/i;
  const MOT_SERIE = /\s*[([]\s*(?:mini[- ]?s[ée]rie|s[ée]rie(?: tv)?|tv series|tv mini series)\s*[)\]]\s*$/i;

  /**
   * Indices de série dans un titre, retirés du titre cherché :
   * « Dexter : Resurrection – Saison 2 » → { titre: 'Dexter : Resurrection', saison: 2, serie: true }.
   * @param {string} brut
   */
  function indicesSerie(brut) {
    let titre = brut;
    let saison;
    let serie = false;
    let m = titre.match(MOT_SERIE);
    if (m) {
      titre = titre.slice(0, m.index);
      serie = true;
    }
    m = titre.match(SAISON) ?? titre.match(SXX);
    if (m && m.index > 0) {
      saison = Number(m[1]);
      titre = titre.slice(0, m.index);
      serie = true;
    }
    titre = titre.replace(/[\s\-–—:,|]+$/, '').trim();
    return { titre: titre || brut, saison, serie };
  }

  /* ---------- Animés (spec 007) ---------- */

  const LANGUES_ANIME = /\s*[([]\s*(?:vf|vostfr|vosta|vo|jap|jp|cn|kr|multi)\s*[)\]]/gi;
  const SAISONS_ANIME = [
    /\s+(\d{1,2})(?:st|nd|rd|th)\s+season$/i,
    /\s*[-–:,]?\s*\b(?:saison|season)\s+(\d{1,2})$/i,
    /\s+S(\d{1,2})$/,
    /\s*第(\d{1,2})期$/,
  ];

  /**
   * Titre d'animé tel que l'écrivent les sites : « Magic Knight Rayearth (2026) (VF) » → titre, année ;
   * « Tantei wa mou, Shindeiru. 2 » → titre et saison 2. `complet` garde la saison (titre de la fiche AniList de suite).
   * « Part 2 » reste dans le titre : sur AniList, c'est le nom de la fiche.
   * @param {string} brut
   * @returns {{ titre: string, complet: string, annee?: number, saison?: number }}
   */
  function titreAnime(brut) {
    let complet = texte(brut).replace(LANGUES_ANIME, '').trim();
    let annee;
    const a = complet.match(/\s*\((\d{4})\)/);
    if (a && anneeValide(a[1])) {
      annee = anneeValide(a[1]);
      complet = (complet.slice(0, a.index) + complet.slice(a.index + a[0].length)).trim();
    }
    let titre = complet;
    let saison;
    for (const motif of SAISONS_ANIME) {
      const m = titre.match(motif);
      if (m && m.index > 0) {
        saison = Number(m[1]);
        titre = titre.slice(0, m.index);
        break;
      }
    }
    if (!saison) {
      // « … 2 » final, sauf « Kaiju No. 8 », « Vol. 2 » ou « Mob Psycho 100 ».
      const m = titre.match(/^(.*\p{L}.*?)\s+(\d{1,2})$/u);
      if (m && Number(m[2]) >= 2 && Number(m[2]) <= 30 && !/(?:^|\s)(?:no|nr|n°|vol|ep|part|cour|#)\.?$/i.test(m[1])) {
        saison = Number(m[2]);
        titre = m[1];
      }
    }
    titre = titre.replace(/[\s\-–—:,|]+$/, '').trim() || complet;
    return { titre, complet, annee, saison: saison && saison > 1 ? saison : undefined };
  }

  const CHEMIN_SERIE = /(?:^|[/-])s[ée]ries?(?:[/-]|$)|(?:^|\/)(?:tv|tv-shows?|shows?)(?:\/|$)/i;
  const CHEMIN_FILM = /(?:^|[/-])(?:films?|movies?)(?:[/-]|$)/i;

  /** Type indiqué par l'adresse d'un lien : « /serie-en-streaming/… » → série. @param {Element | null | undefined} el */
  function typeDuLien(el) {
    const a = el?.closest?.('a[href]') ?? el?.querySelector?.('a[href]');
    const href = a?.getAttribute('href');
    if (!href) return undefined;
    let chemin;
    try {
      chemin = new URL(href, 'https://exemple.invalid/').pathname;
    } catch {
      return undefined;
    }
    if (CHEMIN_SERIE.test(chemin)) return 'serie';
    if (CHEMIN_FILM.test(chemin)) return 'film';
    return undefined;
  }

  /** « Titre (2010) » → { titre, annee } ; sinon null. @param {string} brut */
  const titreAnnee = (brut) => {
    // Une seule année, à la fin : « A (2010) et B (1972) » n’est pas un titre.
    const m = texte(brut).match(/^([^()]{1,100}?)\s*\((\d{4})\)$/);
    const annee = m && anneeValide(m[2]);
    return m && annee ? { titre: m[1].trim(), annee } : null;
  };

  /* ---------- Sites ---------- */

  /** Adaptateurs connus : clé de site → fonction. Déclarés plus bas. */
  const SITES = {};

  /**
   * Nom d'un site sans www, sans extension ni suffixe : « exemple.co » → « exemple », « amazon.co.uk » → « amazon ».
   * @param {string} hote
   */
  function nomSite(hote) {
    const parties = String(hote ?? '')
      .toLowerCase()
      .replace(/\.$/, '')
      .split('.')
      .filter((p) => p && p !== 'www');
    if (parties.length >= 3 && /^(co|com|org|net|gouv|ac)$/.test(parties.at(-2) ?? '') && (parties.at(-1) ?? '').length === 2) {
      return parties.at(-3) ?? '';
    }
    return parties.length >= 2 ? parties.at(-2) ?? '' : parties[0] ?? '';
  }

  /**
   * Clé de site : la clé de l'adaptateur si le nom le désigne (« netflix-2 » → « netflix »), sinon le nom.
   * @param {string} hote
   */
  function cleSite(hote) {
    const nom = nomSite(hote);
    for (const cle of Object.keys(SITES)) {
      if (nom === cle || (nom.startsWith(cle) && !/^[a-z]/.test(nom.slice(cle.length)))) return cle;
    }
    return nom;
  }

  /* ---------- Collecte ---------- */

  /**
   * @typedef {{
   *   titre: string, titreOriginal?: string, autresTitres?: string[], annee?: number, imdbId?: string,
   *   affiche?: string, source: string, ancre?: Element | null, carte?: Element | null,
   *   autres?: Element[], type?: 'film' | 'serie' | 'anime' | 'inconnu', saison?: number,
   * }} Film
   */

  function creerCollecte() {
    /** @type {Film[]} */
    const films = [];
    /** @type {Map<string, Film[]>} */
    const parTitre = new Map();

    /** @param {Film} film */
    function ajouter(film) {
      film.titre = texte(film.titre);
      if (!film.titre || film.titre.length > 150) return;
      const indices = indicesSerie(film.titre);
      film.titre = indices.titre;
      film.saison ??= indices.saison;
      if (indices.serie && film.type !== 'film' && film.type !== 'anime') film.type = 'serie';
      // Deux saisons d'une même série restent deux lignes (chacune sa note de saison).
      const cle = cleTitre(film.titre) + (film.saison ? `#${film.saison}` : '');
      if (!cle) return;
      const memes = parTitre.get(cle) ?? [];
      const existant = film.imdbId
        ? memes.find((f) => f.imdbId === film.imdbId) ?? memes.find((f) => !f.imdbId && (!f.annee || !film.annee || f.annee === film.annee))
        : memes.find((f) => !f.annee || !film.annee || f.annee === film.annee);
      if (existant) {
        existant.annee ??= film.annee;
        existant.imdbId ??= film.imdbId;
        existant.affiche ??= film.affiche;
        existant.titreOriginal ??= film.titreOriginal;
        if (!existant.type || existant.type === 'inconnu') existant.type = film.type;
        if (film.autresTitres) existant.autresTitres = [...new Set([...(existant.autresTitres ?? []), ...film.autresTitres])].slice(0, 5);
        // Même film cité ailleurs (grille et colonne latérale) : chaque titre aura sa pastille.
        const a = film.ancre;
        const b = existant.ancre;
        if (a && b && a !== b && !a.contains(b) && !b.contains(a) && !existant.autres?.includes(a)) (existant.autres ??= []).push(a);
        existant.ancre ??= film.ancre;
        existant.carte ??= film.carte;
        return;
      }
      memes.push(film);
      parTitre.set(cle, memes);
      films.push(film);
    }
    return { films, ajouter };
  }

  /** @param {Element | null | undefined} el */
  const estVerdict = (el) => Boolean(el?.closest?.('[data-verdict]'));

  /* ---------- 1. Données structurées ---------- */

  /** @param {Document} doc @param {(f: Film) => void} ajouter */
  function lireDonneesStructurees(doc, ajouter) {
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
    let trouves = 0;
    const parcourir = (noeud, profondeur = 0) => {
      if (!noeud || typeof noeud !== 'object' || profondeur > 8) return;
      if (Array.isArray(noeud)) {
        noeud.forEach((n) => parcourir(n, profondeur + 1));
        return;
      }
      const saison = estDeType(noeud, 'TVSeason') ? noeud : null;
      const serie = saison ? saison.partOfSeries ?? saison.partOfTVSeries : estDeType(noeud, 'TVSeries') ? noeud : null;
      if (serie && typeof serie === 'object' && serie.name) {
        trouves++;
        ajouter({
          titre: texte(serie.name),
          annee: anneeDe(serie.startDate, serie.datePublished, saison ? undefined : noeud.dateCreated),
          imdbId: imdbDe(serie.sameAs, serie.url, serie['@id']),
          affiche: imageDe(noeud.image ?? serie.image),
          type: 'serie',
          saison: saison ? Number.parseInt(saison.seasonNumber, 10) || undefined : undefined,
          source: 'jsonld',
        });
      } else if (estDeType(noeud, 'Movie')) {
        const autres = liste(noeud.alternateName).map(texte).filter(Boolean);
        trouves++;
        ajouter({
          type: 'film',
          titre: texte(noeud.name),
          titreOriginal: autres[0],
          autresTitres: autres.length ? autres : undefined,
          annee: anneeDe(noeud.datePublished, noeud.dateCreated, noeud.releasedEvent?.startDate),
          imdbId: imdbDe(noeud.sameAs, noeud.url, noeud['@id']),
          affiche: imageDe(noeud.image),
          source: 'jsonld',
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
    if (trouves) return;
    const meta = (nom) => doc.querySelector(`meta[property="${nom}"], meta[name="${nom}"]`)?.getAttribute('content')?.trim() ?? '';
    const typeOg = meta('og:type');
    if (/^video\.(movie|tv_show)$/i.test(typeOg)) {
      const brut = texte(meta('og:title'));
      const annee = anneeDe(brut.match(/\((\d{4})\)/)?.[1]);
      // « Titre (2010) ⭐ 8.8 | … » : tout ce qui suit l'année tombe ; sans année, seul le nom du site après « | ».
      const titre = (annee ? brut.replace(/\s*\(\d{4}\).*$/, '') : brut.replace(/\s+\|\s+[^|]+$/, '')).trim();
      ajouter({ titre, annee, imdbId: imdbDe(meta('og:url'), doc.location?.href), affiche: imageDe(meta('og:image')), type: /tv_show/i.test(typeOg) ? 'serie' : 'film', source: 'og' });
    }
  }

  /** Titre principal de la page s'il correspond au film (fiche) : sert d'ancre à la pastille. @param {Document} doc @param {string} titre */
  function ancrePrincipale(doc, titre) {
    const cle = cleTitre(titre);
    for (const h of doc.querySelectorAll('h1, h2')) {
      if (!estVerdict(h) && cleTitre(h.textContent ?? '') === cle) return h;
    }
    return null;
  }

  /* ---------- 2. Adaptateurs (spec 004) ---------- */

  /** @param {ParentNode} racine @param {string} selecteur */
  const tous = (racine, selecteur) => /** @type {Element[]} */ ([...racine.querySelectorAll(selecteur)]);
  /** @param {Element | null | undefined} el */
  const contenu = (el) => texte(el?.textContent ?? '');
  /** @param {Element | null | undefined} el @param {string} nom */
  const attribut = (el, nom) => texte(el?.getAttribute(nom) ?? '');

  // Modèle DLE (DataLife Engine), relevé le 3 décembre 2026 : cartes .mov (titre sans année, année dans
  // « Date de sortie » de la fiche masquée .movie-lines), carrousel (.item : titre complet dans l'alt de
  // l'image, titre original en .title0), colonne latérale (.mov-side-title).
  const dle = (doc) => {
    const site = nomSite(doc.location?.hostname ?? '');
    const sansSite = (t) => (site ? t.replace(new RegExp(`\\s+${site.replace(/[^a-z0-9]/gi, '\\$&')}\\s*$`, 'i'), '') : t).trim();
    /** @param {Element} carte */
    const anneeDeCarte = (carte) => {
      const ligne = tous(carte, '.movie-lines li').find((li) => /sortie/i.test(contenu(li.querySelector('.ml-label'))));
      return anneeDe(contenu(ligne?.querySelector('.ml-desc')));
    };
    return [
      ...tous(doc, '.mov a.mov-t, a.mov-t').map((a) => {
        const carte = a.closest('.mov');
        const ta = titreAnnee(contenu(a));
        return {
          titre: ta?.titre ?? contenu(a),
          annee: ta?.annee ?? (carte ? anneeDeCarte(carte) : undefined),
          ancre: a,
          carte: carte?.querySelector('.mov-i, .img-box') ?? null,
        };
      }),
      ...tous(doc, '.owl-carousel .item a, .caroustyle .item a, .relatedcarrou .item a').map((a) => {
        const visible = a.querySelector('.title1');
        // L'alt n'est pas tronqué, contrairement au titre affiché.
        const complet = sansSite(attribut(a.querySelector('img'), 'alt')) || contenu(visible);
        const ta = titreAnnee(complet);
        const original = contenu(a.querySelector('.title0'));
        return {
          titre: ta?.titre ?? complet,
          annee: ta?.annee,
          titreOriginal: original && original !== (ta?.titre ?? complet) ? original : undefined,
          ancre: visible ?? a,
          carte: null,
        };
      }),
      ...tous(doc, '.mov-side-title').map((el) => {
        const ta = titreAnnee(contenu(el));
        return { titre: ta?.titre ?? contenu(el), annee: ta?.annee, ancre: el, carte: null };
      }),
    ];
  };

  /** Modèle DLE reconnu à sa structure, quel que soit le nom du site. @param {Document} doc */
  const estDle = (doc) => Boolean(doc.querySelector('a.mov-t, .mov-side-title, .item .title0'));

  SITES.allocine = (doc) =>
    tous(doc, '.entity-card, .card.entity-card').map((carte) => {
      const a = carte.querySelector('.meta-title-link, .meta-title a, .meta-title');
      return {
        titre: contenu(a),
        annee: anneeDe(contenu(carte.querySelector('.meta-body-info .date, .date'))),
        ancre: a,
        carte: carte.querySelector('.thumbnail, figure'),
      };
    });

  // Netflix : vignettes connectées (.title-card) ; page publique (data-uia="titleId-…", JSON-LD en plus).
  SITES.netflix = (doc) =>
    tous(doc, '.title-card a[aria-label], a.slider-refocus[aria-label], a[data-uia^="titleId-"][aria-label]').map((a) => {
      const carte = a.closest('.title-card-container, .title-card, .slider-item') ?? a;
      const titre = attribut(a, 'aria-label').replace(/^(go to|accéder à|aller à|voir)\s+/i, '') || contenu(carte.querySelector('.fallback-text'));
      return { titre, ancre: null, carte };
    });

  // Prime Video (primevideo.com et amazon.*/gp/video) : cartes data-card-title.
  const prime = (doc) =>
    tous(doc, '[data-card-title], article[data-testid="card"] a[aria-label]').map((el) => ({
      titre: attribut(el, 'data-card-title') || attribut(el, 'aria-label'),
      ancre: null,
      carte: el.closest('article, [data-testid="card"], li') ?? el,
    }));
  SITES.primevideo = prime;
  SITES.amazon = (doc) => (doc.location?.pathname?.includes('/video') ? prime(doc) : []);

  SITES.disneyplus = (doc) =>
    tous(doc, 'a[data-testid="set-item"], a[data-item-id]').map((a) => ({
      titre: attribut(a, 'aria-label').split(/[,.]\s/)[0] || attribut(a.querySelector('img[alt]'), 'alt'),
      ancre: null,
      carte: a,
    }));

  SITES.canalplus = (doc) =>
    tous(doc, '[data-testid="tile"] img[alt], a[href*="/cinema/"] img[alt]').map((img) => ({
      titre: attribut(img, 'alt'),
      ancre: null,
      carte: img.closest('a, [data-testid="tile"]') ?? img.parentElement,
    }));

  SITES.senscritique = (doc) =>
    tous(doc, 'a[href*="/film/"][data-testid="product-title"], [data-testid="product-list-item"] a[href*="/film/"]').map((a) => {
      const bloc = a.closest('[data-testid="product-list-item"], article, li') ?? a.parentElement;
      return { titre: contenu(a), annee: anneeDe(contenu(bloc?.querySelector('[data-testid="date-release"], [data-testid="product-infos"]')) || contenu(bloc).match(/\((\d{4})\)/)?.[1]), ancre: a, carte: null };
    });

  SITES.letterboxd = (doc) =>
    tous(doc, '[data-item-name], [data-film-name]').map((el) => {
      const nom = attribut(el, 'data-item-full-display-name') || attribut(el, 'data-item-name') || attribut(el, 'data-film-name');
      const ta = titreAnnee(nom);
      return {
        titre: ta?.titre ?? nom,
        annee: ta?.annee ?? anneeValide(el.getAttribute('data-film-release-year')),
        type: 'film',
        ancre: null,
        carte: el.closest('li, .poster-container') ?? el,
      };
    });

  // Thème WordPress « Madara », relevé le 3 décembre 2026 : cartes .page-item-detail.video
  // (titre en .post-title a, suffixes (VF), (JAP), saison en fin de titre), fiche .profile-manga (titre en
  // .post-title h1, titres romaji, anglais, japonais et date de début dans .summary-heading / .summary-content).
  const madara = (doc) => {
    const films = tous(doc, '.page-item-detail .post-title a').map((a) => {
      const carte = a.closest('.page-item-detail');
      const t = titreAnime(contenu(a));
      return {
        titre: t.titre,
        annee: t.annee,
        saison: t.saison,
        autresTitres: t.complet !== t.titre ? [t.complet] : undefined,
        type: /** @type {const} */ ('anime'),
        ancre: a,
        carte: carte?.querySelector('.item-thumb') ?? null,
      };
    });
    const h1 = doc.querySelector('.profile-manga .post-title h1');
    if (h1) {
      /** @type {Record<string, string>} */
      const infos = {};
      for (const item of tous(doc, '.post-content_item')) {
        const cle = contenu(item.querySelector('.summary-heading')).toLowerCase();
        if (cle && !(cle in infos)) infos[cle] = contenu(item.querySelector('.summary-content'));
      }
      const t = titreAnime(contenu(h1));
      const romaji = infos.romaji ? titreAnime(infos.romaji) : null;
      const anglais = infos.english ? titreAnime(infos.english) : null;
      const autres = [romaji?.complet, anglais?.complet, infos.native, t.complet].filter((x) => x && x !== t.titre);
      films.push({
        titre: t.titre,
        annee: t.annee ?? anneeDe(infos['start date'], infos['date de début'], infos['date de sortie']),
        saison: t.saison ?? romaji?.saison ?? anglais?.saison,
        autresTitres: autres.length ? [...new Set(autres)].slice(0, 5) : undefined,
        type: /** @type {const} */ ('anime'),
        ancre: h1,
        carte: null,
      });
    }
    return films;
  };

  /** Thème Madara reconnu à sa structure, côté animés (les sites de mangas sont hors périmètre). @param {Document} doc */
  const estMadaraAnime = (doc) =>
    Boolean(doc.querySelector('.page-item-detail.video .post-title a')) ||
    (Boolean(doc.querySelector('.profile-manga .post-title h1')) && tous(doc, '.summary-heading').some((h) => /^(romaji|native)$/i.test(contenu(h))));

  /** L'adaptateur du nom du site, sinon celui de la structure reconnue. @param {Document} doc */
  const adaptateurDe = (doc) => {
    const parNom = SITES[cleSite(doc.location?.hostname ?? '')];
    if (parNom) return parNom;
    if (estDle(doc)) return dle;
    return estMadaraAnime(doc) ? madara : undefined;
  };

  /** @param {Document} doc @param {(f: Film) => void} ajouter */
  function lireSite(doc, ajouter) {
    const adaptateur = adaptateurDe(doc);
    if (!adaptateur) return;
    try {
      for (const f of adaptateur(doc)) {
        if (f?.titre && !estVerdict(f.ancre ?? f.carte)) ajouter({ ...f, source: 'site' });
      }
    } catch {
      // Adaptateur dépassé par une refonte du site : la détection générique prend le relais.
    }
  }

  /* ---------- 3. Détection générique (spec 002) ---------- */

  const SELECTEUR_TITRES = 'a, h1, h2, h3, h4, h5, h6, strong, b, em, cite, dt, td, li, figcaption, span, p';

  /** @param {Document} doc @param {(f: Film) => void} ajouter */
  function lireTitresAnnees(doc, ajouter) {
    /** @type {Element[]} */
    const retenus = [];
    for (const el of doc.body?.querySelectorAll(SELECTEUR_TITRES) ?? []) {
      const brut = el.textContent ?? '';
      if (brut.length > 140 || !brut.includes('(')) continue;
      const ta = titreAnnee(brut);
      if (!ta || estVerdict(el)) continue;
      // L'élément le plus intérieur : <li><b>Titre (2001)</b></li> → le <b>.
      const precedent = retenus.at(-1);
      if (precedent && precedent.contains(el) && texte(precedent.textContent ?? '') === texte(brut)) retenus.pop();
      retenus.push(el);
    }
    for (const el of retenus) {
      const ta = titreAnnee(el.textContent ?? '');
      if (ta) ajouter({ ...ta, ancre: el, carte: null, source: 'titre' });
    }
  }

  /** @param {Document} doc @param {(f: Film) => void} ajouter */
  function lireAffiches(doc, ajouter) {
    const nom = nomSite(doc.location?.hostname ?? '');
    const bruit = new RegExp(
      `^((affiche|poster|bande[- ]annonce)( du film)?\\s*:?\\s*)+|\\b(en streaming|streaming|film complet|vostfr|vf|hd)\\b|${nom ? `\\b${nom.replace(/[^a-z0-9]/g, '')}\\b` : '(?!)'}`,
      'gi',
    );
    for (const img of /** @type {NodeListOf<HTMLImageElement>} */ (doc.body?.querySelectorAll('img[alt]') ?? [])) {
      if (estVerdict(img)) continue;
      const alt = texte(img.getAttribute('alt') ?? '');
      if (alt.length < 2 || alt.length > 100) continue;
      // Nom de fichier en guise de texte : « thumb_6aad039cc88d3 ».
      if (!/\s/.test(alt) && (alt.includes('_') || /[0-9a-f]{8,}/i.test(alt))) continue;
      const rect = img.getBoundingClientRect?.();
      const largeur = rect?.width || Number(img.getAttribute('width')) || 0;
      const hauteur = rect?.height || Number(img.getAttribute('height')) || 0;
      const ta = titreAnnee(alt.replace(bruit, ' ').replace(/\s+/g, ' ').trim());
      if (largeur && hauteur) {
        const rapport = hauteur / largeur;
        if (largeur < 50 || rapport < 1.25 || rapport > 1.65) continue;
      } else if (!ta) continue;
      const titre = ta?.titre ?? texte(alt.replace(bruit, ' '));
      if (!titre || titre.length < 2) continue;
      ajouter({ titre, annee: ta?.annee, ancre: null, carte: img.closest('a, figure') ?? img.parentElement, affiche: /^https:\/\//.test(img.currentSrc || img.src) ? img.currentSrc || img.src : undefined, source: 'affiche' });
    }
  }

  /* ---------- Point d'entrée ---------- */

  /**
   * Tous les films de la page, avec leurs éléments (pour repérer et poser les pastilles).
   * @param {Document} [doc]
   * @param {{ limite?: number }} [options]
   * @returns {Film[]}
   */
  function detecter(doc = document, { limite = LIMITE } = {}) {
    const { films, ajouter } = creerCollecte();
    lireDonneesStructurees(doc, ajouter);
    for (const f of films) f.ancre ??= ancrePrincipale(doc, f.titre);
    lireSite(doc, ajouter);
    lireTitresAnnees(doc, ajouter);
    lireAffiches(doc, ajouter);
    for (const f of films) {
      if (!f.type || f.type === 'inconnu') f.type = typeDuLien(f.ancre) ?? typeDuLien(f.carte) ?? 'inconnu';
    }
    return films.slice(0, limite);
  }

  /** @type {Film[]} */
  let derniers = [];

  /** Version transmissible au popup (sans éléments du DOM), gardée pour « repérer ». */
  function detecterPourPopup() {
    derniers = detecter(document);
    return derniers.map((f, index) => ({
      titre: f.titre,
      titreOriginal: f.titreOriginal,
      autresTitres: f.autresTitres,
      annee: f.annee,
      imdbId: f.imdbId,
      affiche: f.affiche,
      source: f.source,
      type: f.type,
      saison: f.saison,
      index,
      reperable: Boolean(f.ancre || f.carte),
    }));
  }

  /** Fait défiler jusqu'au film et l'entoure deux secondes. @param {number} index */
  function reperer(index) {
    const el = derniers[index]?.ancre ?? derniers[index]?.carte;
    if (!(el instanceof HTMLElement)) return false;
    const reduit = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'center', behavior: reduit ? 'auto' : 'smooth' });
    const avant = { outline: el.style.outline, offset: el.style.outlineOffset };
    el.style.outline = '3px solid #f59e0b';
    el.style.outlineOffset = '3px';
    setTimeout(() => {
      el.style.outline = avant.outline;
      el.style.outlineOffset = avant.offset;
    }, 2000);
    return true;
  }

  globalThis.__verdict = { version: VERSION, nomSite, cleSite, sites: Object.keys(SITES), titreAnnee, titreAnime, indicesSerie, detecter, detecterPourPopup, reperer };
})();
