import React, { useState } from 'react';

interface NumberFieldProps {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  label: string;
  className?: string;
}

/**
 * Числово поле, в което може спокойно да се пише: докато ученикът въвежда „4,75“, стойността
 * не се подменя с минимума. Приема и запетая, и точка; границите се прилагат при излизане.
 */
export const NumberField: React.FC<NumberFieldProps> = ({ value, onChange, min, max, label, className }) => {
  const [draft, setDraft] = useState<string | null>(null);

  const handleChange = (raw: string) => {
    if (!/^\d*[.,]?\d*$/.test(raw)) return;
    setDraft(raw);
    const n = Number(raw.replace(',', '.'));
    if (raw.trim() !== '' && Number.isFinite(n) && n >= min && n <= max) onChange(n);
  };

  const handleBlur = () => {
    if (draft !== null && draft.trim() !== '') {
      const n = Number(draft.replace(',', '.'));
      if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
    }
    setDraft(null);
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={label}
      value={draft ?? String(value).replace('.', ',')}
      onChange={(e) => handleChange(e.target.value)}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={handleBlur}
      className={className}
    />
  );
};
