/* Mon petit jeu — petits jeux éducatifs, consignes à l'oral, sans pub ni compte. */
'use strict';
(() => {
  // ---------- Outils ----------
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const rand = n => Math.floor(Math.random() * n);
  const pick = a => a[rand(a.length)];
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  const store = {
    get(k, d) { try { const v = localStorage.getItem('mpj.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('mpj.' + k, JSON.stringify(v)); } catch (e) { /* stockage indisponible : on continue */ } }
  };

  // ---------- Réglages ----------
  const DEFAULTS = {
    volume: 1, rate: 0.9, pitch: 1.15, voiceURI: '', simonMode: 'couleurs', effects: true, name: '', names: [],
    countMax: 30, letters: 'simple', timeLimit: 0, memLimit: 5, levels: {}, memPeek: 0, memDelay: 'normal', memGroup: 2,
    games: { potager: true, compter: true, couleurs: true, lettres: true, animaux: true, memory: true, puzzle: true, lire: true, prenom: true, formes: true, tailles: true, ombres: true, coloriage: true, musique: true, fil: true, gouter: true, chiffres: true, vivant: true, cycle: true, nombres: true, monde_animaux: true, nature: true, formescouleurs: true, mots: true, temps: true, simon: true, robot: true, algo: true },
    homeMode: 'rotate', favs: ['memory']
  };
  const saved = store.get('settings', {});
  const settings = Object.assign({}, DEFAULTS, saved, { games: Object.assign({}, DEFAULTS.games, saved.games || {}) });
  const saveSettings = () => store.set('settings', settings);

  // ---------- Voix ----------
  const hasTTS = 'speechSynthesis' in window;
  let frVoice = null;
  // Voix : celle choisie par les parents, sinon une voix française de femme si le téléphone en indique une
  const FEMALE_HINT = /female|femme|amelie|amélie|audrey|aurelie|aurélie|marie|julie|hortense|denise|celine|céline|virginie|chantal|léa|lea|elsa|eloise|vivienne|x-fra|x-frc|x-vlf/i;
  const MALE_HINT = /male\b|homme|thomas|nicolas|paul|henri|claude|x-frb|x-frd/i;
  const frVoices = () => hasTTS ? speechSynthesis.getVoices().filter(v => /^fr/i.test(v.lang)) : [];
  function pickVoice() {
    if (!hasTTS) return;
    const vs = frVoices();
    const chosen = settings.voiceURI && vs.find(v => v.voiceURI === settings.voiceURI);
    const fr = vs.filter(v => /^fr[-_]FR/i.test(v.lang));
    frVoice = chosen
      || fr.find(v => FEMALE_HINT.test(v.name + ' ' + v.voiceURI) && !/\bmale\b/i.test(v.name) && v.localService)
      || fr.find(v => FEMALE_HINT.test(v.name + ' ' + v.voiceURI) && !/\bmale\b/i.test(v.name))
      || fr.find(v => /google/i.test(v.name) && v.localService)
      || fr.find(v => v.localService && !MALE_HINT.test(v.name))
      || fr[0] || vs[0] || null;
    if (typeof fillVoiceList === 'function') fillVoiceList();
  }
  if (hasTTS) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  if (location.hash === '#test') window.__frVoice = () => frVoice && frVoice.name;

  let sayId = 0;
  function say(text) {
    return new Promise(resolve => {
      const id = ++sayId;
      const btn = $('#btn-repeat');
      if (!hasTTS || !text) { resolve(); return; }
      speechSynthesis.cancel();
      // petit délai : sur Android, parler juste après cancel() est parfois ignoré
      setTimeout(() => {
        if (id !== sayId) { resolve(); return; }
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'fr-FR';
        if (frVoice) { try { u.voice = frVoice; u.lang = frVoice.lang.replace('_', '-'); } catch (e) { /* voix non reconnue : voix par défaut */ } }
        u.rate = settings.rate; u.pitch = settings.pitch || 1.1; u.volume = settings.volume;
        let done = false;
        const fin = () => { if (done) return; done = true; if (id === sayId) btn.classList.remove('speaking'); resolve(); };
        u.onend = fin; u.onerror = fin;
        setTimeout(fin, 1500 + text.length * 110 / settings.rate);
        btn.classList.add('speaking');
        speechSynthesis.speak(u);
      }, 60);
    });
  }
  const hush = () => { sayId++; if (hasTTS) speechSynthesis.cancel(); };

  // ---------- Bruitages (synthétisés, aucun fichier) ----------
  let ac = null;
  function audio() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; } }
    if (ac && ac.state === 'suspended') ac.resume();
    return ac;
  }
  function note(freq, at, dur, type = 'triangle', vol = 0.16) {
    const a = audio(); if (!a || !settings.effects) return;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = freq;
    const t0 = a.currentTime + at;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol * settings.volume + 0.0001, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(a.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  const sfx = {
    tap() { note(700, 0, 0.09, 'sine', 0.12); },
    good() { [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.08, 0.28)); },
    soft() { note(392, 0, 0.18, 'sine', 0.12); note(330, 0.13, 0.25, 'sine', 0.1); },
    count(k) { note(392 * Math.pow(2, Math.min(k, 24) / 24), 0, 0.13, 'triangle', 0.13); },
    fanfare() { [523, 659, 784, 659, 784, 1047].forEach((f, i) => note(f, i * 0.13, 0.32, 'square', 0.06)); note(1047, 0.8, 0.6, 'triangle', 0.12); }
  };

  // ---------- Données ----------
  const POTAGER = [
    { e: '🥕', n: 'la carotte' }, { e: '🍅', n: 'la tomate' }, { e: '🫑', n: 'le poivron' },
    { e: '🥦', n: 'le brocoli' }, { e: '🍆', n: "l'aubergine" }, { e: '🌽', n: 'le maïs' },
    { e: '🥔', n: 'la pomme de terre' }, { e: '🥒', n: 'le concombre' }, { e: '🥬', n: 'la salade' },
    { e: '🧅', n: "l'oignon" }, { e: '🧄', n: "l'ail" }, { e: '🎃', n: 'la citrouille' },
    { e: '🍓', n: 'la fraise' }, { e: '🍎', n: 'la pomme' }, { e: '🍐', n: 'la poire' },
    { e: '🍌', n: 'la banane' }, { e: '🍒', n: 'les cerises', pl: true }, { e: '🍇', n: 'le raisin' },
    { e: '🍊', n: "l'orange" }, { e: '🍋', n: 'le citron' }, { e: '🍉', n: 'la pastèque' },
    { e: '🍍', n: "l'ananas" }, { e: '🥝', n: 'le kiwi' }, { e: '🫐', n: 'les myrtilles', pl: true }
  ];

  const COLORS = [
    { n: 'rouge', hex: '#E53935' }, { n: 'bleu', hex: '#1E63D6' }, { n: 'jaune', hex: '#FFD21F' },
    { n: 'vert', hex: '#2EAD4B' }, { n: 'orange', hex: '#FF8A1F' }, { n: 'violet', hex: '#8E44C9' },
    { n: 'rose', hex: '#FF7EB6' }, { n: 'marron', hex: '#8B5A2B' }, { n: 'noir', hex: '#1E1E24' },
    { n: 'blanc', hex: '#FFFFFF' }, { n: 'gris', hex: '#9AA0A6' }
  ];

  // say = nom de la lettre écrit pour que la voix le prononce bien
  const LETTERS = [
    { l: 'A', say: 'a', w: 'abeille', e: '🐝' }, { l: 'B', say: 'bé', w: 'ballon', e: '🎈' },
    { l: 'C', say: 'cé', w: 'cadeau', e: '🎁' }, { l: 'D', say: 'dé', w: 'dauphin', e: '🐬' },
    { l: 'E', say: 'euh', w: 'escargot', e: '🐌' }, { l: 'F', say: 'effe', w: 'fraise', e: '🍓' },
    { l: 'G', say: 'gé', w: 'gâteau', e: '🎂' }, { l: 'H', say: 'ache', w: 'hibou', e: '🦉' },
    { l: 'I', say: 'i', w: 'île', e: '🏝️' }, { l: 'J', say: 'ji', w: 'jus', e: '🧃' },
    { l: 'K', say: 'ka', w: 'koala', e: '🐨' }, { l: 'L', say: 'elle', w: 'lapin', e: '🐰' },
    { l: 'M', say: 'emme', w: 'maison', e: '🏠' }, { l: 'N', say: 'enne', w: 'nuage', e: '☁️' },
    { l: 'O', say: 'o', w: 'ours', e: '🐻' }, { l: 'P', say: 'pé', w: 'pomme', e: '🍎' },
    { l: 'Q', say: 'ku', w: 'quatre', e: '4️⃣' }, { l: 'R', say: 'erre', w: 'renard', e: '🦊' },
    { l: 'S', say: 'esse', w: 'soleil', e: '☀️' }, { l: 'T', say: 'té', w: 'tortue', e: '🐢' },
    { l: 'U', say: 'u', w: 'usine', e: '🏭' }, { l: 'V', say: 'vé', w: 'vache', e: '🐮' },
    { l: 'W', say: 'double vé', w: 'wagon', e: '🚃' }, { l: 'X', say: 'iksse', w: 'xylophone', e: '🎶' },
    { l: 'Y', say: 'i grec', w: 'yoyo', e: '🪀' }, { l: 'Z', say: 'zède', w: 'zèbre', e: '🦓' }
  ];
  const SIMPLE_LETTERS = ['A', 'E', 'I', 'O', 'U', 'B', 'L', 'M', 'P', 'S', 'T'];

  const ANIMALS = [
    { e: '🐮', n: 'la vache', cri: 'meuh' }, { e: '🐱', n: 'le chat', cri: 'miaou' },
    { e: '🐶', n: 'le chien', cri: 'ouaf ouaf' }, { e: '🐑', n: 'le mouton', cri: 'bêêh' },
    { e: '🐷', n: 'le cochon', cri: 'groin groin' }, { e: '🐔', n: 'la poule', cri: 'cot cot codet' },
    { e: '🦆', n: 'le canard', cri: 'coin coin' }, { e: '🐸', n: 'la grenouille', cri: 'croa croa' },
    { e: '🐭', n: 'la souris', cri: 'couic couic' }, { e: '🦉', n: 'le hibou', cri: 'hou hou' },
    { e: '🐓', n: 'le coq', cri: 'cocorico' }, { e: '🐺', n: 'le loup', cri: 'ahouuu' }
  ];

  const COUNT_ITEMS = [
    { e: '🍓', sg: 'fraise', pl: 'fraises', f: true }, { e: '🥕', sg: 'carotte', pl: 'carottes', f: true },
    { e: '🍅', sg: 'tomate', pl: 'tomates', f: true }, { e: '🍎', sg: 'pomme', pl: 'pommes', f: true },
    { e: '🐞', sg: 'coccinelle', pl: 'coccinelles', f: true }, { e: '🌸', sg: 'fleur', pl: 'fleurs', f: true },
    { e: '⭐', sg: 'étoile', pl: 'étoiles', f: true }, { e: '🐟', sg: 'poisson', pl: 'poissons' },
    { e: '🎈', sg: 'ballon', pl: 'ballons' }, { e: '🦋', sg: 'papillon', pl: 'papillons' },
    { e: '🐥', sg: 'poussin', pl: 'poussins' }, { e: '🐌', sg: 'escargot', pl: 'escargots' }
  ];
  const numWord = (k, fem) => {
    if (!fem) return String(k);
    if (k === 1) return 'une';
    if (k === 21) return 'vingt et une';
    return String(k);
  };

  const PRAISE = ['Bravo !', 'Super !', 'Génial !', 'Bien joué !', 'Oui !', 'Trop fort !', 'Youpi !'];
  const praise = () => {
    const p = pick(PRAISE);
    return settings.name && Math.random() < 0.35 ? p.replace(' !', ' ' + settings.name + ' !') : p;
  };

  // ---------- Construction des questions « trouve le bon » ----------
  function pickNew(pool, G, key) {
    const fresh = pool.filter(x => !G.used.has(key(x)));
    const t = pick(fresh.length ? fresh : pool);
    G.used.add(key(t));
    return t;
  }
  function others(pool, t, n, ok = () => true) { return shuffle(pool.filter(x => x !== t && ok(x))).slice(0, n); }

  const GAMES = {
    potager: {
      name: 'Fruits et légumes', intro: 'Les fruits et les légumes !', icon: '🥕', color: '#FF8A1F', rounds: 5,
      make(G) {
        const t = pickNew(POTAGER, G, x => x.n);
        const where = x => (x.pl ? 'Où sont ' : 'Où est ') + x.n + ' ?';
        const is = x => (x.pl ? 'ce sont ' : "c'est ") + x.n;
        return {
          prompt: where(t), success: cap(is(t)) + ' !',
          choices: shuffle([t, ...others(POTAGER, t, nOthers('potager'))]).map(o => ({
            html: `<span class="emo">${o.e}</span>`, label: o.n, correct: o === t,
            wrong: `Ça, ${is(o)}. ${where(t)}`
          }))
        };
      }
    },
    compter: {
      name: 'Compter', intro: 'On compte !', icon: '🍓', color: '#EF4F6C', rounds: 3, counting: true, full: true,
      make(G) { return { custom: countQuestion }; }
    },
    memory: {
      name: 'Memory', intro: 'Le memory !', icon: '👑', color: '#D85FA8', rounds: 1, full: true,
      make(G) { return { custom: memoryGame }; }
    },
    puzzle: {
      name: 'Puzzles', intro: 'Les puzzles !', icon: '🧩', color: '#2BA7A0', rounds: 1, full: true,
      make(G) { return { custom: puzzleGame }; }
    },
    formes: {
      name: 'Formes', intro: 'Les formes !', icon: '🔷', color: '#1E9BD6', rounds: 5,
      make(G) {
        const L = lvl('formes');
        if (L > 0) {
          // jumelé : « Où est le triangle rouge ? » — pièges : même forme autre couleur, autre forme même couleur
          const t = pickNew(SHAPES, G, x => x.n);
          const col = pick(SHAPE_COL);
          const other = pick(SHAPE_COL.filter(c => c !== col));
          const oshape = pick(SHAPES.filter(x => x !== t));
          const items = [{ s: t, c: col, ok: true }, { s: t, c: other }, { s: oshape, c: col }];
          if (L === 2) items.push({ s: pick(SHAPES.filter(x => x !== t && x !== oshape)), c: pick(SHAPE_COL.filter(c => c !== col && c !== other)) });
          const nm = o => `${o.s.n} ${o.s.g === 'f' ? o.c.f : o.c.m}`;
          return {
            prompt: `Où est ${nm(items[0])} ?`, success: `C'est ${nm(items[0])} !`,
            choices: shuffle(items).map(o => ({
              html: shapeSvg(o.s, o.c.hex), label: nm(o), correct: !!o.ok,
              wrong: `Ça, c'est ${nm(o)}. Cherche ${nm(items[0])} !`
            }))
          };
        }
        const t = pickNew(SHAPES, G, x => x.n);
        const cols = shuffle(SHAPE_COLORS);
        return {
          prompt: `Où est ${t.n} ?`, success: `C'est ${t.n} !`,
          choices: shuffle([t, ...others(SHAPES, t, 2)]).map((o, i) => ({
            html: shapeSvg(o, cols[i]), label: o.n, correct: o === t,
            wrong: `Ça, c'est ${o.n}. Où est ${t.n} ?`
          }))
        };
      }
    },
    tailles: {
      name: 'Grand, moyen, petit', intro: 'Grand, moyen, petit !', icon: '🐘', color: '#7A5BD6', rounds: 5,
      make(G) {
        const e = pickNew(SIZE_ITEMS, G, x => x);
        // grand, petit, moyen à tour de rôle (le moyen est le plus difficile, il arrive en 3e)
        const easy = lvl('tailles') === 0;
        const target = easy ? ['grand', 'petit'][G.n % 2] : ['grand', 'petit', 'moyen'][G.n % 3];
        const NAME = { grand: 'le plus grand', petit: 'le plus petit', moyen: 'le moyen' };
        const want = NAME[target];
        const sizes = easy ? [{ s: 0.4, k: 'petit' }, { s: 1, k: 'grand' }] : [{ s: 0.36, k: 'petit' }, { s: 0.64, k: 'moyen' }, { s: 1, k: 'grand' }];
        return {
          prompt: target === 'moyen' ? 'Touche le moyen ! Pas le plus grand, pas le plus petit : celui du milieu.' : `Touche ${want} !`,
          caption: `Touche ${want} !`, success: `C'est ${want} !`, row: true, cls: 'sizes',
          choices: shuffle(sizes).map(z => ({
            html: `<span class="emo" style="transform:scale(${z.s})">${e}</span>`, label: z.k, correct: z.k === target,
            wrong: `Celui-là, c'est ${NAME[z.k]} ! Cherche ${want} !`
          }))
        };
      }
    },
    ombres: {
      name: 'Les ombres', intro: 'Les ombres !', icon: '🦒', color: '#4A5596', rounds: 5,
      make(G) {
        const t = pickNew(SHADOWS, G, x => x.n);
        const hint = el('button', 'hint big', `<span class="emo">${t.e}</span>`);
        hint.setAttribute('aria-label', 'Écouter encore');
        hint.onclick = repeat;
        return {
          visual: hint,
          prompt: `Où est l'ombre ${deN(t.n)} ?`, success: `C'est l'ombre ${deN(t.n)} !`,
          choices: shuffle([t, ...others(SHADOWS, t, nOthers('ombres'))]).map(o => ({
            html: `<span class="emo shadow">${o.e}</span>`, label: "l'ombre " + deN(o.n), correct: o === t,
            wrong: `Ça, c'est l'ombre ${deN(o.n)}. Cherche l'ombre ${deN(t.n)} !`
          }))
        };
      }
    },
    coloriage: {
      name: 'Coloriage', intro: 'Le coloriage !', icon: '🖍️', color: '#E53935', rounds: 1, full: true,
      make(G) { return { custom: colorGame }; }
    },
    musique: {
      name: 'Musique', intro: 'La musique !', icon: '🎵', color: '#16A3A3', rounds: 1, full: true,
      make(G) { return { custom: musicGame }; }
    },
    vivant: {
      name: 'Vivant ou pas ?', intro: 'Vivant, ou pas vivant ?', icon: '🌱', color: '#3F9A43', rounds: 6,
      make(G) { return vivantQuestion(G); }
    },
    cycle: {
      name: 'Ça grandit !', intro: 'Comment ça grandit ?', icon: '🐣', color: '#E8A400', rounds: 3,
      make(G) { return { custom: cycleGame }; }
    },
    simon: { name: 'Répète après moi', intro: 'Répète après moi !', icon: '🔴', color: '#E53935', rounds: 3, full: true, make(G) { return { custom: simonGame }; } },
    moments: { name: 'Moments de la journée', intro: 'Le temps !', icon: '🌅', color: '#E8A400', rounds: 5, make(G) { return momentQuestion(G); } },
    journee: { name: 'Ma journée', intro: 'Ma journée !', icon: '⏰', color: '#E8A400', rounds: 3, make(G) { return { custom: dayOrderGame }; } },
    saisons: { name: 'Les saisons', intro: 'Les saisons !', icon: '🍂', color: '#E8A400', rounds: 5, make(G) { return seasonQuestion(G); } },
    chasse: { name: 'Chasse aux lettres', intro: 'La chasse aux lettres !', icon: '🔍', color: '#1E63D6', rounds: 2, full: true, make(G) { return { custom: chasseGame }; } },
    continuer: { name: 'Continue la suite', intro: 'Continue la suite !', icon: '☁️', color: '#8E44C9', rounds: 3, full: true, make(G) { return { custom: continuerGame }; } },
    tableau: { name: 'Le tableau', intro: 'Le tableau des formes !', icon: '🔲', color: '#1E9BD6', rounds: 1, full: true, make(G) { return { custom: tableauGame }; } },
    trou: { name: 'Ce qui manque', intro: 'Qu\'est-ce qui manque ?', icon: '🧩', color: '#1E9BD6', rounds: 5, make(G) { return trouQuestion(G); } },
    suites: {
      name: 'Suites logiques', intro: 'Les suites !', icon: '🔁', color: '#1E9BD6', rounds: 5,
      make(G) { return suiteQuestion(G); }
    },
    chiffres: {
      name: 'Les chiffres', intro: 'On écrit les chiffres !', icon: '🔢', color: '#7A5BD6', rounds: 1, full: true,
      make(G) { return { custom: digitGame }; }
    },
    gouter: {
      name: 'Le goûter', intro: 'Le goûter des animaux !', icon: '🐰', color: '#F08A3C', rounds: 5,
      make(G) {
        const t = pickNew(MEALS, G, m => m.n);
        const ani = el('button', 'meal', `<span class="meal-a">${t.a}</span><span class="meal-bubble">?</span>`);
        ani.setAttribute('aria-label', 'Écouter encore');
        ani.onclick = repeat;
        const pr = pron(t.n);
        return {
          visual: ani,
          prompt: `${cap(t.n)} a faim ! Qu'est-ce qu'${pr} mange ?`,
          caption: `Qu'est-ce qu'${pr} mange ?`,
          success: `Miam ! ${cap(t.n)} adore ${t.like} !`,
          onCorrect: () => { $('.meal-bubble', ani).textContent = t.f; ani.classList.add('eat'); },
          choices: shuffle([t, ...others(MEALS, t, nOthers('gouter'))]).map(o => ({
            html: `<span class="emo">${o.f}</span>`, label: o.fn, correct: o === t,
            wrong: `Ça, c'est ${o.fn}. ${cap(t.n)} préfère autre chose !`
          }))
        };
      }
    },
    robot: { name: 'Les flèches', intro: 'Les flèches magiques !', icon: '➡️', color: '#1E9BD6', rounds: 3, full: true, make(G) { return { custom: robotGame }; } },
    fil: {
      name: 'Le labyrinthe', intro: 'Le labyrinthe !', icon: '🌿', color: '#2E8B57', rounds: 1, full: true,
      make(G) { return { custom: mazeGame }; }
    },
    prenom: {
      name: 'Mon prénom', intro: 'On écrit ton prénom !', icon: '✏️', color: '#2C7BE5', rounds: 1, full: true,
      make(G) { return { custom: nameGame }; }
    },
    lire: {
      name: 'Lire', intro: 'On lit les mots !', icon: '📖', color: '#E07A2E', rounds: 3, full: true,
      make(G) { return { custom: readGame }; }
    },
    couleurs: {
      name: 'Couleurs', intro: 'Les couleurs !', icon: '🎨', color: '#8E44C9', rounds: 5,
      make(G) {
        const pool = lvl('couleurs') === 0 ? COLORS.slice(0, 6) : COLORS;
        const t = pickNew(pool, G, x => x.n);
        return {
          prompt: `Où est le ${t.n} ?`, success: `C'est le ${t.n} !`,
          choices: shuffle([t, ...others(pool, t, lvl('couleurs') === 2 ? 3 : 2)]).map(o => ({
            html: `<span class="splat" style="--paint:${o.hex}"></span>`, label: o.n, correct: o === t,
            wrong: `Ça, c'est le ${o.n}. Où est le ${t.n} ?`
          }))
        };
      }
    },
    lettres: {
      name: 'Lettres', intro: 'Les lettres !', icon: '🔤', color: '#1E63D6', rounds: 5,
      make(G) {
        const pool = letterPool();
        // les lettres du prénom d'abord
        const nameL = nameLetters().filter(l => !G.used.has(l.l));
        const t = nameL.length && Math.random() < 0.6 ? (G.used.add(nameL[0].l), nameL[0]) : pickNew(pool, G, x => x.l);
        const distract = others(pool.length >= 3 ? pool : LETTERS, t, 2);
        const hint = el('button', 'hint', `<span class="emo">${t.e}</span><span class="word"><b>${t.w.charAt(0).toUpperCase()}</b>${t.w.slice(1)}</span>`);
        hint.setAttribute('aria-label', 'Écouter encore');
        hint.onclick = repeat;
        return {
          visual: hint,
          prompt: `Où est la lettre ${t.say} ? ${t.say}, comme ${t.w} !`,
          success: `C'est la lettre ${t.say}, comme ${t.w} !`,
          caption: `Où est la lettre ${t.l} ?`,
          choices: shuffle([t, ...distract]).map(o => ({
            html: `<span class="letter">${o.l}</span>`, label: 'lettre ' + o.l, correct: o === t,
            wrong: `Ça, c'est la lettre ${o.say}. Cherche la lettre ${t.say} !`
          }))
        };
      }
    },
    animaux: {
      name: 'Animaux', intro: 'Les animaux !', icon: '🐮', color: '#3F9A43', rounds: 5,
      make(G) {
        const t = pickNew(ANIMALS, G, x => x.n);
        const bubble = el('button', 'bubble', `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5v14l-4.5-4.5H4z"/><path class="stroke" d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>${cap(t.cri)} !`);
        bubble.setAttribute('aria-label', 'Écouter encore');
        const listen = () => { bubble.classList.remove('ring'); void bubble.offsetWidth; bubble.classList.add('ring'); return playCry(t); };
        bubble.onclick = () => { audio(); listen(); };
        G.replay = async () => { audio(); await say('Écoute bien !'); listen(); };
        return {
          visual: bubble,
          prompt: 'Écoute bien ! Qui fait ce bruit ?', caption: 'Qui fait ce bruit ?', success: `${cap(t.n)} fait ${t.cri} !`,
          after: listen, afterWrong: listen,
          onCorrect: () => listen(),
          choices: shuffle([t, ...others(ANIMALS, t, nOthers('animaux'))]).map(o => ({
            html: `<span class="emo">${o.e}</span>`, label: o.n, correct: o === t,
            wrong: `Ça, c'est ${o.n}. Écoute encore !`
          }))
        };
      }
    }
  };
  // Difficulté réglable jeu par jeu (coin des parents). Pour Memory, Puzzles et Le bon chemin,
  // le niveau monte aussi tout seul à chaque partie réussie.
  const LEVEL_CFG = {
    potager: { opts: ['2 images', '3 images', '4 images'], def: 1 },
    couleurs: { opts: ['6 couleurs', '11 couleurs', '11 couleurs, 4 choix'], def: 1 },
    animaux: { opts: ['2 choix', '3 choix', '4 choix'], def: 1 },
    formes: { opts: ['Formes seules', 'Forme + couleur', 'Forme + couleur, 4 choix'], def: 1 },
    gouter: { opts: ['2 choix', '3 choix', '4 choix'], def: 1 },
    tailles: { opts: ['Grand et petit', 'Grand, moyen, petit'], def: 1 },
    ombres: { opts: ['2 choix', '3 choix', '4 choix'], def: 1 },
    lire: { opts: ['Mots courts', 'Tous les mots'], def: 1 },
    vivant: { opts: ['Animaux et objets', '+ les plantes', '+ les pièges (nounours, robot, soleil…)'], def: 1 },
    cycle: { opts: ['3 étapes', '4 étapes'], def: 0 },
    chiffres: { opts: ['Tracé facile', 'Tracé précis'], def: 0 },
    simon: { opts: ['3 touches, lent (suites de 1 à 3)', '4 touches (suites de 2 à 4)', '4 touches, rapide (suites de 3 à 5)'], def: 0 },
    moments: { opts: ['Matin, soir, nuit', "+ l'après-midi", '+ le midi'], def: 0 },
    journee: { opts: ['3 étapes', '4 étapes', 'Toute la journée (6)'], def: 0 },
    saisons: { opts: ['Été et hiver', 'Les 4 saisons'], def: 0 },
    chasse: { opts: ['8 lettres, en trouver 3', '12 lettres, en trouver 4', '18 lettres, en trouver 5'], def: 0 },
    continuer: { opts: ['A B A B, 1 nuage', 'A B A, 2 nuages', 'A A B, A B C, 2 nuages'], def: 0 },
    tableau: { opts: ['2 formes × 2 couleurs', '3 formes × 3 couleurs', '4 formes × 3 couleurs'], def: 0 },
    trou: { opts: ['A B A B', 'A B C, A A B', 'Motifs variés, trou n\'importe où, 4 choix'], def: 0 },
    suites: { opts: ['A B A B', 'A A B, A B B', 'A B C, A A B B'], def: 0 },
    prenom: { opts: ['Lettres seulement', 'Lettres + tracé facile', 'Lettres + tracé précis'], def: 1 },
    memory: { opts: ['3 paires', '4 paires', '5 paires', '6 paires', '8 paires', '10 paires'], key: 'memLevel' },
    puzzle: { opts: ['2 morceaux', '4 morceaux', '6 morceaux', '9 morceaux', '12 morceaux', '16 morceaux'], key: 'puzzleLevel' },
    robot: { opts: ['3 × 3, 1 ou 2 flèches tout droit', '4 × 4, avec un virage', '4 × 5 avec rochers', '5 × 5, jusqu\'à 7 flèches'], key: 'robotLevel' },
    fil: { opts: ['3 × 4 cases', '4 × 5 cases', '5 × 6 cases', '5 × 7 cases', '6 × 8 cases', '7 × 10 cases', '8 × 12 cases', '7 × 10 avec une clé 🔑', '8 × 12 avec une clé 🔑', '9 × 13 avec une clé 🔑', '8 × 12 avec deux clés 🔑🔑', '9 × 13 avec deux clés 🔑🔑', '10 × 14 avec deux clés 🔑🔑'], key: 'labyWins' }
  };
  function lvl(id) {
    const c = LEVEL_CFG[id];
    if (c.key) return Math.min(store.get(c.key, 0), c.opts.length - 1);
    const v = (settings.levels || {})[id];
    return v == null ? c.def : Math.min(v, c.opts.length - 1);
  }
  function setLvl(id, v) {
    const c = LEVEL_CFG[id];
    if (c.key) store.set(c.key, v); else { settings.levels = Object.assign({}, settings.levels, { [id]: v }); saveSettings(); }
  }
  const nOthers = id => [1, 2, 3][lvl(id)];

  // Jeux regroupés : chaque partie mélange les questions de plusieurs petits jeux (les « thèmes »).
  // Les thèmes gardent leur propre difficulté et leur propre ligne dans le bilan.
  function combo(name, intro, icon, color, rounds, plan, extra = {}) {
    return Object.assign({
      name, intro, icon, color, rounds, combo: true,
      make(G) {
        if (!G.plan) G.plan = plan();
        const sub = G.plan[G.n % G.plan.length];
        G.sub = sub; (G.subs = G.subs || new Set()).add(sub);
        $('#game').classList.toggle('counting', sub === 'chiffre' || !!(GAMES[sub] && GAMES[sub].full));
        if (sub === 'chiffre') return { custom: digitOne };
        return GAMES[sub].make(G);
      }
    }, extra);
  }
  Object.assign(GAMES, {
    nombres: combo('Les nombres', 'Les nombres !', '🔢', '#7A5BD6', 4, () => ['compter', 'chiffre', 'compter', 'chiffre'], { counting: true }),
    monde_animaux: combo('Les animaux', 'Les animaux !', '🐾', '#3F9A43', 6, () => { const p = shuffle(['animaux', 'animaux', 'gouter', 'gouter', 'ombres', 'ombres']); return p; }),
    nature: combo('La nature', 'La nature !', '🌱', '#2E8B57', 5, () => shuffle(['potager', 'potager', 'vivant', 'vivant', 'cycle'])),
    formescouleurs: combo('Formes et couleurs', 'Les formes et les couleurs !', '🎨', '#1E9BD6', 5, () => shuffle(['couleurs', 'couleurs', 'formes', 'formes', 'formes'])),
    algo: combo('Les algorithmes', 'Les suites !', '🔁', '#8E44C9', 6, () => shuffle(['trou', 'trou', 'suites', 'continuer', 'continuer']).concat('tableau')),
    temps: combo('Le temps', 'Le temps qui passe !', '⏰', '#E8A400', 5, () => ['moments', 'moments', 'journee', 'saisons', 'moments']),
    mots: combo('Lettres et mots', 'Les lettres et les mots !', '🔤', '#1E63D6', 5, () => ['lettres', 'chasse', 'lire', 'lettres', 'lire'])
  });
  const ORDER = ['memory', 'puzzle', 'prenom', 'mots', 'nombres', 'formescouleurs', 'algo', 'monde_animaux', 'nature', 'temps', 'tailles', 'coloriage', 'musique', 'simon', 'robot', 'fil'];
  const SUB_ORDER = ['lettres', 'chasse', 'lire', 'prenom', 'compter', 'chiffres', 'couleurs', 'formes', 'tableau', 'suites', 'trou', 'continuer', 'animaux', 'gouter', 'ombres', 'potager', 'vivant', 'cycle', 'moments', 'journee', 'saisons', 'tailles', 'memory', 'puzzle', 'fil', 'coloriage', 'musique', 'simon', 'robot'];

  function letterPool() {
    const base = settings.letters === 'all' ? LETTERS : LETTERS.filter(x => SIMPLE_LETTERS.includes(x.l));
    const extra = nameLetters().filter(x => !base.includes(x));
    return base.concat(extra);
  }
  function nameLetters() {
    const n = (settings.name || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
    const seen = new Set(); const out = [];
    for (const ch of n) { const L = LETTERS.find(x => x.l === ch); if (L && !seen.has(ch)) { seen.add(ch); out.push(L); } }
    return out;
  }

  // ---------- Compter ----------
  const countLevel = () => Math.min(store.get('countLevel', 5), settings.countMax);
  function countQuestion(G, f) {
    const lvl = countLevel();
    const lo = Math.max(1, Math.floor(lvl / 2));
    let n; let tries = 0;
    do { n = lo + rand(lvl - lo + 1); } while (G.usedN.has(n) && tries++ < 10);
    G.usedN.add(n);
    G.lastCount = n;
    const it = pickNew(COUNT_ITEMS, G, x => x.pl);

    const stage = $('#stage'), ch = $('#choices');
    const counter = el('div', 'counter', '');
    const cols = n <= 3 ? n : n === 4 ? 2 : n <= 6 ? 3 : n <= 12 ? 4 : n <= 20 ? 5 : 6;
    const sz = n <= 4 ? 64 : n <= 9 ? 50 : n <= 16 ? 40 : n <= 25 ? 32 : 28;
    const grid = el('div', 'countgrid');
    grid.style.setProperty('--cols', cols);
    grid.style.setProperty('--sz', sz + 'px');
    if (n <= 3) grid.style.maxWidth = (n * 130) + 'px';
    let k = 0;
    for (let i = 0; i < n; i++) {
      const b = el('button', 'item', it.e);
      b.style.animationDelay = Math.min(i * 25, 600) + 'ms';
      b.setAttribute('aria-label', it.sg);
      b.onclick = () => {
        if (f !== G.flow || b.classList.contains('done')) return;
        audio();
        k++;
        b.classList.add('done');
        b.append(el('span', 'badge', String(k)));
        counter.textContent = k;
        counter.classList.remove('bump'); void counter.offsetWidth; counter.classList.add('bump');
        sfx.count(k);
        say(numWord(k, it.f));
        if (k === n) phase2();
      };
      grid.append(b);
    }
    stage.append(counter, grid);
    G.prompt = `Compte les ${it.pl} ! Touche chaque ${it.sg}.`;
    $('#caption').textContent = `Compte les ${it.pl} !`;
    say(G.prompt);

    async function phase2() {
      await sleep(650);
      if (f !== G.flow) return;
      await say(`Il y a ${numWord(n, it.f)} ${n > 1 ? it.pl : it.sg} !`);
      if (f !== G.flow) return;
      const maxN = Math.max(lvl, n + 3);
      const cands = shuffle([n - 1, n + 1, n - 2, n + 2, n + 3, n - 3, n + 10, n - 10].filter(x => x >= 1 && x <= maxN && x !== n));
      const opts = shuffle([n, ...[...new Set(cands)].slice(0, 2)]);
      const q = {
        prompt: `Où est le ${n} ?`, success: `Il y a ${numWord(n, it.f)} ${n > 1 ? it.pl : it.sg} !`,
        choices: opts.map(o => ({
          html: `<span class="num">${o}</span>`, label: String(o), correct: o === n,
          wrong: `Ça, c'est le ${o}. Cherche le ${n} !`
        }))
      };
      renderChoices(q, f, true);
    }
  }

  // ---------- Petit outil : une manche gagnée (jeux sans choix multiples) ----------
  async function roundWon(f) {
    sfx.good();
    const dot = $$('.dot')[G.n];
    if (dot) { dot.classList.add('on'); dot.textContent = '⭐'; }
    await Promise.all([say(praise()), sleep(1000)]);
    if (f !== G.flow) return;
    G.n++;
    nextQ();
  }

  // ---------- Memory princesse ----------
  const PRINCESS = [
    { e: '👸', n: 'la princesse' }, { e: '👑', n: 'la couronne' }, { e: '🏰', n: 'le château' },
    { e: '🦄', n: 'la licorne' }, { e: '💎', n: 'le diamant' }, { e: '🧚', n: 'la fée' },
    { e: '🪄', n: 'la baguette magique' }, { e: '🌹', n: 'la rose' }, { e: '🎀', n: 'le nœud' },
    { e: '🐸', n: 'la grenouille' }, { e: '👗', n: 'la robe' }, { e: '🪞', n: 'le miroir' }
  ];
  // 3 à 10 paires ; le niveau monte seul jusqu'à 6 paires, 8 et 10 se choisissent dans le coin des parents
  const MEMORY_LEVELS = [3, 4, 5, 6, 8, 10];
  const MEMORY_AUTO_MAX = 3;
  if (store.get('memLevel', null) == null) store.set('memLevel', Math.min(store.get('memoryWins', 0), MEMORY_AUTO_MAX));
  const memoryPairs = () => MEMORY_LEVELS[Math.min(store.get('memLevel', 0), MEMORY_LEVELS.length - 1)];
  const MEM_DELAYS = { long: 2400, normal: 1400, court: 800 };
  const MEMORY_THEMES = [
    { id: 'princesse', e: '👑', n: 'les princesses', bg: '#FFD6EC', b1: '#F48FC4', b2: '#B48BE8', bd: '#C9579A', items: PRINCESS },
    { id: 'animaux', e: '🐶', n: 'les animaux', bg: '#FFE9C7', b1: '#FFB458', b2: '#F07F3C', bd: '#C25E1F', items: [
      { e: '🐶', n: 'le chien' }, { e: '🐱', n: 'le chat' }, { e: '🐰', n: 'le lapin' }, { e: '🐼', n: 'le panda' }, { e: '🦁', n: 'le lion' },
      { e: '🐸', n: 'la grenouille' }, { e: '🐷', n: 'le cochon' }, { e: '🐨', n: 'le koala' }, { e: '🦊', n: 'le renard' }, { e: '🐵', n: 'le singe' }] },
    { id: 'mer', e: '🐠', n: 'la mer', bg: '#D7EEFF', b1: '#5BC0F0', b2: '#2D7FD3', bd: '#1D5FA6', items: [
      { e: '🐠', n: 'le poisson' }, { e: '🐙', n: 'la pieuvre' }, { e: '🐬', n: 'le dauphin' }, { e: '🐳', n: 'la baleine' }, { e: '🦀', n: 'le crabe' },
      { e: '🐢', n: 'la tortue' }, { e: '🐚', n: 'le coquillage' }, { e: '🦈', n: 'le requin' }, { e: '🧜‍♀️', n: 'la sirène' }, { e: '⛵', n: 'le bateau' }] },
    { id: 'fruits', e: '🍓', n: 'les fruits', bg: '#FFE0E0', b1: '#FF7A7A', b2: '#E8475B', bd: '#B5303F', items: [
      { e: '🍓', n: 'la fraise' }, { e: '🍎', n: 'la pomme' }, { e: '🍌', n: 'la banane' }, { e: '🍒', n: 'les cerises' }, { e: '🍇', n: 'le raisin' },
      { e: '🍊', n: "l'orange" }, { e: '🍉', n: 'la pastèque' }, { e: '🍐', n: 'la poire' }, { e: '🥝', n: 'le kiwi' }, { e: '🍍', n: "l'ananas" }] },
    { id: 'vehicules', e: '🚒', n: 'les véhicules', bg: '#DDE3FF', b1: '#7D8CF0', b2: '#4A5BD0', bd: '#33409E', items: [
      { e: '🚗', n: 'la voiture' }, { e: '🚒', n: 'le camion de pompiers' }, { e: '🚜', n: 'le tracteur' }, { e: '🚂', n: 'le train' }, { e: '✈️', n: "l'avion" },
      { e: '🚀', n: 'la fusée' }, { e: '🚁', n: "l'hélicoptère" }, { e: '🚲', n: 'le vélo' }, { e: '⛵', n: 'le bateau' }, { e: '🚌', n: 'le bus' }] },
    { id: 'douceurs', e: '🧁', n: 'les gourmandises', bg: '#FFF1CC', b1: '#FFCF5C', b2: '#F59BC0', bd: '#C98A1E', items: [
      { e: '🧁', n: 'le petit gâteau' }, { e: '🍭', n: 'la sucette' }, { e: '🍦', n: 'la glace' }, { e: '🍩', n: 'le beignet' }, { e: '🍪', n: 'le biscuit' },
      { e: '🍫', n: 'le chocolat' }, { e: '🎂', n: "le gâteau d'anniversaire" }, { e: '🍬', n: 'le bonbon' }, { e: '🥞', n: 'les crêpes' }, { e: '🍰', n: 'la part de gâteau' }] }
  ];
  // Écran de choix (thèmes de memory, images de puzzle) : ce qui est déjà fait est marqué ✓
  // et ne peut pas être repris tant que tout n'a pas été fait.
  function picker(G, f, items, doneKey, keyOf, prompt, caption, onPick) {
    let done = store.get(doneKey, []);
    if (items.filter(it => !it.free).every(it => done.includes(keyOf(it)))) { done = []; store.set(doneKey, []); }
    const stage = $('#stage');
    const grid = el('div', 'pzpick' + (items.length > 9 ? ' many' : ''));
    items.forEach((it, i) => {
      const isDone = !it.free && done.includes(keyOf(it));
      const b = el('button', 'pzthumb' + (isDone ? ' done' : ''), it.e + (isDone ? '<span class="pz-ok">✓</span>' : ''));
      b.style.setProperty('--bg', it.bg);
      b.style.animationDelay = (i * 50) + 'ms';
      b.setAttribute('aria-label', it.n);
      b.onclick = () => {
        if (f !== G.flow) return;
        audio();
        if (isDone) { sfx.soft(); b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); say(`Celui-là, tu l'as déjà fait ! Choisis-en un autre.`); return; }
        sfx.tap(); stage.innerHTML = ''; onPick(it, i);
      };
      grid.append(b);
    });
    stage.append(grid);
    $('#caption').textContent = caption;
    G.prompt = (G.opts.harder ? 'Bravo ! Le prochain sera un peu plus difficile. ' : '') + (done.length ? prompt.replace(' !', ' ! Un que tu n\'as pas encore fait.') : prompt);
    say(G.prompt);
  }
  const markDone = (key, v) => { const d = store.get(key, []); if (!d.includes(v)) store.set(key, d.concat(v)); };

  function memoryGame(G, f) {
    picker(G, f, MEMORY_THEMES, 'memThemesDone', t => t.id, 'Choisis tes cartes !', 'Choisis tes cartes', t => memoryBoard(G, f, t));
  }
  function memoryBoard(G, f, theme) {
    G.memTheme = theme.id;
    const g = settings.memGroup === 3 ? 3 : 2;                 // paires ou trios
    const groups = g === 3 ? Math.min(memoryPairs(), 4) : memoryPairs();
    const set = shuffle(theme.items).slice(0, groups);
    const deck = shuffle(Array.from({ length: g }, () => set).flat());
    const n = deck.length;
    const cols = n <= 8 ? 2 : n <= 12 ? 3 : 4;
    const grid = el('div', 'mgrid');
    grid.style.setProperty('--cols', cols);
    grid.style.setProperty('--rows', Math.ceil(n / cols));
    grid.style.setProperty('--msz', n <= 8 ? 'clamp(44px, 9vh, 80px)' : n <= 12 ? 'clamp(36px, 7vh, 64px)' : 'clamp(30px, 5.5vh, 48px)');
    grid.style.setProperty('--mb1', theme.b1); grid.style.setProperty('--mb2', theme.b2); grid.style.setProperty('--mbd', theme.bd);
    const delay = MEM_DELAYS[settings.memDelay] || 1400;
    const word = g === 3 ? 'Trois' : 'Deux';
    let open = [], found = 0, busy = true;
    const cards = deck.map((it, i) => {
      const c = el('button', 'mcard', `<span class="mface mback"></span><span class="mface mfront">${it.e}</span>`);
      c.setAttribute('aria-label', 'carte');
      c.style.animationDelay = (i * 40) + 'ms';
      c.onclick = async () => {
        if (f !== G.flow || busy || c.classList.contains('open')) return;
        audio(); sfx.tap();
        c.classList.add('open');
        open.push({ c, it });
        say(cap(it.n));
        const same = open.every(o => o.it === open[0].it);
        if (same && open.length < g) return;
        busy = true;
        const grp = open; open = [];
        if (same) {
          await sleep(500);
          grp.forEach(o => o.c.classList.add('found'));
          sfx.good(); found++;
          await say(`${praise()} ${word} fois ${it.n} !`);
          busy = false;
          if (found === groups && f === G.flow) { markDone('memThemesDone', theme.id); await sleep(300); G.n = G.total; nextQ(); }
        } else {
          await sleep(delay);
          grp.forEach(o => o.c.classList.remove('open'));
          busy = false;
        }
      };
      grid.append(c);
      return c;
    });
    $('#stage').append(grid);
    $('#caption').textContent = g === 3 ? 'Trouve les trios' : 'Trouve les paires';
    G.prompt = (G.opts.harder ? 'Encore plus de cartes ! ' : '') + `Retourne les cartes, et trouve ${g === 3 ? 'trois' : 'deux'} images pareilles !`;
    (async () => {
      if (settings.memPeek > 0) {
        await sleep(500);
        if (f !== G.flow) return;
        cards.forEach(c => c.classList.add('open'));
        await Promise.all([say('Regarde bien les cartes !'), sleep(settings.memPeek * 1000)]);
        if (f !== G.flow) return;
        cards.forEach(c => c.classList.remove('open'));
        await sleep(500);
      }
      busy = false;
      if (f === G.flow) say(G.prompt);
    })();
  }

  // ---------- Puzzles ----------
  const PUZZLES = [
    { e: '🏰', n: 'le château', bg: '#FFD6E8' }, { e: '🦄', n: 'la licorne', bg: '#E6DBFF' },
    { e: '🚜', n: 'le tracteur', bg: '#D8F3D0' }, { e: '🐱', n: 'le chat', bg: '#FFE9C7' },
    { e: '🦋', n: 'le papillon', bg: '#D7EEFF' }, { e: '🚀', n: 'la fusée', bg: '#DDE3FF' },
    { e: '🐢', n: 'la tortue', bg: '#D2F2EA' }, { e: '🍓', n: 'la fraise', bg: '#FFE0E0' },
    { e: '👸', n: 'la princesse', bg: '#FFE0F0' }, { e: '🐶', n: 'le chien', bg: '#FFF1CC' },
    { e: '🦁', n: 'le lion', bg: '#FFE7C2' }, { e: '🐬', n: 'le dauphin', bg: '#D2EEFF' },
    { e: '🚒', n: 'le camion de pompiers', bg: '#FFE0DD' }, { e: '🌈', n: "l'arc-en-ciel", bg: '#E2F4FF' },
    { e: '🧁', n: 'le petit gâteau', bg: '#FFE8F2' }, { e: '🦕', n: 'le dinosaure', bg: '#DFF5D8' },
    { e: '🐼', n: 'le panda', bg: '#EDEFF5' }, { e: '🧜‍♀️', n: 'la sirène', bg: '#D7F3F0' }
  ];
  // 2 à 16 morceaux ; le niveau monte seul jusqu'à 12, 16 se choisit dans le coin des parents
  const PUZZLE_LEVELS = [[1, 2], [2, 2], [3, 2], [3, 3], [4, 3], [4, 4]];
  const PUZZLE_AUTO_MAX = 4;
  if (store.get('puzzleLevel', null) == null) store.set('puzzleLevel', Math.min(store.get('puzzleWins', 0), 3));
  const puzzleGrid = () => PUZZLE_LEVELS[Math.min(store.get('puzzleLevel', 0), PUZZLE_LEVELS.length - 1)];
  function puzzleGame(G, f) {
    picker(G, f, PUZZLES, 'puzzleDone', p => p.n, 'Choisis ton puzzle !', 'Choisis ton puzzle', p => buildPuzzle(G, f, p));
  }
  function puzzleImage(p, S) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const x = cv.getContext('2d');
    x.fillStyle = p.bg; x.fillRect(0, 0, S, S);
    x.fillStyle = 'rgba(255,255,255,.55)';
    x.beginPath(); x.arc(S / 2, S / 2, S * 0.42, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(255,255,255,.8)';
    [[.12, .14, .03], [.86, .18, .025], [.1, .84, .02], [.88, .86, .03], [.5, .07, .015]].forEach(([a, b, r]) => { x.beginPath(); x.arc(a * S, b * S, r * S, 0, Math.PI * 2); x.fill(); });
    x.font = `${Math.round(S * 0.6)}px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(p.e, S / 2, S * 0.54);
    return cv.toDataURL('image/png');
  }
  function buildPuzzle(G, f, p) {
    const [cols, rows] = puzzleGrid();
    const n = cols * rows;
    const box = el('div', 'pz');
    $('#stage').append(box);
    const W = box.clientWidth, H = box.clientHeight;
    const B = Math.floor(Math.min(W, H * (n > 9 ? 0.5 : 0.56), 380));
    const pw = B / cols, ph = B / rows;
    const bx = Math.round((W - B) / 2), by = 0;
    const url = puzzleImage(p, 600);

    const board = el('div', 'pzboard');
    Object.assign(board.style, { left: bx + 'px', top: by + 'px', width: B + 'px', height: B + 'px' });
    board.style.setProperty('--img', `url(${url})`);
    box.append(board);
    for (let i = 0; i < n; i++) {
      const sl = el('div', 'pzslot');
      Object.assign(sl.style, { left: (i % cols) * pw + 'px', top: Math.floor(i / cols) * ph + 'px', width: pw + 'px', height: ph + 'px' });
      board.append(sl);
    }

    // le plateau du bas : les morceaux mélangés, réduits si besoin
    const trayTop = B + 18, trayH = Math.max(60, H - trayTop);
    const lines = n <= 3 ? 1 : n <= 9 ? 2 : n <= 12 ? 3 : 4, perLine = Math.ceil(n / lines), gap = n > 9 ? 8 : 12;
    const s = Math.min(1, (W - gap * (perLine - 1)) / (perLine * pw), (trayH - gap * (lines - 1)) / (lines * ph));
    const offY = Math.max(0, (trayH - lines * ph * s - gap * (lines - 1)) / 2);
    const order = shuffle([...Array(n).keys()]);
    let placed = 0;

    const place = (P, pos, sc) => { P.el.style.left = pos.x + 'px'; P.el.style.top = pos.y + 'px'; P.el.style.transform = `scale(${sc})`; };

    for (let i = 0; i < n; i++) {
      const c = i % cols, r = Math.floor(i / cols);
      const pc = el('div', 'piece');
      Object.assign(pc.style, {
        width: pw + 'px', height: ph + 'px', backgroundImage: `url(${url})`,
        backgroundSize: `${B}px ${B}px`, backgroundPosition: `${-c * pw}px ${-r * ph}px`,
        animationDelay: (i * 80) + 'ms'
      });
      const k = order[i], line = Math.floor(k / perLine), col = k % perLine;
      const inLine = Math.min(perLine, n - line * perLine);
      const lineW = inLine * pw * s + gap * (inLine - 1);
      const P = {
        el: pc, done: false, misses: 0,
        home: { x: (W - lineW) / 2 + col * (pw * s + gap), y: trayTop + offY + line * (ph * s + gap) },
        target: { x: bx + c * pw, y: by + r * ph }
      };
      place(P, P.home, s);
      bindDrag(P);
      box.append(pc);
    }

    function bindDrag(P) {
      let ox = 0, oy = 0, rect = null, sx = 0, sy = 0, moved = false;
      P.el.addEventListener('pointerdown', e => {
        if (P.done || f !== G.flow) return;
        e.preventDefault(); audio();
        try { P.el.setPointerCapture(e.pointerId); } catch (err) { /* rien */ }
        rect = box.getBoundingClientRect();
        const pr = P.el.getBoundingClientRect();
        ox = (e.clientX - pr.left) / pr.width * pw;
        oy = (e.clientY - pr.top) / pr.height * ph;
        sx = e.clientX; sy = e.clientY; moved = false;
        P.el.classList.add('drag');
        move(e);
      });
      const move = e => {
        if (!P.el.classList.contains('drag')) return;
        if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 10) moved = true;
        place(P, { x: e.clientX - rect.left - ox, y: e.clientY - rect.top - oy }, 1);
      };
      P.el.addEventListener('pointermove', move);
      const up = () => {
        if (!P.el.classList.contains('drag')) return;
        P.el.classList.remove('drag');
        const x = parseFloat(P.el.style.left), y = parseFloat(P.el.style.top);
        if (Math.hypot(x - P.target.x, y - P.target.y) < Math.max(40, Math.min(pw, ph) * 0.42)) {
          P.done = true;
          place(P, P.target, 1);
          P.el.classList.add('placed');
          sfx.good(); placed++;
          if (placed === n) win(); else say(pick(['Oui !', 'Bravo !', 'Super !', 'Bien joué !']));
        } else {
          place(P, P.home, s);
          if (!moved) say('Fais glisser le morceau avec ton doigt !');
          else if (++P.misses >= 2) hint(P);
        }
      };
      P.el.addEventListener('pointerup', up);
      P.el.addEventListener('pointercancel', up);
    }
    function hint(P) {
      const g = el('div', 'pzhint');
      Object.assign(g.style, { left: P.target.x + 'px', top: P.target.y + 'px', width: pw + 'px', height: ph + 'px' });
      box.append(g);
      setTimeout(() => g.remove(), 1800);
      say('Regarde, il va ici !');
    }
    async function win() {
      markDone('puzzleDone', p.n);
      board.classList.add('complete');
      await sleep(400);
      await say(`Bravo ! C'est ${p.n} !`);
      if (f === G.flow) { G.n = G.total; nextQ(); }
    }
    G.prompt = (G.opts.harder ? 'Encore plus de morceaux ! ' : '') + (n === 2 ? 'Remets les deux morceaux à leur place !' : 'Remets les morceaux à leur place !');
    $('#caption').textContent = 'Fais glisser les morceaux';
    say(G.prompt);
  }

  // ---------- Lire : les syllabes, une par une ----------
  // s = ce qui est écrit, say = ce que la voix prononce, word = le mot entier
  const WORDS = [
    { w: 'LAPIN', e: '🐰', s: ['LA', 'PIN'], say: ['la', 'pin'], word: 'lapin' },
    { w: 'MOTO', e: '🏍️', s: ['MO', 'TO'], say: ['mo', 'to'], word: 'moto' },
    { w: 'VÉLO', e: '🚲', s: ['VÉ', 'LO'], say: ['vé', 'lo'], word: 'vélo' },
    { w: 'LUNE', e: '🌙', s: ['LU', 'NE'], say: ['lu', 'neu'], word: 'lune' },
    { w: 'BANANE', e: '🍌', s: ['BA', 'NA', 'NE'], say: ['ba', 'na', 'neu'], word: 'banane' },
    { w: 'TOMATE', e: '🍅', s: ['TO', 'MA', 'TE'], say: ['to', 'ma', 'teu'], word: 'tomate' },
    { w: 'ROBOT', e: '🤖', s: ['RO', 'BOT'], say: ['ro', 'bo'], word: 'robot' },
    { w: 'CANARD', e: '🦆', s: ['CA', 'NARD'], say: ['ca', 'nar'], word: 'canard' },
    { w: 'SAPIN', e: '🎄', s: ['SA', 'PIN'], say: ['sa', 'pin'], word: 'sapin' },
    { w: 'BÉBÉ', e: '👶', s: ['BÉ', 'BÉ'], say: ['bé', 'bé'], word: 'bébé' },
    { w: 'LAMA', e: '🦙', s: ['LA', 'MA'], say: ['la', 'ma'], word: 'lama' },
    { w: 'KIWI', e: '🥝', s: ['KI', 'WI'], say: ['ki', 'oui'], word: 'kiwi' },
    { w: 'CADEAU', e: '🎁', s: ['CA', 'DEAU'], say: ['ca', 'do'], word: 'cadeau' },
    { w: 'TORTUE', e: '🐢', s: ['TOR', 'TUE'], say: ['tor', 'tu'], word: 'tortue' },
    { w: 'MAISON', e: '🏠', s: ['MAI', 'SON'], say: ['mè', 'zon'], word: 'maison' },
    { w: 'PIRATE', e: '🏴‍☠️', s: ['PI', 'RA', 'TE'], say: ['pi', 'ra', 'teu'], word: 'pirate' }
  ];
  function readGame(G, f) {
    const it = pickNew(lvl('lire') === 0 ? WORDS.filter(w => w.s.length === 2) : WORDS, G, x => x.w);
    const pic = el('button', 'rpic', it.e);
    pic.setAttribute('aria-label', 'Écouter le mot');
    pic.onclick = () => { audio(); say(it.word); };
    const row = el('div', 'syl');
    let k = 0;
    const blocks = it.s.map((sy, i) => {
      const b = el('button', 'sy' + (i % 2 ? ' alt' : ''), sy);
      b.style.animationDelay = (i * 90) + 'ms';
      b.onclick = () => {
        if (f !== G.flow) return;
        audio();
        if (i < k) { say(it.say[i]); return; }
        if (i !== k) {
          const nb = blocks[k];
          nb.classList.remove('next'); void nb.offsetWidth; nb.classList.add('next');
          say(k === 0 ? 'On commence par ici !' : 'Celle-là, juste à côté !');
          return;
        }
        b.classList.remove('next'); b.classList.add('lit');
        sfx.count(k + 1);
        k++;
        say(it.say[i]);
        if (k < blocks.length) blocks[k].classList.add('next'); else done();
      };
      row.append(b);
      return b;
    });
    blocks[0].classList.add('next');
    $('#stage').append(pic, row);
    G.prompt = G.n === 0 ? 'Touche les morceaux du mot, un par un, pour le lire !' : 'Lis le mot, morceau par morceau !';
    $('#caption').textContent = 'Touche les morceaux du mot';
    say(G.prompt);
    async function done() {
      await sleep(700);
      if (f !== G.flow) return;
      row.classList.add('whole'); pic.classList.add('happy');
      await say(`${it.say.join(', ')} : ${it.word} !`);
      if (f !== G.flow) return;
      roundWon(f);
    }
  }

  // ---------- Mon prénom : remettre les lettres dans l'ordre, puis les tracer au doigt ----------
  const arc = (cx, cy, rx, ry, a0, a1, steps = 28) => {
    const pts = [];
    for (let i = 0; i <= steps; i++) { const a = (a0 + (a1 - a0) * i / steps) * Math.PI / 180; pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
    return pts;
  };
  // Majuscules d'imprimerie dans une boîte 100 × 140, un tableau de points par trait (ordre des traits de l'école)
  const GLYPHS = (() => {
    const O = [arc(50, 70, 45, 70, -90, -450, 44)];
    const P = [[[15, 0], [15, 140]], [[15, 0], [55, 0], ...arc(55, 37, 32, 37, -90, 90), [15, 74]]];
    return {
      A: [[[50, 0], [5, 140]], [[50, 0], [95, 140]], [[25, 88], [75, 88]]],
      B: [[[15, 0], [15, 140]], [[15, 0], [55, 0], ...arc(55, 34, 32, 34, -90, 90), [15, 68]], [[15, 68], [58, 68], ...arc(58, 104, 34, 36, -90, 90), [15, 140]]],
      C: [arc(55, 70, 45, 70, -50, -310, 36)],
      D: [[[15, 0], [15, 140]], [[15, 0], [40, 0], ...arc(40, 70, 50, 70, -90, 90, 32), [15, 140]]],
      E: [[[15, 0], [15, 140]], [[15, 0], [85, 0]], [[15, 70], [70, 70]], [[15, 140], [85, 140]]],
      F: [[[15, 0], [15, 140]], [[15, 0], [85, 0]], [[15, 70], [70, 70]]],
      G: [[...arc(52, 70, 45, 70, -45, -360, 40), [55, 70]]],
      H: [[[15, 0], [15, 140]], [[85, 0], [85, 140]], [[15, 70], [85, 70]]],
      I: [[[50, 0], [50, 140]]],
      J: [[[70, 0], [70, 100], ...arc(42, 100, 28, 40, 0, 180)]],
      K: [[[15, 0], [15, 140]], [[85, 0], [15, 82]], [[40, 58], [85, 140]]],
      L: [[[15, 0], [15, 140], [85, 140]]],
      M: [[[10, 140], [10, 0], [50, 90], [90, 0], [90, 140]]],
      N: [[[15, 140], [15, 0], [85, 140], [85, 0]]],
      O,
      P,
      Q: [...O, [[60, 105], [95, 140]]],
      R: [...P, [[45, 74], [88, 140]]],
      S: [[...arc(50, 35, 38, 35, -25, -270, 26), ...arc(50, 105, 40, 35, -90, 150, 26)]],
      T: [[[5, 0], [95, 0]], [[50, 0], [50, 140]]],
      U: [[[15, 0], [15, 95], ...arc(50, 95, 35, 45, 180, 0), [85, 0]]],
      V: [[[5, 0], [50, 140], [95, 0]]],
      W: [[[0, 0], [25, 140], [50, 40], [75, 140], [100, 0]]],
      X: [[[10, 0], [90, 140]], [[90, 0], [10, 140]]],
      Y: [[[10, 0], [50, 70]], [[90, 0], [50, 70], [50, 140]]],
      Z: [[[10, 0], [90, 0], [10, 140], [90, 140]]]
    };
  })();
  function resample(pts, step) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(d / step));
      for (let j = 1; j <= n; j++) out.push([x0 + (x1 - x0) * j / n, y0 + (y1 - y0) * j / n]);
    }
    return out;
  }
  const letterSay = c => (LETTERS.find(x => x.l === c) || { say: c }).say;
  const distSeg = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
    return Math.hypot(px - ax - t * dx, py - ay - t * dy);
  };

  // Liste des prénoms : celui de l'enfant d'abord, puis les autres du plus court au plus long (= les niveaux)
  const letterCount = n => [...n].filter(c => /\p{L}/u.test(c)).length;
  function nameList() {
    const own = (settings.name || '').trim();
    const others = (settings.names || []).filter(x => x && x.toLowerCase() !== own.toLowerCase());
    others.sort((a, b) => letterCount(a) - letterCount(b) || a.localeCompare(b, 'fr'));
    return (own ? [own] : []).concat(others);
  }
  function nameGame(G, f) {
    const stage = $('#stage');
    const list = nameList();
    if (!list.length) {
      stage.append(el('div', 'name-empty', '<span class="emo">✏️</span><p>Pour ce jeu, entrez le prénom de l\'enfant dans le coin des parents (appui long sur la roue de l\'écran d\'accueil).</p>'));
      G.prompt = "Demande à papa ou maman d'écrire ton prénom dans les réglages !";
      say(G.prompt);
      return;
    }
    if (G.opts.nameIdx != null || list.length === 1) { playName(G, f, list[(G.opts.nameIdx || 0) % list.length]); return; }
    // plusieurs prénoms : on choisit
    const done = store.get('namesDone', []);
    const grid = el('div', 'namepick');
    list.forEach((nm, i) => {
      const own = i === 0 && nm === (settings.name || '').trim();
      const b = el('button', 'npick' + (own ? ' own' : ''), `${own ? '<span class="crown">👑</span>' : ''}<span class="nm">${nm.toUpperCase()}</span>${done.includes(nm.toLowerCase()) ? '<span class="nstar">⭐</span>' : ''}`);
      b.setAttribute('aria-label', nm);
      b.style.animationDelay = (i * 60) + 'ms';
      b.onclick = () => {
        if (f !== G.flow) return;
        audio(); sfx.tap();
        stage.innerHTML = '';
        playName(G, f, nm);
      };
      grid.append(b);
    });
    stage.append(grid);
    $('#caption').textContent = 'Choisis un prénom';
    G.prompt = 'Quel prénom veux-tu écrire ?';
    say(G.prompt);
  }

  function playName(G, f, name) {
    const stage = $('#stage');
    G.nameIdx = nameList().indexOf(name);
    const own = name === (settings.name || '').trim();
    const shown = [...name.toUpperCase()].filter(c => /\p{L}/u.test(c));
    const base = shown.map(c => c.normalize('NFD').replace(/[̀-ͯ]/g, '')).map(c => GLYPHS[c] ? c : 'I');
    const n = shown.length;

    const chips = el('div', 'namechips');
    const chipEls = shown.map(c => { const s = el('span', 'nchip empty', c); chips.append(s); return s; });
    stage.append(chips);

    // Étape 1 : remettre les lettres dans l'ordre
    let k = 0;
    const ch = $('#choices');
    ch.className = 'choices row nameletters';
    ch.style.gridTemplateColumns = `repeat(${n <= 4 ? n : Math.min(4, Math.ceil(n / 2))}, 1fr)`;
    const tiles = shuffle(shown.map((c, i) => ({ c, b: base[i] }))).map((t, i) => {
      const b = el('button', 'choice ltile', `<span class="letter">${t.c}</span>`);
      b.style.animationDelay = (i * 70) + 'ms';
      b.setAttribute('aria-label', 'lettre ' + t.c);
      b.onclick = async () => {
        if (f !== G.flow || b.disabled) return;
        audio();
        if (t.b === base[k]) {
          b.disabled = true; b.classList.add('used');
          chipEls[k].classList.remove('empty', 'cur'); chipEls[k].classList.add('ok');
          sfx.count(k + 1);
          say(letterSay(base[k]));
          k++;
          if (k < n) chipEls[k].classList.add('cur');
          else {
            await sleep(500);
            if (f !== G.flow) return;
            sfx.good();
            await say(`${praise()} ${base.map(letterSay).join(', ')} : ${name} ! ${own ? "C'est ton prénom !" : 'Bravo !'}`);
            if (f !== G.flow) return;
            if (lvl('prenom') === 0) { const dn = store.get('namesDone', []); if (!dn.includes(name.toLowerCase())) store.set('namesDone', dn.concat(name.toLowerCase())); chips.classList.add('whole'); G.n = G.total; nextQ(); }
            else tracePhase();
          }
        } else {
          sfx.soft();
          say(`Ça, c'est la lettre ${letterSay(t.b)}. Cherche la lettre ${letterSay(base[k])} !`);
          const good = tiles.find(x => !x.disabled && x.dataset.b === base[k]);
          if (good) { good.classList.remove('hinted'); void good.offsetWidth; good.classList.add('hinted'); }
        }
      };
      b.dataset.b = t.b;
      ch.append(b);
      return b;
    });
    chipEls[0].classList.add('cur');
    $('#caption').textContent = own ? 'Écris ton prénom' : 'Écris ' + name;
    G.prompt = own ? `${name}, écris ton prénom avec les lettres ! Ton prénom commence par la lettre ${letterSay(base[0])}.`
      : `Écris le prénom ${name} avec les lettres ! Il commence par la lettre ${letterSay(base[0])}.`;
    say(G.prompt);

    // Étape 2 : tracer chaque lettre
    async function tracePhase() {
      ch.innerHTML = ''; ch.style.gridTemplateColumns = ''; ch.className = 'choices';
      chipEls.forEach(c => c.classList.remove('ok'));
      const wrap = el('div', 'trace');
      stage.append(wrap);
      for (let i = 0; i < n; i++) {
        if (f !== G.flow) return;
        chipEls.forEach((c, j) => c.classList.toggle('cur', j === i));
        await traceLetter(wrap, base[i], i, f);
        if (f !== G.flow) return;
        chipEls[i].classList.remove('cur'); chipEls[i].classList.add('ok');
        sfx.good();
        await Promise.all([say(i < n - 1 ? pick(['Bravo !', 'Super !', 'Bien joué !', 'Oui !']) : 'Bravo !'), sleep(900)]);
      }
      if (f !== G.flow) return;
      G.replay = null;
      chips.classList.add('whole');
      const dn = store.get('namesDone', []);
      if (!dn.includes(name.toLowerCase())) store.set('namesDone', dn.concat(name.toLowerCase()));
      await say(own ? `Tu as écrit ton prénom ! ${base.map(letterSay).join(', ')} : ${name} !` : `Tu as écrit ${name} ! ${base.map(letterSay).join(', ')} : ${name} !`);
      if (f === G.flow) { G.n = G.total; nextQ(); }
    }
  }

  function traceLetter(wrap, L, idx, f, opt = {}) {
    return new Promise(resolve => {
      wrap.innerHTML = '';
      const cv = el('canvas');
      wrap.append(cv);
      const W = wrap.clientWidth, H = wrap.clientHeight;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
      const x = cv.getContext('2d');
      x.scale(dpr, dpr);
      const pad = 22;
      const k = Math.min(W / (100 + pad * 2), H / (140 + pad * 2));
      const ox = (W - 100 * k) / 2, oy = (H - 140 * k) / 2;
      const P = ([a, b]) => [ox + a * k, oy + b * k];
      const strokes = (opt.strokes || GLYPHS[L]).map(s => { const pts = resample(s, 3).map(P); return { pts, hit: pts.map(() => false) }; });
      const precise = opt.precise != null ? opt.precise : lvl('prenom') === 2;
      const label = opt.label || `La lettre ${letterSay(L)}`;
      const tol = (precise ? 11 : 17) * k, lw = 18 * k;
      const hue = (idx * 57 + 330) % 360;
      let ink = [], demo = null, finished = false;

      function draw() {
        x.clearRect(0, 0, W, H);
        x.lineCap = 'round'; x.lineJoin = 'round';
        strokes.forEach(s => { x.strokeStyle = '#DCE6F3'; x.lineWidth = lw; poly(s.pts); x.stroke(); });
        strokes.forEach(s => { x.strokeStyle = '#FFFFFF'; x.lineWidth = Math.max(2, 2.5 * k); x.setLineDash([2 * k, 7 * k]); poly(s.pts); x.stroke(); x.setLineDash([]); });
        // parties déjà tracées
        x.strokeStyle = `hsl(${hue} 80% 58%)`; x.lineWidth = lw * 0.92;
        strokes.forEach(s => { for (let i = 1; i < s.pts.length; i++) if (s.hit[i] && s.hit[i - 1]) { x.beginPath(); x.moveTo(...s.pts[i - 1]); x.lineTo(...s.pts[i]); x.stroke(); } });
        // points de départ numérotés
        strokes.forEach((s, i) => {
          // si deux traits partent du même point (E, F…), on décale le numéro le long du trait
          const shared = strokes.slice(0, i).some(o => Math.hypot(o.pts[0][0] - s.pts[0][0], o.pts[0][1] - s.pts[0][1]) < 15 * k);
          const [sx, sy] = s.pts[shared ? Math.min(s.pts.length - 1, Math.round(22 * k / (3 * k))) : 0];
          x.fillStyle = '#3F9A43'; x.beginPath(); x.arc(sx, sy, 11 * k, 0, Math.PI * 2); x.fill();
          if (strokes.length > 1) { x.fillStyle = '#fff'; x.font = `800 ${Math.round(12 * k)}px "Baloo 2", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), sx, sy + 1); }
        });
        // trace du doigt
        if (ink.length > 1) { x.strokeStyle = 'rgba(239,79,108,.45)'; x.lineWidth = 7 * k; poly(ink); x.stroke(); }
        if (demo) { x.fillStyle = '#FFC83D'; x.strokeStyle = '#D99A00'; x.lineWidth = 3; x.beginPath(); x.arc(demo[0], demo[1], 13 * k, 0, Math.PI * 2); x.fill(); x.stroke(); }
      }
      function poly(pts) { x.beginPath(); x.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) x.lineTo(...pts[i]); }

      function runDemo() { return new Promise(res => {
        const path = strokes.flatMap(s => s.pts.map(p => p));
        const starts = new Set(); let acc = 0; strokes.forEach(s => { starts.add(acc); acc += s.pts.length; });
        let i = 0, last = 0;
        demo = path[0];
        const step = t => {
          if (!demo || f !== G.flow || finished) { demo = null; draw(); res(); return; }
          if (t - last > (starts.has(i) && i ? 260 : 16)) { last = t; demo = path[i]; i++; draw(); }
          if (i < path.length) requestAnimationFrame(step); else { demo = null; draw(); res(); }
        };
        requestAnimationFrame(step);
      }); }
      G.replay = () => { audio(); say(`${label}. Regarde bien, et suis le chemin avec ton doigt !`); runDemo(); };

      function covered() { return strokes.every(s => s.hit.filter(Boolean).length / s.hit.length >= (precise ? 0.95 : 0.85) && (s.hit[0] || s.hit[1]) && (s.hit[s.hit.length - 1] || s.hit[s.hit.length - 2])); }
      function mark(a, b) {
        strokes.forEach(s => s.pts.forEach((p, i) => { if (!s.hit[i] && distSeg(p[0], p[1], a[0], a[1], b[0], b[1]) < tol) s.hit[i] = true; }));
      }
      let down = false, lastP = null, beepAt = 0;
      const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      cv.addEventListener('pointerdown', e => {
        if (finished || f !== G.flow) return;
        e.preventDefault(); audio();
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* rien */ }
        demo = null; down = true; lastP = pos(e); ink = [lastP]; mark(lastP, lastP); draw();
      });
      cv.addEventListener('pointermove', e => {
        if (!down || finished) return;
        const p = pos(e);
        const before = strokes.reduce((a, s) => a + s.hit.filter(Boolean).length, 0);
        mark(lastP, p); lastP = p; ink.push(p);
        const after = strokes.reduce((a, s) => a + s.hit.filter(Boolean).length, 0);
        const now = performance.now();
        if (after > before && now - beepAt > 120) { beepAt = now; note(523 + after * 6, 0, 0.06, 'sine', 0.05); }
        draw();
        if (covered()) done();
      });
      const up = () => { if (!down) return; down = false; ink = []; draw(); if (covered()) done(); };
      cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      function done() { if (finished) return; finished = true; down = false; ink = []; strokes.forEach(s => s.hit.fill(true)); draw(); wrap.classList.add('lit'); setTimeout(() => wrap.classList.remove('lit'), 700); G.replay = null; resolve(); }

      draw();
      (async () => {
        await say(opt.first != null ? `${opt.first} ${label}. Regarde !` : idx === 0 ? `Maintenant, on trace les lettres ! ${label}. Regarde !` : `${label}. Regarde !`);
        if (f !== G.flow || finished) return;
        await runDemo();
        if (f !== G.flow || finished) return;
        say(idx === 0 ? 'À toi ! Pars du point vert et suis le chemin avec ton doigt.' : 'À toi !');
      })();
      G.prompt = label;
      $('#caption').textContent = 'Suis le chemin avec ton doigt';
    });
  }

  // ---------- Formes ----------
  const starPts = (() => { const p = []; for (let i = 0; i < 10; i++) { const r = i % 2 ? 19 : 46, a = -Math.PI / 2 + i * Math.PI / 5; p.push((50 + r * Math.cos(a)).toFixed(1) + ',' + (53 + r * Math.sin(a)).toFixed(1)); } return p.join(' '); })();
  const SHAPES = [
    { n: 'le rond', svg: '<circle cx="50" cy="50" r="42"/>' },
    { n: 'le carré', svg: '<rect x="10" y="10" width="80" height="80" rx="4"/>' },
    { n: 'le triangle', svg: '<polygon points="50,6 95,90 5,90"/>' },
    { n: 'le rectangle', svg: '<rect x="3" y="26" width="94" height="48" rx="4"/>' },
    { n: "l'étoile", g: 'f', svg: `<polygon points="${starPts}"/>` },
    { n: 'le cœur', svg: '<path d="M50 90 C 20 68, 3 50, 12 29 C 20 11, 44 10, 50 30 C 56 10, 80 11, 88 29 C 97 50, 80 68, 50 90 Z"/>' },
    { n: 'le losange', svg: '<polygon points="50,3 93,50 50,97 7,50"/>' }
  ];
  const SHAPE_COLORS = ['#E53935', '#1E63D6', '#FFC21F', '#2EAD4B', '#FF8A1F', '#8E44C9', '#FF6FAE'];
  const SHAPE_COL = [
    { hex: '#E53935', m: 'rouge', f: 'rouge' }, { hex: '#1E63D6', m: 'bleu', f: 'bleue' }, { hex: '#FFC21F', m: 'jaune', f: 'jaune' },
    { hex: '#2EAD4B', m: 'vert', f: 'verte' }, { hex: '#FF8A1F', m: 'orange', f: 'orange' }, { hex: '#8E44C9', m: 'violet', f: 'violette' },
    { hex: '#FF6FAE', m: 'rose', f: 'rose' }
  ];
  const shapeSvg = (s, col) => `<svg class="shape" viewBox="0 0 100 100" aria-hidden="true"><g fill="${col}" stroke="rgb(36 50 79 / .35)" stroke-width="3" stroke-linejoin="round">${s.svg}</g></svg>`;

  // ---------- Les ombres ----------
  const SHADOWS = [
    { e: '🐘', n: "l'éléphant" }, { e: '🦒', n: 'la girafe' }, { e: '🐰', n: 'le lapin' }, { e: '🐌', n: "l'escargot" },
    { e: '🦋', n: 'le papillon' }, { e: '🐢', n: 'la tortue' }, { e: '🦀', n: 'le crabe' }, { e: '🐙', n: 'la pieuvre' },
    { e: '🚲', n: 'le vélo' }, { e: '✈️', n: "l'avion" }, { e: '🎸', n: 'la guitare' }, { e: '🌵', n: 'le cactus' },
    { e: '🍐', n: 'la poire' }, { e: '🍌', n: 'la banane' }, { e: '🐓', n: 'le coq' }, { e: '🦕', n: 'le dinosaure' },
    { e: '🐬', n: 'le dauphin' }, { e: '☂️', n: 'le parapluie' }, { e: '🍄', n: 'le champignon' }, { e: '🦆', n: 'le canard' }
  ];
  const deN = n => n.startsWith('le ') ? 'du ' + n.slice(3) : n.startsWith('la ') ? 'de la ' + n.slice(3) : 'de ' + n;

  // ---------- Grand et petit ----------
  const SIZE_ITEMS = ['🐘', '🐻', '🎈', '🏠', '🍎', '🐳', '🌳', '🚗', '🐶', '⭐', '🌻', '🦁'];

  // ---------- Coloriage ----------
  const PAINT = [
    { n: 'rouge', hex: '#E53935' }, { n: 'orange', hex: '#FF8A1F' }, { n: 'jaune', hex: '#FFD21F' },
    { n: 'vert', hex: '#2EAD4B' }, { n: 'bleu', hex: '#1E63D6' }, { n: 'violet', hex: '#8E44C9' },
    { n: 'rose', hex: '#FF7EB6' }, { n: 'marron', hex: '#8B5A2B' }, { n: 'noir', hex: '#2A2A30' }, { n: 'blanc', hex: '#FFFFFF' }
  ];
  const DRAWINGS = [
    { n: 'la maison', svg: `
      <circle class="zone" cx="250" cy="50" r="28"/>
      <path class="zone" d="M40 80 a18 18 0 0 1 30 -15 a22 22 0 0 1 40 5 a16 16 0 0 1 5 30 h-70 a15 15 0 0 1 -5 -20 z"/>
      <rect class="zone" x="195" y="60" width="25" height="60"/>
      <rect class="zone" x="60" y="130" width="180" height="130"/>
      <polygon class="zone" points="40,135 150,45 260,135"/>
      <rect class="zone" x="130" y="190" width="45" height="70" rx="4"/>
      <rect class="zone" x="78" y="155" width="40" height="35"/>
      <rect class="zone" x="185" y="155" width="40" height="35"/>
      <path class="zone" d="M0 260 H300 V300 H0 Z"/>` },
    { n: 'la fleur', svg: `
      <polygon class="zone" points="105,232 195,232 182,296 118,296"/>
      <rect class="zone" x="145" y="125" width="10" height="107"/>
      <ellipse class="zone" cx="118" cy="190" rx="30" ry="12" transform="rotate(-30 118 190)"/>
      <ellipse class="zone" cx="182" cy="172" rx="30" ry="12" transform="rotate(30 182 172)"/>
      <circle class="zone" cx="150" cy="50" r="28"/>
      <circle class="zone" cx="191" cy="74" r="28"/>
      <circle class="zone" cx="191" cy="121" r="28"/>
      <circle class="zone" cx="150" cy="145" r="28"/>
      <circle class="zone" cx="109" cy="121" r="28"/>
      <circle class="zone" cx="109" cy="74" r="28"/>
      <circle class="zone" cx="150" cy="97" r="26"/>
      <circle class="zone" cx="255" cy="45" r="22"/>` },
    { n: 'le poisson', svg: `
      <path class="zone" d="M0 268 Q 37 252 75 268 T 150 268 T 225 268 T 300 268 V300 H0 Z"/>
      <polygon class="zone" points="62,150 14,102 14,198"/>
      <path class="zone" d="M118 100 Q150 42 195 102 Z"/>
      <ellipse class="zone" cx="148" cy="152" rx="95" ry="60"/>
      <circle class="zone" cx="118" cy="162" r="15"/>
      <circle class="zone" cx="158" cy="128" r="12"/>
      <circle class="zone" cx="166" cy="182" r="11"/>
      <circle class="zone" cx="207" cy="135" r="15"/>
      <circle class="zone" cx="211" cy="135" r="6"/>
      <circle class="zone" cx="262" cy="92" r="10"/>
      <circle class="zone" cx="278" cy="60" r="7"/>
      <circle class="zone" cx="258" cy="32" r="12"/>` },
    { n: 'le papillon', svg: `
      <path class="line" d="M145 58 Q128 26 112 20"/><path class="line" d="M155 58 Q172 26 188 20"/>
      <circle class="zone" cx="110" cy="19" r="8"/><circle class="zone" cx="190" cy="19" r="8"/>
      <ellipse class="zone" cx="98" cy="112" rx="62" ry="50" transform="rotate(-20 98 112)"/>
      <ellipse class="zone" cx="202" cy="112" rx="62" ry="50" transform="rotate(20 202 112)"/>
      <ellipse class="zone" cx="108" cy="205" rx="44" ry="40"/>
      <ellipse class="zone" cx="192" cy="205" rx="44" ry="40"/>
      <circle class="zone" cx="92" cy="106" r="18"/><circle class="zone" cx="208" cy="106" r="18"/>
      <circle class="zone" cx="106" cy="208" r="13"/><circle class="zone" cx="194" cy="208" r="13"/>
      <ellipse class="zone" cx="150" cy="158" rx="14" ry="78"/>
      <circle class="zone" cx="150" cy="70" r="18"/>` },
    { n: 'la voiture', svg: `
      <circle class="zone" cx="45" cy="50" r="26"/>
      <rect class="zone" x="0" y="256" width="300" height="44"/>
      <path class="zone" d="M88 150 L114 98 H202 L232 150 Z"/>
      <rect class="zone" x="36" y="145" width="234" height="72" rx="22"/>
      <polygon class="zone" points="102,146 122,108 152,108 152,146"/>
      <polygon class="zone" points="162,146 162,108 196,108 218,146"/>
      <circle class="zone" cx="262" cy="172" r="9"/>
      <circle class="zone" cx="95" cy="220" r="31"/><circle class="zone" cx="220" cy="220" r="31"/>
      <circle class="zone" cx="95" cy="220" r="12"/><circle class="zone" cx="220" cy="220" r="12"/>` }
  ];
  function colorDrawing(G, f, d) {
    const stage = $('#stage');
    const card = el('div', 'paint-card', `<svg viewBox="0 0 300 300" class="paint-svg" aria-label="Dessin : ${d.n}">${d.svg}</svg>`);
    const doneBtn = el('button', 'paint-done', '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="stroke" d="M5 12.5l4.5 4.5L19 7.5"/></svg>');
    doneBtn.setAttribute('aria-label', "J'ai fini");
    doneBtn.hidden = true;
    card.append(doneBtn);
    stage.append(card);
    let cur = PAINT[rand(7)];
    const zones = $$('.zone', card);
    const filled = new Set();
    zones.forEach(z => z.addEventListener('pointerdown', e => {
      if (f !== G.flow) return;
      e.preventDefault(); audio();
      z.style.fill = cur.hex;
      z.classList.remove('pop'); void z.getBBox(); z.classList.add('pop');
      if (cur.n === 'blanc') filled.delete(z); else filled.add(z);
      note(660 + rand(6) * 80, 0, 0.12, 'sine', 0.12);
      if (filled.size >= Math.ceil(zones.length * 0.8) && doneBtn.hidden) { doneBtn.hidden = false; say("Quand tu as fini, touche le bouton vert !"); }
    }));
    doneBtn.onclick = async () => {
      if (f !== G.flow) return;
      audio(); sfx.good();
      markDone('colorDone', d.n);
      await say(`Bravo ! Il est trop beau, ton dessin !`);
      if (f === G.flow) { G.n = G.total; nextQ(); }
    };
    const ch = $('#choices');
    ch.className = 'choices row palette';
    PAINT.forEach(p => {
      const b = el('button', 'swatch' + (p === cur ? ' on' : ''));
      b.style.setProperty('--paint', p.hex);
      b.setAttribute('aria-label', p.n);
      b.onclick = () => { audio(); cur = p; $$('.swatch', ch).forEach(x => x.classList.toggle('on', x === b)); sfx.tap(); say(cap(p.n)); };
      ch.append(b);
    });
    G.prompt = `On colorie ${d.n} ! Choisis une couleur en bas, puis touche le dessin.`;
    $('#caption').textContent = '';
    say(G.prompt);
  }

  // ---------- Musique : le xylophone ----------
  const BARS = [
    { n: 'do', f: 523.25, c: '#E53935' }, { n: 'ré', f: 587.33, c: '#FF8A1F' }, { n: 'mi', f: 659.25, c: '#FFC21F' },
    { n: 'fa', f: 698.46, c: '#2EAD4B' }, { n: 'sol', f: 783.99, c: '#16A3A3' }, { n: 'la', f: 880.0, c: '#1E63D6' },
    { n: 'si', f: 987.77, c: '#8E44C9' }, { n: 'do', f: 1046.5, c: '#FF6FAE' }
  ];
  const SONGS = [
    { n: 'Au clair de la lune', e: '🌙', notes: [0, 0, 0, 1, 2, 1, 0, 2, 1, 1, 0] },
    { n: 'Frère Jacques', e: '🔔', notes: [0, 1, 2, 0, 0, 1, 2, 0, 2, 3, 4, 2, 3, 4] },
    { n: 'Ah, vous dirai-je maman', e: '⭐', notes: [0, 0, 4, 4, 5, 5, 4, 3, 3, 2, 2, 1, 1, 0] }
  ];
  function mallet(freq) {
    const a = audio(); if (!a) return;
    const t0 = a.currentTime, v = 0.32 * settings.volume;
    [[freq, v, 1.4], [freq * 4.01, v * 0.18, 0.25], [freq * 2, v * 0.12, 0.6]].forEach(([fq, vol, dur]) => {
      const o = a.createOscillator(), g = a.createGain();
      o.type = 'sine'; o.frequency.value = fq;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol + 0.0001, t0 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + dur + 0.05);
    });
  }
  function musicGame(G, f) {
    const stage = $('#stage');
    const songsRow = el('div', 'songs');
    const xylo = el('div', 'xylo');
    let song = null, pos = 0;
    const bars = BARS.map((b, i) => {
      const bt = el('button', 'xbar', `<span>${b.n}</span>`);
      bt.style.setProperty('--c', b.c);
      bt.style.setProperty('--w', (100 - i * 6.5) + '%');
      bt.setAttribute('aria-label', b.n);
      bt.addEventListener('pointerdown', e => {
        if (f !== G.flow) return;
        e.preventDefault();
        hush();
        mallet(b.f);
        bt.classList.remove('hit'); void bt.offsetWidth; bt.classList.add('hit');
        if (song && i === song.notes[pos]) {
          bt.classList.remove('next');
          pos++;
          if (pos < song.notes.length) bars[song.notes[pos]].classList.add('next');
          else songDone();
        }
      });
      xylo.append(bt);
      return bt;
    });
    SONGS.forEach(s => {
      const b = el('button', 'songbtn', s.e);
      b.setAttribute('aria-label', s.n);
      b.onclick = async () => {
        if (f !== G.flow) return;
        audio(); sfx.tap();
        bars.forEach(x => x.classList.remove('next'));
        $$('.songbtn', songsRow).forEach(x => x.classList.toggle('on', x === b));
        song = s; pos = 0;
        await say(`On joue ${s.n} ! Touche la barre qui brille.`);
        if (song === s && pos === 0) bars[s.notes[0]].classList.add('next');
      };
      songsRow.append(b);
    });
    async function songDone() {
      const s = song; song = null;
      $$('.songbtn', songsRow).forEach(x => x.classList.remove('on'));
      await sleep(500);
      sfx.good(); confetti();
      say(`Bravo ! Tu as joué ${s.n} !`);
    }
    stage.append(songsRow, xylo);
    G.prompt = 'Tape sur les barres pour faire de la musique ! Ou choisis une chanson en haut.';
    $('#caption').textContent = '';
    say(G.prompt);
  }

  // ---------- Album d'autocollants ----------
  const STICKERS = [
    { e: '🦄', n: 'la licorne' }, { e: '🐱', n: 'le chaton' }, { e: '🐶', n: 'le chiot' }, { e: '🐰', n: 'le lapin' },
    { e: '🐼', n: 'le panda' }, { e: '🐨', n: 'le koala' }, { e: '🦊', n: 'le renard' }, { e: '🦔', n: 'le hérisson' },
    { e: '🦋', n: 'le papillon' }, { e: '🐞', n: 'la coccinelle' }, { e: '🐝', n: "l'abeille" }, { e: '🐥', n: 'le poussin' },
    { e: '🐷', n: 'le cochon' }, { e: '🐮', n: 'la vache' }, { e: '🐴', n: 'le cheval' }, { e: '🐬', n: 'le dauphin' },
    { e: '🐳', n: 'la baleine' }, { e: '🐠', n: 'le poisson' }, { e: '🐙', n: 'la pieuvre' }, { e: '🐢', n: 'la tortue' },
    { e: '🦀', n: 'le crabe' }, { e: '🦩', n: 'le flamant rose' }, { e: '🦜', n: 'le perroquet' }, { e: '🦉', n: 'le hibou' },
    { e: '🐸', n: 'la grenouille' }, { e: '🦕', n: 'le dinosaure' }, { e: '🦒', n: 'la girafe' }, { e: '🐘', n: "l'éléphant" },
    { e: '🦁', n: 'le lion' }, { e: '🐵', n: 'le singe' }, { e: '🌸', n: 'la fleur' }, { e: '🌻', n: 'le tournesol' },
    { e: '🌈', n: "l'arc-en-ciel" }, { e: '🌳', n: "l'arbre" }, { e: '🍄', n: 'le champignon' }, { e: '⭐', n: "l'étoile" },
    { e: '🌙', n: 'la lune' }, { e: '☀️', n: 'le soleil' }, { e: '☁️', n: 'le nuage' }, { e: '🚀', n: 'la fusée' },
    { e: '🛸', n: 'la soucoupe volante' }, { e: '🪐', n: 'la planète' }, { e: '👑', n: 'la couronne' }, { e: '🏰', n: 'le château' },
    { e: '👸', n: 'la princesse' }, { e: '🧚', n: 'la fée' }, { e: '🧜‍♀️', n: 'la sirène' }, { e: '💎', n: 'le diamant' },
    { e: '🎂', n: 'le gâteau' }, { e: '🍦', n: 'la glace' }, { e: '🍭', n: 'la sucette' }, { e: '🍓', n: 'la fraise' },
    { e: '🎈', n: 'le ballon' }, { e: '🎁', n: 'le cadeau' }, { e: '🚗', n: 'la voiture' }, { e: '⛵', n: 'le bateau' },
    { e: '✈️', n: "l'avion" }, { e: '🚂', n: 'le train' }, { e: '🪁', n: 'le cerf-volant' }, { e: '🐚', n: 'le coquillage' },
    { e: '⛄', n: 'le bonhomme de neige' }, { e: '🎄', n: 'le sapin de Noël' }, { e: '🎅', n: 'le père Noël' }, { e: '🦌', n: 'le renne' },
    { e: '❄️', n: 'le flocon' }, { e: '🐧', n: 'le pingouin' }, { e: '🛷', n: 'la luge' }, { e: '🔔', n: 'la cloche' },
    { e: '🍪', n: 'le biscuit' }, { e: '🧸', n: 'le nounours' }, { e: '🦢', n: 'le cygne' }, { e: '🦚', n: 'le paon' },
    { e: '🐿️', n: "l'écureuil" }, { e: '🐻', n: "l'ours" }, { e: '🐯', n: 'le tigre' }, { e: '🦓', n: 'le zèbre' },
    { e: '🐑', n: 'le mouton' }, { e: '🐊', n: 'le crocodile' }, { e: '🦈', n: 'le requin' }, { e: '🐡', n: 'le poisson-globe' },
    { e: '🐌', n: "l'escargot" }, { e: '🦭', n: 'le phoque' }, { e: '🌹', n: 'la rose' }, { e: '🌷', n: 'la tulipe' },
    { e: '🌵', n: 'le cactus' }, { e: '🌴', n: 'le palmier' }, { e: '🍒', n: 'les cerises' }, { e: '🍉', n: 'la pastèque' },
    { e: '🍩', n: 'le beignet' }, { e: '🧁', n: 'le petit gâteau' }, { e: '🚒', n: 'le camion de pompiers' }, { e: '🚁', n: "l'hélicoptère" },
    { e: '🚜', n: 'le tracteur' }, { e: '🚲', n: 'le vélo' }, { e: '🎠', n: 'le manège' }, { e: '🎪', n: 'le cirque' },
    { e: '🎀', n: 'le nœud' }, { e: '👗', n: 'la robe' }, { e: '🪄', n: 'la baguette magique' }, { e: '🤖', n: 'le robot' }
  ];
  const SCENES = [
    { id: 'prairie', e: '🌳', n: 'la prairie', svg: `
      <defs><linearGradient id="sk1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ED8FF"/><stop offset="1" stop-color="#E4F6FF"/></linearGradient></defs>
      <rect width="300" height="400" fill="url(#sk1)"/>
      <circle cx="245" cy="62" r="34" fill="#FFD43B"/>
      <g fill="#fff"><ellipse cx="70" cy="70" rx="38" ry="15"/><ellipse cx="95" cy="60" rx="24" ry="15"/><ellipse cx="170" cy="120" rx="30" ry="11"/></g>
      <path d="M0 250 Q 90 205 170 240 T 300 228 V400 H0 Z" fill="#8BD17C"/>
      <path d="M0 300 Q 120 262 300 296 V400 H0 Z" fill="#6CC05E"/>` },
    { id: 'mer', e: '🌊', n: 'la mer', svg: `
      <defs><linearGradient id="sk2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7FD3F5"/><stop offset="1" stop-color="#1E7FC4"/></linearGradient></defs>
      <rect width="300" height="400" fill="url(#sk2)"/>
      <path d="M0 40 Q 25 30 50 40 T 100 40 T 150 40 T 200 40 T 250 40 T 300 40 V0 H0 Z" fill="#CFEFFF"/>
      <g fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="4" stroke-linecap="round"><path d="M30 120 q15 -8 30 0"/><path d="M200 170 q15 -8 30 0"/><path d="M90 230 q15 -8 30 0"/></g>
      <g fill="#fff" fill-opacity=".5"><circle cx="250" cy="110" r="6"/><circle cx="262" cy="90" r="4"/><circle cx="60" cy="190" r="5"/></g>
      <path d="M0 340 Q 80 318 150 334 T 300 326 V400 H0 Z" fill="#F4D58D"/>
      <g fill="#2EAD4B"><path d="M40 345 q-10 -40 6 -70 q-4 35 4 70z"/><path d="M262 336 q10 -45 -4 -76 q12 36 10 76z"/></g>` },
    { id: 'chateau', e: '🏰', n: 'le château', svg: `
      <defs><linearGradient id="sk3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6C6E8"/><stop offset="1" stop-color="#FFF0F8"/></linearGradient></defs>
      <rect width="300" height="400" fill="url(#sk3)"/>
      <g fill="#fff" fill-opacity=".8"><circle cx="40" cy="50" r="3"/><circle cx="260" cy="40" r="4"/><circle cx="150" cy="30" r="2.5"/><circle cx="210" cy="90" r="2.5"/></g>
      <g fill="#E7B8F2"><rect x="60" y="190" width="180" height="130"/><rect x="40" y="150" width="44" height="170"/><rect x="216" y="150" width="44" height="170"/><rect x="128" y="140" width="44" height="60"/></g>
      <g fill="#C67AD8"><polygon points="36,152 62,100 88,152"/><polygon points="212,152 238,100 264,152"/><polygon points="124,142 150,92 176,142"/></g>
      <path d="M128 320 v-50 a22 22 0 0 1 44 0 v50 z" fill="#9B59B6"/>
      <path d="M0 312 Q 150 292 300 312 V400 H0 Z" fill="#9EDB8E"/>` },
    { id: 'espace', e: '🚀', n: "l'espace", svg: `
      <defs><radialGradient id="sk4" cx=".5" cy=".3" r=".9"><stop offset="0" stop-color="#3A4A9A"/><stop offset="1" stop-color="#141B45"/></radialGradient></defs>
      <rect width="300" height="400" fill="url(#sk4)"/>
      <g fill="#fff">${Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 73) % 300}" cy="${(i * 131) % 330}" r="${(i % 3) * 0.7 + 0.8}" fill-opacity="${0.4 + (i % 4) * 0.15}"/>`).join('')}</g>
      <circle cx="230" cy="80" r="34" fill="#FF9F6B"/><ellipse cx="230" cy="80" rx="56" ry="11" fill="none" stroke="#FFD0A8" stroke-width="5"/>
      <path d="M-20 400 a170 90 0 0 1 340 0 z" fill="#B8C0D8"/>
      <g fill="#9AA3C2"><ellipse cx="80" cy="360" rx="20" ry="7"/><ellipse cx="200" cy="375" rx="14" ry="5"/><ellipse cx="150" cy="345" rx="10" ry="4"/></g>` },
    { id: 'hiver', e: '⛄', n: 'la neige', svg: `
      <defs><linearGradient id="sk5" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7FA8DC"/><stop offset="1" stop-color="#E3EEFA"/></linearGradient></defs>
      <rect width="300" height="400" fill="url(#sk5)"/>
      <path d="M0 250 L70 150 L130 235 L200 130 L300 255 V400 H0 Z" fill="#B9CDE8"/>
      <path d="M70 150 L92 181 L74 176 L62 188 L48 182 Z M200 130 L224 161 L204 158 L190 172 L172 168 Z" fill="#fff"/>
      <path d="M0 270 Q 90 235 180 262 T 300 252 V400 H0 Z" fill="#F1F7FF"/>
      <g fill="#3E8E6B"><path d="M36 288 l22 -58 l22 58 z"/><path d="M41 262 l17 -46 l17 46 z"/><path d="M232 276 l20 -52 l20 52 z"/><path d="M237 254 l15 -42 l15 42 z"/></g>
      <g fill="#fff"><path d="M49 240 l9 -24 l9 24 q-9 6 -18 0z"/><path d="M244 232 l8 -20 l8 20 q-8 5 -16 0z"/></g>
      <path d="M0 322 Q 120 286 300 318 V400 H0 Z" fill="#fff"/>
      <g fill="#fff">${Array.from({ length: 34 }, (_, i) => `<circle cx="${(i * 67 + 13) % 300}" cy="${(i * 97 + 20) % 300}" r="${(i % 3) + 1.6}" fill-opacity=".9"/>`).join('')}</g>` }
  ];
  const stickerName = e => (STICKERS.find(s => s.e === e) || { n: 'cet autocollant' }).n;
  const loadStickers = () => store.get('stickers', []);
  const saveStickers = a => store.set('stickers', a);
  let albumScene = 0, newSticker = null;

  const STICKER_MAX = 400;
  function awardSticker() {
    const all = loadStickers();
    const owned = new Set(all.map(s => s.e));
    const fresh = STICKERS.filter(s => !owned.has(s.e));
    const s = pick(fresh.length ? fresh : STICKERS);
    const item = { id: Date.now() + '-' + rand(1e6), e: s.e, scene: null, x: 0.5, y: 0.5 };
    all.push(item);
    // album très rempli : on retire les plus vieux autocollants NON collés et en double, jamais ceux qu'elle a collés
    for (let i = 0; all.length > STICKER_MAX && i < all.length; i++) {
      const o = all[i];
      if (o.scene == null && o.id !== item.id && all.some(x => x !== o && x.e === o.e)) all.splice(i--, 1);
    }
    saveStickers(all);
    newSticker = item.id;
    updateAlbumBadge();
    return s;
  }
  function updateAlbumBadge() {
    const n = loadStickers().filter(s => s.scene == null).length;
    const b = $('#album-badge');
    if (b) { b.textContent = n; b.hidden = n === 0; }
  }

  function openAlbum() {
    hush();
    if (G) G.flow++;
    let all = loadStickers();
    let intro = '';
    if (!store.get('albumWelcome', false)) {
      store.set('albumWelcome', true);
      shuffle(STICKERS.filter(s => !all.some(x => x.e === s.e))).slice(0, 3).forEach(s => all.push({ id: Date.now() + '-' + rand(1e6), e: s.e, scene: null, x: 0.5, y: 0.5 }));
      saveStickers(all);
      intro = 'Voici ton album, avec trois autocollants en cadeau ! Touche un autocollant en bas pour le coller, puis fais-le glisser où tu veux.';
    }
    show('album');
    pushState();
    renderAlbum();
    const free = all.filter(s => s.scene == null).length;
    say(intro || (free ? 'Touche un autocollant en bas pour le coller !' : (all.length ? 'Ton album ! Fais glisser les autocollants où tu veux.' : 'Joue pour gagner des autocollants !')));
  }

  function renderAlbum() {
    const tabs = $('#scene-tabs'); tabs.innerHTML = '';
    SCENES.forEach((sc, i) => {
      const b = el('button', 'scene-tab' + (i === albumScene ? ' on' : ''), sc.e);
      b.setAttribute('aria-label', sc.n);
      b.onclick = () => { audio(); sfx.tap(); albumScene = i; renderAlbum(); say(cap(sc.n)); };
      tabs.append(b);
    });
    const scene = $('#scene');
    scene.innerHTML = `<svg class="scene-bg" viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${SCENES[albumScene].svg}</svg>`;
    const all = loadStickers();
    all.filter(s => s.scene === albumScene).forEach(s => scene.append(placedEl(s)));
    const tray = $('#tray'); tray.innerHTML = '';
    const free = all.filter(s => s.scene == null).reverse();
    if (!free.length) tray.append(el('p', 'tray-empty', all.length ? 'Tous tes autocollants sont collés ⭐' : 'Joue pour gagner des autocollants ⭐'));
    free.forEach(s => {
      const b = el('button', 'tray-st' + (s.id === newSticker ? ' new' : ''), s.e);
      b.setAttribute('aria-label', stickerName(s.e));
      b.onclick = () => placeFromTray(s.id);
      tray.append(b);
    });
    updateAlbumBadge();
  }

  function placedEl(s) {
    const d = el('div', 'st', s.e);
    d.style.left = (s.x * 100) + '%'; d.style.top = (s.y * 100) + '%';
    d.dataset.id = s.id;
    bindStickerDrag(d, s.id);
    return d;
  }

  function placeFromTray(id) {
    audio();
    const all = loadStickers();
    const s = all.find(x => x.id === id); if (!s) return;
    s.scene = albumScene;
    s.x = 0.18 + Math.random() * 0.64; s.y = 0.22 + Math.random() * 0.56;
    saveStickers(all);
    if (newSticker === id) newSticker = null;
    note(880, 0, 0.08, 'sine', 0.14); note(1320, 0.07, 0.12, 'sine', 0.1);
    renderAlbum();
    const d = $(`.st[data-id="${id}"]`); if (d) d.classList.add('landed');
    say(cap(stickerName(s.e)) + ' !');
  }

  function bindStickerDrag(d, id) {
    let start = null, moved = false;
    d.addEventListener('pointerdown', e => {
      e.preventDefault(); audio();
      try { d.setPointerCapture(e.pointerId); } catch (err) { /* rien */ }
      start = [e.clientX, e.clientY]; moved = false;
      d.classList.add('drag');
    });
    d.addEventListener('pointermove', e => {
      if (!start) return;
      if (Math.abs(e.clientX - start[0]) + Math.abs(e.clientY - start[1]) > 8) moved = true;
      if (!moved) return;
      const r = $('#scene').getBoundingClientRect();
      d.style.left = ((e.clientX - r.left) / r.width * 100) + '%';
      d.style.top = ((e.clientY - r.top) / r.height * 100) + '%';
      $('#tray').classList.toggle('drop', e.clientY > $('#tray').getBoundingClientRect().top - 10);
    });
    const up = e => {
      if (!start) return;
      start = null; d.classList.remove('drag');
      $('#tray').classList.remove('drop');
      const all = loadStickers();
      const s = all.find(x => x.id === id); if (!s) return;
      if (!moved) { d.classList.remove('wiggle'); void d.offsetWidth; d.classList.add('wiggle'); say(cap(stickerName(s.e)) + ' !'); return; }
      const r = $('#scene').getBoundingClientRect();
      const tr = $('#tray').getBoundingClientRect();
      if (e.clientY > tr.top - 10) { s.scene = null; note(500, 0, 0.1, 'sine', 0.1); }
      else {
        s.x = Math.min(0.95, Math.max(0.05, (e.clientX - r.left) / r.width));
        s.y = Math.min(0.95, Math.max(0.05, (e.clientY - r.top) / r.height));
        note(780, 0, 0.07, 'sine', 0.12);
      }
      saveStickers(all);
      renderAlbum();
    };
    d.addEventListener('pointerup', up);
    d.addEventListener('pointercancel', up);
  }

  // ---------- Le goûter des animaux (animaux + fruits et légumes) ----------
  const MEALS = [
    { a: '🐰', n: 'le lapin', f: '🥕', fn: 'la carotte', like: 'les carottes' },
    { a: '🐵', n: 'le singe', f: '🍌', fn: 'la banane', like: 'les bananes' },
    { a: '🐻', n: "l'ours", f: '🍯', fn: 'le miel', like: 'le miel' },
    { a: '🐿️', n: "l'écureuil", f: '🌰', fn: 'la noisette', like: 'les noisettes' },
    { a: '🐭', n: 'la souris', f: '🧀', fn: 'le fromage', like: 'le fromage' },
    { a: '🐼', n: 'le panda', f: '🎋', fn: 'le bambou', like: 'le bambou' },
    { a: '🐔', n: 'la poule', f: '🌽', fn: 'le maïs', like: 'le maïs' },
    { a: '🐱', n: 'le chat', f: '🐟', fn: 'le poisson', like: 'le poisson' },
    { a: '🐶', n: 'le chien', f: '🦴', fn: "l'os", like: 'les os' },
    { a: '🐛', n: 'la chenille', f: '🥬', fn: 'la salade', like: 'la salade' },
    { a: '🐷', n: 'le cochon', f: '🍎', fn: 'la pomme', like: 'les pommes' },
    { a: '🐮', n: 'la vache', f: '🌿', fn: "l'herbe", like: "l'herbe" }
  ];
  const pron = n => /^la /.test(n) || ['la souris', 'la poule', 'la chenille', 'la vache'].includes(n) ? 'elle' : 'il';

  // ---------- Les flèches : programmer le chemin de l'animal (premier algorithme) ----------
  // L'enfant pose des flèches (haut, bas, gauche, droite), puis appuie sur ▶ : l'animal suit le programme.
  const ROBOT_LEVELS = [
    { C: 3, R: 3, min: 1, max: 2, rocks: 0, turn: false },
    { C: 4, R: 4, min: 2, max: 4, rocks: 0, turn: true },
    { C: 4, R: 5, min: 3, max: 5, rocks: 3, turn: true },
    { C: 5, R: 5, min: 4, max: 7, rocks: 5, turn: true }
  ];
  const DIRS = {
    h: { dx: 0, dy: -1, rot: 0, n: 'en haut', c: '#2EAD4B', d: '#1F7F36' },
    d: { dx: 1, dy: 0, rot: 90, n: 'à droite', c: '#EF4F6C', d: '#BF2F4C' },
    b: { dx: 0, dy: 1, rot: 180, n: 'en bas', c: '#F08A3C', d: '#C0601C' },
    g: { dx: -1, dy: 0, rot: 270, n: 'à gauche', c: '#1E63D6', d: '#15469A' }
  };
  const arrowSvg = k => `<svg viewBox="0 0 24 24" class="arr" style="transform:rotate(${DIRS[k].rot}deg)" aria-hidden="true"><path d="M12 2.5l8.5 9.5h-5.3v9.5H8.8V12H3.5z"/></svg>`;
  const robotLevel = () => Math.min(store.get('robotLevel', 0), ROBOT_LEVELS.length - 1);
  function robotPuzzle(L) {
    const key = (x, y) => x + ',' + y;
    for (let tries = 0; tries < 400; tries++) {
      const sx = rand(L.C), sy = rand(L.R);
      const rocks = new Set();
      while (rocks.size < L.rocks) { const x = rand(L.C), y = rand(L.R); if (x !== sx || y !== sy) rocks.add(key(x, y)); }
      // plus court chemin depuis le départ (sans rochers)
      const dist = new Map([[key(sx, sy), 0]]), prev = new Map(), q = [[sx, sy]];
      while (q.length) {
        const [x, y] = q.shift();
        Object.keys(DIRS).forEach(k => {
          const nx = x + DIRS[k].dx, ny = y + DIRS[k].dy, nk = key(nx, ny);
          if (nx < 0 || ny < 0 || nx >= L.C || ny >= L.R || rocks.has(nk) || dist.has(nk)) return;
          dist.set(nk, dist.get(key(x, y)) + 1); prev.set(nk, [x, y, k]); q.push([nx, ny]);
        });
      }
      const cands = [...dist].filter(([k, d]) => d >= L.min && d <= L.max).map(([k]) => k.split(',').map(Number))
        .filter(([x, y]) => L.turn || x === sx || y === sy)
        .filter(([x, y]) => !L.turn || L.min < 2 || (x !== sx && y !== sy) || Math.random() < 0.25);
      if (!cands.length) continue;
      const [gx, gy] = pick(cands);
      // avec des rochers, il faut qu'ils gênent un peu : le chemin le plus court doit les contourner parfois
      const path = []; let p = key(gx, gy);
      while (prev.has(p)) { const [x, y, k] = prev.get(p); path.unshift({ k, x: +p.split(',')[0], y: +p.split(',')[1] }); p = key(x, y); }
      return { start: [sx, sy], goal: [gx, gy], rocks, path };
    }
    return { start: [0, 0], goal: [1, 0], rocks: new Set(), path: [{ k: 'd', x: 1, y: 0 }] };
  }
  function robotGame(G, f) {
    const L = ROBOT_LEVELS[robotLevel()];
    const P = robotPuzzle(L);
    if (location.hash === '#test') window.__robot = P;
    const meal = pickNew(MEALS, G, m => m.n);
    const maxLen = Math.min(10, Math.max(P.path.length + 2, 4));
    const stage = $('#stage');
    const board = el('div', 'rb-board');
    board.style.gridTemplateColumns = `repeat(${L.C}, 1fr)`;
    board.style.gridTemplateRows = `repeat(${L.R}, 1fr)`;
    board.style.aspectRatio = `${L.C} / ${L.R}`;
    board.style.setProperty('--ar', L.C / L.R);
    const cells = [];
    for (let y = 0; y < L.R; y++) for (let x = 0; x < L.C; x++) {
      const c = el('div', 'rb-cell' + ((x + y) % 2 ? ' alt' : ''));
      if (P.rocks.has(x + ',' + y)) c.innerHTML = '<span class="rb-rock">🪨</span>';
      if (x === P.goal[0] && y === P.goal[1]) c.innerHTML = `<span class="rb-goal">${meal.f}</span>`;
      board.append(c); cells.push(c);
    }
    const hero = el('div', 'rb-hero', `<span>${meal.a}</span>`);
    hero.style.width = (100 / L.C) + '%'; hero.style.height = (100 / L.R) + '%';
    board.append(hero);
    const place = (x, y) => { hero.style.left = (x * 100 / L.C) + '%'; hero.style.top = (y * 100 / L.R) + '%'; };
    place(...P.start);
    const prog = el('div', 'rb-prog');
    const pad = el('div', 'rb-pad');
    const keys = ['g', 'h', 'b', 'd'];
    keys.forEach(k => {
      const b = el('button', 'rb-key', arrowSvg(k));
      b.style.setProperty('--c', DIRS[k].c); b.style.setProperty('--d', DIRS[k].d);
      b.setAttribute('aria-label', DIRS[k].n);
      b.onclick = () => add(k);
      pad.append(b);
    });
    const del = el('button', 'rb-del', '⌫'); del.setAttribute('aria-label', 'Effacer');
    const go = el('button', 'rb-go', '▶'); go.setAttribute('aria-label', 'C\'est parti');
    const ctl = el('div', 'rb-ctl'); ctl.append(del, pad, go);
    stage.append(board, prog, ctl);
    let code = [], running = false, miss = 0, done = false;
    function drawProg(active = -1, bad = -1) {
      prog.innerHTML = '';
      for (let i = 0; i < maxLen; i++) {
        const k = code[i];
        const s = el('div', 'rb-slot' + (k ? ' on' : '') + (i === active ? ' run' : '') + (i === bad ? ' bad' : ''), k ? arrowSvg(k) : '');
        if (k) { s.style.setProperty('--c', DIRS[k].c); s.style.setProperty('--d', DIRS[k].d); }
        prog.append(s);
      }
      go.classList.toggle('ready', code.length > 0 && !running);
    }
    function add(k) {
      if (f !== G.flow || running || done) return;
      audio(); hush();
      if (code.length >= maxLen) { sfx.soft(); say('Il n\'y a plus de place ! Appuie sur le bouton vert.'); return; }
      code.push(k); sfx.tap(); drawProg(); say(DIRS[k].n);
    }
    del.onclick = () => { if (f !== G.flow || running || done || !code.length) return; audio(); code.pop(); sfx.soft(); drawProg(); };
    function showHint() {
      cells.forEach(c => c.classList.remove('foot'));
      P.path.slice(0, -1).forEach(s => cells[s.y * L.C + s.x].classList.add('foot'));
    }
    go.onclick = async () => {
      if (f !== G.flow || running || done) return;
      audio(); hush();
      if (!code.length) { say('Touche d\'abord les flèches, pour dire le chemin !'); pad.classList.remove('nudge'); void pad.offsetWidth; pad.classList.add('nudge'); return; }
      running = true; drawProg();
      let [x, y] = P.start, fail = null, reached = false;
      for (let i = 0; i < code.length; i++) {
        if (f !== G.flow) return;
        drawProg(i);
        const D = DIRS[code[i]], nx = x + D.dx, ny = y + D.dy;
        if (nx < 0 || ny < 0 || nx >= L.C || ny >= L.R) { fail = { i, why: 'bord' }; break; }
        if (P.rocks.has(nx + ',' + ny)) { fail = { i, why: 'rocher' }; break; }
        x = nx; y = ny; place(x, y); sfx.count(i + 1);
        await sleep(520);
        if (x === P.goal[0] && y === P.goal[1]) { reached = true; break; }
      }
      if (f !== G.flow) return;
      if (reached) {
        done = true; drawProg();
        statAnswer('robot', miss === 0);
        sfx.good(); hero.classList.add('eat'); cells[y * L.C + x].classList.add('won');
        const dot = $$('.dot')[G.n]; if (dot) { dot.classList.add('on'); dot.textContent = '⭐'; }
        await say(`Miam ! ${cap(meal.n)} a trouvé ${meal.fn} ! Bravo, tu as fait le bon programme !`);
        if (f !== G.flow) return;
        G.n++; G.robotMiss = (G.robotMiss || 0) + miss; nextQ();
        return;
      }
      miss++;
      if (fail) {
        drawProg(-1, fail.i);
        hero.classList.remove('bump'); void hero.offsetWidth; hero.classList.add('bump'); sfx.soft();
        statAnswer('robot', false, fail.why === 'rocher' ? 'bloqué par un rocher' : 'sorti du jardin');
        await say(fail.why === 'rocher' ? 'Oh ! Un rocher ! Il faut passer à côté. Change cette flèche.' : 'Oh ! Par là, on sort du jardin ! Change cette flèche.');
        code = code.slice(0, fail.i);
      } else {
        drawProg(); sfx.soft();
        statAnswer('robot', false, 'pas assez de flèches');
        await say(`Presque ! ${cap(meal.n)} n'est pas encore arrivé${pron(meal.n) === 'elle' ? 'e' : ''}. Ajoute des flèches !`);
      }
      if (f !== G.flow) return;
      // l'animal repart du début ; le début du programme est gardé
      place(...P.start); hero.classList.remove('bump');
      if (miss >= 2) { showHint(); say('Suis les petits pas !'); }
      running = false; drawProg();
    };
    drawProg();
    $('#caption').textContent = 'Pose les flèches, puis ▶';
    G.prompt = G.n === 0
      ? `Aide ${meal.n} à aller jusqu'à ${meal.fn} ! Touche les flèches pour dire le chemin, puis appuie sur le bouton vert.`
      : `Maintenant, ${meal.n} veut ${meal.fn}. Pose les flèches, puis le bouton vert !`;
    say(G.prompt);
  }

  // ---------- Le labyrinthe : un jardin de haies, l'animal en haut, son goûter en bas ----------
  // Tailles (colonnes × lignes) ; le niveau monte seul à chaque labyrinthe réussi.
  const LABY_LEVELS = [[3, 4], [4, 5], [5, 6], [5, 7], [6, 8], [7, 10], [8, 12], [7, 10, 1], [8, 12, 1], [9, 13, 1], [8, 12, 2], [9, 13, 2], [10, 14, 2]];
  const labyLevel = () => Math.min(store.get('labyWins', 0), LABY_LEVELS.length - 1);

  function makeMaze(C, R) {
    // labyrinthe « parfait » (un seul chemin entre deux cases) par exploration en profondeur
    const walls = Array.from({ length: R }, () => Array.from({ length: C }, () => ({ n: true, s: true, e: true, w: true })));
    const seen = Array.from({ length: R }, () => Array(C).fill(false));
    const stack = [[0, 0]]; seen[0][0] = true;
    const D = [[0, -1, 'n', 's'], [0, 1, 's', 'n'], [1, 0, 'e', 'w'], [-1, 0, 'w', 'e']];
    while (stack.length) {
      const [x, y] = stack[stack.length - 1];
      const nb = shuffle(D).filter(([dx, dy]) => { const a = x + dx, b = y + dy; return a >= 0 && b >= 0 && a < C && b < R && !seen[b][a]; });
      if (!nb.length) { stack.pop(); continue; }
      const [dx, dy, k, k2] = nb[0];
      walls[y][x][k] = false; walls[y + dy][x + dx][k2] = false;
      seen[y + dy][x + dx] = true; stack.push([x + dx, y + dy]);
    }
    return walls;
  }
  function openBetween(walls, a, b) {
    const [x, y] = a, [u, v] = b;
    if (u === x + 1 && v === y) return !walls[y][x].e;
    if (u === x - 1 && v === y) return !walls[y][x].w;
    if (v === y + 1 && u === x) return !walls[y][x].s;
    if (v === y - 1 && u === x) return !walls[y][x].n;
    return false;
  }
  function solve(walls, C, R, a, b) {
    const prev = new Map(), key = p => p[0] + ',' + p[1], q = [a];
    prev.set(key(a), null);
    while (q.length) {
      const p = q.shift();
      if (p[0] === b[0] && p[1] === b[1]) break;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
        const n = [p[0] + dx, p[1] + dy];
        if (n[0] < 0 || n[1] < 0 || n[0] >= C || n[1] >= R || prev.has(key(n)) || !openBetween(walls, p, n)) return;
        prev.set(key(n), p); q.push(n);
      });
    }
    const path = []; let p = b;
    while (p) { path.unshift(p); p = prev.get(key(p)); }
    return path;
  }

  const auN = n => /^le /.test(n) ? 'au ' + n.slice(3) : 'à ' + n;
  function mazeGame(G, f) {
    const [C, R, withKey] = LABY_LEVELS[labyLevel()];
    const wrap = el('div', 'maze laby');
    $('#stage').append(wrap);
    const W = wrap.clientWidth, H = wrap.clientHeight;
    const cv = el('canvas');
    wrap.append(cv);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    const x = cv.getContext('2d');
    x.scale(dpr, dpr);

    const meal = pickNew(MEALS, G, m => m.n);
    const walls = makeMaze(C, R);
    const start = [rand(C), 0], goal = [rand(C), R - 1];
    walls[0][start[0]].n = false; walls[R - 1][goal[0]].s = false;   // l'entrée en haut, la sortie en bas
    const sol = solve(walls, C, R, start, goal);
    // la clé : au fond d'une impasse, loin du bon chemin ; il faut la ramasser avant d'aller au goûter
    let keys = [], toldKey = false;
    if (withKey) {
      const onSol = new Set(sol.map(p => p.join(',')));
      const ends = [];
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        if (onSol.has(c + ',' + r)) continue;
        const w = walls[r][c];
        if (['n', 's', 'e', 'w'].filter(k => !w[k]).length === 1) ends.push([c, r]);
      }
      const far = ends.map(p => ({ p, d: solve(walls, C, R, start, p).length })).sort((a, b) => b.d - a.d).map(o => o.p);
      if (far.length) keys.push(pick(far.slice(0, Math.max(1, Math.ceil(far.length / 3)))));
      if (withKey > 1 && keys.length) {          // la deuxième clé : la plus éloignée possible de la première
        const d1 = p => Math.abs(p[0] - keys[0][0]) + Math.abs(p[1] - keys[0][1]);
        const o = far.filter(p => p !== keys[0]).sort((a, b) => d1(b) - d1(a))[0];
        if (o) keys.push(o);
      }
    }
    const allKeys = keys.slice(), nKeys = keys.length;
    const nearestKey = from => keys.map(k => solve(walls, C, R, from, k)).sort((a, b) => a.length - b.length)[0];
    const pad = 14, top = 30, bot = 34;
    const cs = Math.floor(Math.min((W - 2 * pad) / C, (H - top - bot) / R));
    const ox = (W - cs * C) / 2, oy = top + (H - top - bot - cs * R) / 2;
    const cx = c => ox + (c + 0.5) * cs, cy = r => oy + (r + 0.5) * cs;
    let cur = start, trail = [start], finished = false, busy = false, dragging = false, hint = null, warned = new Set();
    const fontE = s => `${s}px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif`;

    function draw() {
      x.clearRect(0, 0, W, H);
      // pelouse et allées
      x.fillStyle = '#E9F5DF'; x.fillRect(0, 0, W, H);
      x.fillStyle = '#F7EBCF';
      x.fillRect(ox, oy, cs * C, cs * R);
      x.fillRect(cx(start[0]) - cs / 2, oy - top, cs, top);
      x.fillRect(cx(goal[0]) - cs / 2, oy + cs * R, cs, bot);
      // le chemin déjà parcouru
      if (trail.length > 1) {
        x.strokeStyle = 'rgba(239,79,108,.55)'; x.lineWidth = cs * 0.22; x.lineCap = 'round'; x.lineJoin = 'round';
        x.setLineDash([cs * 0.05, cs * 0.3]);
        x.beginPath(); trail.forEach(([c, r], i) => i ? x.lineTo(cx(c), cy(r)) : x.moveTo(cx(c), cy(r))); x.stroke();
        x.setLineDash([]);
      }
      // indice : quelques étoiles sur le bon chemin
      if (hint) { x.font = fontE(cs * 0.32); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#000'; hint.forEach(([c, r]) => x.fillText('✨', cx(c), cy(r))); }
      // les haies
      const hw = Math.max(6, cs * 0.16);
      x.strokeStyle = '#3F9A43'; x.lineWidth = hw; x.lineCap = 'round';
      x.beginPath();
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        const w = walls[r][c], X = ox + c * cs, Y = oy + r * cs;
        if (w.n) { x.moveTo(X, Y); x.lineTo(X + cs, Y); }
        if (w.w) { x.moveTo(X, Y); x.lineTo(X, Y + cs); }
        if (c === C - 1 && w.e) { x.moveTo(X + cs, Y); x.lineTo(X + cs, Y + cs); }
        if (r === R - 1 && w.s) { x.moveTo(X, Y + cs); x.lineTo(X + cs, Y + cs); }
      }
      x.stroke();
      x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = hw * 0.35; x.stroke();
      keys.forEach(keyCell => {
        x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillStyle = `rgba(255,200,61,${0.4 + 0.2 * Math.sin(performance.now() / 300)})`;
        x.beginPath(); x.arc(cx(keyCell[0]), cy(keyCell[1]), cs * 0.4, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#000'; x.font = fontE(cs * 0.55); x.fillText('🔑', cx(keyCell[0]), cy(keyCell[1]) + 1);
      });
      // le goûter qui brille, l'animal
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#000';
      const t = performance.now() / 500;
      x.fillStyle = `rgba(255,200,61,${0.35 + 0.15 * Math.sin(t)})`;
      x.beginPath(); x.arc(cx(goal[0]), oy + cs * R + bot / 2 - 2, Math.min(cs * 0.45, 30), 0, Math.PI * 2); x.fill();
      x.fillStyle = '#000';
      x.font = fontE(Math.min(cs * 0.6, 44)); x.fillText(meal.f, cx(goal[0]), oy + cs * R + bot / 2);
      if (keys.length) { x.font = fontE(Math.min(cs * 0.42, 26)); x.fillText('🔒', cx(goal[0]) + Math.min(cs * 0.42, 24), oy + cs * R + bot / 2 - 4); }
      if (!finished && !dragging && trail.length === 1) {
        x.strokeStyle = 'rgba(63,154,67,.9)'; x.lineWidth = 4;
        x.beginPath(); x.arc(cx(cur[0]), cy(cur[1]), cs * 0.42 + 3 * Math.sin(t * 1.3), 0, Math.PI * 2); x.stroke();
      }
      x.font = fontE(Math.min(cs * 0.66, 56)); x.fillText(meal.a, cx(cur[0]), cy(cur[1]) + 2);
    }
    let raf = 0;
    const loop = () => { if (f !== G.flow) return; draw(); raf = requestAnimationFrame(loop); };
    loop();

    const cellAt = (px, py) => [Math.floor((px - ox) / cs), Math.floor((py - oy) / cs)];
    const same = (a, b) => a[0] === b[0] && a[1] === b[1];
    function stepToward(target) {
      // avance case par case vers le doigt, sans traverser les haies
      for (let i = 0; i < 12; i++) {
        if (same(cur, target)) return;
        const dx = Math.sign(target[0] - cur[0]), dy = Math.sign(target[1] - cur[1]);
        const tries = Math.abs(target[0] - cur[0]) >= Math.abs(target[1] - cur[1]) ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]];
        let moved = false;
        for (const [ax, ay] of tries) {
          if (!ax && !ay) continue;
          const n = [cur[0] + ax, cur[1] + ay];
          if (n[0] < 0 || n[1] < 0 || n[0] >= C || n[1] >= R || !openBetween(walls, cur, n)) continue;
          move(n); moved = true; break;
        }
        if (!moved || finished) return;
      }
    }
    function move(n) {
      if (trail.length > 1 && same(trail[trail.length - 2], n)) trail.pop(); else trail.push(n);
      cur = n;
      note(520 + trail.length * 18, 0, 0.05, 'sine', 0.06);
      const got = keys.findIndex(k => same(k, cur));
      if (got >= 0) {
        keys.splice(got, 1); sfx.good();
        say(keys.length ? 'Bravo, une clé ! Il en reste encore une.' : `Bravo, tu as ${nKeys > 1 ? 'toutes les clés' : 'la clé'} ! Maintenant, va jusqu'${auN(meal.fn)} !`);
        return;
      }
      if (same(cur, goal)) {
        if (!keys.length) { win(); return; }
        if (!toldKey) { toldKey = true; sfx.soft(); say('C\'est fermé à clé ! Va d\'abord chercher ' + (keys.length > 1 ? 'les clés.' : 'la clé.')); }
        return;
      }
      const w = walls[cur[1]][cur[0]];
      const exits = ['n', 's', 'e', 'w'].filter(k => !w[k]).length;
      const key = cur.join(',');
      if (exits === 1 && !warned.has(key) && !allKeys.some(k => same(cur, k))) { warned.add(key); say("Oh, c'est bouché ! Fais demi-tour."); }
    }
    const ptr = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', e => {
      if (finished || busy || f !== G.flow) return;
      e.preventDefault(); audio();
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* rien */ }
      dragging = true; hint = null;
      const [px, py] = ptr(e);
      stepToward(cellAt(px, py));
    });
    cv.addEventListener('pointermove', e => {
      if (!dragging || finished) return;
      const [px, py] = ptr(e);
      const t = cellAt(px, py);
      if (t[0] >= 0 && t[1] >= 0 && t[0] < C && t[1] < R) stepToward(t);
    });
    const up = () => { dragging = false; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

    async function win() {
      finished = true; dragging = false; busy = true;
      sfx.good(); confetti();
      await say(`Miam ! ${cap(meal.n)} a trouvé ${meal.fn} ! Bravo !`);
      cancelAnimationFrame(raf);
      if (f === G.flow) { G.n = G.total; nextQ(); }
    }
    function showHint() {
      // montre les 3 prochaines cases du bon chemin depuis la dernière case juste
      if (withKey) hint = (keys.length ? nearestKey(cur) : solve(walls, C, R, cur, goal)).slice(1, 4);
      else {
        let i = 0;
        for (let k = trail.length - 1; k >= 0; k--) { const j = sol.findIndex(p => same(p, trail[k])); if (j >= 0) { i = j; break; } }
        hint = sol.slice(i + 1, i + 4);
      }
      setTimeout(() => { hint = null; }, 2500);
    }
    if (location.hash === '#test') window.__laby = { sol, start, goal, cs, ox, oy, keys: allKeys, left: () => keys.length, toKey: () => { let at = start, p = [start]; [...allKeys, goal].forEach(k => { p = p.concat(solve(walls, C, R, at, k).slice(1)); at = k; }); return p; }, rect: () => cv.getBoundingClientRect() };
    $('#caption').textContent = nKeys ? (nKeys > 1 ? 'Prends les 2 clés 🔑🔑, puis va au goûter' : 'Prends la clé 🔑, puis va au goûter') : `Emmène ${meal.n} jusqu'${auN(meal.fn)}`;
    G.prompt = nKeys ? `${cap(meal.n)} a faim, mais la porte est fermée à clé ! Va d'abord chercher ${nKeys > 1 ? 'les deux clés' : 'la clé'}, puis emmène ${meal.n} jusqu'${auN(meal.fn)} !` : `${cap(meal.n)} a faim ! ${cap(meal.fn)} est tout en bas. Fais glisser ${meal.n} dans les allées du labyrinthe !`;
    G.replay = () => { audio(); say('Regarde les petites étoiles : elles montrent le chemin !'); showHint(); };
    say(G.prompt);
  }

  // ---------- Cris d'animaux : fabriqués par l'appli, ou enregistrés par les parents ----------
  function tone(o) {
    const a = audio(); if (!a) return;
    const t0 = a.currentTime + (o.at || 0);
    const vol = (o.vol || 0.4) * settings.volume;
    const out = a.createGain();
    const env = o.g || [[0, 0], [0.05, 1], [0.5, 0]];
    out.gain.setValueAtTime(0.0001, t0);
    env.forEach(([t, v]) => out.gain.linearRampToValueAtTime(Math.max(0.0001, v * vol), t0 + t));
    let src;
    if (o.type === 'noise') {
      const len = a.sampleRate * (env[env.length - 1][0] + 0.05);
      const buf = a.createBuffer(1, len, a.sampleRate); const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      src = a.createBufferSource(); src.buffer = buf;
    } else {
      src = a.createOscillator(); src.type = o.type || 'sawtooth';
      const fp = o.f || [[0, 220]];
      src.frequency.setValueAtTime(fp[0][1], t0);
      fp.slice(1).forEach(([t, v]) => src.frequency.linearRampToValueAtTime(v, t0 + t));
      if (o.vib) { const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1]; l.connect(lg); lg.connect(src.frequency); l.start(t0); l.stop(t0 + env[env.length - 1][0] + 0.1); }
    }
    let node = src;
    if (o.am) {
      const amg = a.createGain(); amg.gain.value = 1 - o.am[1] / 2;
      const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = o.am[0]; lg.gain.value = o.am[1] / 2;
      l.connect(lg); lg.connect(amg.gain); l.start(t0); l.stop(t0 + env[env.length - 1][0] + 0.1);
      node.connect(amg); node = amg;
    }
    if (o.filt) {
      const fl = a.createBiquadFilter(); fl.type = o.filt[0]; fl.Q.value = o.filt[2] || 1;
      const ff = o.filt[1];
      fl.frequency.setValueAtTime(ff[0][1], t0);
      ff.slice(1).forEach(([t, v]) => fl.frequency.linearRampToValueAtTime(v, t0 + t));
      node.connect(fl); node = fl;
    }
    node.connect(out); out.connect(a.destination);
    src.start(t0); src.stop(t0 + env[env.length - 1][0] + 0.1);
  }
  const CRIES = {
    'la vache': () => { tone({ f: [[0, 118], [0.25, 124], [1.1, 96]], g: [[0, 0], [0.2, 1], [0.95, 0.8], [1.3, 0]], filt: ['lowpass', [[0, 350], [0.35, 950], [1.2, 420]], 6], vol: 0.6 }); return 1400; },
    'le chat': () => { tone({ f: [[0, 520], [0.18, 780], [0.55, 610], [0.78, 430]], g: [[0, 0], [0.06, 1], [0.6, 0.8], [0.82, 0]], filt: ['bandpass', [[0, 700], [0.22, 1900], [0.8, 850]], 3], vol: 0.6 }); return 900; },
    'le chien': () => { [0, 0.3].forEach(at => { tone({ at, f: [[0, 430], [0.13, 260]], g: [[0, 0], [0.01, 1], [0.15, 0]], filt: ['bandpass', [[0, 900]], 1.5], vol: 0.7 }); tone({ at, type: 'noise', g: [[0, 0], [0.01, 1], [0.12, 0]], filt: ['bandpass', [[0, 1300]], 1.2], vol: 0.35 }); }); return 600; },
    'le mouton': () => { tone({ f: [[0, 300], [0.9, 275]], vib: [8, 24], g: [[0, 0], [0.08, 1], [0.8, 0.7], [1.05, 0]], filt: ['bandpass', [[0, 1100]], 2], vol: 0.6 }); return 1150; },
    'le cochon': () => { [0, 0.32].forEach(at => tone({ at, type: 'square', f: [[0, 165], [0.22, 110]], am: [32, 0.9], g: [[0, 0], [0.02, 1], [0.24, 0]], filt: ['lowpass', [[0, 700]], 4], vol: 0.5 })); return 650; },
    'la poule': () => { [0, 0.17, 0.34].forEach(at => tone({ at, type: 'triangle', f: [[0, 720], [0.08, 540]], g: [[0, 0], [0.01, 1], [0.09, 0]], filt: ['bandpass', [[0, 1200]], 2], vol: 0.6 })); tone({ at: 0.58, type: 'sawtooth', f: [[0, 900], [0.28, 600]], g: [[0, 0], [0.02, 1], [0.3, 0]], filt: ['bandpass', [[0, 1300]], 3], vol: 0.45 }); return 950; },
    'le canard': () => { [0, 0.26].forEach(at => tone({ at, f: [[0, 250], [0.18, 200]], g: [[0, 0], [0.02, 1], [0.19, 0]], filt: ['bandpass', [[0, 1300]], 7], vol: 0.8 })); return 500; },
    'la grenouille': () => { [0, 0.42].forEach(at => tone({ at, type: 'square', f: [[0, 96], [0.3, 84]], am: [45, 1], g: [[0, 0], [0.03, 1], [0.32, 0]], filt: ['lowpass', [[0, 650]], 5], vol: 0.55 })); return 800; },
    'la souris': () => { [0, 0.16, 0.32].forEach(at => tone({ at, type: 'sine', f: [[0, 2600], [0.09, 3300]], g: [[0, 0], [0.01, 1], [0.1, 0]], vol: 0.25 })); return 450; },
    'le hibou': () => { [0, 0.6].forEach(at => tone({ at, type: 'sine', f: [[0, 430], [0.45, 380]], vib: [5, 6], g: [[0, 0], [0.09, 1], [0.35, 0.6], [0.5, 0]], vol: 0.5 })); return 1150; },
    'le coq': () => { [[0, 520, 0.14], [0.16, 700, 0.14], [0.32, 880, 0.14], [0.5, 760, 0.65]].forEach(([at, fq, d]) => tone({ at, f: [[0, fq], [d, fq * 0.96]], vib: [9, 8], g: [[0, 0], [0.02, 1], [d - 0.03, 0.8], [d, 0]], filt: ['bandpass', [[0, 1500]], 2], vol: 0.5 })); return 1200; },
    'le loup': () => { tone({ type: 'triangle', f: [[0, 330], [0.5, 640], [1.6, 570], [2.2, 430]], vib: [6, 10], g: [[0, 0], [0.3, 1], [1.8, 0.8], [2.3, 0]], filt: ['lowpass', [[0, 1500]], 1], vol: 0.6 }); return 2300; }
  };
  const criKey = n => 'cri.' + n;
  function playCry(an) {
    return new Promise(res => {
      hush();
      const rec = store.get(criKey(an.n), null);
      if (rec) {
        try {
          const au = new Audio(rec); au.volume = settings.volume;
          au.onended = res; au.onerror = res; au.play().catch(res);
          setTimeout(res, 4000);
          return;
        } catch (e) { /* on retombe sur le cri fabriqué */ }
      }
      const fn = CRIES[an.n];
      if (!fn || !audio()) { res(); return; }
      setTimeout(res, fn() + 150);
    });
  }

  // ---------- Les chiffres : tracer 1 à 10 au doigt ----------
  const DIGITS = (() => {
    const O = [arc(50, 70, 42, 68, -90, -450, 44)];
    return {
      0: O,
      1: [[[22, 34], [58, 0], [58, 140]]],
      2: [[...arc(50, 40, 40, 40, -165, 25, 22), [10, 140], [92, 140]]],
      3: [[...arc(48, 36, 38, 36, -160, 90, 22), ...arc(48, 104, 42, 36, -90, 160, 22)]],
      4: [[[66, 0], [8, 96], [95, 96]], [[66, 44], [66, 140]]],
      5: [[[86, 0], [22, 0], [17, 64], ...arc(48, 98, 40, 40, -130, 155, 26)]],
      6: [[...arc(70, 95, 58, 90, -105, -180, 16), ...arc(50, 100, 38, 38, 180, 540, 40)]],
      7: [[[8, 0], [92, 0], [36, 140]]],
      8: [[...arc(50, 105, 40, 35, -90, 270, 40), ...arc(50, 35, 32, 35, 90, -270, 40)]],
      9: [[...arc(50, 40, 38, 40, 0, -360, 36), [88, 40], [86, 140]]]
    };
  })();
  const DIGIT_WORDS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];
  const DIGIT_ITEMS = ['🍓', '⭐', '🐞', '🎈', '🌸', '🍎', '🐟', '🦋'];
  function digitGame(G, f) {
    const L = lvl('chiffres');
    const max = L === 0 ? 5 : 10;
    let next = store.get('digitNext', 1);
    if (next > max) next = 1;
    const nums = [next, next + 1, next + 2].map(n => ((n - 1) % max) + 1);
    store.set('digitNext', nums[2] + 1);
    const stage = $('#stage');
    const row = el('div', 'digit-row');
    const wrap = el('div', 'trace');
    stage.append(row, wrap);
    $('#caption').textContent = 'Suis le chemin avec ton doigt';
    (async () => {
      for (let i = 0; i < nums.length; i++) {
        if (f !== G.flow) return;
        const n = nums[i], item = pick(DIGIT_ITEMS);
        row.innerHTML = `<span class="digit-big">${n}</span><span class="digit-items">${`<i>${item}</i>`.repeat(n)}</span>`;
        const parts = String(n).split('');
        for (let k = 0; k < parts.length; k++) {
          if (f !== G.flow) return;
          await traceLetter(wrap, parts[k], i + k, f, {
            strokes: DIGITS[parts[k]], precise: L === 2,
            label: parts.length > 1 ? `Le chiffre ${DIGIT_WORDS[n]}. ${k === 0 ? 'D\'abord le un' : 'Puis le zéro'}` : `Le chiffre ${DIGIT_WORDS[n]}`,
            first: i === 0 && k === 0 ? 'On écrit les chiffres !' : ''
          });
        }
        if (f !== G.flow) return;
        sfx.good();
        await Promise.all([say(`Bravo ! Tu as écrit ${DIGIT_WORDS[n]} !`), sleep(900)]);
      }
      if (f === G.flow) { G.n = G.total; nextQ(); }
    })();
  }

  // Un nombre à tracer (dans « Les nombres ») : celui qu'on vient de compter
  function digitOne(G, f) {
    const n = G.lastCount || (1 + rand(9));
    const stage = $('#stage');
    const row = el('div', 'digit-row');
    const wrap = el('div', 'trace');
    const item = pick(DIGIT_ITEMS);
    row.innerHTML = `<span class="digit-big">${n}</span><span class="digit-items">${`<i>${item}</i>`.repeat(Math.min(n, 30))}</span>`;
    stage.append(row, wrap);
    $('#caption').textContent = 'Suis le chemin avec ton doigt';
    const word = n <= 10 ? DIGIT_WORDS[n] : String(n);
    (async () => {
      const parts = String(n).split('');
      for (let k = 0; k < parts.length; k++) {
        if (f !== G.flow) return;
        await traceLetter(wrap, parts[k], k, f, {
          strokes: DIGITS[parts[k]], precise: lvl('chiffres') === 1,
          label: parts.length > 1 ? `${k === 0 ? 'D\'abord le ' : 'Puis le '}${DIGIT_WORDS[+parts[k]]}` : `Le chiffre ${word}`,
          first: k === 0 ? `Maintenant, on écrit ${word} !` : ''
        });
      }
      if (f !== G.flow) return;
      sfx.good();
      const dot = $$('.dot')[G.n]; if (dot) { dot.classList.add('on'); dot.textContent = '⭐'; }
      statAnswer('chiffres', true);
      await Promise.all([say(`Bravo ! Tu as écrit ${word} !`), sleep(900)]);
      if (f !== G.flow) return;
      G.n++; nextQ();
    })();
  }

  // ---------- Bilan pour les parents ----------
  const loadStats = () => store.get('stats', {});
  function statFor(all, id) { return all[id] || (all[id] = { plays: 0, q: 0, first: 0, conf: {}, last: '' }); }
  function statAnswer(id, firstTry, confKey) {
    const all = loadStats(), s = statFor(all, id);
    if (confKey) s.conf[confKey] = (s.conf[confKey] || 0) + 1;
    else { s.q++; if (firstTry) s.first++; }
    store.set('stats', all);
    if (G) {                                   // détail de la partie en cours, pour le journal
      const l = (G.log = G.log || {}), e = l[id] = l[id] || { q: 0, first: 0, err: [] };
      if (confKey) { if (e.err.length < 20) e.err.push(confKey); } else { e.q++; if (firstTry) e.first++; }
    }
  }
  function statPlay(id) {
    const all = loadStats(), s = statFor(all, id);
    s.plays++; s.last = dayKey();
    store.set('stats', all);
  }
  function renderBilan() {
    const box = $('#bilan'); if (!box) return;
    box.innerHTML = '';
    const all = loadStats();
    const ids = SUB_ORDER.filter(id => all[id] && (all[id].plays > 0 || all[id].q > 0)).sort((a, b) => all[b].plays - all[a].plays);
    if (!ids.length) { box.append(el('p', 'muted', 'Pas encore de partie terminée.')); return; }
    const today = dayKey();
    ids.forEach(id => {
      const s = all[id];
      const rowEl = el('div', 'bilan-row');
      const pct = s.q >= 5 ? Math.round(100 * s.first / s.q) : null;
      let tag = '';
      if (pct != null && LEVEL_CFG[id] && !LEVEL_CFG[id].key) {
        if (pct >= 90 && lvl(id) < LEVEL_CFG[id].opts.length - 1) tag = '<span class="tag up">Facile : vous pouvez augmenter</span>';
        else if (pct < 55 && lvl(id) > 0) tag = '<span class="tag down">Difficile : baisser d\'un niveau ?</span>';
      }
      const confs = Object.entries(s.conf).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ×${v}`).join(', ');
      rowEl.innerHTML = `<div class="bilan-head"><b>${GAMES[id].icon} ${GAMES[id].name}</b><span>${s.plays} partie${s.plays > 1 ? 's' : ''}${s.last === today ? ' · aujourd\'hui' : ''}</span></div>`
        + (pct != null ? `<div class="bar-wrap"><span class="bar-fill" style="width:${pct}%"></span></div><div class="muted">${pct} % trouvé du premier coup${tag ? ' ' + tag : ''}</div>` : '')
        + (confs ? `<div class="muted">Erreurs fréquentes : ${confs}</div>` : '')
        + (id === 'simon' && store.get('simonBest', 0) ? `<div class="muted">Plus longue suite retenue : ${store.get('simonBest', 0)} couleurs</div>` : '');
      box.append(rowEl);
    });
  }

  // ---------- Vivant ou pas ? ----------
  // lv : niveau à partir duquel l'image apparaît (0 = évident, 1 = plantes, 2 = pièges)
  const VIVANT = [
    { e: '🐶', n: 'le chien', v: true, lv: 0, why: 'il mange, il respire et il grandit' },
    { e: '🐟', n: 'le poisson', v: true, lv: 0, why: 'il mange, il respire et il grandit' },
    { e: '🐦', n: "l'oiseau", v: true, lv: 0, why: 'il mange, il respire et il grandit' },
    { e: '👶', n: 'le bébé', v: true, lv: 0, why: 'il mange, il respire et il grandit' },
    { e: '🐞', n: 'la coccinelle', v: true, lv: 0, why: 'elle mange, elle respire et elle grandit' },
    { e: '🐴', n: 'le cheval', v: true, lv: 0, why: 'il mange, il respire et il grandit' },
    { e: '🐌', n: "l'escargot", v: true, lv: 0, why: 'il mange, il respire et il grandit' },
    { e: '🦋', n: 'le papillon', v: true, lv: 0, why: 'il mange, il respire et il grandit' },
    { e: '🌸', n: 'la fleur', v: true, lv: 1, why: "elle boit de l'eau et elle grandit" },
    { e: '🌳', n: "l'arbre", v: true, lv: 1, why: "il boit de l'eau et il grandit" },
    { e: '🌵', n: 'le cactus', v: true, lv: 1, why: "il boit de l'eau et il grandit" },
    { e: '🌻', n: 'le tournesol', v: true, lv: 1, why: "il boit de l'eau et il grandit" },
    { e: '🪑', n: 'la chaise', v: false, lv: 0, why: 'elle ne mange pas et elle ne grandit pas' },
    { e: '🎁', n: 'le cadeau', v: false, lv: 0, why: 'il ne mange pas et il ne grandit pas' },
    { e: '🎸', n: 'la guitare', v: false, lv: 0, why: 'elle ne mange pas et elle ne grandit pas' },
    { e: '🚗', n: 'la voiture', v: false, lv: 0, why: 'elle ne mange pas et elle ne grandit pas' },
    { e: '⚽', n: 'le ballon', v: false, lv: 0, why: 'il ne mange pas et il ne grandit pas' },
    { e: '✏️', n: 'le crayon', v: false, lv: 0, why: 'il ne mange pas et il ne grandit pas' },
    { e: '🏠', n: 'la maison', v: false, lv: 0, why: 'elle ne mange pas et elle ne grandit pas' },
    { e: '🪨', n: 'le caillou', v: false, lv: 1, why: 'il ne mange pas et il ne grandit pas' },
    { e: '⛵', n: 'le bateau', v: false, lv: 1, why: 'il ne mange pas et il ne grandit pas' },
    { e: '🧸', n: 'le nounours', v: false, lv: 2, why: 'il a des yeux, mais il ne mange pas et il ne grandit pas' },
    { e: '🤖', n: 'le robot', v: false, lv: 2, why: 'il bouge, mais il ne mange pas et il ne grandit pas' },
    { e: '☁️', n: 'le nuage', v: false, lv: 2, why: "il bouge dans le ciel, mais il ne mange pas et il ne grandit pas" },
    { e: '☀️', n: 'le soleil', v: false, lv: 2, why: "il brille, mais il ne mange pas et il ne grandit pas" }
  ];
  function vivantQuestion(G) {
    const L = lvl('vivant');
    const pool = VIVANT.filter(x => x.lv <= L);
    // alterner vivant / pas vivant à peu près, sans être prévisible
    const want = G.n === 0 ? Math.random() < 0.5 : (Math.random() < 0.5);
    const sub = pool.filter(x => x.v === want && !G.used.has(x.n));
    const t = sub.length ? pick(sub) : pickNew(pool, G, x => x.n);
    G.used.add(t.n);
    const card = el('button', 'vcard', `<span class="emo">${t.e}</span>`);
    card.setAttribute('aria-label', 'Écouter encore');
    card.onclick = repeat;
    const isF = /^la /.test(t.n);
    const yes = { html: '<span class="basket-ic">🌱</span><span class="basket-lb">Vivant</span>', v: true };
    const no = { html: '<span class="basket-ic">🪨</span><span class="basket-lb">Pas vivant</span>', v: false };
    return {
      visual: card,
      prompt: `${cap(t.n)}. Est-ce que ${isF ? 'elle' : 'il'} est vivant${isF ? 'e' : ''} ? Range-${isF ? 'la' : 'le'} dans le bon panier !`,
      caption: 'Vivant ou pas vivant ?',
      success: `${cap(t.n)} ${t.v ? 'est vivant' : "n'est pas vivant"}${isF ? 'e' : ''} : ${t.why}.`,
      row: true, cls: 'baskets', confKey: t.n,
      onCorrect: () => { card.classList.add(t.v ? 'fly-l' : 'fly-r'); },
      choices: [yes, no].map(c => ({
        html: c.html, label: c.v ? 'vivant' : 'pas vivant', correct: c.v === t.v,
        wrong: t.v ? `${cap(t.n)}, est-ce qu'${isF ? 'elle' : 'il'} mange ? Est-ce qu'${isF ? 'elle' : 'il'} grandit ? Oui ! Essaie l'autre panier.`
          : `${cap(t.n)}, est-ce qu'${isF ? 'elle' : 'il'} mange ? Est-ce qu'${isF ? 'elle' : 'il'} grandit ? Non ! Essaie l'autre panier.`
      }))
    };
  }

  // ---------- Ça grandit ! (cycles de la vie) ----------
  const SVG_STAGE = {
    chrysalide: '<svg viewBox="0 0 60 80" class="stage-svg" aria-hidden="true"><path d="M30 4 V14" stroke="#6b5a3a" stroke-width="3"/><path d="M30 14 C 46 22, 46 56, 30 76 C 14 56, 14 22, 30 14 Z" fill="#7FBF5A" stroke="#4E8A33" stroke-width="2.5"/><path d="M24 32 Q30 36 36 32 M23 44 Q30 48 37 44" stroke="#4E8A33" stroke-width="2" fill="none"/></svg>',
    graine: '<svg viewBox="0 0 80 60" class="stage-svg" aria-hidden="true"><ellipse cx="40" cy="38" rx="22" ry="14" fill="#9C6B3C" stroke="#6E4724" stroke-width="2.5"/><path d="M26 34 Q40 28 54 34" stroke="#C99A6B" stroke-width="2.5" fill="none"/><path d="M6 52 H74" stroke="#8B6B4A" stroke-width="3" stroke-linecap="round"/></svg>',
    tetard: '<svg viewBox="0 0 90 60" class="stage-svg" aria-hidden="true"><ellipse cx="30" cy="30" rx="16" ry="13" fill="#3B3B46"/><path d="M44 30 C 58 18, 70 42, 86 28" stroke="#3B3B46" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="24" cy="26" r="3" fill="#fff"/></svg>',
    oeufs: '<svg viewBox="0 0 90 60" class="stage-svg" aria-hidden="true"><g fill="#CFE8F7" stroke="#8DB8D4" stroke-width="2">' + [[20, 22], [40, 18], [60, 24], [30, 40], [52, 42], [72, 38]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9"/>`).join('') + '</g><g fill="#2B2B33">' + [[20, 22], [40, 18], [60, 24], [30, 40], [52, 42], [72, 38]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5"/>`).join('') + '</g></svg>'
  };
  const CYCLES = [
    { n: 'la poule', st: [{ e: '🥚', n: "l'œuf" }, { e: '🐣', n: 'le poussin qui sort de l\'œuf' }, { e: '🐥', n: 'le poussin' }, { e: '🐔', n: 'la poule' }], short: [0, 2, 3] },
    { n: 'le papillon', st: [{ e: '🥚', n: "l'œuf" }, { e: '🐛', n: 'la chenille' }, { s: 'chrysalide', n: 'la chrysalide' }, { e: '🦋', n: 'le papillon' }], short: [1, 2, 3] },
    { n: 'la fleur', st: [{ s: 'graine', n: 'la graine' }, { e: '🌱', n: 'la petite pousse' }, { e: '🌿', n: 'la plante' }, { e: '🌻', n: 'la fleur' }], short: [0, 1, 3] },
    { n: 'la grenouille', st: [{ s: 'oeufs', n: 'les œufs' }, { s: 'tetard', n: 'le têtard' }, { e: '🐸', n: 'la grenouille' }], short: [0, 1, 2] },
    { n: 'une personne', st: [{ e: '👶', n: 'le bébé' }, { e: '🧒', n: "l'enfant" }, { e: '🧑', n: "l'adulte" }, { e: '👵', n: 'la mamie' }], short: [0, 1, 3] }
  ];
  const stageHtml = s => s.e ? `<span class="emo">${s.e}</span>` : SVG_STAGE[s.s];
  function cycleGame(G, f) {
    const L = lvl('cycle');
    const cyc = pickNew(CYCLES, G, c => c.n);
    const stages = (L === 0 ? cyc.short.map(i => cyc.st[i]) : cyc.st);
    const stage = $('#stage');
    const slots = el('div', 'cyc-slots');
    stages.forEach((s, i) => {
      if (i) slots.append(el('span', 'cyc-arrow', '➜'));
      const sl = el('div', 'cyc-slot', `<span class="cyc-num">${i + 1}</span>`);
      slots.append(sl);
    });
    stage.append(slots);
    const ch = $('#choices');
    ch.className = 'choices row cyc-cards';
    ch.style.gridTemplateColumns = `repeat(${stages.length}, minmax(0, 1fr))`;
    let k = 0, miss = 0;
    const order = shuffle(stages.map((s, i) => i));
    if (order.every((v, i) => v === i)) order.reverse();
    order.forEach((idx, j) => {
      const s = stages[idx];
      const b = el('button', 'choice cyc-card', stageHtml(s));
      b.setAttribute('aria-label', s.n);
      b.style.animationDelay = (j * 90) + 'ms';
      b.onclick = async () => {
        if (f !== G.flow || b.disabled) return;
        audio();
        if (idx === k) {
          b.disabled = true; b.classList.add('used');
          const sl = $$('.cyc-slot', slots)[k];
          sl.innerHTML = stageHtml(s); sl.classList.add('filled');
          sfx.count(k + 1);
          if (!miss) statAnswer('cycle', true); else statAnswer('cycle', false);
          miss = 0; k++;
          if (k < stages.length) { say(k === 1 ? `D'abord, ${s.n}. Et après ?` : `Puis ${s.n}. Et après ?`); return; }
          sfx.good();
          slots.classList.add('whole');
          await say(`Bravo ! ${cap(stages.map(x => x.n).join(', puis '))} !`);
          if (f !== G.flow) return;
          const dot = $$('.dot')[G.n]; if (dot) { dot.classList.add('on'); dot.textContent = '⭐'; }
          await sleep(500);
          G.n++; if (f === G.flow) nextQ();
        } else {
          miss++;
          statAnswer('cycle', false, `${stages[k].n} → ${s.n}`);
          sfx.soft(); b.classList.remove('no'); void b.offsetWidth; b.classList.add('nope');
          say(k === 0 ? `Pas encore ! Qu'est-ce qui vient en tout premier ?` : `Pas encore ! Qu'est-ce qui vient juste après ${stages[k - 1].n} ?`);
        }
      };
      ch.append(b);
    });
    $('#caption').textContent = 'Remets dans l\'ordre';
    G.prompt = `Comment grandit ${cyc.n} ? Touche les images dans l'ordre : qu'est-ce qui vient en premier ?`;
    say(G.prompt);
  }

  // ---------- Sauvegarde et suivi sur GitHub (dépôt privé) ----------
  // data.json : envoyé par l'appli (bilan, journal des parties, temps par jour, niveaux, album, réglages)
  // config.json : écrit par Claude ou les parents ; l'appli applique les réglages qu'il contient.
  const GH = { owner: 'Leveilleur-bit', repo: 'mon-petit-jeu-data', branch: 'main' };
  const ghToken = () => store.get('ghToken', '');
  const ghUrl = path => `https://api.github.com/repos/${GH.owner}/${GH.repo}/contents/${path}`;
  const ghHeaders = () => ({ Authorization: 'token ' + ghToken(), Accept: 'application/vnd.github.v3+json', 'Content-Type': 'application/json' });
  const b64 = str => btoa(unescape(encodeURIComponent(str)));
  const unb64 = str => decodeURIComponent(escape(atob(str.replace(/\n/g, ''))));
  const STORE_KEYS = ['robotLevel', 'simonBest', 'memLevel', 'puzzleLevel', 'colorDone', 'puzzleWins', 'labyWins', 'countLevel', 'digitNext', 'memPlays', 'memLock', 'puzzleDone', 'memThemesDone', 'namesDone', 'stickers'];
  const SETTING_KEYS = ['simonMode', 'pitch', 'levels', 'memPeek', 'memDelay', 'memGroup', 'memLimit', 'countMax', 'letters', 'timeLimit', 'homeMode', 'favs', 'games', 'names', 'volume', 'rate', 'effects'];

  function ghStatus(txt, ok) { const e = $('#gh-status'); if (e) { e.textContent = txt; e.className = 'muted ' + (ok === true ? 'ok' : ok === false ? 'ko' : ''); } }
  // réseau faible : on abandonne au lieu d'attendre sans fin (la sauvegarde repartira plus tard)
  const quick = ms => { try { return AbortSignal.timeout(ms); } catch (e) { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; } };
  async function ghGet(path) {
    const r = await fetch(ghUrl(path) + '?ref=' + GH.branch + '&t=' + Date.now(), { headers: ghHeaders(), cache: 'no-store', signal: quick(10000) });
    if (r.status === 404) return { missing: true };
    if (r.status === 401 || r.status === 403) throw new Error('auth');
    if (!r.ok) throw new Error('http ' + r.status);
    const d = await r.json();
    return { sha: d.sha, json: JSON.parse(unb64(d.content || '') || 'null') };
  }
  async function ghPut(path, obj, message) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const cur = await ghGet(path);
      const body = { message, content: b64(JSON.stringify(obj, null, 1)), branch: GH.branch };
      if (cur.sha) body.sha = cur.sha;
      const r = await fetch(ghUrl(path), { method: 'PUT', headers: ghHeaders(), body: JSON.stringify(body), signal: quick(15000) });
      if (r.ok) return true;
      if (r.status === 401 || r.status === 403) throw new Error('auth');
      if (r.status !== 409 && r.status !== 422) throw new Error('http ' + r.status);
    }
    throw new Error('conflit');
  }

  function snapshot() {
    const st = {};
    STORE_KEYS.forEach(k => { st[k] = store.get(k, null); });
    const s = {};
    SETTING_KEYS.forEach(k => { s[k] = settings[k]; });
    return {
      app: 'mon-petit-jeu', schema: 1, savedAt: new Date().toISOString(),
      child: { name: settings.name || '' },
      games: Object.fromEntries(ORDER.map(id => [id, GAMES[id].name])),
      stats: loadStats(),
      events: store.get('events', []),
      dailyMinutes: store.get('usageHist', {}),
      today: usage ? { minutes: Math.round(usage.sec / 60), extra: usage.extra, sessions: usage.log || [] } : null,
      progress: st,
      settings: s,
      configApplied: store.get('configVersion', 0),
      voices: hasTTS ? { using: frVoice ? frVoice.name : null, fr: frVoices().map(v => ({ name: v.name, uri: v.voiceURI, lang: v.lang, local: v.localService, def: v.default })), total: speechSynthesis.getVoices().length } : null
    };
  }
  let syncTimer = null, syncing = false;
  function scheduleSync(delay = 20000) {
    if (!ghToken()) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => syncNow(false), delay);
  }
  async function syncNow(verbose) {
    if (!ghToken() || syncing) return;
    if (!navigator.onLine) { ghStatus('Hors ligne : envoi au prochain réseau.'); return; }
    syncing = true;
    try {
      if (verbose) ghStatus('Envoi…');
      await ghPut('data.json', snapshot(), `Données de jeu (${new Date().toLocaleString('fr-FR')})`);
      const t = new Date().toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      store.set('ghLastSync', t);
      ghStatus(`✓ Envoyé le ${t}`, true);
    } catch (e) {
      ghStatus(e.message === 'auth' ? 'Jeton refusé : vérifiez-le (accès « Contents : Read and write » au dépôt mon-petit-jeu-data).' : 'Envoi impossible pour le moment. Nouvel essai plus tard.', false);
    } finally { syncing = false; }
  }
  async function pullConfig(verbose) {
    if (!ghToken() || !navigator.onLine) return;
    try {
      const r = await ghGet('config.json');
      if (r.missing || !r.json) { if (verbose) ghStatus('Connecté. Pas encore de réglages envoyés par Claude.', true); return; }
      const c = r.json;
      if ((c.version || 0) <= store.get('configVersion', 0)) { if (verbose) ghStatus('Connecté. Réglages déjà à jour.', true); return; }
      const s = c.settings || {};
      Object.keys(s).forEach(k => {
        if (!SETTING_KEYS.includes(k)) return;
        if (k === 'levels') settings.levels = Object.assign({}, settings.levels, s.levels);
        else if (k === 'games') settings.games = Object.assign({}, settings.games, s.games);
        else settings[k] = s[k];
      });
      saveSettings();
      const p = c.progress || {};
      Object.keys(p).forEach(k => { if (STORE_KEYS.includes(k) && k !== 'stickers') store.set(k, p[k]); });
      store.set('configVersion', c.version || 0);
      store.set('configNote', { date: c.date || '', note: c.note || '' });
      homeIds = null;
      ghStatus(`✓ Nouveaux réglages appliqués (${c.date || 'version ' + c.version}).`, true);
      if (screen === 'parent') fillParent();
    } catch (e) {
      if (verbose) ghStatus(e.message === 'auth' ? 'Jeton refusé.' : 'Impossible de lire les réglages pour le moment.', false);
    }
  }
  async function restoreFromGitHub(btn) {
    if (btn.dataset.armed !== '1') { btn.dataset.armed = '1'; btn.textContent = 'Toucher encore pour restaurer'; setTimeout(() => { btn.dataset.armed = ''; btn.textContent = 'Restaurer depuis GitHub'; }, 3000); return; }
    btn.dataset.armed = ''; btn.textContent = 'Restaurer depuis GitHub';
    try {
      const r = await ghGet('data.json');
      if (r.missing || !r.json) { ghStatus('Aucune sauvegarde trouvée.', false); return; }
      const d = r.json;
      if (d.stats) store.set('stats', d.stats);
      if (d.events) store.set('events', d.events);
      if (d.dailyMinutes) store.set('usageHist', d.dailyMinutes);
      Object.entries(d.progress || {}).forEach(([k, v]) => { if (STORE_KEYS.includes(k) && v != null) store.set(k, v); });
      Object.entries(d.settings || {}).forEach(([k, v]) => { if (SETTING_KEYS.includes(k) && v != null) settings[k] = v; });
      if (d.child && d.child.name && !settings.name) settings.name = d.child.name;
      saveSettings(); homeIds = null;
      fillParent(); updateAlbumBadge();
      ghStatus('✓ Sauvegarde restaurée (album, bilan, niveaux, réglages).', true);
    } catch (e) { ghStatus('Restauration impossible pour le moment.', false); }
  }
  // journal d'une partie terminée
  function logGame() {
    if (!G) return;
    const ev = { t: new Date().toISOString(), g: G.id, d: Math.round((Date.now() - (G.t0 || Date.now())) / 1000), r: G.log || {} };
    const lv = {};
    (G.subs ? [...G.subs].map(x => x === 'chiffre' ? 'chiffres' : x) : [G.id]).forEach(id => { if (LEVEL_CFG[id]) lv[id] = lvl(id); });
    ev.lv = lv;
    const all = store.get('events', []);
    all.push(ev);
    store.set('events', all.slice(-600));
    scheduleSync();
  }
  window.addEventListener('online', () => scheduleSync(3000));
  document.addEventListener('visibilitychange', () => { if (document.hidden && ghToken()) syncNow(false); });

  // Nouveaux dessins à colorier (300 × 300, une zone = une forme à remplir)
  DRAWINGS.push(
    { n: 'la licorne', svg: `
      <rect class="zone" x="0" y="262" width="300" height="38"/>
      <polygon class="zone" points="48,30 55,48 74,48 59,59 65,77 48,66 31,77 37,59 22,48 41,48"/>
      <circle class="zone" cx="62" cy="168" r="16"/><circle class="zone" cx="52" cy="194" r="14"/>
      <rect class="zone" x="92" y="198" width="20" height="66" rx="6"/><rect class="zone" x="124" y="204" width="20" height="60" rx="6"/>
      <rect class="zone" x="170" y="204" width="20" height="60" rx="6"/><rect class="zone" x="202" y="198" width="20" height="66" rx="6"/>
      <ellipse class="zone" cx="155" cy="180" rx="82" ry="44"/>
      <polygon class="zone" points="196,166 222,92 258,104 236,180"/>
      <ellipse class="zone" cx="252" cy="98" rx="38" ry="26" transform="rotate(18 252 98)"/>
      <polygon class="zone" points="258,74 286,18 274,80"/>
      <circle class="zone" cx="216" cy="98" r="14"/><circle class="zone" cx="206" cy="124" r="14"/><circle class="zone" cx="200" cy="150" r="13"/>
      <circle class="zone" cx="262" cy="94" r="5"/>` },
    { n: 'le château', svg: `
      <circle class="zone" cx="250" cy="42" r="24"/>
      <rect class="zone" x="0" y="262" width="300" height="38"/>
      <rect class="zone" x="70" y="140" width="160" height="122"/>
      <rect class="zone" x="36" y="110" width="50" height="152"/><rect class="zone" x="214" y="110" width="50" height="152"/>
      <polygon class="zone" points="30,112 61,50 92,112"/><polygon class="zone" points="208,112 239,50 270,112"/>
      <rect class="zone" x="125" y="96" width="50" height="46"/><polygon class="zone" points="118,98 150,44 182,98"/>
      <path class="zone" d="M128 262 v-46 a22 22 0 0 1 44 0 v46 z"/>
      <rect class="zone" x="50" y="140" width="22" height="28" rx="11"/><rect class="zone" x="228" y="140" width="22" height="28" rx="11"/>
      <rect class="zone" x="88" y="170" width="24" height="30" rx="12"/><rect class="zone" x="188" y="170" width="24" height="30" rx="12"/>
      <path class="line" d="M61 50 V30"/><polygon class="zone" points="61,30 80,36 61,42"/>
      <path class="line" d="M239 50 V30"/><polygon class="zone" points="239,30 258,36 239,42"/>` },
    { n: 'la fusée', svg: `
      <circle class="zone" cx="240" cy="60" r="34"/><circle class="zone" cx="40" cy="250" r="22"/>
      <polygon class="zone" points="40,40 46,54 60,54 49,62 53,76 40,68 27,76 31,62 20,54 34,54"/>
      <polygon class="zone" points="250,180 254,190 264,190 256,196 259,206 250,200 241,206 244,196 236,190 246,190"/>
      <path class="zone" d="M126 250 Q150 300 174 250 Z"/>
      <polygon class="zone" points="112,190 82,240 118,232"/><polygon class="zone" points="188,190 218,240 182,232"/>
      <path class="zone" d="M150 30 C 196 70, 196 170, 182 240 H118 C 104 170, 104 70, 150 30 Z"/>
      <circle class="zone" cx="150" cy="120" r="24"/><circle class="zone" cx="150" cy="120" r="14"/>
      <rect class="zone" x="132" y="180" width="36" height="14" rx="6"/>` },
    { n: 'le chat', svg: `
      <rect class="zone" x="0" y="264" width="300" height="36"/>
      <path class="zone" d="M210 230 C 270 220, 280 150, 250 120 C 240 112, 232 122, 240 132 C 262 160, 250 205, 208 212 Z"/>
      <ellipse class="zone" cx="160" cy="210" rx="72" ry="56"/>
      <ellipse class="zone" cx="128" cy="258" rx="22" ry="12"/><ellipse class="zone" cx="190" cy="258" rx="22" ry="12"/>
      <polygon class="zone" points="86,92 96,30 132,74"/><polygon class="zone" points="214,92 204,30 168,74"/>
      <circle class="zone" cx="150" cy="120" r="66"/>
      <ellipse class="zone" cx="124" cy="112" rx="12" ry="16"/><ellipse class="zone" cx="176" cy="112" rx="12" ry="16"/>
      <polygon class="zone" points="140,140 160,140 150,152"/>
      <path class="line" d="M150 152 q-10 14 -24 8 M150 152 q10 14 24 8"/>
      <path class="line" d="M96 140 H58 M98 152 L60 162 M204 140 H242 M202 152 L240 162"/>` },
    { n: "l'arc-en-ciel", svg: `
      <circle class="zone" cx="250" cy="50" r="28"/>
      ${[120, 100, 80, 60].map((r, i) => `<path class="zone" d="M${150 - r} 220 A ${r} ${r} 0 0 1 ${150 + r} 220 L ${150 + r - 20} 220 A ${r - 20} ${r - 20} 0 0 0 ${150 - r + 20} 220 Z"/>`).join('')}
      <path class="zone" d="M110 220 A 40 40 0 0 1 190 220 Z"/>
      <path class="zone" d="M10 236 a24 24 0 0 1 36 -24 a28 28 0 0 1 50 6 a20 20 0 0 1 4 34 h-82 a14 14 0 0 1 -8 -16 z"/>
      <path class="zone" d="M196 236 a24 24 0 0 1 36 -24 a28 28 0 0 1 50 6 a20 20 0 0 1 4 34 h-82 a14 14 0 0 1 -8 -16 z"/>
      <rect class="zone" x="0" y="268" width="300" height="32"/>` },
    { n: 'le bateau', svg: `
      <circle class="zone" cx="56" cy="56" r="30"/>
      <path class="line" d="M200 50 q10 -10 20 0 q10 -10 20 0"/>
      <path class="zone" d="M0 250 Q 37 236 75 250 T 150 250 T 225 250 T 300 250 V300 H0 Z"/>
      <path class="zone" d="M50 214 H250 L218 254 H82 Z"/>
      <rect class="zone" x="146" y="60" width="8" height="154"/>
      <polygon class="zone" points="142,70 142,200 66,200"/><polygon class="zone" points="158,84 158,200 222,200"/>
      <polygon class="zone" points="154,60 182,68 154,76"/>
      <circle class="zone" cx="110" cy="232" r="8"/><circle class="zone" cx="150" cy="232" r="8"/><circle class="zone" cx="190" cy="232" r="8"/>` },
    { n: 'la glace', svg: `
      <polygon class="zone" points="104,150 196,150 150,286"/>
      <path class="line" d="M118 176 L172 230 M182 176 L128 230 M112 196 L150 158 M188 196 L150 158"/>
      <circle class="zone" cx="118" cy="140" r="36"/><circle class="zone" cx="182" cy="140" r="36"/>
      <circle class="zone" cx="150" cy="92" r="40"/>
      <circle class="zone" cx="150" cy="42" r="14"/>
      <path class="line" d="M150 28 q6 -16 18 -18"/>
      <rect class="zone" x="132" y="80" width="12" height="6" rx="3" transform="rotate(30 138 83)"/>
      <rect class="zone" x="160" y="104" width="12" height="6" rx="3" transform="rotate(-30 166 107)"/>
      <rect class="zone" x="104" y="130" width="12" height="6" rx="3" transform="rotate(20 110 133)"/>
      <rect class="zone" x="186" y="128" width="12" height="6" rx="3" transform="rotate(-20 192 131)"/>` },
    { n: 'le gâteau', svg: `
      <ellipse class="zone" cx="150" cy="268" rx="130" ry="18"/>
      <rect class="zone" x="50" y="190" width="200" height="72" rx="10"/>
      <path class="zone" d="M50 200 q25 24 50 0 q25 24 50 0 q25 24 50 0 q25 24 50 0 v-10 h-200 z"/>
      <rect class="zone" x="80" y="130" width="140" height="62" rx="10"/>
      <rect class="zone" x="100" y="80" width="12" height="50" rx="4"/><rect class="zone" x="144" y="70" width="12" height="60" rx="4"/><rect class="zone" x="188" y="80" width="12" height="50" rx="4"/>
      <path class="zone" d="M106 76 q-10 -14 0 -28 q10 14 0 28 z"/><path class="zone" d="M150 66 q-10 -14 0 -28 q10 14 0 28 z"/><path class="zone" d="M194 76 q-10 -14 0 -28 q10 14 0 28 z"/>
      <circle class="zone" cx="110" cy="230" r="10"/><circle class="zone" cx="150" cy="230" r="10"/><circle class="zone" cx="190" cy="230" r="10"/>` },
    { n: 'la princesse', svg: `
      <rect class="zone" x="0" y="270" width="300" height="30"/>
      <polygon class="zone" points="150,140 236,270 64,270"/>
      <rect class="zone" x="128" y="128" width="44" height="40" rx="10"/>
      <path class="zone" d="M128 140 L92 196 L104 202 L134 160 Z"/><path class="zone" d="M172 140 L208 196 L196 202 L166 160 Z"/>
      <path class="zone" d="M114 92 C 108 40, 192 40, 186 92 C 196 120, 196 140, 182 150 C 180 110, 120 110, 118 150 C 104 140, 104 120, 114 92 Z"/>
      <circle class="zone" cx="150" cy="96" r="30"/>
      <circle class="zone" cx="139" cy="92" r="4"/><circle class="zone" cx="161" cy="92" r="4"/>
      <path class="line" d="M140 108 q10 8 20 0"/>
      <polygon class="zone" points="124,58 128,30 140,46 150,24 160,46 172,30 176,58"/>
      <circle class="zone" cx="150" cy="40" r="5"/>
      <path class="line" d="M110 230 H190"/>` },
    { n: "l'escargot", svg: `
      <rect class="zone" x="0" y="250" width="300" height="50"/>
      <path class="zone" d="M30 246 C 30 222, 60 214, 100 214 H220 C 250 214, 262 196, 262 170 L 278 170 C 280 214, 262 246, 220 246 Z"/>
      <path class="line" d="M262 172 L254 132 M276 170 L286 130"/>
      <circle class="zone" cx="253" cy="130" r="7"/><circle class="zone" cx="287" cy="128" r="7"/>
      <circle class="zone" cx="150" cy="150" r="66"/><circle class="zone" cx="156" cy="146" r="44"/><circle class="zone" cx="160" cy="142" r="24"/>
      <circle class="zone" cx="40" cy="60" r="26"/>
      <path class="zone" d="M210 40 q14 -24 28 0 q14 -24 28 0 q-14 30 -28 40 q-14 -10 -28 -40 z"/>` }
  );

  // ---------- Coloriage : choix du dessin, ou dessin libre ----------
  const FREE_DRAW = { n: 'le dessin libre', free: true, bg: '#FFF6D6', e: '<span class="free-ic">✏️</span>' };
  function drawingThumb(d) { return `<svg viewBox="0 0 300 300" class="thumb-svg" aria-hidden="true">${d.svg}</svg>`; }
  function colorGame(G, f) {
    const items = DRAWINGS.map(d => Object.assign({ e: drawingThumb(d), bg: '#FFFFFF' }, d)).concat([FREE_DRAW]);
    picker(G, f, items, 'colorDone', d => d.n, 'Choisis ton dessin !', 'Choisis ton dessin', d => d.free ? freeDraw(G, f) : colorDrawing(G, f, d));
  }
  function freeDraw(G, f) {
    const stage = $('#stage');
    const card = el('div', 'paint-card free');
    const cv = el('canvas');
    const clear = el('button', 'paint-clear', '🧽'); clear.setAttribute('aria-label', 'Tout effacer');
    const doneBtn = el('button', 'paint-done', '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="stroke" d="M5 12.5l4.5 4.5L19 7.5"/></svg>');
    doneBtn.setAttribute('aria-label', "J'ai fini"); doneBtn.hidden = true;
    card.append(cv, clear, doneBtn);
    stage.append(card);
    const W = card.clientWidth, H = card.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    const x = cv.getContext('2d'); x.scale(dpr, dpr);
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    x.lineCap = 'round'; x.lineJoin = 'round';
    let cur = PAINT[4], size = 14, last = null, ink = 0;
    cv.addEventListener('pointerdown', e => {
      if (f !== G.flow) return;
      e.preventDefault(); audio();
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* rien */ }
      const r = cv.getBoundingClientRect(); last = [e.clientX - r.left, e.clientY - r.top];
      x.fillStyle = cur.hex; x.beginPath(); x.arc(last[0], last[1], (cur.n === 'blanc' ? size * 1.6 : size) / 2, 0, Math.PI * 2); x.fill();
    });
    cv.addEventListener('pointermove', e => {
      if (!last) return;
      const r = cv.getBoundingClientRect(), p = [e.clientX - r.left, e.clientY - r.top];
      x.strokeStyle = cur.hex; x.lineWidth = cur.n === 'blanc' ? size * 1.6 : size;
      x.beginPath(); x.moveTo(last[0], last[1]); x.lineTo(p[0], p[1]); x.stroke();
      ink += Math.hypot(p[0] - last[0], p[1] - last[1]); last = p;
      if (ink > 600 && doneBtn.hidden) { doneBtn.hidden = false; }
    });
    const up = () => { last = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    clear.onclick = () => {
      if (clear.dataset.armed !== '1') { clear.dataset.armed = '1'; clear.classList.add('armed'); say('Touche encore l\'éponge pour tout effacer.'); setTimeout(() => { clear.dataset.armed = ''; clear.classList.remove('armed'); }, 3000); return; }
      clear.dataset.armed = ''; clear.classList.remove('armed');
      x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); ink = 0; doneBtn.hidden = true; sfx.soft();
    };
    doneBtn.onclick = async () => {
      if (f !== G.flow) return;
      audio(); sfx.good();
      await say('Bravo ! Quel joli dessin !');
      if (f === G.flow) { G.n = G.total; nextQ(); }
    };
    const ch = $('#choices');
    ch.className = 'choices row palette';
    PAINT.forEach(p => {
      const b = el('button', 'swatch' + (p === cur ? ' on' : '') + (p.n === 'blanc' ? ' eraser' : ''));
      b.style.setProperty('--paint', p.hex);
      b.setAttribute('aria-label', p.n === 'blanc' ? 'gomme' : p.n);
      b.onclick = () => { audio(); cur = p; $$('.swatch', ch).forEach(xx => xx.classList.toggle('on', xx === b)); sfx.tap(); say(p.n === 'blanc' ? 'La gomme' : cap(p.n)); };
      ch.append(b);
    });
    $('#caption').textContent = '';
    G.prompt = 'Dessine ce que tu veux avec ton doigt ! Choisis une couleur en bas.';
    say(G.prompt);
  }

  // ---------- Suites logiques (dans « Formes et couleurs ») ----------
  const SUITE_SETS = [
    () => shuffle([{ e: '🍎', n: 'pomme' }, { e: '🍌', n: 'banane' }, { e: '🍇', n: 'raisin' }, { e: '🍓', n: 'fraise' }, { e: '🍊', n: 'orange' }]),
    () => shuffle([{ e: '🐶', n: 'chien' }, { e: '🐱', n: 'chat' }, { e: '🐰', n: 'lapin' }, { e: '🐸', n: 'grenouille' }, { e: '🐷', n: 'cochon' }]),
    () => shuffle([{ e: '⭐', n: 'étoile' }, { e: '🌙', n: 'lune' }, { e: '☀️', n: 'soleil' }, { e: '☁️', n: 'nuage' }]),
    () => { const sh = SHAPES.find(s => s.n === 'le rond'); return shuffle(SHAPE_COL).map(c => ({ h: shapeSvg(sh, c.hex), n: c.m })); },
    () => { const c = pick(SHAPE_COL); return shuffle(SHAPES).map(s => ({ h: shapeSvg(s, c.hex), n: s.n.replace(/^(le |la |l')/, '') })); }
  ];
  // lit la suite image par image ; s'arrête dès que l'enfant répond ou réécoute (une autre phrase commence)
  async function readRow(cells, words, f, end) {
    for (let i = 0; i <= cells.length; i++) {
      if (f !== G.flow || G.lock) return;
      const last = i === cells.length;
      if (!last) cells[i].classList.add('read');
      const p = say(last ? end : words[i]), id = sayId;
      await Promise.all([p, sleep(last ? 0 : 320)]);
      if (!last) cells[i].classList.remove('read');
      if (id !== sayId) return;
    }
  }
  const suiteHtml = it => it.h || `<span class="emo">${it.e}</span>`;
  function suiteQuestion(G) {
    const L = lvl('suites');
    const pats = L === 0 ? [[0, 1]] : L === 1 ? [[0, 0, 1], [0, 1, 1], [0, 1]] : [[0, 1, 2], [0, 0, 1, 1], [0, 1, 1], [0, 1, 2, 2]];
    const pat = pick(pats);
    const set = pick(SUITE_SETS)();
    const k = Math.max(...pat) + 1;
    const els = set.slice(0, k);
    const shown = Math.min(7, pat.length * 2 + rand(pat.length));
    const seq = Array.from({ length: shown }, (_, i) => els[pat[i % pat.length]]);
    const ans = els[pat[shown % pat.length]];
    const row = el('div', 'suite');
    seq.forEach((it, i) => { const c = el('span', 's-it', suiteHtml(it)); c.style.animationDelay = (i * 120) + 'ms'; row.append(c); });
    const qs = el('span', 's-it s-q', '?');
    row.append(qs);
    const read = seq.map(it => it.n).join(', ');
    const opts = shuffle([ans, ...shuffle(set.filter(x => x !== ans)).slice(0, 2)]);
    const f = G.flow, tell = () => readRow($$('.s-it', row).slice(0, shown), seq.map(it => it.n), f, 'Et après ?');
    G.replay = () => { audio(); tell(); };
    return {
      visual: row, row: true, cls: 'suite-choices',
      prompt: 'Regarde bien la suite ! Qu\'est-ce qui vient après ?', after: tell, afterWrong: tell,
      caption: 'Qu\'est-ce qui vient après ?',
      success: `${read}, ${ans.n} !`,
      confKey: `${pat.map(i => 'ABCD'[i]).join('')} : ${ans.n}`,
      onCorrect: () => { qs.innerHTML = suiteHtml(ans); qs.classList.add('filled'); },
      choices: opts.map(o => ({ html: suiteHtml(o), label: o.n, correct: o === ans, wrong: 'Hmm… redis la suite avec moi !' }))
    };
  }

  // ---------- Petits outils communs aux jeux « cahier » ----------
  const starDot = G => { const dot = $$('.dot')[G.n]; if (dot) { dot.classList.add('on'); dot.textContent = '⭐'; } };
  const shake = b => { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); };

  // ---------- La chasse aux lettres : « Entoure toutes les lettres A » ----------
  const CHASSE_LEVELS = [{ n: 8, t: 3 }, { n: 12, t: 4 }, { n: 18, t: 5 }];
  function chasseGame(G, f) {
    const L = CHASSE_LEVELS[lvl('chasse')];
    const pool = letterPool();
    const nameL = nameLetters().filter(l => !(G.chasseUsed || []).includes(l.l));
    G.chasseUsed = G.chasseUsed || [];
    const t = nameL.length && Math.random() < 0.5 ? nameL[0] : pick(pool.filter(x => !G.chasseUsed.includes(x.l)).length ? pool.filter(x => !G.chasseUsed.includes(x.l)) : pool);
    G.chasseUsed.push(t.l);
    // pièges : surtout des lettres qui se ressemblent un peu, puis des lettres au hasard
    const LOOK = { A: 'HVKMNR', B: 'PRDE', C: 'OGQU', D: 'OBP', E: 'FLB', F: 'EPT', G: 'CO', H: 'NAMK', I: 'LTJ', J: 'IL', K: 'XHR', L: 'IE', M: 'NWH', N: 'MHZ', O: 'CQDG', P: 'RBF', Q: 'OG', R: 'PBK', S: 'ZC', T: 'IFL', U: 'VO', V: 'UYW', W: 'MV', X: 'KY', Y: 'VX', Z: 'NS' };
    const near = (LOOK[t.l] || '').split('');
    const others = LETTERS.map(x => x.l).filter(l => l !== t.l);
    const fill = [];
    const nNear = Math.min(near.length, Math.ceil((L.n - L.t) / 3));
    for (let i = 0; i < L.n - L.t; i++) fill.push(i < nNear ? near[i] : pick(others));
    const letters = shuffle([...Array(L.t).fill(t.l), ...fill]);
    const stage = $('#stage');
    const model = el('button', 'chasse-model', `<span class="letter">${t.l}</span><span class="emo">${t.e}</span>`);
    model.setAttribute('aria-label', 'Écouter encore'); model.onclick = repeat;
    const count = el('div', 'chasse-count', Array(L.t).fill('<span class="cc"></span>').join(''));
    const head = el('div', 'chasse-head'); head.append(model, count);
    const board = el('div', 'chasse-board');
    const cols = L.n <= 8 ? 3 : L.n <= 12 ? 4 : 5;
    board.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    stage.append(head, board);
    let found = 0, miss = 0;
    letters.forEach((l, i) => {
      const b = el('button', 'chasse-l', `<span>${l}</span>`);
      b.style.setProperty('--r', (rand(31) - 15) + 'deg');
      b.style.setProperty('--dx', (rand(21) - 10) + '%'); b.style.setProperty('--dy', (rand(21) - 10) + '%');
      b.style.animationDelay = (i * 40) + 'ms';
      b.setAttribute('aria-label', 'lettre ' + l);
      b.onclick = async () => {
        if (f !== G.flow || b.classList.contains('got')) return;
        audio(); hush();
        if (l === t.l) {
          b.classList.add('got'); b.insertAdjacentHTML('beforeend', '<svg class="ring" viewBox="0 0 100 100"><path d="M52 8 C 82 8, 94 34, 90 58 C 86 84, 60 94, 40 90 C 14 85, 6 60, 10 40 C 14 20, 30 9, 56 12"/></svg>');
          $$('.cc', count)[found].classList.add('on');
          found++; sfx.count(found);
          statAnswer('chasse', miss === 0); miss = 0;
          if (found < L.t) { say(found === L.t - 1 ? `Oui ! Encore une lettre ${t.say} !` : `Oui ! Encore ${L.t - found} lettres ${t.say}.`); return; }
          sfx.good(); board.classList.add('win');
          await say(`Bravo ! Tu as trouvé toutes les lettres ${t.say} !`);
          if (f !== G.flow) return;
          starDot(G); G.n++; nextQ();
        } else {
          miss++;
          statAnswer('chasse', false, `${t.l} → ${l}`);
          sfx.soft(); shake(b);
          const o = LETTERS.find(x => x.l === l);
          say(`Ça, c'est la lettre ${o ? o.say : l}. Cherche les ${t.say}, comme ${t.w} !`);
          if (miss >= 2) $$('.chasse-l', board).forEach(x => { if (x.textContent.trim() === t.l && !x.classList.contains('got')) x.classList.add('hint'); });
        }
      };
      board.append(b);
    });
    $('#caption').textContent = `Trouve toutes les lettres ${t.l}`;
    G.prompt = `Trouve toutes les lettres ${t.say} ! ${cap(t.say)}, comme ${t.w}. Il y en a ${L.t}.`;
    say(G.prompt);
  }

  // ---------- Continue la suite : plusieurs cases vides à remplir (les nuages du cahier) ----------
  const CLOUD = '<path d="M26 74 C 10 74, 6 58, 17 51 C 12 36, 30 26, 40 34 C 44 20, 66 18, 70 33 C 84 28, 96 42, 88 54 C 98 62, 90 76, 76 74 Z"/>';
  const cloudSvg = hex => `<svg class="shape" viewBox="3 12 94 70" aria-hidden="true"><g fill="${hex}" stroke="rgb(36 50 79 / .35)" stroke-width="3" stroke-linejoin="round">${CLOUD}</g></svg>`;
  const CONT_LEVELS = [{ pats: [[0, 1]], shown: 4, holes: 1 }, { pats: [[0, 1]], shown: 3, holes: 2 }, { pats: [[0, 1], [0, 0, 1], [0, 1, 2]], shown: 4, holes: 2 }];
  function continuerGame(G, f) {
    const L = CONT_LEVELS[lvl('continuer')];
    const pat = pick(L.pats);
    const cols = shuffle(SHAPE_COL).slice(0, 4);
    const els = cols.slice(0, Math.max(...pat) + 1);
    const total = L.shown + L.holes;
    const seq = Array.from({ length: total }, (_, i) => els[pat[i % pat.length]]);
    const row = el('div', 'suite cont-row');
    const slots = seq.map((c, i) => { const s = el('span', 's-it cloud' + (i >= L.shown ? ' s-q' : ''), i < L.shown ? cloudSvg(c.hex) : '?'); s.style.animationDelay = (i * 120) + 'ms'; row.append(s); return s; });
    $('#stage').append(row);
    const ch = $('#choices');
    ch.className = 'choices row suite-choices';
    ch.style.gridTemplateColumns = `repeat(3, minmax(0, 1fr))`;
    const opts = shuffle([...els, ...cols.filter(c => !els.includes(c))].slice(0, 3));
    let k = L.shown, miss = 0;
    slots[k].classList.add('next');
    const read = () => seq.slice(0, k).map(c => c.m).join(', ');
    opts.forEach(c => {
      const b = el('button', 'choice', cloudSvg(c.hex));
      b.setAttribute('aria-label', c.m);
      b.onclick = async () => {
        if (f !== G.flow || k >= total) return;
        audio(); hush();
        if (c === seq[k]) {
          slots[k].innerHTML = cloudSvg(c.hex); slots[k].classList.remove('next'); slots[k].classList.add('filled');
          statAnswer('continuer', miss === 0); miss = 0; sfx.count(k - L.shown + 1); k++;
          if (k < total) { slots[k].classList.add('next'); say(`Oui, ${c.m} ! Et après ?`); return; }
          sfx.good(); row.classList.add('win');
          await say(`Bravo ! ${cap(seq.map(x => x.m).join(', '))} !`);
          if (f !== G.flow) return;
          starDot(G); G.n++; nextQ();
        } else {
          miss++; statAnswer('continuer', false, `${pat.map(i => 'ABC'[i]).join('')} : ${seq[k].m} → ${c.m}`);
          sfx.soft(); shake(b);
          say(`Hmm… redis la suite avec moi : ${read()}… Et après ?`);
        }
      };
      ch.append(b);
    });
    $('#caption').textContent = 'Continue la suite';
    G.prompt = L.holes > 1 ? `Continue la suite de nuages ! Il manque ${L.holes} nuages. ${cap(read())}… Et après ?` : `Continue la suite de nuages ! ${cap(read())}… Et après ?`;
    say(G.prompt);
  }

  // ---------- Le tableau : chaque forme de couleur à sa place (tableau à double entrée) ----------
  const TABLEAU_LEVELS = [{ r: 2, c: 2 }, { r: 3, c: 3 }, { r: 4, c: 3 }];
  function tableauGame(G, f) {
    const L = TABLEAU_LEVELS[lvl('tableau')];
    const shapes = shuffle(SHAPES.filter(s => ['le rond', 'le carré', 'le triangle', 'le cœur', "l'étoile"].includes(s.n))).slice(0, L.r);
    const cols = shuffle(SHAPE_COL.slice(0, 5)).slice(0, L.c);
    const grid = el('div', 'tab-grid');
    grid.style.gridTemplateColumns = `repeat(${L.c + 1}, 1fr)`;
    grid.append(el('div', 'tab-corner'));
    const colHead = cols.map(c => { const d = el('div', 'tab-col'); d.style.background = c.hex; grid.append(d); return d; });
    const cells = [], rowHead = [];
    shapes.forEach((s, r) => {
      const h = el('div', 'tab-row', `<svg class="shape" viewBox="0 0 100 100" aria-hidden="true"><g fill="none" stroke="#24324F" stroke-width="6" stroke-linejoin="round">${s.svg}</g></svg>`);
      grid.append(h); rowHead.push(h);
      cols.forEach((c, j) => { const b = el('button', 'tab-cell'); b.dataset.r = r; b.dataset.c = j; grid.append(b); cells.push(b); });
    });
    const piece = el('div', 'tab-piece');
    $('#stage').append(grid, piece);
    const todo = shuffle(cells.map(b => [+b.dataset.r, +b.dataset.c]));
    let cur = null, miss = 0;
    const nm = (r, c) => `${shapes[r].n} ${shapes[r].g === 'f' ? cols[c].f : cols[c].m}`;
    function next(first) {
      cur = todo.shift(); miss = 0;
      cells.forEach(b => b.classList.remove('hint')); rowHead.concat(colHead).forEach(x => x.classList.remove('hl'));
      piece.innerHTML = shapeSvg(shapes[cur[0]], cols[cur[1]].hex);
      piece.classList.remove('pop'); void piece.offsetWidth; piece.classList.add('pop');
      G.prompt = first ? `Place chaque forme dans le tableau ! Où va ${nm(...cur)} ? Sur la ligne ${deN(shapes[cur[0]].n)}, et sous le ${cols[cur[1]].m}.` : `Où va ${nm(...cur)} ?`;
      say(G.prompt);
    }
    cells.forEach(b => b.onclick = async () => {
      if (f !== G.flow || !cur || b.classList.contains('done')) return;
      audio(); hush();
      const r = +b.dataset.r, c = +b.dataset.c;
      if (r === cur[0] && c === cur[1]) {
        b.innerHTML = shapeSvg(shapes[r], cols[c].hex); b.classList.add('done');
        statAnswer('tableau', miss === 0); sfx.count(cells.length - todo.length);
        if (todo.length) { next(false); return; }
        cur = null; piece.innerHTML = ''; sfx.good(); grid.classList.add('win');
        await say('Bravo ! Le tableau est complet !');
        if (f !== G.flow) return;
        starDot(G); G.n++; nextQ();
      } else {
        miss++;
        statAnswer('tableau', false, `${nm(...cur)} → ${nm(r, c)}`);
        sfx.soft(); shake(b);
        rowHead[cur[0]].classList.add('hl'); colHead[cur[1]].classList.add('hl');
        if (miss >= 2) cells.find(x => +x.dataset.r === cur[0] && +x.dataset.c === cur[1]).classList.add('hint');
        say(r !== cur[0] ? `Cette case, c'est la ligne ${deN(shapes[r].n)}. Cherche la ligne ${deN(shapes[cur[0]].n)} !` : `C'est bien la ligne ${deN(shapes[r].n)} ! Maintenant, cherche sous le ${cols[cur[1]].m}.`);
      }
    });
    $('#caption').textContent = 'Place la forme dans le tableau';
    next(true);
  }

  // ---------- Algorithmes : qu'est-ce qui manque dans la suite ? (comme dans les cahiers de maternelle) ----------
  const TROU_SCENES = [
    { actor: '🧔', bg: 'shop', set: () => shuffle([{ e: '🚗', n: 'la voiture' }, { e: '🧸', n: 'le nounours' }, { e: '🏠', n: 'la maison' }, { e: '⚽', n: 'le ballon' }, { e: '🪁', n: 'le cerf-volant' }]),
      ask: 'Le marchand a vendu un jouet ! Quel jouet a-t-il vendu ?', cap: 'Quel jouet a été vendu ?', ok: n => `Oui ! Le marchand a vendu ${n}.` },
    { actor: '🐱', bg: 'table', set: () => { const c = pick(['#E8A65A', '#F2C27B', '#C98A4B']); return shuffle(SHAPES.filter(s => ['le rond', 'le carré', 'le triangle', "l'étoile", 'le cœur'].includes(s.n))).map(s => ({ h: shapeSvg(s, c), n: s.n })); },
      ask: 'Le chat a mangé un biscuit ! De quelle forme était le biscuit ?', cap: 'Quel biscuit a été mangé ?', ok: n => `Oui ! Le chat a mangé le biscuit en forme de ${n.replace(/^(le |la |l')/, '')}.` },
    { actor: '🌬️', bg: 'sky', set: () => { const sh = SHAPES.find(s => s.n === 'le rond'); return shuffle(SHAPE_COL.slice(0, 6)).map(c => ({ h: shapeSvg(sh, c.hex), n: c.m })); },
      ask: 'Oh ! Le vent a emporté un ballon ! De quelle couleur était-il ?', cap: 'Quel ballon s\'est envolé ?', ok: n => `Oui ! Le ballon ${n} s'est envolé.` },
    { actor: '🐐', bg: 'grass', set: () => shuffle([{ e: '🌷', n: 'la tulipe' }, { e: '🌻', n: 'le tournesol' }, { e: '🌼', n: 'la marguerite' }, { e: '🌹', n: 'la rose' }]),
      ask: 'La chèvre a mangé une fleur ! Quelle fleur a-t-elle mangée ?', cap: 'Quelle fleur a été mangée ?', ok: n => `Oui ! La chèvre a mangé ${n}.` },
    { actor: '🐦', bg: 'table', set: () => shuffle([{ e: '🍎', n: 'la pomme' }, { e: '🍌', n: 'la banane' }, { e: '🍇', n: 'le raisin' }, { e: '🍓', n: 'la fraise' }, { e: '🍐', n: 'la poire' }]),
      ask: 'L\'oiseau a emporté un fruit ! Quel fruit a-t-il emporté ?', cap: 'Quel fruit a été emporté ?', ok: n => `Oui ! L'oiseau a emporté ${n}.` },
    { actor: '🧒', bg: 'grass', set: () => shuffle([{ e: '🐶', n: 'le chien' }, { e: '🐱', n: 'le chat' }, { e: '🐰', n: 'le lapin' }, { e: '🐷', n: 'le cochon' }]),
      ask: 'Un animal est parti se cacher ! Qui est parti se cacher ?', cap: 'Qui est parti se cacher ?', ok: n => `Oui ! C'est ${n} qui s'est caché.` }
  ];
  function trouQuestion(G) {
    const L = lvl('trou');
    const pats = L === 0 ? [[0, 1]] : L === 1 ? [[0, 1, 2], [0, 0, 1], [0, 1, 1]] : [[0, 1, 2], [0, 0, 1, 1], [0, 1, 1], [0, 1, 2, 2], [0, 0, 1]];
    const pat = pick(pats);
    const sc = pickNew(TROU_SCENES, G, s => s.ask);
    const set = sc.set();
    const els = set.slice(0, Math.max(...pat) + 1);
    const len = Math.min(8, Math.max(6, pat.length * 2 + (L ? 1 : 0)));
    const seq = Array.from({ length: len }, (_, i) => els[pat[i % pat.length]]);
    // le trou : après au moins un motif complet et avant la fin (niveau 3 : n'importe où sauf au tout début)
    const lo = L === 2 ? 1 : pat.length, hi = len - 2;
    const gap = lo + rand(Math.max(1, hi - lo + 1));
    const ans = seq[gap];
    const wrap = el('div', 'trou-scene ' + sc.bg);
    const actor = el('button', 'trou-actor', sc.actor);
    actor.setAttribute('aria-label', 'Écouter encore'); actor.onclick = repeat;
    const row = el('div', 'suite trou-row');
    let hole;
    seq.forEach((it, i) => {
      const c = el('span', 's-it' + (i === gap ? ' s-q s-hole' : ''), i === gap ? '?' : suiteHtml(it));
      c.style.animationDelay = (i * 100) + 'ms';
      if (i === gap) hole = c;
      row.append(c);
    });
    wrap.append(actor, row);
    const f = G.flow, tell = () => readRow($$('.s-it', row), seq.map((it, i) => i === gap ? 'hmm…' : it.n.replace(/^(le |la |l')/, '')), f, 'Qu\'est-ce qui manque ?');
    G.replay = () => { audio(); tell(); };
    const nOpt = L === 2 ? Math.min(4, set.length) : 3;
    const opts = shuffle([ans, ...shuffle(set.filter(x => x !== ans)).slice(0, nOpt - 1)]);
    return {
      visual: wrap, row: true, cls: 'suite-choices' + (opts.length === 4 ? ' four4' : ''),
      prompt: `${sc.ask} Écoute la suite.`, after: tell, afterWrong: tell,
      caption: sc.cap,
      success: sc.ok(ans.n),
      confKey: `${pat.map(i => 'ABCD'[i]).join('')} : ${ans.n.replace(/^(le |la |l')/, '')}`,
      onCorrect: () => { hole.innerHTML = suiteHtml(ans); hole.classList.add('filled'); },
      choices: opts.map(o => ({ html: suiteHtml(o), label: o.n, correct: o === ans, wrong: 'Hmm… redis la suite avec moi !' }))
    };
  }

  // ---------- Le temps : moments de la journée, ordre de la journée, saisons ----------
  const MOMENTS = {
    matin: { n: 'le matin', ic: '🌅', cls: 'sky-matin' },
    midi: { n: 'le midi', ic: '☀️', cls: 'sky-midi' },
    aprem: { n: "l'après-midi", ic: '🌤️', cls: 'sky-aprem' },
    soir: { n: 'le soir', ic: '🌇', cls: 'sky-soir' },
    nuit: { n: 'la nuit', ic: '🌙', cls: 'sky-nuit' }
  };
  const MOMENT_LEVELS = [['matin', 'soir', 'nuit'], ['matin', 'aprem', 'soir', 'nuit'], ['matin', 'midi', 'aprem', 'soir', 'nuit']];
  const ACTIVITIES = [
    { e: '⏰', n: 'se réveiller', m: 'matin', why: 'On se réveille le matin.' },
    { e: '🥣', n: 'le petit-déjeuner', m: 'matin', why: 'On prend le petit-déjeuner le matin.' },
    { e: '🎒', n: "partir à l'école", m: 'matin', why: "On part à l'école le matin." },
    { e: '👕', n: "s'habiller", m: 'matin', why: "On s'habille le matin, après s'être réveillé." },
    { e: '🍽️', n: 'le repas de la cantine', m: 'midi', why: 'On mange à la cantine le midi.' },
    { e: '🍪', n: 'le goûter', m: 'aprem', why: "On prend le goûter l'après-midi." },
    { e: '🛝', n: 'jouer au parc après l\'école', m: 'aprem', why: "On joue au parc l'après-midi, après l'école." },
    { e: '🛁', n: 'le bain', m: 'soir', why: 'On prend son bain le soir.' },
    { e: '🍲', n: 'le dîner', m: 'soir', why: 'On dîne le soir.' },
    { e: '📖', n: "l'histoire avant de dormir", m: 'soir', why: "On lit une histoire le soir, avant de dormir." },
    { e: '😴', n: 'dormir dans son lit', m: 'nuit', why: 'On dort la nuit.' },
    { e: '🦉', n: 'le hibou qui se réveille', m: 'nuit', why: 'Le hibou se réveille la nuit, quand nous dormons.' },
    { e: '✨', n: 'les étoiles dans le ciel', m: 'nuit', why: 'On voit les étoiles la nuit.' }
  ];
  function momentNow() {
    const d = new Date(), h = d.getHours() + d.getMinutes() / 60;
    return h >= 6 && h < 11.5 ? 'matin' : h < 13.5 && h >= 11.5 ? 'midi' : h >= 13.5 && h < 17.5 ? 'aprem' : h >= 17.5 && h < 20.5 ? 'soir' : 'nuit';
  }
  const skyHtml = k => `<span class="sky ${MOMENTS[k].cls}"><span class="sky-ic">${MOMENTS[k].ic}</span><span class="sky-lb">${MOMENTS[k].n.replace(/^(le |la |l')/, '')}</span></span>`;
  function momentQuestion(G) {
    const keys = MOMENT_LEVELS[lvl('moments')];
    const now = momentNow();
    const choices = keys.map(k => ({ html: skyHtml(k), label: MOMENTS[k].n, k }));
    const ask = keys.map(k => MOMENTS[k].n).join(', ').replace(/, ([^,]*)$/, ' ou $1');
    if (!G.askedNow && keys.includes(now)) {           // première question : le moment réel
      G.askedNow = true;
      const vis = el('div', 'now-card', `<span class="now-clock">🕰️</span><span class="now-t">${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>`);
      return {
        visual: vis, cls: 'skies',
        prompt: `Et maintenant, c'est quand ? Regarde dehors ! C'est ${ask} ?`, caption: "Et maintenant, c'est quand ?",
        success: `Oui ! Maintenant, c'est ${MOMENTS[now].n}.`, confKey: `maintenant : ${MOMENTS[now].n}`,
        choices: choices.map(c => ({ html: c.html, label: c.label, correct: c.k === now, wrong: `Hmm… regarde dehors : il fait ${now === 'nuit' || now === 'soir' ? 'sombre' : 'jour'}. Essaie encore !` }))
      };
    }
    const pool = ACTIVITIES.filter(a => keys.includes(a.m));
    const t = pickNew(pool, G, a => a.n);
    const card = el('button', 'vcard', `<span class="emo">${t.e}</span>`);
    card.setAttribute('aria-label', 'Écouter encore'); card.onclick = repeat;
    return {
      visual: card, cls: 'skies',
      prompt: `${cap(t.n)}, c'est quand ? ${cap(ask)} ?`, caption: `${cap(t.n)}, c'est quand ?`,
      success: t.why, confKey: `${t.n} : ${MOMENTS[t.m].n}`,
      choices: choices.map(c => ({ html: c.html, label: c.label, correct: c.k === t.m, wrong: `Hmm… ${t.n}, est-ce que c'est ${c.label} ? Réfléchis encore !` }))
    };
  }

  // Remettre sa journée dans l'ordre
  const DAY_STEPS = [
    { e: '⏰', n: 'je me réveille' }, { e: '🥣', n: 'je prends mon petit-déjeuner' }, { e: '🎒', n: "je vais à l'école" },
    { e: '🍪', n: 'je prends mon goûter' }, { e: '🛁', n: 'je prends mon bain' }, { e: '😴', n: 'je dors' }
  ];
  function dayOrderGame(G, f) {
    const L = lvl('journee');
    const count = [3, 4, 6][L];
    let idx = [0, 1, 2, 3, 4, 5];
    if (count === 3) idx = pick([[0, 2, 5], [1, 3, 5], [0, 3, 4], [0, 1, 5]]);
    if (count === 4) idx = pick([[0, 1, 3, 5], [0, 2, 4, 5], [1, 2, 3, 4]]);
    orderSteps(G, f, idx.map(i => DAY_STEPS[i]), 'journee',
      'Remets ta journée dans l\'ordre ! Qu\'est-ce qu\'on fait en premier ?', 'Remets la journée dans l\'ordre');
  }

  // Les saisons
  const SEASONS = {
    printemps: { n: 'le printemps', ic: '🌷', cls: 'sky-printemps' },
    ete: { n: "l'été", ic: '🏖️', cls: 'sky-ete' },
    automne: { n: "l'automne", ic: '🍂', cls: 'sky-automne' },
    hiver: { n: "l'hiver", ic: '❄️', cls: 'sky-hiver' }
  };
  const SEASON_THINGS = [
    { e: '⛄', n: 'le bonhomme de neige', s: 'hiver', why: "On fait un bonhomme de neige en hiver, quand il neige." },
    { e: '🛷', n: 'la luge', s: 'hiver', why: "On fait de la luge en hiver, sur la neige." },
    { e: '🎄', n: 'le sapin de Noël', s: 'hiver', why: "Noël, c'est en hiver." },
    { e: '🧣', n: "l'écharpe et le bonnet", s: 'hiver', why: "On met une écharpe et un bonnet en hiver, quand il fait froid." },
    { e: '🏖️', n: 'la plage', s: 'ete', why: "On va à la plage en été, quand il fait chaud." },
    { e: '🍦', n: 'la glace', s: 'ete', why: "On mange des glaces en été, quand il fait chaud." },
    { e: '🩱', n: 'le maillot de bain', s: 'ete', why: "On met son maillot de bain en été." },
    { e: '🌷', n: 'les fleurs qui poussent', s: 'printemps', why: "Les fleurs poussent au printemps." },
    { e: '🐣', n: 'les poussins qui naissent', s: 'printemps', why: "Beaucoup de bébés animaux naissent au printemps." },
    { e: '🍂', n: 'les feuilles qui tombent', s: 'automne', why: "Les feuilles tombent des arbres en automne." },
    { e: '🎃', n: 'la citrouille', s: 'automne', why: "Les citrouilles, c'est en automne." },
    { e: '🍄', n: 'les champignons', s: 'automne', why: "On ramasse des champignons en automne." }
  ];
  function seasonQuestion(G) {
    const keys = lvl('saisons') === 0 ? ['ete', 'hiver'] : ['printemps', 'ete', 'automne', 'hiver'];
    const t = pickNew(SEASON_THINGS.filter(x => keys.includes(x.s)), G, x => x.n);
    const card = el('button', 'vcard', `<span class="emo">${t.e}</span>`);
    card.setAttribute('aria-label', 'Écouter encore'); card.onclick = repeat;
    const html = k => `<span class="sky ${SEASONS[k].cls}"><span class="sky-ic">${SEASONS[k].ic}</span><span class="sky-lb">${SEASONS[k].n.replace(/^(le |la |l')/, '')}</span></span>`;
    const ask = keys.map(k => SEASONS[k].n).join(', ').replace(/, ([^,]*)$/, ' ou $1');
    return {
      visual: card, cls: 'skies',
      prompt: `${cap(t.n)}, c'est en quelle saison ? ${cap(ask)} ?`, caption: 'En quelle saison ?',
      success: t.why, confKey: `${t.n} : ${SEASONS[t.s].n}`,
      choices: keys.map(k => ({ html: html(k), label: SEASONS[k].n, correct: k === t.s, wrong: `Hmm… est-ce qu'il fait chaud ou froid ? Réfléchis encore !` }))
    };
  }

  // Ordre générique (utilisé par la journée)
  function orderSteps(G, f, stages, statId, prompt, caption) {
    const stage = $('#stage');
    const slots = el('div', 'cyc-slots');
    stages.forEach((s, i) => { if (i) slots.append(el('span', 'cyc-arrow', '➜')); slots.append(el('div', 'cyc-slot', `<span class="cyc-num">${i + 1}</span>`)); });
    stage.append(slots);
    const ch = $('#choices');
    ch.className = 'choices row cyc-cards';
    ch.style.gridTemplateColumns = `repeat(${Math.min(stages.length, 3)}, minmax(0, 1fr))`;
    let k = 0, miss = 0;
    const order = shuffle(stages.map((s, i) => i));
    if (order.every((v, i) => v === i)) order.reverse();
    order.forEach((idx, j) => {
      const s = stages[idx];
      const b = el('button', 'choice cyc-card', `<span class="emo">${s.e}</span>`);
      b.setAttribute('aria-label', s.n);
      b.style.animationDelay = (j * 90) + 'ms';
      b.onclick = async () => {
        if (f !== G.flow || b.disabled) return;
        audio();
        if (idx === k) {
          b.disabled = true; b.classList.add('used');
          const sl = $$('.cyc-slot', slots)[k];
          sl.innerHTML = `<span class="emo">${s.e}</span>`; sl.classList.add('filled');
          sfx.count(k + 1);
          statAnswer(statId, !miss); miss = 0; k++;
          if (k < stages.length) { say(k === 1 ? `D'abord, ${s.n}. Et après ?` : `Puis ${s.n}. Et après ?`); return; }
          sfx.good(); slots.classList.add('whole');
          await say(`Bravo ! ${cap(stages.map(x => x.n).join(', puis '))} !`);
          if (f !== G.flow) return;
          const dot = $$('.dot')[G.n]; if (dot) { dot.classList.add('on'); dot.textContent = '⭐'; }
          await sleep(400);
          G.n++; if (f === G.flow) nextQ();
        } else {
          miss++;
          statAnswer(statId, false, `${stages[k].n} → ${s.n}`);
          sfx.soft(); b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope');
          say(k === 0 ? "Pas encore ! Qu'est-ce qu'on fait en tout premier ?" : `Pas encore ! Qu'est-ce qu'on fait juste après : ${stages[k - 1].n} ?`);
        }
      };
      ch.append(b);
    });
    $('#caption').textContent = caption;
    G.prompt = prompt;
    say(prompt);
  }

  // ---------- Répète après moi (jeu de mémoire des couleurs et des sons) ----------
  const SIMON_PADS = [
    { k: 'vert', e: '🐸', n: 'la grenouille', hex: '#2EAD4B', dk: '#1F7F36', f: 523.25 },
    { k: 'rouge', e: '🐞', n: 'la coccinelle', hex: '#E53935', dk: '#A82422', f: 659.25 },
    { k: 'bleu', e: '🐳', n: 'la baleine', hex: '#1E63D6', dk: '#15469A', f: 783.99 },
    { k: 'jaune', e: '🐥', n: 'le poussin', hex: '#FFC21F', dk: '#C79200', f: 1046.5 }
  ];
  // Mode « animaux » : 4 animaux au cri court, sur des touches claires
  const SIMON_ANIMALS = [
    { e: '🦆', n: 'le canard', hex: '#FFF4C7', dk: '#D9B64A' },
    { e: '🐶', n: 'le chien', hex: '#FFE3C9', dk: '#D79A5E' },
    { e: '🐷', n: 'le cochon', hex: '#FFD9E6', dk: '#D98AA6' },
    { e: '🐭', n: 'la souris', hex: '#E3E8F2', dk: '#9AA6BF' }
  ];
  const SIMON_LEVELS = [{ pads: 3, on: 700, gap: 300, start: 1 }, { pads: 4, on: 650, gap: 260, start: 2 }, { pads: 4, on: 430, gap: 180, start: 3 }];
  function simonGame(G, f) {
    const L = SIMON_LEVELS[lvl('simon')];
    const animals = settings.simonMode === 'animaux';
    const pads = (animals ? SIMON_ANIMALS : SIMON_PADS).slice(0, L.pads);
    if (!G.simonSeq) G.simonSeq = Array.from({ length: L.start }, () => rand(pads.length));
    else G.simonSeq.push(rand(pads.length));
    const seq = G.simonSeq;
    if (location.hash === '#test') window.__simon = { seq, listening: () => listening };
    const box = el('div', 'simon' + (pads.length === 3 ? ' three' : '') + (animals ? ' animals' : ''));
    const btns = pads.map((p, i) => {
      const b = el('button', 'simon-pad', animals ? `<span>${p.e}</span>` : '');
      b.style.setProperty('--c', p.hex); b.style.setProperty('--d', p.dk);
      b.setAttribute('aria-label', p.n);
      box.append(b);
      return b;
    });
    const mid = el('div', 'simon-mid', `<span class="simon-len">${seq.length}</span>`);
    box.append(mid);
    $('#stage').append(box);
    let pos = 0, listening = false, miss = 0;
    const sound = i => { if (animals) playCry(pads[i]); else mallet(pads[i].f); };
    const light = (i, ms) => { const b = btns[i]; b.classList.add('lit'); sound(i); setTimeout(() => b.classList.remove('lit'), ms); };
    const stepOn = slow => Math.max(animals ? 620 : 0, slow ? L.on * 1.4 : L.on);
    async function playSeq(slow) {
      listening = false; pos = 0;
      btns.forEach(b => b.classList.remove('hint'));
      mid.classList.add('busy');
      await sleep(500);
      for (const i of seq) {
        if (f !== G.flow) return;
        const on = stepOn(slow);
        light(i, on);
        await sleep(on + (slow ? L.gap * 1.5 : L.gap));
      }
      if (f !== G.flow) return;
      mid.classList.remove('busy');
      listening = true;                                   // on peut jouer tout de suite
      if (miss >= 2) { btns[seq[0]].classList.add('hint'); say(seq.length <= 5 ? seq.map(i => pads[i].n).join(', ') + '. À toi !' : 'À toi !'); }
      else say('À toi !');
    }
    btns.forEach((b, i) => b.addEventListener('pointerdown', async e => {
      e.preventDefault();
      if (f !== G.flow || !listening) return;
      audio(); hush();
      light(i, 260);
      btns.forEach(x => x.classList.remove('hint'));
      if (i === seq[pos]) {
        pos++;
        if (pos < seq.length) { if (miss >= 2) btns[seq[pos]].classList.add('hint'); return; }
        listening = false;
        statAnswer('simon', miss === 0);
        if (seq.length > store.get('simonBest', 0)) store.set('simonBest', seq.length);
        await sleep(400);
        sfx.good(); box.classList.add('win');
        const dot = $$('.dot')[G.n]; if (dot) { dot.classList.add('on'); dot.textContent = '⭐'; }
        await say(seq.length === 1 ? 'Bravo ! C\'est ça !' : `Bravo ! Tu as retenu ${seq.length} ${animals ? 'animaux' : 'couleurs'} !`);
        if (f !== G.flow) return;
        G.n++; nextQ();
      } else {
        listening = false; miss++;
        statAnswer('simon', false, `suite de ${seq.length}`);
        sfx.soft(); box.classList.remove('oops'); void box.offsetWidth; box.classList.add('oops');
        await say(miss >= 2 ? 'Pas grave ! On réécoute, doucement.' : 'Oups ! On réécoute.');
        if (f === G.flow) playSeq(miss >= 2);
      }
    }));
    $('#caption').textContent = 'Écoute, puis répète';
    G.prompt = G.n === 0 ? (animals ? 'Écoute bien les animaux, puis touche-les dans le même ordre !' : 'Écoute bien et regarde les couleurs, puis touche-les dans le même ordre !') : (animals ? 'Encore un animal de plus !' : 'Encore une couleur de plus !');
    G.replay = () => { audio(); if (listening || mid.classList.contains('busy') === false) playSeq(miss >= 2); };
    (async () => { await say(G.prompt); if (f === G.flow) playSeq(false); })();
  }

  // ---------- Écrans ----------
  let screen = 'start';
  function show(id) {
    $$('.screen').forEach(s => { s.hidden = s.id !== id; });
    screen = id;
  }

  // 9 jeux à l'accueil, tirés à chaque ouverture : d'abord ceux qui n'étaient pas là la dernière fois
  const HOME_MAX = 9;
  let homeIds = null;
  function pickHome() {
    const enabled = ORDER.filter(id => settings.games[id]);
    if (settings.homeMode === 'all' || enabled.length <= HOME_MAX) { homeIds = enabled; return; }
    const last = store.get('lastHome', []);
    const favs = enabled.filter(id => (settings.favs || []).includes(id)).slice(0, HOME_MAX);
    const rest = enabled.filter(id => !favs.includes(id));
    const sel = favs.concat(shuffle(rest.filter(id => !last.includes(id))).concat(shuffle(rest.filter(id => last.includes(id))))).slice(0, HOME_MAX);
    homeIds = ORDER.filter(id => sel.includes(id));
    store.set('lastHome', homeIds);
  }
  function buildHome() {
    const tiles = $('#tiles'); tiles.innerHTML = '';
    if (!homeIds) pickHome();
    const list = homeIds.filter(id => settings.games[id]);
    tiles.classList.toggle('many', list.length > HOME_MAX);
    list.forEach((id, i) => {
      const g = GAMES[id];
      const b = el('button', 'tile', `<span class="emo">${g.icon}</span><span class="lbl">${g.name}</span>`);
      b.style.setProperty('--tc', g.color);
      b.style.animationDelay = (i * 60) + 'ms';
      if (list.length % 2 === 1 && i === list.length - 1) b.classList.add('wide');
      const lock = id === 'memory' ? store.get('memLock', 0) : 0;
      if (lock > 0) {
        b.classList.add('locked');
        b.append(el('span', 'zz', '💤'), el('span', 'lockdots', '<i></i><i></i><i></i>'.replace(/<i>/g, (m, k) => m)));
        $$('.lockdots i', b).forEach((d, k) => d.classList.toggle('on', k < 3 - lock));
      }
      b.onclick = async () => {
        audio();
        if (id === 'memory' && store.get('memLock', 0) > 0) {
          const n = store.get('memLock', 0);
          sfx.soft(); b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope');
          say(`Le memory se repose ! Fais encore ${n === 1 ? 'un autre jeu' : n + ' autres jeux'}, et il reviendra.`);
          return;
        }
        sfx.tap();
        await Promise.race([say(g.intro), sleep(1600)]);
        startGame(id);
      };
      tiles.append(b);
    });
    if (!list.length) tiles.append(el('p', 'muted', 'Aucun jeu choisi. Activez des jeux dans le coin des parents.'));
  }

  function goHome(speak = true) {
    hush();
    if (G) G.flow++;
    if (limitReached()) { goRest(); return; }
    buildHome();
    show('home');
    if (speak) say(settings.name ? `${settings.name}, choisis un jeu !` : 'Choisis un jeu !');
  }

  // ---------- Déroulement d'une partie ----------
  let G = null;
  function startGame(id, opts = {}) {
    const def = GAMES[id];
    G = { id, def, opts, t0: Date.now(), n: 0, total: def.rounds, used: new Set(), usedN: new Set(), flow: 0, lock: false };
    $('#game').classList.toggle('counting', !!def.full);
    $('#game').classList.toggle('solo', def.rounds === 1);
    const prog = $('#progress'); prog.innerHTML = '';
    for (let i = 0; i < G.total; i++) prog.append(el('span', 'dot'));
    show('game');
    pushState();
    keepAwake();
    nextQ();
  }

  function nextQ() {
    const f = ++G.flow;
    $('#stage').innerHTML = ''; $('#choices').innerHTML = ''; $('#choices').style.gridTemplateColumns = ''; $('#caption').textContent = ''; G.replay = null;
    if (G.n >= G.total) { finish(); return; }
    const q = G.def.make(G);
    if (q.custom) { q.custom(G, f); return; }
    if (q.visual) $('#stage').append(q.visual);
    renderChoices(q, f, !!q.row);
  }

  function renderChoices(q, f, row) {
    G.q = q; G.prompt = q.prompt; G.lock = false;
    $('#caption').textContent = q.caption || q.prompt;
    const ch = $('#choices');
    ch.innerHTML = '';
    ch.className = 'choices' + (row ? ' row' : '') + (q.cls ? ' ' + q.cls : '') + (!row && q.choices.length === 4 ? ' four' : '');
    q.choices.forEach((c, i) => {
      const b = el('button', 'choice', c.html);
      b.setAttribute('aria-label', c.label);
      b.style.animationDelay = (i * 90) + 'ms';
      b.onclick = () => answer(b, c, q, f);
      ch.append(b);
    });
    G.qMiss = 0;
    const p = say(q.prompt), id = sayId;                    // si l'enfant a déjà touché quelque chose, on ne lui coupe pas la parole
    p.then(() => { if (q.after && f === G.flow && !G.lock && id === sayId) q.after(); });
  }

  async function answer(b, c, q, f) {
    if (G.lock || f !== G.flow || b.classList.contains('no')) return;
    audio();
    if (c.correct) {
      G.lock = true;
      sfx.good();
      b.classList.add('yes');
      statAnswer(G.sub || G.id, !G.qMiss);
      if (q.onCorrect) await q.onCorrect(c);
      $$('.choice', $('#choices')).forEach(x => { if (x !== b) x.classList.add('dim'); });
      const dot = $$('.dot')[G.n];
      if (dot) { dot.classList.add('on'); dot.textContent = '⭐'; }
      await Promise.all([say(praise() + ' ' + q.success), sleep(1300)]);
      if (f !== G.flow) return;
      G.n++;
      nextQ();
    } else {
      sfx.soft();
      b.classList.add('no');
      G.qMiss = (G.qMiss || 0) + 1;
      const target = q.choices.find(x => x.correct);
      if (q.confKey) statAnswer(G.sub || G.id, false, q.confKey);
      else if (target) statAnswer(G.sub || G.id, false, `${target.label.replace(/^(le |la |l'|les )/, '')} → ${c.label.replace(/^(le |la |l'|les )/, '')}`);
      const p = say(c.wrong), id = sayId;
      p.then(() => { if (q.afterWrong && f === G.flow && !G.lock && id === sayId) q.afterWrong(); });
    }
  }

  function repeat() { audio(); if (G && G.replay) G.replay(); else if (G && G.prompt) say(G.prompt); }

  function finish() {
    logGame();
    if (G.subs) G.subs.forEach(id => statPlay(id === 'chiffre' ? 'chiffres' : id)); else statPlay(G.id);
    if (G.def.counting) {                       // tout juste : on compte plus loin ; tout raté : on redescend un peu
      const c = (G.log || {}).compter;
      if (c && c.q) store.set('countLevel', Math.max(5, Math.min(settings.countMax, countLevel() + (c.first === c.q ? 2 : c.first === 0 ? -3 : 0))));
    }
    if (G.id === 'memory') { const w = store.get('memLevel', 0); G.leveledUp = w < MEMORY_AUTO_MAX; if (G.leveledUp) store.set('memLevel', w + 1); }
    if (G.id === 'fil') { const w = store.get('labyWins', 0); G.leveledUp = w < LABY_LEVELS.length - 1; store.set('labyWins', Math.min(w + 1, LABY_LEVELS.length - 1)); }
    if (G.id === 'robot' && (G.robotMiss || 0) <= 1) { const w = store.get('robotLevel', 0); G.leveledUp = w < ROBOT_LEVELS.length - 1; if (G.leveledUp) store.set('robotLevel', w + 1); }
    G.memLocked = false;
    if (G.id === 'memory' && settings.memLimit > 0) {
      const n = store.get('memPlays', 0) + 1;
      if (n >= settings.memLimit) { store.set('memPlays', 0); store.set('memLock', 3); G.memLocked = true; homeIds = null; }
      else store.set('memPlays', n);
    } else if (G.id !== 'memory' && store.get('memLock', 0) > 0) store.set('memLock', store.get('memLock', 0) - 1);
    if (G.id === 'puzzle') { const w = store.get('puzzleLevel', 0); G.leveledUp = w < PUZZLE_AUTO_MAX; if (G.leveledUp) store.set('puzzleLevel', w + 1); store.set('puzzleWins', store.get('puzzleWins', 0) + 1); }
    releaseAwake();
    const won = awardSticker();
    if (pendingRest || limitReached()) { goRest(); return; }
    show('end');
    const es = $('#end-sticker');
    es.textContent = won.e;
    es.classList.remove('peel'); void es.offsetWidth; es.classList.add('peel');
    sfx.fanfare();
    confetti();
    const who = settings.name ? ' ' + settings.name : '';
    const solo = G.total === 1;
    $('#btn-next').hidden = !solo || G.memLocked;
    $('#btn-again').hidden = solo;
    const gift = `Tu as gagné un autocollant : ${stickerName(won.e)} !`;
    if (G.memLocked) { say(`Bravo${who} ! ${gift} Tu as beaucoup joué au memory. Maintenant, va faire trois autres jeux, et le memory reviendra !`); return; }
    say(G.id === 'prenom' ? `Bravo${who} ! ${gift} ${nameList().length > 1 ? 'On écrit le prénom suivant ?' : 'On recommence ?'}` : solo ? `Bravo${who} ! ${gift} On passe au suivant ?` : `Bravo${who} ! ${gift} On rejoue ?`);
  }

  // ---------- Confettis ----------
  function confetti() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cv = $('#confetti'), ctx = cv.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
    ctx.scale(dpr, dpr);
    const cols = ['#EF4F6C', '#FFC83D', '#74C66A', '#1E63D6', '#8E44C9', '#FF8A1F'];
    const ps = Array.from({ length: 110 }, () => ({
      x: innerWidth / 2 + (Math.random() - 0.5) * 80, y: innerHeight * 0.35,
      vx: (Math.random() - 0.5) * 13, vy: -Math.random() * 13 - 4,
      r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3,
      w: 7 + Math.random() * 7, h: 4 + Math.random() * 5, c: pick(cols)
    }));
    const t0 = performance.now();
    (function frame(t) {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ps.forEach(p => {
        p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
      });
      if (t - t0 < 3200) requestAnimationFrame(frame); else ctx.clearRect(0, 0, innerWidth, innerHeight);
    })(t0);
  }

  // ---------- Temps d'écran ----------
  const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  let usage = store.get('usage', null);
  const freshUsage = () => { if (!usage || usage.day !== dayKey()) usage = { day: dayKey(), sec: 0, extra: 0 }; };
  freshUsage();
  let pendingRest = false;
  const limitReached = () => { freshUsage(); return settings.timeLimit > 0 && usage.sec >= (settings.timeLimit + usage.extra) * 60; };
  // Temps d'écran : on compte le temps réellement écoulé (horloge), seulement quand l'appli est
  // visible et hors coin des parents. Chaque utilisation de la journée est notée (heure + durée).
  let lastTick = 0;
  setInterval(() => {
    const now = Date.now();
    const counting = !document.hidden && ['home', 'game', 'end', 'album'].includes(screen);
    if (!counting) { lastTick = 0; return; }
    const stored = store.get('usage', null);                 // relit : une autre fenêtre a pu compter aussi
    if (stored && stored.day === dayKey() && stored.sec > (usage?.sec || 0)) usage = stored;
    freshUsage();
    const delta = lastTick ? Math.min(now - lastTick, 6000) / 1000 : 0;
    const gap = usage.lastAt ? now - usage.lastAt : Infinity;
    usage.log = usage.log || [];
    if (gap > 120000 || !usage.log.length) {
      const d = new Date(now);
      usage.log.push({ at: `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}`, sec: 0 });
      if (usage.log.length > 30) usage.log.shift();
    }
    usage.sec += delta;
    usage.log[usage.log.length - 1].sec += delta;
    usage.lastAt = now;
    if (Math.round(usage.sec) % 30 < 2.1) {           // historique des minutes par jour (90 jours)
      const uh = store.get('usageHist', {});
      uh[usage.day] = Math.round(usage.sec / 60);
      const days = Object.keys(uh); if (days.length > 90) delete uh[days[0]];
      store.set('usageHist', uh);
    }
    lastTick = now;
    store.set('usage', usage);
    const left = (settings.timeLimit + usage.extra) * 60 - usage.sec;
    if (settings.timeLimit > 0 && left > 0 && left <= 120 && !usage.warned) {
      usage.warned = true; store.set('usage', usage);
      if (screen !== 'game') say('Encore deux minutes, et ce sera la pause !');
      else setTimeout(() => say('Encore deux minutes de jeu !'), 2500);
    }
    if (limitReached()) {
      if (screen === 'game') pendingRest = true; // on laisse finir la partie en cours
      else if (screen === 'album') {          // après la limite, l'album reste ouvert 5 minutes
        usage.albumSec = (usage.albumSec || 0) + delta; store.set('usage', usage);
        if (usage.albumSec >= ALBUM_AFTER) goRest();
      } else goRest();
    }
  }, 2000);
  const ALBUM_AFTER = 300;
  function goRest() {
    hush(); pendingRest = false; releaseAwake();
    show('rest');
    const nm = settings.name ? ' ' + settings.name : '';
    freshUsage();
    const albumLeft = (usage.albumSec || 0) < ALBUM_AFTER;
    $('#btn-rest-album').hidden = !albumLeft;
    say(albumLeft ? `C'est l'heure de faire une pause${nm}. Tu peux encore regarder ton album, si tu veux !` : `C'est l'heure de faire une pause${nm}. L'album aussi se repose. À tout à l'heure !`);
  }

  // ---------- Écran allumé pendant le jeu ----------
  let wake = null;
  async function keepAwake() { try { if ('wakeLock' in navigator && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { wake = null; } }
  function releaseAwake() { try { if (wake) wake.release(); } catch (e) { /* rien */ } wake = null; }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hush();
    else if (screen === 'game') keepAwake();
  });

  // ---------- Bouton retour d'Android ----------
  function pushState() { try { history.pushState({ mpj: screen }, ''); } catch (e) { /* rien */ } }
  window.addEventListener('popstate', () => {
    if (['game', 'end', 'parent', 'album'].includes(screen)) { closeParentIfOpen(); goHome(false); }
  });
  function closeParentIfOpen() { if (screen === 'parent') saveSettings(); }

  // ---------- Coin des parents (appui long) ----------
  function bindHold(btn) {
    let timer = null, raf = null, t0 = 0;
    const HOLD = 2000;
    const stop = () => { clearTimeout(timer); cancelAnimationFrame(raf); btn.style.setProperty('--p', 0); };
    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      t0 = performance.now();
      const tick = () => { btn.style.setProperty('--p', Math.min(1, (performance.now() - t0) / HOLD)); raf = requestAnimationFrame(tick); };
      tick();
      timer = setTimeout(() => { stop(); openParent(); }, HOLD);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, stop));
    btn.addEventListener('contextmenu', e => e.preventDefault());
  }
  $$('[data-hold]').forEach(bindHold);

  function openParent() {
    hush();
    fillParent();
    show('parent');
    pushState();
  }
  function fillParent() {
    $('#set-volume').value = settings.volume;
    $('#set-rate').value = settings.rate;
    $('#set-pitch').value = settings.pitch || 1.1;
    fillVoiceList();
    $('#set-effects').checked = settings.effects;
    $('#set-name').value = settings.name;
    renderNames();
    $('#set-countmax').value = String(settings.countMax);
    $('#set-letters').value = settings.letters;
    $('#set-limit').value = String(settings.timeLimit);
    $('#set-memlimit').value = String(settings.memLimit);
    const ml = store.get('memLock', 0);
    $('#mem-info').textContent = ml > 0 ? `Memory en pause : encore ${ml} autre(s) jeu(x)` : `Parties de memory d'affilée : ${store.get('memPlays', 0)}`;
    $('#set-home').value = settings.homeMode;
    const gl = $('#set-games'); gl.innerHTML = '';
    ORDER.forEach(id => {
      const row = el('div', 'grow');
      const lab = el('label', '', `<input type="checkbox" id="game-${id}"> ${GAMES[id].icon} ${GAMES[id].name}`);
      const cb = $('input', lab); cb.checked = !!settings.games[id];
      cb.onchange = () => { settings.games[id] = cb.checked; saveSettings(); homeIds = null; };
      const fav = el('button', 'fav', '');
      const paint = () => { const on = (settings.favs || []).includes(id); fav.textContent = on ? '⭐' : '☆'; fav.classList.toggle('on', on); fav.setAttribute('aria-label', (on ? 'Retirer des favoris : ' : 'Toujours à l\'accueil : ') + GAMES[id].name); };
      fav.onclick = () => { const fv = new Set(settings.favs || []); fv.has(id) ? fv.delete(id) : fv.add(id); settings.favs = [...fv]; saveSettings(); homeIds = null; paint(); };
      paint();
      row.append(lab, fav);
      gl.append(row);
    });
    refreshParentInfo();
  }
  function refreshParentInfo() {
    $('#voice-info').textContent = !hasTTS ? 'Voix indisponible sur ce navigateur'
      : frVoice ? `Voix : ${frVoice.name}` : 'Aucune voix française trouvée (voir l\'aide)';
    $('#count-level').textContent = `Niveau actuel : jusqu'à ${countLevel()}`;
    const ml2 = store.get('memLock', 0);
    if ($('#mem-info')) $('#mem-info').textContent = ml2 > 0 ? `Memory en pause : encore ${ml2} autre(s) jeu(x)` : `Parties de memory d'affilée : ${store.get('memPlays', 0)}`;
    $('#album-info').textContent = `Album : ${loadStickers().length} autocollants`;
    renderLevels();
    renderBilan();
    renderCries();
    const tok = ghToken();
    $('#gh-connected').hidden = !tok; $('#gh-connect').hidden = !!tok;
    if (tok) ghStatus(store.get('ghLastSync', '') ? `✓ Dernier envoi : ${store.get('ghLastSync', '')}` : 'Connecté.', true);
    const cn = store.get('configNote', null);
    $('#gh-note').textContent = cn && cn.note ? `Réglages reçus${cn.date ? ' le ' + cn.date : ''} : ${cn.note}` : '';
    freshUsage();
    const min = Math.floor(usage.sec / 60);
    let info = `Joué aujourd'hui : ${min} min`;
    if (usage.extra) info += ` · ${usage.extra > 0 ? '+' : '−'}${Math.abs(usage.extra)} min aujourd'hui`;
    if (settings.timeLimit > 0) info += ` · reste ${Math.max(0, settings.timeLimit + usage.extra - min)} min`;
    $('#usage-info').textContent = info;
    const lg = $('#usage-log'); lg.innerHTML = '';
    (usage.log || []).filter(e => e.sec >= 30).forEach(e => lg.append(el('span', 'log-chip', `${e.at} · ${Math.round(e.sec / 60)} min`)));
    if (!lg.children.length) lg.append(el('span', 'muted', 'Pas encore joué aujourd\'hui.'));
    $('#btn-less').disabled = settings.timeLimit > 0 && settings.timeLimit + usage.extra <= 0;
  }
  $('#set-volume').oninput = e => { settings.volume = +e.target.value; saveSettings(); };
  $('#set-rate').oninput = e => { settings.rate = +e.target.value; saveSettings(); };
  $('#set-pitch').oninput = e => { settings.pitch = +e.target.value; saveSettings(); };
  $('#set-pitch').onchange = () => { audio(); say('Bonjour ! Voici ma voix.'); };
  function fillVoiceList() {
    const sel = $('#set-voice'); if (!sel) return;
    const vs = frVoices();
    sel.innerHTML = '';
    const auto = el('option', '', 'Automatique (voix de femme si possible)'); auto.value = ''; sel.append(auto);
    vs.forEach((v, i) => {
      const tag = FEMALE_HINT.test(v.name + ' ' + v.voiceURI) ? ' ♀' : MALE_HINT.test(v.name + ' ' + v.voiceURI) ? ' ♂' : '';
      const o = el('option', '', `${v.name.replace(/^Google\s*/, 'Google ')}${tag}${v.localService ? '' : ' (en ligne)'}`); o.value = v.voiceURI; sel.append(o);
    });
    sel.value = settings.voiceURI && vs.some(v => v.voiceURI === settings.voiceURI) ? settings.voiceURI : '';
    $('#voice-count').textContent = vs.length <= 1 ? 'Le téléphone ne propose qu\'une seule voix française : changez-la dans les réglages Android (voir ci-dessous).' : `${vs.length} voix françaises sur ce téléphone : choisissez-en une autre dans la liste pour l'écouter.`;
  }
  $('#set-voice').onchange = e => { settings.voiceURI = e.target.value; saveSettings(); pickVoice(); refreshParentInfo(); audio(); say('Bonjour ! Voici ma voix.'); };
  $('#set-effects').onchange = e => { settings.effects = e.target.checked; saveSettings(); };
  $('#set-name').oninput = e => { settings.name = e.target.value.trim(); saveSettings(); };
  function renderNames() {
    const box = $('#names-list'); box.innerHTML = '';
    const list = nameList().filter(n => n !== (settings.name || '').trim());
    if (!list.length) { box.append(el('p', 'muted', 'Aucun autre prénom pour l\'instant.')); return; }
    list.forEach((nm, i) => {
      const chip = el('span', 'name-chip', `<b>${i + 1}</b> ${nm}`);
      const x = el('button', 'name-x', '×');
      x.setAttribute('aria-label', 'Retirer ' + nm);
      x.onclick = () => { settings.names = settings.names.filter(v => v !== nm); saveSettings(); renderNames(); };
      chip.append(x); box.append(chip);
    });
  }
  function addNames() {
    const inp = $('#set-newname');
    const have = new Set([(settings.name || '').toLowerCase(), ...settings.names.map(v => v.toLowerCase())]);
    inp.value.split(/[,;\n]/).map(v => v.trim().replace(/\s+/g, ' ')).filter(v => letterCount(v) > 0).forEach(v => {
      const nice = v.charAt(0).toUpperCase() + v.slice(1);
      if (!have.has(nice.toLowerCase()) && settings.names.length < 20) { settings.names.push(nice); have.add(nice.toLowerCase()); }
    });
    inp.value = '';
    saveSettings(); renderNames();
  }
  $('#btn-addname').onclick = addNames;
  $('#set-newname').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addNames(); } });
  $('#set-countmax').onchange = e => { settings.countMax = +e.target.value; saveSettings(); refreshParentInfo(); };
  $('#set-letters').onchange = e => { settings.letters = e.target.value; saveSettings(); };
  $('#set-home').onchange = e => { settings.homeMode = e.target.value; saveSettings(); homeIds = null; };
  $('#set-simonmode').onchange = e => { settings.simonMode = e.target.value; saveSettings(); };
  $('#set-mempeek').onchange = e => { settings.memPeek = +e.target.value; saveSettings(); };
  $('#set-memdelay').onchange = e => { settings.memDelay = e.target.value; saveSettings(); };
  $('#set-memgroup').onchange = e => { settings.memGroup = +e.target.value; saveSettings(); };
  $('#set-memlimit').onchange = e => { settings.memLimit = +e.target.value; saveSettings(); };
  $('#btn-mem-unlock').onclick = () => { store.set('memLock', 0); store.set('memPlays', 0); homeIds = null; refreshParentInfo(); };
  $('#set-limit').onchange = e => { settings.timeLimit = +e.target.value; saveSettings(); refreshParentInfo(); };
  $('#btn-test-voice').onclick = () => { audio(); sfx.good(); say(settings.name ? `Bonjour ${settings.name} ! Où est la carotte ?` : 'Bonjour ! Où est la carotte ?'); };
  $('#btn-count-reset').onclick = () => { store.set('countLevel', 5); refreshParentInfo(); };
  // enregistrement des cris au micro
  let recording = null;
  function renderCries() {
    const box = $('#cries'); if (!box) return;
    box.innerHTML = '';
    ANIMALS.forEach(an => {
      const has = !!store.get(criKey(an.n), null);
      const row = el('div', 'row cry-row');
      row.append(el('span', '', `${an.e} ${cap(an.n)} ${has ? '<small class="rec-ok">(votre enregistrement)</small>' : ''}`));
      const btns = el('span', 'tb');
      const play = el('button', 'pill-text', '▶'); play.setAttribute('aria-label', 'Écouter'); play.onclick = () => { audio(); playCry(an); };
      const rec = el('button', 'pill-text rec', recording && recording.n === an.n ? '■ Stop' : '● Enreg.');
      rec.onclick = () => toggleRecord(an, rec);
      const imp = el('button', 'pill-text', '📁'); imp.setAttribute('aria-label', 'Importer un fichier son');
      imp.onclick = () => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'audio/*';
        inp.onchange = () => {
          const file = inp.files && inp.files[0]; if (!file) return;
          const msg = $('#cry-msg');
          if (file.size > 700 * 1024) { msg.textContent = 'Ce fichier est trop gros (700 Ko maximum). Choisissez un son court, de quelques secondes.'; return; }
          const fr = new FileReader();
          fr.onload = () => {
            try { localStorage.setItem('mpj.' + criKey(an.n), JSON.stringify(fr.result)); msg.textContent = `Son importé pour ${an.n}.`; audio(); playCry(an); }
            catch (e) { msg.textContent = 'Plus de place pour ce son. Effacez un autre cri (✕) ou choisissez un fichier plus court.'; }
            renderCries();
          };
          fr.readAsDataURL(file);
        };
        inp.click();
      };
      btns.append(play, rec, imp);
      if (has) { const del = el('button', 'pill-text', '✕'); del.setAttribute('aria-label', 'Revenir au cri de l\'appli'); del.onclick = () => { try { localStorage.removeItem('mpj.' + criKey(an.n)); } catch (e) { /* rien */ } renderCries(); }; btns.append(del); }
      row.append(btns);
      box.append(row);
    });
  }
  async function toggleRecord(an, btn) {
    if (recording) { recording.stop(); return; }
    const msg = $('#cry-msg');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const chunks = [];
      mr.ondataavailable = e => chunks.push(e.data);
      mr.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        clearTimeout(mr._t); recording = null;
        const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
        const fr = new FileReader();
        fr.onload = () => {
          try { localStorage.setItem('mpj.' + criKey(an.n), JSON.stringify(fr.result)); msg.textContent = `Enregistré : ${an.n}.`; }
          catch (e) { msg.textContent = 'Plus de place pour enregistrer. Effacez un autre cri (✕) et réessayez.'; }
          renderCries();
        };
        fr.readAsDataURL(blob);
      };
      recording = { n: an.n, stop: () => mr.state !== 'inactive' && mr.stop() };
      mr.start();
      mr._t = setTimeout(() => recording && recording.stop(), 4000);
      msg.textContent = `Enregistrement du cri ${an.n === 'la vache' ? 'de la vache' : 'de ' + an.n}… (4 secondes maximum, touchez « Stop » pour finir)`;
      renderCries();
    } catch (e) {
      msg.textContent = 'Le micro n\'est pas disponible. Autorisez le micro pour ce site dans Chrome, puis réessayez.';
    }
  }
  $('#btn-gh-save').onclick = async () => {
    const v = $('#gh-token').value.trim();
    if (!v) { ghStatus('Collez d\'abord le jeton.', false); return; }
    store.set('ghToken', v); $('#gh-token').value = '';
    ghStatus('Vérification…');
    try { await ghGet('data.json'); } catch (e) { store.set('ghToken', ''); ghStatus(e.message === 'auth' ? 'Jeton refusé : vérifiez le dépôt mon-petit-jeu-data et l\'accès « Contents : Read and write ».' : 'Impossible de joindre GitHub. Vérifiez le réseau et que le dépôt mon-petit-jeu-data existe.', false); return; }
    fillParent(); await syncNow(true); pullConfig(false);
  };
  $('#btn-gh-sync').onclick = async () => { await syncNow(true); pullConfig(false); };
  $('#btn-gh-restore').onclick = e => restoreFromGitHub(e.target);
  $('#btn-gh-off').onclick = () => { store.set('ghToken', ''); fillParent(); ghStatus('Déconnecté. Les données restent sur le téléphone.'); };
  setTimeout(() => { pullConfig(false); scheduleSync(8000); }, 1500);

  $('#btn-bilan-reset').onclick = e => {
    if (e.target.dataset.armed !== '1') { e.target.dataset.armed = '1'; e.target.textContent = 'Toucher encore'; setTimeout(() => { e.target.dataset.armed = ''; e.target.textContent = 'Effacer le bilan'; }, 3000); return; }
    store.set('stats', {}); e.target.dataset.armed = ''; e.target.textContent = 'Effacer le bilan'; renderBilan();
  };
  // rubriques repliables, état retenu
  $$('#parent details.pgroup').forEach(d => {
    const k = 'open.' + d.dataset.k;
    d.open = !!store.get(k, false);
    d.addEventListener('toggle', () => store.set(k, d.open));
  });

  function renderLevels() {
    $('#set-mempeek').value = String(settings.memPeek);
    $('#set-simonmode').value = settings.simonMode;
    $('#set-memdelay').value = settings.memDelay;
    $('#set-memgroup').value = String(settings.memGroup);
    const box = $('#set-levels'); if (!box) return;
    box.innerHTML = '';
    SUB_ORDER.filter(id => LEVEL_CFG[id]).forEach(id => {
      const c = LEVEL_CFG[id];
      const row = el('label', 'row lvl-row');
      row.setAttribute('for', 'lvl-' + id);
      row.append(el('span', '', `${GAMES[id].icon} ${GAMES[id].name}${c.key ? ' <small>(monte seul)</small>' : ''}`));
      const sel = el('select');
      sel.id = 'lvl-' + id;
      c.opts.forEach((o, i) => { const op = el('option', '', `${i + 1}. ${o}`); op.value = i; sel.append(op); });
      sel.value = lvl(id);
      sel.onchange = () => setLvl(id, +sel.value);
      row.append(sel);
      box.append(row);
    });
  }
  $('#btn-extra').onclick = () => { freshUsage(); usage.extra += 10; store.set('usage', usage); refreshParentInfo(); };
  $('#btn-reset-time').onclick = e => {
    if (e.target.dataset.armed !== '1') { e.target.dataset.armed = '1'; e.target.textContent = 'Toucher encore'; setTimeout(() => { e.target.dataset.armed = ''; e.target.textContent = 'Remettre à zéro'; }, 3000); return; }
    usage = { day: dayKey(), sec: 0, extra: 0 }; store.set('usage', usage); e.target.dataset.armed = ''; e.target.textContent = 'Remettre à zéro'; refreshParentInfo();
  };
  $('#btn-less').onclick = () => { freshUsage(); usage.extra = Math.max(-settings.timeLimit, usage.extra - 10); store.set('usage', usage); refreshParentInfo(); };
  $('#btn-parent-close').onclick = () => { saveSettings(); goHome(false); };

  // ---------- Boutons ----------
  $('#btn-start').onclick = () => {
    audio(); sfx.good(); pickVoice(); pickHome();
    if (limitReached()) { goRest(); return; }
    buildHome(); updateAlbumBadge(); show('home');
    say(settings.name ? `Bonjour ${settings.name} ! Choisis un jeu !` : 'Bonjour ! Choisis un jeu !');
  };
  $('#btn-home').onclick = () => { sfx.tap(); goHome(); };
  $('#btn-repeat').onclick = repeat;
  $('#btn-again').onclick = () => { sfx.tap(); startGame(G.id); };
  $('#btn-album').onclick = () => { sfx.tap(); openAlbum(); };
  $('#btn-end-album').onclick = () => { sfx.tap(); openAlbum(); };
  $('#btn-album-home').onclick = () => { sfx.tap(); goHome(); };
  $('#btn-rest-album').onclick = () => { sfx.tap(); openAlbum(); };
  let resetArmed = 0;
  $('#btn-album-reset').onclick = e => {
    if (Date.now() - resetArmed > 3000) { resetArmed = Date.now(); e.target.textContent = 'Toucher encore pour vider'; setTimeout(() => { e.target.textContent = "Vider l'album"; }, 3000); return; }
    saveStickers([]); store.set('albumWelcome', false); resetArmed = 0; e.target.textContent = "Vider l'album"; refreshParentInfo();
  };
  $('#btn-next').onclick = () => { sfx.tap(); startGame(G.id, { next: true, harder: !!G.leveledUp, nameIdx: G.id === 'prenom' ? (G.nameIdx ?? -1) + 1 : undefined }); };
  $('#btn-end-home').onclick = () => { sfx.tap(); goHome(); };

  // ---------- Hors connexion ----------
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claude|claudeusercontent/.test(location.hostname)) {
    window.addEventListener('load', () => { 
      const had = !!navigator.serviceWorker.controller;      // première installation : rien à recharger
      let fresh = false;
      const calm = () => ['start', 'home', 'end', 'rest'].includes(screen);
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!had) return;
        if (screen === 'start') location.reload(); else fresh = true;
      });
      navigator.serviceWorker.register('sw.js').then(reg => {
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) reg.update().catch(() => {});
          else if (fresh && calm()) location.reload();       // appli mise de côté : la nouvelle version sera prête au retour
        });
      }).catch(() => {});
    });
  }
})();
