# LEVEL64

Shoot 'em up arcade in stile anni '80, giocabile nel browser e installabile come PWA, anche su
smartphone. È un omaggio a **Round 42** (Mike Pooler / Elven Software Company, DOS, 1986): ne
riprende lo schema di gioco con codice, grafica e suoni originali.

**▶ Gioca: <https://mad4j.github.io/level64/>**

## Il gioco

- 64 livelli: formazioni da eliminare, assalti a sopravvivenza, un tunnel warp ogni 8 livelli e il
  boss finale _Overlord_.
- In ogni livello, tranne i warp, cade una gemma: raccolte 5 si gioca un livello bonus scelto a
  caso, fuori dal conteggio dei 64: un tributo ai classici arcade (Space Invaders, Galaga,
  Centipede, Pac-Man, Asteroids), _Game of Life_, omaggio all'automa di John Conway, oppure
  _Iron Trench_, omaggio alle battaglie spaziali del cinema.
  È difficilissimo, con una sola vita; serve solo a fare punti. La nave persa nel livello bonus è
  tolta dal totale (se era l'ultima, la partita finisce). Le gemme si azzerano quando l'astronave
  viene distrutta. In Centipede i funghi fermano i colpi finché non
  vengono abbattuti e i segmenti si staccano rotolando verso l'astronave.
- _Iron Trench_: si vola in un canalone, con tre intercettori in coda che sparano da dietro e le
  torrette che sparano dai lati; in fondo bisogna distruggere il reattore. Gli intercettori volano
  in formazione, quello centrale leggermente più avanti, e restano nel terzo inferiore dello
  schermo; ogni tanto uno tenta di avvicinarsi e poi torna al suo posto. I colpi dell'astronave
  vanno solo in avanti: gli intercettori si eliminano con il phasor, ma chi viene abbattuto è
  rimpiazzato poco dopo.
- _Game of Life_: i nemici sono le cellule di una colonia che ogni 0,2 secondi passa alla
  generazione successiva secondo le regole di Conway (alianti, lampeggiatori, una pulsar e forme
  stabili). Si vince quando non resta nessuna cellula viva.
- La nave vola in tutte le direzioni; il **phasor** disintegra il bersaglio (una carica per ogni
  livello finito).
- Nave extra ogni 8000 punti. Navi di scorta e cariche phasor arrivano al massimo a 7: una nave
  guadagnata oltre il limite vale 500 punti, una carica 100.
- Classifica locale e ripresa dal settore raggiunto.
- Pixel art e audio sintetizzato in tempo reale, filtro CRT, interfaccia in italiano e inglese.
- Dalle opzioni: modalità a sfondo bianco e toni di grigio con effetto disegno a mano, e
  azzeramento dei dati salvati (classifica, livello raggiunto e impostazioni).
- Funziona offline una volta caricato.

## Comandi

| Azione          | Tastiera      | Touch                   | Gamepad |
| --------------- | ------------- | ----------------------- | ------- |
| Muovi           | Frecce / WASD | Trascina ovunque        | Stick   |
| Spara           | Spazio / Z    | Automatico o pulsante   | A       |
| Phasor          | X / Shift     | Pulsante o secondo dito | B / X   |
| Pausa           | P / Esc       | Pulsante pausa          | Start   |
| Muto            | M             | Opzioni                 | —       |
| Autodistruzione | Backspace     | —                       | —       |

Disattivando il fuoco automatico nelle opzioni, sui touch screen compare il pulsante _Fuoco_, da
tenere premuto.

Con il mouse: trascina per muovere e sparare, tasto destro per il phasor.

## Installazione su smartphone

- **Android / Chrome:** apri il gioco e scegli _Installa_ nel menu del titolo.
- **iPhone / iPad (Safari):** _Condividi_ → _Aggiungi alla schermata Home_.

## Sviluppo

Richiede Node.js 22.12 o successivo (la CI usa la versione in `.nvmrc`).

```bash
npm ci
npm run dev        # server di sviluppo
npm run check      # lint, typecheck, test unitari e build
npx playwright install --with-deps chromium webkit
npm run test:e2e   # test end-to-end su Android, iOS e desktop emulati
npm run icons      # rigenera le icone della PWA
```

### Struttura

``` bash
src/
  game/     simulazione deterministica a passo fisso, senza dipendenze dal DOM
  render/   disegno su canvas (sprite, sfondi, effetti, HUD)
  audio/    sintetizzatore WebAudio, effetti e musica
  input/    tastiera, touch/mouse e gamepad
  ui/       menu e stili
  app/      collega simulazione, grafica, audio e input
  data/     impostazioni e classifica (localStorage)
  content/  sprite in pixel art
  engine/   game loop, RNG, utilità matematiche
  i18n/     testi in italiano e inglese
  pwa/      service worker, installazione, wake lock
tests/
  unit/     Vitest: regole, generazione dei livelli, salvataggi
  e2e/      Playwright: avvio, pausa, opzioni, offline
```

### Modalità wizard

Per i test: nella schermata titolo tocca (o clicca) 5 volte il numero di versione. Si può partire da
qualsiasi livello, bonus compresi, con il massimo di navi e cariche phasor; finito il livello (superato
o perso) si torna al menu wizard. Queste partite non entrano in classifica né aggiornano il livello
raggiunto.

La simulazione (`game/`) non conosce grafica né audio: emette eventi che l'app traduce in effetti.
Per questo i test possono giocare tutti i 64 livelli senza browser.

## Pubblicazione

Ogni push su `main` esegue la CI e, se tutto passa, pubblica `dist/` su GitHub Pages
(`.github/workflows/deploy.yml`). Il menu del titolo mostra versione e build (il numero
dell'esecuzione di GitHub Actions; `dev` in locale). Nelle impostazioni del repository, _Pages → Source_ deve essere
_GitHub Actions_.

## Licenza

[MIT](LICENSE). Il font [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) è
distribuito con licenza SIL Open Font License. LEVEL64 non è affiliato agli autori di Round 42.
