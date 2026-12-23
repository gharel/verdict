/*
 * Mode pastilles (spec 003). Script CLASSIQUE injecté après detection.js dans les sites autorisés.
 * Il ne voit jamais les clés : il demande les notes et les réglages au service worker.
 * Chaque pastille vit dans un Shadow DOM fermé ; aucun style global n'est injecté dans la page.
 */
(() => {
  if (globalThis.__verdictPastilles) return;
  const V = globalThis.__verdict;
  if (!V) return;

  const MARGE = '200px';
  const DELAI_BALAYAGE = 400;
  /** @type {{ seuils: { orange: number, jaune: number, vert: number }, attenuer: { actif: boolean, sous: number } }} */
  let reglages = { seuils: { orange: 5, jaune: 7, vert: 8 }, attenuer: { actif: false, sous: 6 } };

  /** @type {WeakSet<Element>} */
  const vus = new WeakSet();
  /** @type {Map<Element, any>} */
  const filmDe = new Map();
  /** @type {Map<string, Promise<any>>} */
  const recherches = new Map();
  /** @type {Element[]} */
  const hotes = [];
  /** Pastilles « ? » posées, à reprendre après un choix dans Verdict. @type {Map<Element, { el: Element, cle: string }>} */
  const incertaines = new Map();
  /** @type {{ el: HTMLElement, opacity: string, filter: string }[]} */
  const attenues = [];
  /** Cadres passés en position relative pour y accueillir une pastille au coin. @type {HTMLElement[]} */
  const positionnes = [];
  /** Fermeture de la bulle ouverte : une seule à la fois. @type {Set<() => void>} */
  const ouvertes = new Set();
  let actif = true;

  const arrondir = (n) => Math.round(n * 10) / 10;
  const couleur = (note) => {
    if (typeof note !== 'number' || !Number.isFinite(note)) return 'gris';
    const n = arrondir(note);
    const s = reglages.seuils;
    return n >= s.vert ? 'vert' : n >= s.jaune ? 'jaune' : n >= s.orange ? 'orange' : 'rouge';
  };
  const LANGUE = /^en(?:-|$)/i.test(chrome.i18n.getUILanguage?.() ?? '') ? 'en' : 'fr';
  const ecrire = (note) => (LANGUE === 'en' ? arrondir(note).toFixed(1) : arrondir(note).toFixed(1).replace('.', ','));
  /** Catalogue du paquet, secours si le navigateur sert un catalogue périmé (même règle que shared/i18n.js). */
  let catalogue = {};
  const depuisCatalogue = (cle, v) => {
    const e = catalogue[cle];
    if (!e?.message) return '';
    const params = Object.fromEntries(Object.entries(e.placeholders ?? {}).map(([k, x]) => [k.toLowerCase(), x.content]));
    return e.message.replace(/\$([A-Za-z0-9_@]+)\$/g, (_, nom) => (params[nom.toLowerCase()] ?? '').replace(/\$(\d)/g, (__, n) => v[Number(n) - 1] ?? ''));
  };
  const t = (cle, ...v) => {
    const s = v.map(String);
    try {
      return chrome.i18n.getMessage(cle, s) || depuisCatalogue(cle, s) || cle;
    } catch {
      return depuisCatalogue(cle, s) || cle;
    }
  };

  /** Message au service worker ; null si l'extension a été rechargée entre-temps. */
  async function envoyer(message) {
    try {
      return await chrome.runtime.sendMessage(message);
    } catch {
      arreter();
      return null;
    }
  }

  const STYLE = `
    :host { all: initial; display: inline-block; vertical-align: middle; margin-inline: 6px 4px; position: relative; z-index: 2147483000; line-height: 1; }
    :host([data-coin]) { position: absolute; top: 6px; right: 6px; margin: 0; }
    .note { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; min-width: 36px; height: 24px; padding: 0 7px; border-radius: 12px;
      font: 600 13px/1 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; font-variant-numeric: tabular-nums; cursor: default; box-shadow: 0 1px 4px rgb(0 0 0 / 0.35); }
    .note:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
    .rouge { background: oklch(0.53 0.2 27); color: #fff; }
    .orange { background: oklch(0.76 0.15 62); color: oklch(0.2 0 0); }
    .jaune { background: oklch(0.88 0.16 96); color: oklch(0.2 0 0); }
    .vert { background: oklch(0.52 0.13 150); color: #fff; }
    .gris { background: #e5e5e5; color: #404040; box-shadow: inset 0 0 0 1px #a3a3a3, 0 1px 4px rgb(0 0 0 / 0.25); }
    .bulle { display: none; position: fixed; inset: auto; margin: 0; width: 230px; max-width: calc(100vw - 16px); padding: 12px; border-radius: 10px; box-sizing: border-box; overflow: visible;
      background: #fff; color: #0a0a0a; border: 1px solid #e5e5e5; box-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.2);
      font: 400 12px/1.45 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; text-align: left; white-space: normal; }
    .bulle:popover-open { display: grid; gap: 8px; }
    .titre { margin: 0; font-size: 13px; font-weight: 600; }
    .aide { margin: 0; font-size: 12px; line-height: 1.4; }
    dl { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; }
    dt { color: #737373; } dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
    a { color: inherit; font-weight: 500; }
    @media (prefers-color-scheme: dark) { .bulle { background: #171717; color: #fafafa; border-color: #333; } dt { color: #a3a3a3; } }
  `;

  /** @param {Element} _el @param {any} f @param {any} film */
  /** @param {any} f */
  const periode = (f) => {
    if (!f.annee) return '';
    if (f.anneeFin && f.anneeFin !== f.annee) return `${f.annee}–${f.anneeFin}`;
    return f.enCours ? t('depuisAnnee', String(f.annee)) : String(f.annee);
  };

  /**
   * Placement écrit en style en ligne prioritaire : une règle de la page (« * { margin: 0 } ») l'emporte
   * sinon sur les styles :host du Shadow DOM.
   * @param {HTMLElement} hote @param {Record<string, string>} proprietes
   */
  const placer = (hote, proprietes) => {
    for (const [nom, valeur] of Object.entries(proprietes)) hote.style.setProperty(nom, valeur, 'important');
  };

  /**
   * Vrai si la pastille dépasse en hauteur d'un ancêtre qui masque son débordement.
   * @param {HTMLElement} hote
   */
  function coupee(hote) {
    const r = hote.getBoundingClientRect();
    if (!r.height) return false;
    for (let el = hote.parentElement, n = 0; el && el !== document.body && n < 10; el = el.parentElement, n++) {
      const cs = getComputedStyle(el);
      if (cs.overflowY !== 'visible' || cs.overflowX !== 'visible') {
        const c = el.getBoundingClientRect();
        if (r.bottom > c.bottom + 1 || r.top < c.top - 1) return true;
      }
    }
    return false;
  }

  /**
   * Passe la pastille au coin de la carte si un conteneur la coupe. Vrai si elle y est.
   * @param {HTMLElement} hote @param {HTMLElement} cadre
   */
  function coinSiCoupee(hote, cadre) {
    if (!hote.isConnected || !coupee(hote)) return false;
    if (getComputedStyle(cadre).position === 'static') {
      positionnes.push(cadre);
      cadre.style.setProperty('position', 'relative');
    }
    hote.setAttribute('data-coin', '');
    hote.removeAttribute('data-ligne');
    placer(hote, { display: 'inline-block', width: 'auto', position: 'absolute', top: '6px', right: '6px', left: 'auto', margin: '0' });
    cadre.append(hote);
    return true;
  }

  /** Cartes dont la pastille, posée sous le titre, pourrait encore être coupée. @type {Map<HTMLElement, HTMLElement>} */
  const aSurveiller = new Map();
  const tailles = typeof ResizeObserver === 'function' ? new ResizeObserver((entrees) => {
    for (const { target } of entrees) {
      const hote = aSurveiller.get(/** @type {HTMLElement} */ (target));
      if (!hote || coinSiCoupee(hote, /** @type {HTMLElement} */ (target)) || !hote.isConnected) {
        aSurveiller.delete(/** @type {HTMLElement} */ (target));
        tailles?.unobserve(target);
      }
    }
  }) : null;

  /** Revérifie les pastilles posées sous un titre (carrousel monté après coup, images chargées). */
  function reverifier() {
    for (const [cadre, hote] of aSurveiller) {
      if (!hote.isConnected || coinSiCoupee(hote, cadre)) {
        aSurveiller.delete(cadre);
        tailles?.unobserve(cadre);
      }
    }
  }
  addEventListener('load', () => { reverifier(); setTimeout(reverifier, 1500); });

  function poser(_el, f, film, saison) {
    const hote = document.createElement('span');
    hote.setAttribute('data-verdict', '');
    placer(hote, { display: 'inline-block', margin: '0 4px 0 6px', padding: '0', 'vertical-align': 'middle', position: 'relative', 'z-index': '2147483000', float: 'none', 'line-height': '1' });
    const ombre = hote.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = STYLE;
    // Gris : film à confirmer (plusieurs candidats) ou sans note ; le chiffre n'est jamais inventé.
    const incertain = film.incertain === true;
    const sansNote = film.note == null;
    const c = sansNote ? 'gris' : couleur(film.note);
    const anilist = film.source === 'anilist';
    const libelle = incertain ? t('pastilleIncertaine', f.titre) : sansNote ? t('sansNote') : t(anilist ? 'noteAnilist' : film.source === 'tmdb' ? 'noteTmdb' : 'noteImdb', ecrire(film.note));
    const note = document.createElement('span');
    note.className = `note ${c}`;
    note.tabIndex = 0;
    note.setAttribute('role', 'img');
    note.setAttribute('aria-label', libelle);
    note.textContent = incertain ? '?' : sansNote ? '–' : ecrire(film.note);

    const bulle = document.createElement('div');
    bulle.className = 'bulle';
    // Couche supérieure du navigateur : ni coupée par un conteneur de la page, ni cachée sous un autre élément.
    bulle.popover = 'manual';
    const titre = document.createElement('p');
    titre.className = 'titre';
    titre.textContent = film.type === 'serie' || incertain ? f.titre : film.annee ? `${f.titre} (${film.annee})` : f.titre;
    const dl = document.createElement('dl');
    const ligne = (nom, valeur) => {
      if (valeur === null || valeur === undefined || valeur === '') return;
      const dt = document.createElement('dt');
      dt.textContent = nom;
      const dd = document.createElement('dd');
      dd.textContent = valeur;
      dl.append(dt, dd);
    };
    const aide = document.createElement('p');
    aide.className = 'aide';
    aide.textContent = t('aConfirmerAide');
    if (!incertain && film.type === 'serie') {
      const n = film.saisons;
      ligne(t('serie'), [periode(film), n ? (n === 1 ? t('uneSaison') : t('nSaisons', String(n))) : ''].filter(Boolean).join(' · '));
    }
    // AniList : une fiche par saison, la bulle dit laquelle (spec 007).
    const nomSource = anilist ? (film.saisonAnime ? t('anilistSaison', String(film.saisonAnime)) : 'AniList') : film.source === 'tmdb' ? 'TMDB' : 'IMDb';
    const votes = film.votes ? t(anilist ? 'votants' : 'votes', film.votes.toLocaleString(LANGUE === 'en' ? 'en-US' : 'fr-FR')) : '';
    if (!incertain) ligne(nomSource, sansNote ? [t('sansNote'), votes].filter(Boolean).join(' · ') : [ecrire(film.note), votes].filter(Boolean).join(' · '));
    ligne('Rotten Tomatoes', film.rottenTomatoes != null ? `${film.rottenTomatoes}${String.fromCharCode(0x202f)}%` : null);
    ligne('Metacritic', film.metacritic != null ? String(film.metacritic) : null);
    if (saison?.note != null) ligne(t('saisonN', String(saison.saison)), `${ecrire(saison.note)} · ${(saison.episodes === 1 ? t('unEpisodeNote') : t('episodesNotes', String(saison.episodes)))}`);
    const lien = document.createElement('a');
    lien.href = film.lien;
    lien.target = '_blank';
    lien.rel = 'noopener noreferrer';
    lien.textContent = t(anilist ? 'voirAnilist' : film.source === 'tmdb' && !film.imdbId ? 'voirTmdb' : 'voirImdb');
    if (incertain) bulle.append(titre, aide);
    else bulle.append(titre, dl, lien);
    ombre.append(style, note, bulle);
    // Bulle ouverte au survol ou au focus, fermée avec un délai pour laisser le temps d'y aller (lien IMDb).
    let fermeture = 0;
    const placerBulle = () => {
      const h = hote.getBoundingClientRect();
      const b = bulle.getBoundingClientRect();
      const marge = 8;
      const gauche = Math.min(Math.max(h.right - b.width, marge), innerWidth - b.width - marge);
      const enBas = h.bottom + 6 + b.height <= innerHeight - marge || h.top - 6 - b.height < marge;
      bulle.style.left = `${Math.max(gauche, marge)}px`;
      bulle.style.top = `${enBas ? h.bottom + 6 : h.top - 6 - b.height}px`;
    };
    const fermerMaintenant = () => {
      clearTimeout(fermeture);
      if (bulle.matches(':popover-open')) bulle.hidePopover();
      removeEventListener('scroll', fermerMaintenant, true);
    };
    const ouvrir = () => {
      clearTimeout(fermeture);
      if (!hote.isConnected || bulle.matches(':popover-open')) return;
      for (const autre of ouvertes) if (autre !== fermerMaintenant) autre();
      ouvertes.clear();
      ouvertes.add(fermerMaintenant);
      bulle.showPopover();
      placerBulle();
      addEventListener('scroll', fermerMaintenant, { capture: true, passive: true });
    };
    const fermerBientot = () => {
      clearTimeout(fermeture);
      fermeture = setTimeout(fermerMaintenant, 350);
    };
    hote.addEventListener('mouseenter', ouvrir);
    hote.addEventListener('mouseleave', fermerBientot);
    hote.addEventListener('focusin', ouvrir);
    hote.addEventListener('focusout', (e) => {
      if (!hote.contains(/** @type {Node} */ (e.relatedTarget))) fermerBientot();
    });
    hote.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') fermerMaintenant();
    });

    // Après le titre ; au coin de l'affiche seulement si son conteneur est déjà positionné.
    const coin = !f.ancre && f.carte instanceof HTMLElement && getComputedStyle(f.carte).position !== 'static';
    if (coin) {
      hote.setAttribute('data-coin', '');
      placer(hote, { position: 'absolute', top: '6px', right: '6px', left: 'auto', margin: '0' });
      f.carte.append(hote);
    } else if (f.ancre || f.carte) {
      const repere = /** @type {Element} */ (f.ancre ?? f.carte);
      repere.after(hote);
      // Titre en bloc : la pastille va sur sa propre ligne, alignée comme le titre (centrée sous un titre centré).
      if (repere instanceof HTMLElement && !getComputedStyle(repere).display.startsWith('inline')) {
        const alignement = getComputedStyle(repere).textAlign;
        const ligne = alignement === 'center' || alignement === '-webkit-center' ? 'center' : alignement === 'right' || alignement === 'end' ? 'end' : 'start';
        hote.setAttribute('data-ligne', ligne);
        placer(hote, { display: 'block', width: 'max-content', margin: ligne === 'center' ? '4px auto 0' : ligne === 'end' ? '4px 0 0 auto' : '4px 0 0' });
      }
      // Coupée par un conteneur à hauteur fixe (carrousel) : au coin de l'affiche plutôt que sous le titre.
      // Revérifiée quand la carte change de taille (affiches chargées après la pose).
      // Sans carte (titre repris ailleurs sur la page) : le lien ou le bloc qui contient le titre.
      const cadre = f.carte instanceof HTMLElement ? f.carte : repere.closest('a') ?? repere.parentElement;
      if (cadre instanceof HTMLElement && cadre !== document.body && !coinSiCoupee(hote, cadre)) {
        aSurveiller.set(cadre, hote);
        tailles?.observe(cadre);
      }
    } else return;
    hotes.push(hote);
    if (incertain) incertaines.set(hote, { el: _el, cle: cleDe(f) });

    if (reglages.attenuer.actif && !sansNote && arrondir(film.note) < reglages.attenuer.sous) {
      const cible = /** @type {HTMLElement | null} */ (f.carte ?? f.ancre);
      if (cible instanceof HTMLElement) {
        attenues.push({ el: cible, opacity: cible.style.opacity, filter: cible.style.filter });
        cible.style.opacity = '0.35';
        cible.style.filter = 'grayscale(0.8)';
      }
    }
  }

  /** @param {any} f */
  function demande(f) {
    return { titre: f.titre, titreOriginal: f.titreOriginal, autresTitres: f.autresTitres, annee: f.annee, imdbId: f.imdbId, type: f.type, saison: f.saison };
  }

  /** @param {any} f */
  const cleDe = (f) => `${f.imdbId ?? ''}|${f.titre.toLowerCase()}|${f.annee ?? ''}|${f.type ?? ''}|${f.saison ?? ''}`;

  /** @param {Element} el */
  async function traiter(el) {
    const f = filmDe.get(el);
    if (!f || !actif) return;
    const cle = cleDe(f);
    if (!recherches.has(cle)) recherches.set(cle, envoyer({ type: 'chercher', demande: demande(f) }));
    const r = await recherches.get(cle);
    if (!actif || !r) return;
    if (r.etat === 'trouve') poser(el, f, r.film, r.saison);
    else if (r.etat === 'incertain') poser(el, f, { incertain: true, note: null }, null);
  }

  /** Après un choix dans Verdict : redemande les titres « à confirmer » et remplace leur « ? » par la note. */
  async function actualiser() {
    const attente = [...incertaines];
    for (const [, { cle }] of attente) recherches.delete(cle);
    await Promise.all(
      attente.map(async ([hote, { el, cle }]) => {
        const f = filmDe.get(el);
        if (!f) return;
        if (!recherches.has(cle)) recherches.set(cle, envoyer({ type: 'chercher', demande: demande(f) }));
        const r = await recherches.get(cle);
        if (!actif || r?.etat !== 'trouve' || !incertaines.delete(hote)) return;
        hote.remove();
        hotes.splice(hotes.indexOf(hote), 1);
        poser(el, f, r.film, r.saison);
      }),
    );
  }

  const observateur =
    'IntersectionObserver' in globalThis
      ? new IntersectionObserver(
          (entrees) => {
            for (const e of entrees) {
              if (!e.isIntersecting) continue;
              observateur?.unobserve(e.target);
              traiter(e.target);
            }
          },
          { rootMargin: MARGE },
        )
      : null;

  function balayer() {
    if (!actif) return;
    reverifier();
    for (const film of V.detecter(document, { limite: 500 })) {
      const occurrences = [film, ...(film.autres ?? []).map((ancre) => ({ ...film, ancre, carte: null }))];
      for (const f of occurrences) {
        const el = f.ancre ?? f.carte;
        if (!el || vus.has(el)) continue;
        vus.add(el);
        filmDe.set(el, f);
        if (observateur) observateur.observe(el);
        else traiter(el);
      }
    }
  }

  let minuteur = 0;
  const mutations = new MutationObserver((liste) => {
    // Nos propres pastilles ne relancent pas la détection.
    const utile = liste.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1 && !(/** @type {Element} */ (n).hasAttribute?.('data-verdict'))));
    if (!utile) return;
    clearTimeout(minuteur);
    minuteur = setTimeout(balayer, DELAI_BALAYAGE);
  });

  function arreter() {
    actif = false;
    clearTimeout(minuteur);
    mutations.disconnect();
    observateur?.disconnect();
    for (const fermer of ouvertes) fermer();
    ouvertes.clear();
    for (const h of hotes.splice(0)) h.remove();
    tailles?.disconnect();
    aSurveiller.clear();
    for (const c of positionnes.splice(0)) c.style.removeProperty('position');
    for (const a of attenues.splice(0)) {
      a.el.style.opacity = a.opacity;
      a.el.style.filter = a.filter;
    }
    filmDe.clear();
    incertaines.clear();
    delete globalThis.__verdictPastilles;
  }

  globalThis.__verdictPastilles = { arreter, balayer, actualiser };

  (async () => {
    const [r, c] = await Promise.all([envoyer({ type: 'reglages' }), envoyer({ type: 'textes' })]);
    if (r?.seuils) reglages = r;
    if (c && typeof c === 'object') catalogue = c;
    if (!actif) return;
    balayer();
    mutations.observe(document.body ?? document.documentElement, { childList: true, subtree: true });
  })();
})();
