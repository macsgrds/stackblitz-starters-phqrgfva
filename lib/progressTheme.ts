// lib/progressTheme.ts
export type Theme = 'plant' | 'persona';

export const CURRENT_THEME: Theme = 'plant'; // swap to 'persona' later if you like

export function stageLabel(stage: number): string {
  const s = Math.max(0, Math.min(4, stage|0));
  if (CURRENT_THEME === 'persona') {
    // Example placeholders – you can tweak later
    return ['👶 Baby','🧒 Child','🧑 Teen','🎓 Student','🧓 Wise'][s];
  }
  // Default: plant
  return ['🌱 Seed','🌿 Sprout','🌼 Bud','🌳 Plant','🌸 Bloom'][s];
}

export function stageEmoji(stage: number): string {
  return stageLabel(stage).split(' ')[0]; // first emoji
}
