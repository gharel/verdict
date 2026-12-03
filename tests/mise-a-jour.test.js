import { describe, expect, it } from 'vitest';
import { comparerVersions, doitVerifier, INTERVALLE, lireRelease, nouvelleVersion } from '../src/shared/mise-a-jour.js';

describe('comparerVersions', () => {
  it('ordonne les versions', () => {
    expect(comparerVersions('0.5.4', '1.0.0')).toBeLessThan(0);
    expect(comparerVersions('1.0.0', 'v1.0.0')).toBe(0);
    expect(comparerVersions('1.0', '1.0.0')).toBe(0);
    expect(comparerVersions('1.0.10', '1.0.9')).toBeGreaterThan(0);
    expect(comparerVersions('1.0.0-rc.1', '1.0.0')).toBeLessThan(0);
    expect(comparerVersions('2.0.0', '1.9.9')).toBeGreaterThan(0);
  });
});

describe('doitVerifier', () => {
  const maintenant = 1_800_000_000_000;
  it('une fois par 24 h, jamais si désactivé', () => {
    expect(doitVerifier({}, maintenant)).toBe(true);
    expect(doitVerifier({ majVerifieeLe: maintenant - 1000 }, maintenant)).toBe(false);
    expect(doitVerifier({ majVerifieeLe: maintenant - INTERVALLE }, maintenant)).toBe(true);
    expect(doitVerifier({ verifierMaj: false }, maintenant)).toBe(false);
    // Horloge remise en arrière : on revérifie.
    expect(doitVerifier({ majVerifieeLe: maintenant + 60_000 }, maintenant)).toBe(true);
  });
});

describe('lireRelease et nouvelleVersion', () => {
  it('lit le tag et ignore brouillons et pré-versions', () => {
    expect(lireRelease({ tag_name: 'v1.2.0' })).toEqual({ version: '1.2.0', url: 'https://gharel.github.io/verdict/' });
    expect(lireRelease({ tag_name: 'v1.2.0', prerelease: true })).toBeNull();
    expect(lireRelease({ tag_name: 'v1.2.0', draft: true })).toBeNull();
    expect(lireRelease({ message: 'API rate limit exceeded' })).toBeNull();
    expect(lireRelease({ tag_name: 'nimporte' })).toBeNull();
  });

  it('ne signale qu’une version plus récente', () => {
    const d = { version: '1.1.0', url: 'x' };
    expect(nouvelleVersion(d, '1.0.0')).toBe(d);
    expect(nouvelleVersion(d, '1.1.0')).toBeNull();
    expect(nouvelleVersion(null, '1.0.0')).toBeNull();
  });
});

describe('langue et formats (spec 006)', async () => {
  const { langueDe, ecrireEntier } = await import('../src/shared/i18n.js');
  const { formaterNote } = await import('../src/shared/notes.js');
  it('anglais pour un navigateur en anglais, français sinon', () => {
    expect(langueDe('en-US')).toBe('en');
    expect(langueDe('en')).toBe('en');
    expect(langueDe('fr-FR')).toBe('fr');
    expect(langueDe('de')).toBe('fr');
    expect(langueDe(undefined)).toBe('fr');
  });
  it('notes et nombres selon la langue', () => {
    expect(formaterNote(7.63)).toBe('7,6');
    expect(formaterNote(7.63, 'en')).toBe('7.6');
    expect(ecrireEntier(1000, 'en')).toBe('1,000');
    expect(ecrireEntier(1000, 'fr').replace(/\s/g, ' ')).toBe('1 000');
  });
});
