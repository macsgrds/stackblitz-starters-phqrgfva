'use client';

import React from 'react';
import { CHAR_COMPONENTS, RADICAL_INFO, RadicalId } from '../lib/hsk-components';

export default function WordInfoModal({
  open,
  onClose,
  word,
}: {
  open: boolean;
  onClose: () => void;
  word: {
    hanzi: string;
    pinyin: string;
    meaning: string;
    hsk_level: number;
  } | null;
}) {
  if (!open || !word) return null;

  // 🔍 UNIQUE SEARCH: "const componentsForWord ="
  const componentsForWord = word.hanzi
    .split('')
    .flatMap((c) => CHAR_COMPONENTS[c] || []);
  const uniqueComponents = Array.from(new Set(componentsForWord));

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        zIndex: 2000,
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: 'white',
          padding: '16px',
          borderRadius: '12px',
          width: '320px',
          maxWidth: '90%',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-xl font-semibold mb-2">{word.hanzi}</h2>
        <div className="text-sm opacity-70 mb-1">{word.pinyin}</div>
        <div className="mb-2">{word.meaning}</div>

        <div className="text-xs opacity-60 mb-3">
          HSK level {word.hsk_level}
        </div>

        {uniqueComponents.length > 0 && (
          <div className="mb-3 text-sm">
            <div className="text-xs uppercase tracking-wide text-slate-400 mb-1">
              Components / radicals
            </div>
            <ul className="space-y-1 text-xs">
              {uniqueComponents.map((r) => {
                const info = RADICAL_INFO[r as RadicalId];
                return (
                  <li key={r} className="flex items-baseline gap-2">
                    <span className="text-base">{r}</span>
                    <span>
                      {info ? (
                        <>
                          <span className="font-medium">{info.label}</span>
                          {info.hint && (
                            <span className="opacity-70"> — {info.hint}</span>
                          )}
                        </>
                      ) : (
                        <span className="opacity-80">component</span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <button
          onClick={onClose}
          className="mt-2 px-3 py-1 border rounded bg-white"
        >
          Close
        </button>
      </div>
    </div>
  );
}
