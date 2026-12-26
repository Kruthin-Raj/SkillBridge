import { useId, useState } from 'react';
import { Plus, X } from 'lucide-react';

/** Type a word and press Enter or comma to add it. `value` is a list of words. */
export default function SkillsInput({ label, hint, value, onChange, placeholder, max = 20, maxLength = 40, suggestions = [] }) {
  const id = useId();
  const [text, setText] = useState('');
  const has = (word) => value.some((v) => v.toLowerCase() === word.toLowerCase());

  const add = (raw) => {
    const next = [...value];
    for (const word of raw.split(',').map((w) => w.trim().slice(0, maxLength))) {
      if (word && next.length < max && !next.some((v) => v.toLowerCase() === word.toLowerCase())) next.push(word);
    }
    onChange(next);
    setText('');
  };

  const open = suggestions.filter((s) => !has(s)).slice(0, 8);
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="field flex flex-wrap items-center gap-1.5 !py-1.5 focus-within:border-cw-line focus-within:ring-2 focus-within:ring-cw-accent/25">
        {value.map((word) => (
          <span key={word} className="inline-flex items-center gap-1 rounded-md bg-ink pl-2.5 text-sm font-semibold text-white dark:bg-cw-bg-alt">
            {word}
            <button type="button" aria-label={`Remove ${word}`} onClick={() => onChange(value.filter((v) => v !== word))} className="flex h-9 w-9 items-center justify-center rounded-md hover:bg-white/20">
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={text}
          maxLength={200}
          disabled={value.length >= max}
          onChange={(e) => (e.target.value.endsWith(',') ? add(e.target.value) : setText(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (text.trim()) add(text);
            } else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
          }}
          onBlur={() => text.trim() && add(text)}
          placeholder={value.length ? '' : placeholder}
          className="min-w-[8rem] flex-1 bg-transparent py-1 outline-none placeholder:text-cw-text-3"
        />
      </div>
      {hint && <p className="mt-1 text-xs text-cw-text-3">{hint}</p>}
      {open.length > 0 && value.length < max && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {open.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="chip min-h-[1.75rem] hover:border-cw-line hover:text-cw-text-1">
              <Plus className="h-3 w-3" /> {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export const POPULAR_SKILLS = ['Python', 'Web design', 'Video editing', 'Figma', 'Excel', 'Writing', 'Photography', 'Public speaking', 'Java', 'Maths'];
