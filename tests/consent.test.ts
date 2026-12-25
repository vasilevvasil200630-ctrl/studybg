import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  COOKIE_BANNER_REOPEN_EVENT,
  buildConsent,
  clearAnalyticsCookies,
  isAnalyticsAllowed,
  isFunctionalAllowed,
  parseStoredConsent,
  reopenCookieSettings
} from '../src/lib/consent';

describe('съгласие за аналитика + чл. 25в ЗЗЛД', () => {
  it('аналитиката е разрешена само при analytics И потвърдена възраст', () => {
    expect(isAnalyticsAllowed(buildConsent({ functional: true, analytics: true, ageConfirmed: true }))).toBe(true);
    expect(isAnalyticsAllowed(buildConsent({ functional: true, analytics: true, ageConfirmed: false }))).toBe(false);
    expect(isAnalyticsAllowed(buildConsent({ functional: true, analytics: false, ageConfirmed: true }))).toBe(false);
    expect(isAnalyticsAllowed(null)).toBe(false);
  });

  it('buildConsent никога не записва analytics: true без потвърдена възраст', () => {
    const prefs = buildConsent({ functional: true, analytics: true, ageConfirmed: false });
    expect(prefs.analytics).toBe(false);
    expect(prefs.version).toBe(2);
  });

  it('старо съгласие (v1) за аналитика без възраст → питаме отново', () => {
    const v1 = JSON.stringify({ necessary: true, functional: true, analytics: true, timestamp: '2026-10-01T00:00:00.000Z' });
    expect(parseStoredConsent(v1)).toEqual({ status: 'renew' });
  });

  it('старо „Само необходими“ остава валидно без нов въпрос', () => {
    const v1 = JSON.stringify({ necessary: true, functional: false, analytics: false, timestamp: '2026-10-01T00:00:00.000Z' });
    const state = parseStoredConsent(v1);
    expect(state.status).toBe('valid');
    expect(state.status === 'valid' && isAnalyticsAllowed(state.prefs)).toBe(false);
  });

  it('повреден или липсващ запис', () => {
    expect(parseStoredConsent(null)).toEqual({ status: 'missing' });
    expect(parseStoredConsent('{oops')).toEqual({ status: 'renew' });
    expect(parseStoredConsent('null')).toEqual({ status: 'renew' });
  });

  it('валидно ново съгласие се чете обратно без загуби и функционалните предпочитания са opt-in', () => {
    const prefs = buildConsent({ functional: true, analytics: true, ageConfirmed: true }, new Date('2026-10-17T10:00:00Z'));
    const state = parseStoredConsent(JSON.stringify(prefs), new Date('2026-11-10T10:00:00Z'));
    expect(state).toEqual({ status: 'valid', prefs });
    expect(isFunctionalAllowed(prefs)).toBe(true);
    expect(isFunctionalAllowed(buildConsent({ functional: false, analytics: false, ageConfirmed: false }))).toBe(false);
  });

  it('съгласие по-старо от 12 месеца (365 дни) изтича и изисква подновяване (ePrivacy / EDPB)', () => {
    const savedDate = new Date('2025-10-01T10:00:00Z');
    const prefs = buildConsent({ functional: true, analytics: true, ageConfirmed: true }, savedDate);
    const after366Days = new Date('2026-10-02T12:00:00Z');
    expect(parseStoredConsent(JSON.stringify(prefs), after366Days)).toEqual({ status: 'renew' });
  });

  it('архитектурни гаранции за ЕС (GDPR, Planet49 C-673/17, OAuth 2.0 PKCE и iframe sandbox)', () => {
    const rootDir = join(__dirname, '..');
    const indexHtml = readFileSync(join(rootDir, 'index.html'), 'utf8');
    // Забранено е зареждането на GA4 / Clarity преди изрично съгласие в index.html
    expect(indexHtml).not.toContain('googletagmanager.com/gtag/js');
    expect(indexHtml).not.toContain('clarity.ms/tag');

    const bannerSrc = readFileSync(join(rootDir, 'src', 'components', 'CookieConsentBanner.tsx'), 'utf8');
    // Забранени са предварително отметнати чекбоксове (CJEU Planet49)
    expect(bannerSrc).toContain('initialPrefs?.functional ?? false');
    expect(bannerSrc).toContain('initialPrefs?.ageConfirmed ?? false');
    expect(bannerSrc).not.toContain('ageConfirmed || true');

    const supabaseSrc = readFileSync(join(rootDir, 'src', 'services', 'supabaseClient.ts'), 'utf8');
    expect(supabaseSrc).toContain("flowType: 'pkce'");

    const emailModalSrc = readFileSync(join(rootDir, 'src', 'components', 'EmailShareModal.tsx'), 'utf8');
    expect(emailModalSrc).toContain('sandbox=""');
  });

  it('clearAnalyticsCookies и reopenCookieSettings са безопасни за извикване', () => {
    expect(() => clearAnalyticsCookies()).not.toThrow();
    let reopened = false;
    if (typeof window !== 'undefined') {
      const listener = () => {
        reopened = true;
      };
      window.addEventListener(COOKIE_BANNER_REOPEN_EVENT, listener);
      reopenCookieSettings();
      window.removeEventListener(COOKIE_BANNER_REOPEN_EVENT, listener);
      expect(reopened).toBe(true);
    } else {
      expect(() => reopenCookieSettings()).not.toThrow();
    }
  });
});
