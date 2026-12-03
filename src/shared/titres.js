/** Score de titre au-dessous duquel un candidat est écarté. */
export const SEUIL_TITRE = 0.85;
/** Un candidat l'emporte sur ses homonymes s'il a au moins ce rapport de votes. */
const DOMINATION = 20;
const VOTES_MINIMUM = 50;

/**
 * Forme comparable d'un titre : minuscules, sans accents ni ponctuation, sans article de tête.
 * @param {string} titre
 */
export function normaliser(titre) {
  return String(titre ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' et ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^(le|la|les|l|the)\s+/, '')
    .replace(/\s+/g, ' ');
}

const ROMAINS = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };

/**
 * Numéros d'un titre normalisé (chiffres et chiffres romains), triés : « rocky ii » → « 2 ».
 * @param {string} texte
 */
function numeros(texte) {
  return texte
    .split(' ')
    .map((mot) => (/^\d+$/.test(mot) ? String(Number(mot)) : ROMAINS[/** @type {keyof typeof ROMAINS} */ (mot)]))
    .filter((n) => n !== undefined)
    .sort()
    .join(',');
}

/** @param {string} texte */
function bigrammes(texte) {
  const s = texte.replace(/ /g, '');
  const liste = [];
  for (let i = 0; i < s.length - 1; i++) liste.push(s.slice(i, i + 2));
  return liste;
}

/**
 * Ressemblance de deux titres normalisés, de 0 à 1 (coefficient de Dice sur les bigrammes).
 * @param {string} a
 * @param {string} b
 */
export function similarite(a, b) {
  if (a === b) return 1;
  // « Taxi » et « Taxi 2 » se ressemblent mais ne sont pas le même film : les numéros doivent être identiques.
  if (numeros(a) !== numeros(b)) return 0;
  const x = bigrammes(a);
  const y = bigrammes(b);
  if (!x.length || !y.length) return 0;
  const reste = [...y];
  let communs = 0;
  for (const g of x) {
    const i = reste.indexOf(g);
    if (i >= 0) {
      communs++;
      reste.splice(i, 1);
    }
  }
  return (2 * communs) / (x.length + y.length);
}

/**
 * @typedef {{ titre: string, titreOriginal?: string, autresTitres?: string[], annee?: number }} Demande
 * @typedef {{ id: string | number, titre: string, titreOriginal?: string, annee?: number, votes?: number, type?: 'film' | 'serie' }} Candidat
 * @typedef {{ etat: 'trouve', candidat: Candidat } | { etat: 'incertain', candidats: Candidat[] } | { etat: 'introuvable' }} Choix
 */

/**
 * Choisit le film demandé parmi les résultats d'une recherche. Ne retient un film que si la
 * correspondance est sûre : titre proche, année égale à un an près ; sinon « incertain ».
 * @param {Demande} demande
 * @param {Candidat[]} candidats
 * @returns {Choix}
 */
export function choisir(demande, candidats) {
  const cibles = [demande.titre, demande.titreOriginal, ...(demande.autresTitres ?? [])]
    .filter(Boolean)
    .map(normaliser)
    .filter(Boolean);
  if (!cibles.length) return { etat: 'introuvable' };

  let notes = candidats
    .map((c) => {
      const noms = [c.titre, c.titreOriginal].filter(Boolean).map(normaliser);
      const score = Math.max(0, ...cibles.flatMap((t) => noms.map((n) => similarite(t, n))));
      return { c, score };
    })
    .filter((n) => n.score >= SEUIL_TITRE);

  if (demande.annee) {
    // Série : l'année vue sur la page peut être celle d'une saison, donc postérieure au début de la diffusion.
    const annee = /** @type {number} */ (demande.annee);
    notes = notes.filter((n) => n.c.annee && (n.c.type === 'serie' ? annee >= n.c.annee - 1 : Math.abs(n.c.annee - annee) <= 1));
    if (!notes.length) return { etat: 'introuvable' };
    if (notes.length === 1) return { etat: 'trouve', candidat: notes[0].c };
    const memeAnnee = notes.filter((n) => n.c.annee === demande.annee);
    const parfaits = memeAnnee.filter((n) => n.score === 1);
    return departager(parfaits.length ? parfaits : memeAnnee.length ? memeAnnee : notes);
  }

  if (!notes.length) return { etat: 'introuvable' };
  const parfaits = notes.filter((n) => n.score === 1);
  return departager(parfaits.length ? parfaits : notes);
}

/**
 * Un seul candidat, ou un candidat qui écrase les autres par le nombre de votes : trouvé. Sinon incertain.
 * @param {{ c: Candidat, score: number }[]} notes
 * @returns {Choix}
 */
function departager(notes) {
  if (notes.length === 1) return { etat: 'trouve', candidat: notes[0].c };
  const tries = [...notes].sort((a, b) => (b.c.votes ?? 0) - (a.c.votes ?? 0));
  const [premier, second] = tries;
  const v1 = premier.c.votes ?? 0;
  const v2 = second.c.votes ?? 0;
  if (v1 >= VOTES_MINIMUM && v1 >= DOMINATION * Math.max(v2, 1)) return { etat: 'trouve', candidat: premier.c };
  return { etat: 'incertain', candidats: tries.slice(0, 5).map((n) => n.c) };
}

const GUILLEMETS_DEBUT = /^[\s«"“'‘]+/;
const GUILLEMETS_FIN = /[\s»"”'’]+$/;

/**
 * Lit un titre sélectionné par l'utilisateur : « Inception (2010) » → { titre: 'Inception', annee: 2010 }.
 * @param {string} texte
 * @returns {{ titre: string, annee?: number } | null}
 */
export function lireSelection(texte) {
  const propre = String(texte ?? '')
    .replace(/\s+/g, ' ')
    .replace(GUILLEMETS_DEBUT, '')
    .replace(GUILLEMETS_FIN, '')
    .slice(0, 150)
    .trim();
  if (!propre) return null;
  const m = propre.match(/^(.*?)\s*\((\d{4})\)$/);
  if (m && m[1]) return { titre: m[1].trim(), annee: Number(m[2]) };
  return { titre: propre };
}
