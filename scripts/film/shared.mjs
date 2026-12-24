import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const media = fileURLToPath(new URL('../../media/', import.meta.url));
const font = (family, file, weight) =>
  `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/ttf;base64,${readFileSync(`${media}fonts/${file}`).toString('base64')})}`;
export const fonts = font('Bowlby One', 'BowlbyOne-Regular.ttf', '400') + font('Rubik', 'Rubik.ttf', '300 900');
