const en = {
  'title.tagline': 'A tribute to Round 42',
  'menu.play': 'Play',
  'menu.continue': 'Continue · Level {level}',
  'menu.scores': 'High scores',
  'menu.options': 'Options',
  'menu.help': 'How to play',
  'menu.install': 'Install app',
  'menu.update': 'Update available',
  'menu.back': 'Back',
  'pause.title': 'Paused',
  'pause.resume': 'Resume',
  'pause.quit': 'Quit to title',
  'over.title': 'Game over',
  'over.record': 'New high score!',
  'over.initials': 'Your initials',
  'over.save': 'Save',
  'over.again': 'Play again',
  'over.menu': 'Title screen',
  'over.score': 'Score',
  'over.level': 'Level',
  'over.accuracy': 'Accuracy',
  'victory.title': 'Victory!',
  'victory.text': 'The Overlord is gone. All 64 levels are yours.',
  'scores.empty': 'No scores yet. Be the first!',
  'options.sound': 'Sound effects',
  'options.music': 'Music',
  'options.volume': 'Volume',
  'options.crt': 'CRT filter',
  'options.mono': 'White & grey',
  'options.vibration': 'Vibration',
  'options.autoFire': 'Auto fire',
  'options.sensitivity': 'Touch sensitivity',
  'options.language': 'Language',
  'options.on': 'On',
  'options.off': 'Off',
  'help.goal': 'Clear 64 levels. Every 8th level is a warp tunnel: do not touch the walls.',
  'help.tribute':
    'A gem falls in every level but warps. Catch 6 for a bonus level: one life, points only, no ship is lost.',
  'help.touch':
    'Touch: drag anywhere to fly. Tap PHASOR (or two fingers) to vaporise an enemy. With auto fire off, hold FIRE.',
  'help.keys':
    'Keys: arrows/WASD move, Space/Z fire, X/Shift phasor, P pause, M mute, Backspace self-destruct.',
  'help.pad': 'Gamepad: stick move, A fire, B/X phasor, Start pause.',
  'help.bonus': 'A phasor charge every level; an extra ship and charge every 15000 points.',
  'install.ios': 'On iPhone and iPad: Share, then “Add to Home Screen”.',
  'hud.level': 'LEVEL {n}',
  'hud.bonus': 'BONUS LEVEL',
  'hud.bonusHint': 'ONE LIFE - POINTS ONLY',
  'hud.bonusClear': 'BONUS CLEAR',
  'hud.bonusOver': 'BONUS OVER',
  'hud.warp': 'WARP ZONE',
  'hud.warpHint': 'STAY OFF THE WALLS',
  'hud.survive': 'SURVIVE!',
  'hud.boss': 'FINAL LEVEL',
  'hud.clear': 'LEVEL CLEAR',
  'hud.warpClear': 'WARP COMPLETE',
  'hud.shots': 'SHOTS {n}',
  'hud.hits': 'HITS {n}',
  'hud.percent': 'ACCURACY {n}%',
  'hud.extra': 'EXTRA SHIP!',
  'hud.gem': 'GEM {n}/{total}',
  'hud.noPhasor': 'NO PHASOR',
  'hud.gameOver': 'GAME OVER',
  'hud.drag': 'DRAG TO FLY',
  'touch.fire': 'Fire',
  'touch.phasor': 'Phasor',
  'touch.pause': 'Pause',
} as const;

export type MessageKey = keyof typeof en;

const it: Record<MessageKey, string> = {
  'title.tagline': 'Un omaggio a Round 42',
  'menu.play': 'Gioca',
  'menu.continue': 'Continua · Livello {level}',
  'menu.scores': 'Classifica',
  'menu.options': 'Opzioni',
  'menu.help': 'Come si gioca',
  'menu.install': 'Installa app',
  'menu.update': 'Aggiornamento disponibile',
  'menu.back': 'Indietro',
  'pause.title': 'Pausa',
  'pause.resume': 'Riprendi',
  'pause.quit': 'Torna al titolo',
  'over.title': 'Game over',
  'over.record': 'Nuovo record!',
  'over.initials': 'Le tue iniziali',
  'over.save': 'Salva',
  'over.again': 'Rigioca',
  'over.menu': 'Schermata titolo',
  'over.score': 'Punti',
  'over.level': 'Livello',
  'over.accuracy': 'Precisione',
  'victory.title': 'Vittoria!',
  'victory.text': 'L’Overlord è distrutto. Hai superato tutti i 64 livelli.',
  'scores.empty': 'Nessun punteggio. Sii il primo!',
  'options.sound': 'Effetti sonori',
  'options.music': 'Musica',
  'options.volume': 'Volume',
  'options.crt': 'Filtro CRT',
  'options.mono': 'Bianco e grigi',
  'options.vibration': 'Vibrazione',
  'options.autoFire': 'Fuoco automatico',
  // No accented capitals: the pixel font renders them illegibly.
  'options.sensitivity': 'Risposta tocco',
  'options.language': 'Lingua',
  'options.on': 'On',
  'options.off': 'Off',
  'help.goal': 'Supera 64 livelli. Ogni ottavo livello è un tunnel warp: non toccare le pareti.',
  'help.tribute':
    'In ogni livello non warp cade una gemma. Con 6 si gioca un livello bonus: una sola vita, solo punti, nessuna nave persa.',
  'help.touch':
    'Touch: trascina ovunque per volare. Tocca PHASOR (o due dita) per disintegrare un nemico. Senza fuoco automatico, tieni premuto FUOCO.',
  'help.keys':
    'Tasti: frecce/WASD muovi, Spazio/Z spara, X/Shift phasor, P pausa, M muto, Backspace autodistruzione.',
  'help.pad': 'Gamepad: stick muovi, A spara, B/X phasor, Start pausa.',
  'help.bonus': 'Una carica phasor a ogni livello; nave e carica extra ogni 15000 punti.',
  'install.ios': 'Su iPhone e iPad: Condividi, poi “Aggiungi a Home”.',
  'hud.level': 'LIVELLO {n}',
  'hud.bonus': 'LIVELLO BONUS',
  'hud.bonusHint': 'UNA VITA - SOLO PUNTI',
  'hud.bonusClear': 'BONUS SUPERATO',
  'hud.bonusOver': 'BONUS FINITO',
  'hud.warp': 'ZONA WARP',
  'hud.warpHint': 'EVITA LE PARETI',
  'hud.survive': 'SOPRAVVIVI!',
  'hud.boss': 'LIVELLO FINALE',
  'hud.clear': 'LIVELLO SUPERATO',
  'hud.warpClear': 'WARP COMPLETATO',
  'hud.shots': 'COLPI {n}',
  'hud.hits': 'A SEGNO {n}',
  'hud.percent': 'PRECISIONE {n}%',
  'hud.extra': 'NAVE EXTRA!',
  'hud.gem': 'GEMMA {n}/{total}',
  'hud.noPhasor': 'PHASOR ESAURITO',
  'hud.gameOver': 'GAME OVER',
  'hud.drag': 'TRASCINA PER VOLARE',
  'touch.fire': 'Fuoco',
  'touch.phasor': 'Phasor',
  'touch.pause': 'Pausa',
};

export const LANGUAGES = ['it', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

const DICTIONARIES: Record<Language, Record<MessageKey, string>> = { en, it };

export const detectLanguage = (preferred: readonly string[]): Language =>
  preferred
    .map((tag) => tag.slice(0, 2).toLowerCase())
    .find((tag): tag is Language => (LANGUAGES as readonly string[]).includes(tag)) ?? 'en';

export type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

export const translator =
  (language: () => Language): Translate =>
  (key, params = {}) =>
    DICTIONARIES[language()][key].replace(/\{(\w+)\}/g, (match, name: string) =>
      String(params[name] ?? match),
    );
