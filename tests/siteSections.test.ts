import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SITE_SECTIONS, siteTargetKey } from '../src/lib/siteSections';
import { MOBILE_PRIMARY_TABS, STUDY_NAV_GROUPS, getStudyNavLabel } from '../src/lib/studyNav';
import { CULTURE_SUBTABS } from '../src/lib/routing';

const root = resolve(__dirname, '..');
const app = readFileSync(resolve(root, 'src/App.tsx'), 'utf8');
const studyTabs = [...(app.match(/const STUDY_TABS[^=]*= \[([\s\S]*?)\];/)?.[1] ?? '').matchAll(/'([a-z]+)'/g)].map((m) => m[1]);
const links = SITE_SECTIONS.flatMap((s) => s.links);
const keys = links.map((l) => siteTargetKey(l.to));

describe('Подредбата на сайта зад началната страница', () => {
  it('всеки учебен раздел е достъпен от началната страница, по веднъж', () => {
    expect(studyTabs.length).toBeGreaterThan(20);
    for (const tab of studyTabs) {
      if (tab === 'home') continue;
      expect(keys, tab).toContain(tab === 'scan' ? 'action:scan' : `tab:${tab}`);
    }
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('всички раздели на „Обща култура“ и формулите са вътре', () => {
    for (const sub of CULTURE_SUBTABS) expect(keys).toContain(`culture:${sub}`);
    expect(keys).toContain('action:formulas');
  });

  it('началната показва само шест групи, без празни', () => {
    expect(SITE_SECTIONS).toHaveLength(6);
    for (const s of SITE_SECTIONS) expect(s.links.length).toBeGreaterThan(1);
  });

  it('имената съвпадат със страничното меню', () => {
    for (const l of links) {
      if (l.to.kind === 'tab') expect(l.label).toBe(getStudyNavLabel(l.to.tab));
    }
    const side = STUDY_NAV_GROUPS.flatMap((g) => g.items.map((i) => i.tab));
    expect(new Set(side).size).toBe(side.length);
    expect(MOBILE_PRIMARY_TABS[0].tab).toBe('home');
  });

  it('картината е наш файл без външни адреси', () => {
    const file = resolve(root, 'public/owl-globe.svg');
    expect(existsSync(file)).toBe(true);
    const svg = readFileSync(file, 'utf8').replace('http://www.w3.org/2000/svg', '');
    expect(svg).not.toMatch(/https?:|<script/);
    expect(svg).toContain('prefers-reduced-motion');
  });
});
