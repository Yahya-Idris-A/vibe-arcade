export interface Candy {
  light: string;
  base: string;
  deep: string;
  ink: string;
}

const candy = (light: string, base: string, deep: string, ink = '#fff'): Candy => ({ light, base, deep, ink });

/** Urut dari 2 sampai 131072. */
export const CANDIES: readonly Candy[] = [
  candy('#fffaf0', '#ffeccb', '#f2c98f', '#8a5426'), // vanila
  candy('#fff3a3', '#ffdf57', '#f2b21c', '#7a4c00'), // lemon
  candy('#ffd37a', '#ffae38', '#ec7d10', '#6a2d00'), // jeruk
  candy('#ffb286', '#ff854a', '#e4561c', '#561800'), // persik
  candy('#ff8f9f', '#f5496c', '#cf2250'), // stroberi
  candy('#f5657a', '#d92546', '#a30d33'), // ceri
  candy('#f590e0', '#d94bc1', '#a82597'), // permen karet
  candy('#bb8bf7', '#9150e3', '#6628b3'), // anggur
  candy('#8ea2ff', '#4f69ee', '#2c43bd'), // blueberry
  candy('#6fd0fa', '#1a95d3', '#0a6ba6'), // raspberry biru
  candy('#7ddb5e', '#2f9e2c', '#176f1f'), // apel hijau, 2048
  candy('#5fd8c6', '#12908a', '#076561'), // mint
  candy('#d98a62', '#a34b28', '#702c13'), // karamel
  candy('#a8765c', '#6d402c', '#472418'), // cokelat
  candy('#ffffff', '#e6e2f5', '#b5abd6', '#4b2a63'), // mutiara
  candy('#e8eefb', '#b7c3dc', '#8492b5', '#2c2a4a'), // perak
  candy('#fff0a0', '#f4c22b', '#c98a00', '#5c3300'), // emas
];

export const levelOf = (value: number): number => Math.log2(value) - 1;
