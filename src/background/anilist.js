// Notes d'animés par AniList (spec 007, ADR 0005) : API GraphQL publique, sans clé.
import '../content/detection.js'; // titreAnime, fonction pure de __verdict
import { ErreurVerdict } from '../shared/erreurs.js';
import { normaliser, similarite, SEUIL_TITRE } from '../shared/titres.js';

export const URL_ANILIST = 'https://graphql.anilist.co';

const CHAMPS = `id format status seasonYear startDate { year } title { romaji english native } synonyms
  averageScore meanScore popularity siteUrl coverImage { medium } stats { scoreDistribution { amount } }
  relations { edges { relationType node { id type format } } }`;
/** Formats d'une saison de série ; les films, OVA et spéciaux ne sont pas des suites de saison. */
const FORMATS_SAISON = new Set(['TV', 'TV_SHORT', 'ONA']);
const FORMATS_UTILES = new Set(['TV', 'TV_SHORT', 'ONA', 'OVA', 'MOVIE', 'SPECIAL']);
const DOMINATION = 20;
const VOTANTS_MINIMUM = 50;

/** @param {number} ms */
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Client AniList : les demandes arrivées ensemble partent dans une seule requête (alias GraphQL),
 * au plus `limite` requêtes par minute ; au-delà, elles attendent leur tour.
 * @param {typeof fetch} fetchFn
 * @param {{ limite?: number, fenetre?: number, lot?: number, delai?: number, attendre?: (ms: number) => Promise<unknown>, maintenant?: () => number }} [options]
 */
export function clientAnilist(fetchFn, { limite = 25, fenetre = 60_000, lot = 8, delai = 40, attendre = pause, maintenant = Date.now } = {}) {
  /** @type {{ genre: 'chercher' | 'id', valeur: string | number, resoudre: (v: any) => void, rejeter: (e: unknown) => void }[]} */
  const file = [];
  /** @type {number[]} */
  const envois = [];
  let enRoute = false;

  async function patienter() {
    for (;;) {
      const t = maintenant();
      while (envois.length && envois[0] <= t - fenetre) envois.shift();
      if (envois.length < limite) {
        envois.push(t);
        return;
      }
      await attendre(envois[0] + fenetre - t + 50);
    }
  }

  /** @param {typeof file} demandes */
  async function envoyer(demandes) {
    const declarations = [];
    const corps = [];
    /** @type {Record<string, string | number>} */
    const variables = {};
    demandes.forEach((d, i) => {
      if (d.genre === 'chercher') {
        declarations.push(`$v${i}: String`);
        corps.push(`q${i}: Page(perPage: 8) { media(search: $v${i}, type: ANIME, sort: SEARCH_MATCH) { ...m } }`);
      } else {
        declarations.push(`$v${i}: Int`);
        corps.push(`q${i}: Media(id: $v${i}, type: ANIME) { ...m }`);
      }
      variables[`v${i}`] = d.valeur;
    });
    const query = `query (${declarations.join(', ')}) { ${corps.join(' ')} } fragment m on Media { ${CHAMPS} }`;
    for (let essai = 0; ; essai++) {
      await patienter();
      let rep;
      try {
        rep = await fetchFn(URL_ANILIST, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ query, variables }),
          credentials: 'omit',
        });
      } catch {
        throw new ErreurVerdict('reseau');
      }
      if (rep.status === 429 && essai < 2) {
        await attendre((Number(rep.headers?.get?.('retry-after')) || 60) * 1000);
        continue;
      }
      if (rep.status === 429) throw new ErreurVerdict('quota-anilist');
      let json;
      try {
        json = await rep.json();
      } catch {
        throw new ErreurVerdict('reseau');
      }
      // Une fiche introuvable donne une erreur partielle (404) mais les autres réponses sont là.
      if (!json?.data) throw new ErreurVerdict('reseau');
      return json.data;
    }
  }

  async function vider() {
    if (enRoute) return;
    enRoute = true;
    try {
      while (file.length) {
        const demandes = file.splice(0, lot);
        try {
          const data = await envoyer(demandes);
          demandes.forEach((d, i) => {
            const r = data[`q${i}`];
            d.resoudre(d.genre === 'chercher' ? r?.media ?? [] : r ?? null);
          });
        } catch (e) {
          for (const d of demandes) d.rejeter(e);
        }
      }
    } finally {
      enRoute = false;
    }
  }

  /** @param {'chercher' | 'id'} genre @param {string | number} valeur */
  function demander(genre, valeur) {
    return new Promise((resoudre, rejeter) => {
      file.push({ genre, valeur, resoudre, rejeter });
      if (file.length === 1) setTimeout(vider, delai);
    });
  }

  return {
    /** @param {string} titre @returns {Promise<any[]>} */
    chercher: (titre) => demander('chercher', titre),
    /** @param {number} id @returns {Promise<any | null>} */
    parId: (id) => demander('id', id),
  };
}

/* ---------- Correspondance ---------- */

/** @param {any} m */
const nomsDe = (m) => [m.title?.romaji, m.title?.english, m.title?.native, ...(m.synonyms ?? [])].filter((n) => typeof n === 'string' && n.trim());
/** @param {any} m */
const anneeDe = (m) => m.startDate?.year ?? m.seasonYear ?? undefined;
/** @param {any} m */
const votantsDe = (m) => {
  const total = (m.stats?.scoreDistribution ?? []).reduce((/** @type {number} */ s, /** @type {any} */ d) => s + (Number(d?.amount) || 0), 0);
  return total || null;
};
/** @param {string} t */
const decouper = (t) => globalThis.__verdict.titreAnime(t);

/**
 * Note sur 10 : note pondérée d'AniList, sinon moyenne brute si au moins 50 votants.
 * @param {any} m
 */
export function noteAnilist(m) {
  if (Number(m.averageScore) > 0) return Math.round(Number(m.averageScore)) / 10;
  const votants = votantsDe(m);
  if (Number(m.meanScore) > 0 && votants !== null && votants >= VOTANTS_MINIMUM) return Math.round(Number(m.meanScore)) / 10;
  return null;
}

/**
 * Fiche AniList au format des films de Verdict.
 * @param {any} m
 * @param {number} [saison] Saison cherchée (affichée dans la bulle si > 1)
 */
export function filmDepuisAnilist(m, saison) {
  return {
    titre: m.title?.romaji ?? m.title?.english ?? '',
    annee: anneeDe(m) ?? null,
    imdbId: null,
    tmdbId: null,
    anilistId: m.id,
    note: noteAnilist(m),
    source: /** @type {const} */ ('anilist'),
    votes: votantsDe(m),
    rottenTomatoes: null,
    metacritic: null,
    affiche: typeof m.coverImage?.medium === 'string' && m.coverImage.medium.startsWith('https://') ? m.coverImage.medium : null,
    lien: typeof m.siteUrl === 'string' && m.siteUrl.startsWith('https://anilist.co/') ? m.siteUrl : `https://anilist.co/anime/${m.id}`,
    type: /** @type {'film' | 'serie'} */ (m.format === 'MOVIE' ? 'film' : 'serie'),
    enCours: m.status === 'RELEASING' || m.status === 'NOT_YET_RELEASED',
    anneeFin: null,
    saisons: null,
    ...(saison && saison > 1 ? { saisonAnime: saison } : {}),
  };
}

/** @param {any} m */
const candidatDe = (m) => ({
  source: /** @type {const} */ ('anilist'),
  id: m.id,
  titre: m.title?.romaji ?? m.title?.english ?? '',
  titreOriginal: m.title?.english ?? undefined,
  annee: anneeDe(m),
  votes: m.popularity ?? undefined,
  affiche: filmDepuisAnilist(m).affiche,
  type: m.format === 'MOVIE' ? 'film' : 'serie',
});

/**
 * Ressemblance d'une fiche avec la demande, pour une saison donnée : parmi les noms de la fiche de
 * cette saison, nom sans sa saison contre titre sans sa saison, ou nom complet contre titre complet.
 * @param {any} m
 * @param {{ bases: string[], complets: string[] }} cibles
 * @param {number} saison
 */
function score(m, { bases, complets }, saison) {
  let meilleur = 0;
  for (const nom of nomsDe(m)) {
    const d = decouper(nom);
    // Un nom d'une autre saison ne compte pas, même s'il ressemble au titre complet.
    if ((d.saison ?? 1) !== saison) continue;
    const base = normaliser(d.titre);
    for (const b of bases) meilleur = Math.max(meilleur, similarite(base, b));
    const complet = normaliser(nom);
    for (const c of complets) meilleur = Math.max(meilleur, similarite(complet, c));
  }
  return meilleur;
}

/**
 * Choix sûr parmi les fiches : titre proche, année à un an près si elle est connue,
 * homonymes départagés par la popularité (20 fois plus) ; sinon incertain.
 * @param {any[]} medias
 * @param {{ bases: string[], complets: string[] }} cibles
 * @param {number} saison
 * @param {number | undefined} annee
 * @returns {{ etat: 'trouve', media: any } | { etat: 'incertain', medias: any[] } | { etat: 'introuvable' }}
 */
export function choisirAnime(medias, cibles, saison, annee) {
  let notes = medias
    .filter((m) => FORMATS_UTILES.has(m.format))
    .map((m) => ({ m, s: score(m, cibles, saison) }))
    .filter((n) => n.s >= SEUIL_TITRE);
  if (annee) notes = notes.filter((n) => !anneeDe(n.m) || Math.abs(anneeDe(n.m) - annee) <= 1);
  if (!notes.length) return { etat: 'introuvable' };
  const parfaits = notes.filter((n) => n.s === 1);
  const restants = parfaits.length ? parfaits : notes;
  if (restants.length === 1) return { etat: 'trouve', media: restants[0].m };
  const tries = [...restants].sort((a, b) => (b.m.popularity ?? 0) - (a.m.popularity ?? 0));
  const [p1, p2] = tries.map((n) => n.m.popularity ?? 0);
  if (p1 >= VOTANTS_MINIMUM && p1 >= DOMINATION * Math.max(p2, 1)) return { etat: 'trouve', media: tries[0].m };
  return { etat: 'incertain', medias: tries.slice(0, 5).map((n) => n.m) };
}

/**
 * Suite d'une fiche par la relation SEQUEL (saisons de série seulement), `pas` fois.
 * @param {any} depart
 * @param {number} pas
 * @param {ReturnType<typeof clientAnilist>} client
 */
async function suivre(depart, pas, client) {
  let m = depart;
  for (let i = 0; i < pas && m; i++) {
    const suite = (m.relations?.edges ?? []).find((/** @type {any} */ e) => e.relationType === 'SEQUEL' && e.node?.type === 'ANIME' && FORMATS_SAISON.has(e.node.format));
    m = suite ? await client.parId(suite.node.id) : null;
  }
  return m;
}

/**
 * @typedef {{ titre?: string, autresTitres?: string[], annee?: number, saison?: number }} DemandeAnime
 */

/**
 * Cherche un animé sur AniList ; la saison 2 et suivantes sont des fiches à part.
 * @param {DemandeAnime} demande
 * @param {ReturnType<typeof clientAnilist>} client
 */
export async function chercherAnime(demande, client) {
  if (!demande.titre) return { etat: 'introuvable' };
  const saison = demande.saison && demande.saison > 1 ? demande.saison : 1;
  const textes = [demande.titre, ...(demande.autresTitres ?? [])].filter(Boolean);
  const cibles = {
    bases: [...new Set(textes.map((t) => normaliser(decouper(t).titre)).filter(Boolean))],
    complets: [...new Set([...(demande.autresTitres ?? []), ...(saison > 1 ? [`${demande.titre} ${saison}`] : [demande.titre])].map(normaliser).filter(Boolean))],
  };
  // Titres latins d'abord (romaji, anglais), au plus trois recherches, envoyées dans le même lot.
  const aChercher = [...new Set([...(demande.autresTitres ?? []).filter((t) => decouper(t).saison === saison || saison === 1), demande.titre])].slice(0, 3);
  const listes = await Promise.all(aChercher.map((t) => client.chercher(t)));
  const vus = new Map();
  for (const m of listes.flat()) if (m && !vus.has(m.id)) vus.set(m.id, m);
  const medias = [...vus.values()];

  const choix = choisirAnime(medias, cibles, saison, demande.annee);
  if (choix.etat === 'trouve') return { etat: 'trouve', film: filmDepuisAnilist(choix.media, saison) };
  if (choix.etat === 'incertain') return { etat: 'incertain', candidats: choix.medias.map(candidatDe) };
  if (saison === 1) return choix;

  // Saison 2 et suivantes sous un autre nom : depuis la saison 1, par la relation SEQUEL.
  const premiere = choisirAnime(medias.filter((m) => FORMATS_SAISON.has(m.format)), cibles, 1, undefined);
  if (premiere.etat !== 'trouve') return { etat: 'introuvable' };
  const suite = await suivre(premiere.media, saison - 1, client);
  if (!suite) return { etat: 'introuvable' };
  if (demande.annee && anneeDe(suite) && Math.abs(anneeDe(suite) - demande.annee) > 1) return { etat: 'introuvable' };
  return { etat: 'trouve', film: filmDepuisAnilist(suite, saison) };
}

/**
 * Fiche choisie par l'utilisateur parmi les candidats incertains.
 * @param {number} id
 * @param {number | undefined} saison
 * @param {ReturnType<typeof clientAnilist>} client
 */
export async function animeParId(id, saison, client) {
  const m = await client.parId(id);
  return m ? { etat: 'trouve', film: filmDepuisAnilist(m, saison) } : { etat: 'introuvable' };
}
