import { describe, expect, it, vi } from 'vitest';
import { cleAnime, cleDemande, creerCache, dureeAnime, DUREES } from '../src/shared/cache.js';
import { creerQuota } from '../src/shared/quota.js';
import { stockageFactice } from './stockage-factice.js';

describe('cache', () => {
  it('garde un film trouvé 7 jours, puis le recalcule', async () => {
    let maintenant = 0;
    const cache = creerCache({ stockage: stockageFactice(), maintenant: () => maintenant });
    const calculer = vi.fn(async () => ({ etat: 'trouve', film: { note: 8 } }));
    await cache.obtenir('film:x', calculer);
    maintenant = DUREES.trouve - 1;
    await cache.obtenir('film:x', calculer);
    expect(calculer).toHaveBeenCalledTimes(1);
    maintenant = DUREES.trouve;
    await cache.obtenir('film:x', calculer);
    expect(calculer).toHaveBeenCalledTimes(2);
  });

  it('garde « introuvable » un jour seulement', async () => {
    let maintenant = 0;
    const cache = creerCache({ stockage: stockageFactice(), maintenant: () => maintenant });
    const calculer = vi.fn(async () => ({ etat: 'introuvable' }));
    await cache.obtenir('film:y', calculer);
    maintenant = DUREES.introuvable;
    await cache.obtenir('film:y', calculer);
    expect(calculer).toHaveBeenCalledTimes(2);
  });

  it('ne garde jamais une erreur', async () => {
    const cache = creerCache({ stockage: stockageFactice() });
    const calculer = vi.fn(async () => ({ etat: 'erreur', motif: 'reseau' }));
    await cache.obtenir('film:z', calculer);
    await cache.obtenir('film:z', calculer);
    expect(calculer).toHaveBeenCalledTimes(2);
  });

  it('regroupe deux demandes simultanées', async () => {
    const cache = creerCache({ stockage: stockageFactice() });
    let liberer = () => {};
    const calculer = vi.fn(() => new Promise((ok) => (liberer = () => ok({ etat: 'trouve', film: {} }))));
    const a = cache.obtenir('film:w', calculer);
    const b = cache.obtenir('film:w', calculer);
    await Promise.resolve();
    await Promise.resolve();
    liberer();
    expect(await a).toEqual(await b);
    expect(calculer).toHaveBeenCalledTimes(1);
  });

  it('compte et vide les films sans toucher au reste', async () => {
    const stockage = stockageFactice();
    await stockage.set({ cles: { omdb: 'secret' } });
    const cache = creerCache({ stockage });
    await cache.obtenir('film:a', async () => ({ etat: 'trouve' }));
    await cache.obtenir('film:b', async () => ({ etat: 'introuvable' }));
    expect(await cache.compter()).toBe(2);
    expect(await cache.vider()).toBe(2);
    expect(await cache.compter()).toBe(0);
    expect(stockage.donnees.get('cles')).toEqual({ omdb: 'secret' });
  });

  it('construit des clés par mode, identifiant ou titre normalisé', () => {
    expect(cleDemande({ imdbId: 'tt1375666' }, 'omdb')).toBe('film:omdb:tt1375666');
    expect(cleDemande({ titre: 'Le Parrain', annee: 1972 }, 'les-deux')).toBe('film:les-deux:parrain|1972');
    expect(cleDemande({ titre: 'LE PARRAIN' }, 'tmdb')).toBe('film:tmdb:parrain|');
  });
});

describe('quota OMDb', () => {
  it('compte les requêtes du jour et refuse au-delà de la limite', async () => {
    const quota = creerQuota({ stockage: stockageFactice(), maintenant: () => Date.UTC(2026, 11, 3, 10), limite: 3 });
    await quota.consommer();
    await quota.consommer();
    await quota.consommer();
    await expect(quota.consommer()).rejects.toMatchObject({ motif: 'quota' });
    expect(await quota.lire()).toBe(3);
  });

  it('repart de zéro le lendemain (UTC)', async () => {
    let maintenant = Date.UTC(2026, 11, 3, 23, 59);
    const quota = creerQuota({ stockage: stockageFactice(), maintenant: () => maintenant, limite: 1 });
    await quota.consommer();
    maintenant = Date.UTC(2026, 11, 4, 0, 1);
    expect(await quota.lire()).toBe(0);
    await expect(quota.consommer()).resolves.toBeUndefined();
  });

  it('compte juste avec des requêtes simultanées', async () => {
    const quota = creerQuota({ stockage: stockageFactice(), limite: 1000 });
    await Promise.all(Array.from({ length: 25 }, () => quota.consommer()));
    expect(await quota.lire()).toBe(25);
  });

  it('épuisé quand OMDb le dit', async () => {
    const quota = creerQuota({ stockage: stockageFactice() });
    await quota.epuiser();
    await expect(quota.consommer()).rejects.toMatchObject({ motif: 'quota' });
  });
});

describe('cache des animés (spec 007)', () => {
  it('clé commune à tous les modes, saison comprise', () => {
    expect(cleAnime({ titre: 'Tensei Shitara Ken Deshita', saison: 2 })).toBe('anime:tensei shitara ken deshita||2');
    expect(cleAnime({ titre: 'Magic Knight Rayearth', annee: 2026 })).toBe('anime:magic knight rayearth|2026|');
  });

  it('7 jours, 1 jour pour un animé en cours ou introuvable', () => {
    expect(dureeAnime({ etat: 'trouve', film: { enCours: false } })).toBe(DUREES.trouve);
    expect(dureeAnime({ etat: 'trouve', film: { enCours: true } })).toBe(DUREES.introuvable);
    expect(dureeAnime({ etat: 'introuvable' })).toBe(DUREES.introuvable);
    expect(dureeAnime({ etat: 'erreur' })).toBeUndefined();
  });

  it('compté et vidé avec le reste', async () => {
    const stockage = stockageFactice();
    const cache = creerCache({ stockage });
    await cache.obtenir(cleAnime({ titre: 'Dandadan' }), async () => ({ etat: 'trouve', film: { enCours: true } }), dureeAnime);
    expect(await cache.compter()).toBe(1);
    expect(await cache.vider()).toBe(1);
  });
});
