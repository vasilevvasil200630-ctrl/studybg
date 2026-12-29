import React, { memo, useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

/**
 * Текст с математика (по модела на MathMessage в Матура Плюс): $…$ е формула в реда,
 * $$…$$ — формула на отделен ред. Всичко останало е обикновен текст и пази новите редове.
 * Формулите са от нашите данни (не от потребител), а KaTeX работи без `trust`.
 * Модулът се зарежда само заедно с изпитите, затова не тежи на останалия сайт.
 */

type Part = { kind: 'text' | 'inline' | 'block'; value: string };

const PATTERN = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;

function split(text: string): Part[] {
  const parts: Part[] = [];
  let last = 0;
  for (const m of text.matchAll(PATTERN)) {
    const at = m.index ?? 0;
    if (at > last) parts.push({ kind: 'text', value: text.slice(last, at) });
    parts.push(m[1] !== undefined ? { kind: 'block', value: m[1].trim() } : { kind: 'inline', value: m[2].trim() });
    last = at + m[0].length;
  }
  if (last < text.length) parts.push({ kind: 'text', value: text.slice(last) });
  return parts;
}

const render = (tex: string, displayMode: boolean): string =>
  katex.renderToString(tex, { displayMode, throwOnError: false, output: 'htmlAndMathml', strict: 'ignore' });

/** Една формула (LaTeX без $) на отделен ред — за листа с формули */
export const MathTex: React.FC<{ tex: string; className?: string }> = memo(function MathTex({ tex, className }) {
  const html = useMemo(() => render(tex, true), [tex]);
  return <span className={`block max-w-full overflow-x-auto ${className ?? ''}`} dangerouslySetInnerHTML={{ __html: html }} />;
});

// **удебелено** и `код` в рамките на един ред, и блок с код между ```
const MARKS = /\*\*(?=\S)([^\n]*?\S)\*\*|`([^`\n]+)`|```[\w+#-]*\n([\s\S]*?)\n?[ \t]*```/g;

function renderMath(text: string, keyPrefix: string): React.ReactNode[] {
  return split(text).map((p, i) =>
    p.kind === 'text' ? (
      <React.Fragment key={`${keyPrefix}-${i}`}>{p.value}</React.Fragment>
    ) : (
      <span
        key={`${keyPrefix}-${i}`}
        className={p.kind === 'block' ? 'my-2 block overflow-x-auto' : 'inline-block max-w-full overflow-x-auto py-0.5 align-middle'}
        dangerouslySetInnerHTML={{ __html: render(p.value, p.kind === 'block') }}
      />
    )
  );
}

function renderText(text: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(MARKS)) {
    const at = m.index ?? 0;
    if (at > last) out.push(...renderMath(text.slice(last, at), `t${last}`));
    out.push(
      m[1] !== undefined ? (
        <strong key={`b${at}`}>{renderText(m[1])}</strong>
      ) : m[3] !== undefined ? (
        <code key={`f${at}`} className="my-2 block overflow-x-auto whitespace-pre font-mono text-[0.95em]">{m[3]}</code>
      ) : (
        <code key={`c${at}`} className="break-words font-mono text-[0.95em]">{m[2]}</code>
      )
    );
    last = at + m[0].length;
  }
  if (last < text.length) out.push(...renderMath(text.slice(last), `t${last}`));
  return out;
}

export const MathText: React.FC<{ text: string; className?: string }> = memo(function MathText({ text, className }) {
  const content = useMemo(() => renderText(text), [text]);
  return <span className={`whitespace-pre-line ${className ?? ''}`}>{content}</span>;
});
