import React, { useEffect, useRef, useState } from 'react';
import { Headphones, Square } from 'lucide-react';
import type { Stimulus } from '../../lib/examPaperScoring';

/**
 * Слушане с разбиране. На изпита текстът се чува два пъти; тук го чете гласът на браузъра.
 * Ако за езика няма глас, текстът може да се покаже, за да не остане частта неизпълнима.
 */
export const ListeningPlayer: React.FC<{ s: Extract<Stimulus, { kind: 'audio' }>; submitted: boolean }> = ({ s, submitted }) => {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => (supported ? window.speechSynthesis.getVoices() : []));
  const [heard, setHeard] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [showText, setShowText] = useState(false);
  const run = useRef(0);

  useEffect(() => {
    if (!supported) return;
    const load = () => setVoices(window.speechSynthesis.getVoices());
    window.speechSynthesis.addEventListener('voiceschanged', load);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', load);
      run.current += 1;
      window.speechSynthesis.cancel();
    };
  }, [supported]);

  const language = s.lang.slice(0, 2);
  const voice = voices.find((v) => v.lang.replace('_', '-') === s.lang) ?? voices.find((v) => v.lang.toLowerCase().startsWith(language));
  const left = s.plays - heard;

  const stop = () => {
    run.current += 1;
    window.speechSynthesis.cancel();
    setPlaying(false);
  };

  const play = () => {
    if (!voice) return;
    window.speechSynthesis.cancel();
    const id = ++run.current;
    // По изречения: дългите текстове спират по средата в Chrome
    const sentences = s.text.match(/[^.!?…]+[.!?…]+["”»“]?\s*/g) ?? [s.text];
    setPlaying(true);
    setHeard((n) => n + 1);
    const next = (i: number) => {
      if (run.current !== id) return;
      if (i >= sentences.length) { setPlaying(false); return; }
      const u = new SpeechSynthesisUtterance(sentences[i].trim());
      u.lang = s.lang;
      u.voice = voice;
      u.rate = 0.92;
      u.onend = () => next(i + 1);
      u.onerror = () => { if (run.current === id) setPlaying(false); };
      window.speechSynthesis.speak(u);
    };
    next(0);
  };

  return (
    <section aria-label={s.title} className="my-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      {voice ? (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={playing ? stop : play}
            disabled={!playing && left <= 0 && !submitted}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand-sapphire px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-sapphire/90 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {playing ? <Square className="h-4 w-4" aria-hidden="true" /> : <Headphones className="h-4 w-4" aria-hidden="true" />}
            {playing ? 'Спри' : heard === 0 ? 'Пусни текста' : 'Пусни отново'}
          </button>
          <p className="text-sm text-slate-600" role="status">
            {submitted ? 'Можеш да слушаш отново.' : left > 0 ? `Прочети задачите, после слушай. Остават ${left} ${left === 1 ? 'слушане' : 'слушания'}.` : playing ? 'Второ слушане.' : 'Текстът беше пуснат два пъти, както на изпита.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2 text-sm text-slate-700">
          <p>Устройството ти няма глас за този език. Помоли някого да ти прочете текста два пъти или го прочети веднъж и го скрий.</p>
          <button type="button" onClick={() => setShowText((v) => !v)} aria-expanded={showText} className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 font-semibold text-slate-800 hover:bg-slate-50">
            {showText ? 'Скрий текста' : 'Покажи текста'}
          </button>
        </div>
      )}
      {(submitted || showText) && (
        <p lang={language} className="mt-3 whitespace-pre-line border-t border-slate-200 pt-3 font-serif text-[15px] leading-relaxed text-slate-800">{s.text}</p>
      )}
    </section>
  );
};
