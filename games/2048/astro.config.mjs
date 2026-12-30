import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  // Diisi oleh skrip build portal, misalnya "/snake/".
  base: process.env.BASE_PATH ?? '/',
  devToolbar: { enabled: false },
});
