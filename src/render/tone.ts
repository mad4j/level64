/** Colour helpers. Colours are `#rrggbb` strings. */

const channels = (hex: string): number[] => {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
};

const toHex = (rgb: number[]): string =>
  `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;

export const mix = (hex: string, target: number, amount: number): string =>
  toHex(channels(hex).map((c) => c + (target - c) * amount));

/** Brightness (0..1) as computed by the CSS `grayscale` filter. */
export const luminance = (hex: string): number => {
  const [r, g, b] = channels(hex) as [number, number, number];
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};

const KNEE = 0.4;

/**
 * Compresses the highlights, which would otherwise turn almost black once the
 * screen is inverted. The order of the shades is preserved.
 */
export const soften = (hex: string): string => {
  const light = luminance(hex);
  if (light <= KNEE) return hex;
  const scale = (KNEE + (light - KNEE) * 0.35) / light;
  return toHex(channels(hex).map((c) => c * scale));
};
