import { icons } from '@iconify-json/fluent-emoji-flat';
import { describe, expect, it } from 'vitest';
import { PAIRS } from '../src/game/engine/game';
import { SHEET_COLS, THEMES } from '../src/game/themes';

describe.each(Object.entries(THEMES))('tema %s', (_, { pictures }) => {
  it('punya cukup gambar untuk tingkat Sulit', () => {
    expect(pictures.length).toBeGreaterThanOrEqual(PAIRS.sulit);
    expect(pictures.length).toBeLessThanOrEqual(SHEET_COLS ** 2);
  });

  it('gambar dan namanya unik, dan semuanya ada di paket ikon', () => {
    expect(new Set(pictures.map((p) => p.icon)).size).toBe(pictures.length);
    expect(new Set(pictures.map((p) => p.name)).size).toBe(pictures.length);
    expect(pictures.filter((p) => !icons.icons[p.icon])).toEqual([]);
  });
});
