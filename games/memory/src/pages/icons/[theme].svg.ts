import { icons } from '@iconify-json/fluent-emoji-flat';
import type { APIRoute, GetStaticPaths } from 'astro';
import { SHEET_COLS, THEMES, THEME_IDS, type ThemeId } from '../../game/themes';

const CELL = 32;
/** Ukuran asli dibuat besar karena sebagian browser meraster SVG pada ukuran aslinya. */
const SCALE = 8;

export const getStaticPaths = (() => THEME_IDS.map((theme) => ({ params: { theme } }))) satisfies GetStaticPaths;

/** Satu file per tema berisi semua gambarnya, jadi hanya perlu satu permintaan. */
export const GET: APIRoute = ({ params }) => {
  const cells = THEMES[params.theme as ThemeId].pictures.map(({ icon }, i) => {
    const data = icons.icons[icon];
    if (!data) throw new Error(`Ikon tidak ditemukan: ${icon}`);
    return `<svg x="${(i % SHEET_COLS) * CELL}" y="${Math.floor(i / SHEET_COLS) * CELL}" width="${CELL}" height="${CELL}" viewBox="0 0 ${CELL} ${CELL}">${data.body}</svg>`;
  });
  const size = SHEET_COLS * CELL;
  return new Response(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size * SCALE}" height="${size * SCALE}" viewBox="0 0 ${size} ${size}">${cells.join('')}</svg>`,
    { headers: { 'Content-Type': 'image/svg+xml' } },
  );
};
