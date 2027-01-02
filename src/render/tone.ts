/** Colour helpers. Colours are `#rrggbb` strings. */

const channels = (hex: string): number[] => {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
};

const toHex = (rgb: number[]): string =>
  `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;

export const mix = (hex: string, target: number, amount: number): string =>
  toHex(channels(hex).map((c) => c + (target - c) * amount));
