// components/ToneKeypad.tsx
'use client';

import { numberToTone } from './Pinyin';

type Props = {
  value: string;
  onChange: (v: string) => void;
  inputSelector?: string; // CSS selector of the input to keep caret (defaults to [data-pinyin])
  className?: string;
};

export default function ToneKeypad({ value, onChange, inputSelector = 'input[data-pinyin]', className = 'mt-2 flex flex-wrap gap-1' }: Props) {
  const keypad = [
    ['ā','á','ǎ','à','a'],
    ['ē','é','ě','è','e'],
    ['ī','í','ǐ','ì','i'],
    ['ō','ó','ǒ','ò','o'],
    ['ū','ú','ǔ','ù','u'],
    ['ǖ','ǘ','ǚ','ǜ','ü'],
    ['1','2','3','4','5'],
  ];

  const insertAtCursor = (ins: string) => {
    const el = document.querySelector<HTMLInputElement>(inputSelector);
    if (!el) { onChange(value + ins); return; }
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const next = value.slice(0, start) + ins + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + ins.length;
      el.setSelectionRange(pos, pos);
    });
  };

  return (
    <div className={className}>
      {keypad.map((row, i) => (
        <div key={i} className="flex gap-1">
          {row.map(btn => (
            <button
              type="button"
              key={btn}
              className="px-2 py-1 border rounded bg-white text-sm"
              onClick={() => insertAtCursor(btn)}
              title={/^[1-5]$/.test(btn) ? 'Insert tone number' : 'Insert tone'}
            >
              {btn}
            </button>
          ))}
        </div>
      ))}
      <button
        type="button"
        className="ml-2 px-2 py-1 border rounded bg-white text-sm"
        onClick={() => onChange(numberToTone(value))}
        title="Convert numbers → tones"
      >
        123→āáǎà
      </button>
    </div>
  );
}
