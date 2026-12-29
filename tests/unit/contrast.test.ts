import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const css = readFileSync('src/styles/tokens.css', 'utf8');
const token = (name: string) => new RegExp(`--${name}: (#[0-9a-f]{6})`).exec(css)![1]!;
const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [light(token(a)), light(token(b))].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

it.each(['bone', 'ash', 'ember', 'ice', 'mint'].flatMap((text) => ['ink', 'panel'].map((page) => [text, page])))('%s text on %s meets AA', (text, page) => {
  expect(ratio(text, page)).toBeGreaterThanOrEqual(4.5);
});
it.each([['ink', 'ember'], ['ink', 'bone'], ['bone', 'line']])('%s text on %s meets AA', (text, page) => {
  expect(ratio(text, page)).toBeGreaterThanOrEqual(4.5);
});
it('outlines that carry meaning stand out from the page', () => {
  expect(ratio('rim', 'ink')).toBeGreaterThanOrEqual(3);
  expect(ratio('rim', 'panel')).toBeGreaterThanOrEqual(3);
});
