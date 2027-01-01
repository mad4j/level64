import '@fontsource/press-start-2p/latin-400.css';
import './ui/styles.css';
import { App } from './app/App';
import { FONT_FAMILY } from './render/text';

const start = (): void => {
  new App();
};

// The canvas cannot reflow, so wait for the pixel font before the first frame.
document.fonts.load(`8px ${FONT_FAMILY}`).then(start, start);
