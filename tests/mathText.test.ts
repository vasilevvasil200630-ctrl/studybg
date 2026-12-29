import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MathText } from '../src/components/exam-engine/MathText';
import { EXAM_PAPERS } from '../src/data/examPapers';

const html = (text: string) => renderToStaticMarkup(createElement(MathText, { text }));

describe('текст с формули и удебеляване', () => {
  it('показва **…** удебелено, а `…` като код', () => {
    expect(html('**а) Цена** и `G01 X50`')).toMatch(/<strong>а\) Цена<\/strong> и <code[^>]*>G01 X50<\/code>/);
  });

  it('пази формулите вътре в удебеления текст', () => {
    const out = html('**Отговор: $x = 2$**');
    expect(out).toContain('<strong>');
    expect(out).toContain('katex');
    expect(out).not.toContain('**');
  });

  it('не пипа степенуване и единични звездички', () => {
    expect(html('2 ** 3 = 8 и 4 * 2')).toContain('2 ** 3 = 8 и 4 * 2');
  });

  it('образцовите отговори нямат видими знаци ** и ```', () => {
    const bad: string[] = [];
    const walk = (v: unknown): void => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
        if (k === 'modelAnswer' && typeof x === 'string') { if (html(x).replace(/<[^>]+>/g, '').match(/\*\*|```/)) bad.push(x.slice(0, 120)); }
        else walk(x);
      }
    };
    walk(EXAM_PAPERS);
    expect(bad).toEqual([]);
  });
});
