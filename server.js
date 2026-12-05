// Labirinto Maledetto v6 - cooperativo, turni, PX, dungeon multilivello, classi, boss, autenticazione. Solo Node.js.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const PORT = process.env.PORT || 3000, PASS = process.env.GAME_PASSWORD || '', TRUST_PROXY = process.env.TRUST_PROXY === '1', PROF = 2, MAXHP = 24, BAG = 20;
let N = 31, C = 15, SP = [], REF = [], depth = 1;
const XPT = [0, 60, 170, 350, 620, 1000, 1500, 2150, 3000, 4100, 5500, 7300]; // PX per livello (max 12)
const TOUGH = .8; // intensità della difficoltà adattiva
const rnd = n => Math.floor(Math.random() * n), rr = (a, b) => a + rnd(b - a + 1), d20 = () => 1 + rnd(20), pick = a => a[rnd(a.length)];
const wpick = (ks, wf) => { let t = 0; const w = ks.map(k => { const x = wf(k); t += x; return x; }); let r = Math.random() * t; for (let i = 0; i < ks.length; i++) if ((r -= w[i]) <= 0) return ks[i]; return ks[ks.length - 1]; };
// q = qualità dell'oggetto, w = frequenza. Gli oggetti potenti sono rari ai livelli bassi del dungeon.
const ITEMS = {
  pugni:{n:'Pugni nudi',e:'👊',t:'weapon',b:0,min:1,max:3}, mestolo:{n:'Mestolo del cuoco',e:'🥄',t:'weapon',b:1,min:2,max:4,q:0},
  spada:{n:'Spada arrugginita',e:'🗡️',t:'weapon',b:2,min:3,max:6,q:1}, ascia:{n:'Ascia insanguinata',e:'🪓',t:'weapon',b:1,min:4,max:8,q:2},
  pentola:{n:'Pentola-elmo',e:'🍲',t:'head',a:1,q:0}, elmo:{n:'Elmo con le corna',e:'⛑️',t:'head',a:2,q:1},
  cuoio:{n:'Giubbotto di cuoio',e:'🧥',t:'body',a:1,q:0}, piastre:{n:'Corazza a piastre',e:'🦺',t:'body',a:3,q:2},
  coperchio:{n:'Coperchio-scudo',e:'🥘',t:'shield',a:1,q:0}, scudo:{n:'Scudo di quercia',e:'🛡️',t:'shield',a:2,q:1},
  pozL:{n:'Pozione ferite leggere',e:'🧪',t:'potion',tier:1,heal:[6,10],q:0,w:3.5,d:'Cura 6-10 PV (+livello)'},
  pozM:{n:'Pozione ferite medie',e:'⚗️',t:'potion',tier:2,heal:[14,20],q:1,w:1.5,d:'Cura 14-20 PV (+livello)'},
  pozC:{n:'Pozione ferite critiche',e:'🏺',t:'potion',tier:3,heal:[26,36],cure:1,q:2,w:.6,d:'Cura 26-36 PV (+livello) e le ferite'},
  benda:{n:'Benda',e:'🩹',t:'bandage',q:0,w:2.2,d:'Cura tutte le ferite'},
  // --- oggetti magici (m:1) ---
  daga:{n:'Daga Vampirica',e:'🦇',t:'weapon',b:3,min:2,max:5,ls:2,m:1,q:3,d:'Ruba 2 PV a ogni colpo'}, martello:{n:'Martello del Tuono',e:'🔨',t:'weapon',b:2,min:5,max:10,stun:.3,m:1,q:4,d:'30% di stordire il mostro'},
  spadafiamma:{n:'Spada Fiammeggiante',e:'🔥',t:'weapon',b:3,min:4,max:9,m:1,q:4},
  elmomith:{n:'Elmo di Mithril',e:'👑',t:'head',a:3,m:1,q:4}, drago:{n:'Corazza di Drago',e:'🐲',t:'body',a:5,m:1,q:5}, aegis:{n:'Scudo Aegis',e:'🔰',t:'shield',a:4,m:1,q:4},
  vita:{n:'Amuleto della Vita',e:'💎',t:'charm',hp:10,m:1,q:3,d:'+10 PV massimi'}, rigen:{n:'Anello di Rigenerazione',e:'💍',t:'charm',regen:1,m:1,q:3,d:'+1 PV ogni 2s e a ogni round'},
  fortuna:{n:'Trifoglio Fortunato',e:'🍀',t:'charm',hit:2,ac:1,m:1,q:3,d:'+2 colpire, +1 CA'}, purif:{n:'Talismano Purificante',e:'🧿',t:'charm',immune:1,m:1,q:3,d:'Immune a ferite e veleni'},
  vento:{n:'Stivali del Vento',e:'🥾',t:'charm',speed:1,flee:4,m:1,q:3,d:'Più veloce, fuga +4'},
  elisir:{n:'Elisir di Vita',e:'🍷',t:'potion',tier:3,heal:[30,40],cure:1,m:1,q:4,d:'Cura 30-40 PV e le ferite'}, bomba:{n:'Bomba Incendiaria',e:'💣',t:'bomb',dmg:[9,14],m:1,q:3,w:.7,d:'9-14 danni, sempre a segno (azione di scontro)'} };
Object.assign(ITEMS, {
  // armi: bastoni (Mago, Chierica), pugnali e stocchi (Ladro), mazze (Chierica, Guerriero)
  bastone:{n:'Bastone di quercia',e:'🪄',t:'weapon',b:1,min:1,max:4,q:0,kd:'bastone'}, bastonecristallo:{n:'Bastone di cristallo',e:'💠',t:'weapon',b:1,min:2,max:5,spw:1,q:2,kd:'bastone',d:'Potenzia magie e cure (+1)'},
  bastonearcano:{n:'Bastone Arcano',e:'🌠',t:'weapon',b:2,min:3,max:7,spw:3,m:1,q:4,kd:'bastone',d:'Potenzia magie e cure (+3)'},
  pugnale:{n:'Pugnale',e:'🔪',t:'weapon',b:2,min:2,max:4,q:0,kd:'pugnale'}, lama:{n:'Stocco',e:'🤺',t:'weapon',b:3,min:2,max:5,q:1,kd:'lama'},
  kris:{n:'Kris Avvelenato',e:'🐍',t:'weapon',b:3,min:3,max:6,pois:1,m:1,q:3,kd:'pugnale',d:'35% di avvelenare il mostro'},
  mazza:{n:'Mazza ferrata',e:'🏏',t:'weapon',b:1,min:3,max:6,q:1,kd:'mazza'}, mazzasacra:{n:'Mazza Sacra',e:'⚜️',t:'weapon',b:2,min:3,max:7,spw:2,m:1,q:3,kd:'mazza',d:'Potenzia magie e cure (+2)'},
  // equipaggiamento base di ogni classe (non si trova nel dungeon e non cade a terra alla morte)
  spadino:{n:"Spada d'addestramento",e:'🗡️',t:'weapon',b:1,min:2,max:4,st:1,kd:'spada',d:'Equipaggiamento base'}, bastonenodoso:{n:'Bastone nodoso',e:'🦯',t:'weapon',b:1,min:1,max:3,st:1,kd:'bastone',d:'Equipaggiamento base'},
  coltello:{n:'Coltello affilato',e:'🔪',t:'weapon',b:1,min:2,max:3,st:1,kd:'pugnale',d:'Equipaggiamento base'}, mazzalegno:{n:'Mazza di legno',e:'🏑',t:'weapon',b:1,min:2,max:4,st:1,kd:'mazza',d:'Equipaggiamento base'},
  // armature: stoffa (Mago), leggere (Ladro), medie (Chierica), pesanti (Guerriero)
  tunica:{n:'Tunica logora',e:'👕',t:'body',a:1,q:0,kd:'cloth'}, veste:{n:'Veste ricamata',e:'🥼',t:'body',a:1,spw:1,q:1,kd:'cloth',d:'Potenzia magie e cure (+1)'},
  robaarcana:{n:'Veste Arcana',e:'👘',t:'body',a:2,spw:2,m:1,q:3,kd:'cloth',d:'Potenzia magie e cure (+2)'},
  cuoiobor:{n:'Cuoio borchiato',e:'🥋',t:'body',a:2,q:1,kd:'light'}, mantello:{n:"Mantello d'ombra",e:'🧣',t:'body',a:2,speed:1,m:1,q:3,kd:'light',d:'Ti rende più rapido'},
  maglia:{n:'Cotta di maglia',e:'⛓️',t:'body',a:2,q:1,kd:'medium'}, scaglie:{n:'Corazza a scaglie',e:'🎽',t:'body',a:3,q:2,kd:'medium'},
  paramenti:{n:'Paramenti Sacri',e:'🕊️',t:'body',a:3,spw:2,m:1,q:3,kd:'medium',only:[3],d:'Solo Chierica · potenzia magie e cure (+2)'},
  cappello:{n:'Cappello a punta',e:'🎩',t:'head',a:0,spw:1,q:0,kd:'cloth',d:'Potenzia magie e cure (+1)'}, cappuccio:{n:'Cappuccio di cuoio',e:'🧢',t:'head',a:1,q:0,kd:'light'},
  cuffia:{n:'Cuffia di maglia',e:'🪖',t:'head',a:1,q:1,kd:'medium'}, diadema:{n:'Diadema Arcano',e:'🔱',t:'head',a:1,spw:2,m:1,q:3,kd:'cloth',d:'Potenzia magie e cure (+2)'},
  turbante:{n:'Turbante da mago',e:'🧕',t:'head',a:1,q:1,kd:'cloth'}, seta:{n:'Tunica di seta',e:'🧵',t:'body',a:2,spw:1,q:2,kd:'cloth',d:'Potenzia magie e cure (+1)'},
  gladio:{n:'Gladio',e:'⚔️',t:'weapon',b:3,min:3,max:6,q:2,kd:'lama'}, lamaombra:{n:"Lama d'Ombra",e:'🌑',t:'weapon',b:4,min:3,max:7,m:1,q:4,kd:'lama',d:'+4 colpire'},
  // talismani esclusivi di classe
  grimorio:{n:'Grimorio Arcano',e:'📖',t:'charm',spw:3,m:1,q:3,only:[1],d:'Solo Mago · potenzia le magie (+3)'}, simbolo:{n:'Simbolo Sacro',e:'📿',t:'charm',spw:3,hp:4,m:1,q:3,only:[3],d:'Solo Chierica · potenzia le cure (+3), +4 PV'},
  guanti:{n:'Guanti del Ladro',e:'🧤',t:'charm',hit:2,flee:3,m:1,q:3,only:[2],d:'Solo Ladro · +2 colpire, fuga +3'}, torque:{n:'Collare del Guerriero',e:'🏅',t:'charm',hp:8,ac:1,m:1,q:3,only:[0],d:'Solo Guerriero · +8 PV, +1 CA'} });
const KD = { mestolo:'mazza', spada:'spada', ascia:'ascia', martello:'mazza', spadafiamma:'spada', daga:'pugnale', pentola:'light', elmo:'heavy', elmomith:'heavy', cuoio:'light', piastre:'heavy', drago:'heavy', coperchio:'shield', scudo:'shield', aegis:'shield' };
for (const k in KD) ITEMS[k].kd = KD[k]; ITEMS.piastre.a = 4;
const MAGIC = Object.keys(ITEMS).filter(k => ITEMS[k].m);
const WT = { mestolo:1, spada:2, ascia:3, pentola:1, elmo:2, cuoio:2, piastre:7, coperchio:1, scudo:3, daga:1, martello:4, spadafiamma:2, elmomith:1, drago:5, aegis:3, bastone:1, bastonecristallo:1, bastonearcano:1, pugnale:1, lama:1, kris:1, mazza:3, mazzasacra:3, spadino:1, bastonenodoso:1, coltello:1, mazzalegno:2, tunica:0, veste:0, turbante:0, seta:1, gladio:2, lamaombra:2, robaarcana:1, cuoiobor:3, mantello:1, maglia:4, scaglie:5, paramenti:3, cappello:0, cappuccio:0, cuffia:1, diadema:0 }; // peso: rallenta chi lo indossa
for (const k in WT) ITEMS[k].wt = WT[k];
const dq = (q, d) => Math.pow(.55, Math.max(0, q - (d - 1)));
// Cosa può usare ogni classe (tipologie di arma, peso dell'armatura, scudi). Gli oggetti con `only` sono esclusivi di una classe.
const ALLOW = [ ['spada','lama','ascia','mazza','pugnale','cloth','light','medium','heavy','shield'], ['bastone','pugnale','cloth'], ['pugnale','lama','cloth','light'], ['mazza','bastone','cloth','light','medium','shield'] ];
const START = ['spadino', 'bastonenodoso', 'coltello', 'mazzalegno'];
const canUse = (cls, k) => { const i = ITEMS[k]; return !!i && (!i.only || i.only.includes(cls)) && (!i.kd || ALLOW[cls].includes(i.kd)); };
const present = () => [...new Set(Object.values(players).map(p => p.cls))];
const pickFocus = f => f !== undefined ? f : (present().length && Math.random() < .6 ? pick(present()) : rnd(4)); // ogni estrazione "guarda" a una classe: il bottino si distribuisce su tutte
const cw = (k, f) => { const i = ITEMS[k]; return (i.kd || i.only) ? (canUse(f, k) ? 1 : .04) : 1; };
const lootPick = (d, f, focus) => { const fc = pickFocus(focus); return wpick(Object.keys(ITEMS).filter(k => ITEMS[k].q !== undefined && ITEMS[k].q <= d + 1 && !ITEMS[k].st && (!f || f(ITEMS[k]))), k => dq(ITEMS[k].q, d) * (ITEMS[k].w || 1) * cw(k, fc)); };
const magicPick = (d, ex, focus) => { const fc = pickFocus(focus); return wpick(MAGIC.filter(k => !(ex || []).includes(k)), k => Math.pow(.6, Math.max(0, ITEMS[k].q - (d + 1))) * cw(k, fc)); };
const potPick = d => lootPick(d, i => i.t === 'potion' && !i.m);
const MON = {
  rat:{e:'🐀',n:'Ratto gigante',hp:4,ac:10,atk:1,min:1,max:2,t:300,xp:5}, kobold:{e:'🦎',n:'Coboldo',hp:6,ac:12,atk:2,min:1,max:3,t:420,xp:8},
  goblin:{e:'👺',n:'Goblin',hp:8,ac:13,atk:2,min:1,max:4,t:400,xp:10}, skeleton:{e:'💀',n:'Scheletro',hp:10,ac:13,atk:2,min:2,max:4,t:650,xp:16},
  ghoul:{e:'🧟',n:'Zombie',hp:14,ac:12,atk:3,min:2,max:5,t:1000,xp:26}, spider:{e:'🕷️',n:'Ragno gigante',hp:12,ac:13,atk:3,min:1,max:4,t:280,w:'veleno',xp:32},
  ghost:{e:'👻',n:'Spettro',hp:12,ac:12,atk:3,min:2,max:4,t:600,w:'stordito',xp:32}, worg:{e:'🐺',n:'Worg',hp:14,ac:13,atk:3,min:2,max:5,t:260,w:'gamba',xp:38},
  minotaur:{e:'🐂',n:'Minotauro',hp:26,ac:13,atk:4,min:3,max:7,t:480,w:'emorragia',xp:80}, ogre:{e:'👹',n:'Orco guardiano',hp:24,ac:12,atk:3,min:4,max:8,t:800,w:'braccio',xp:100},
  troll:{e:'🧌',n:'Troll',hp:34,ac:14,atk:5,min:4,max:9,t:700,w:'emorragia',xp:120}, vampire:{e:'🧛',n:'Vampiro',hp:30,ac:14,atk:5,min:3,max:7,t:380,w:'veleno',xp:130},
  // boss minori (stanze dei boss)
  kinggob:{e:'🤴',n:'Re dei Goblin',hp:34,ac:14,atk:4,min:3,max:7,t:650,w:'stordito',xp:120,boss:1}, necro:{e:'🧙',n:'Negromante',hp:44,ac:14,atk:5,min:3,max:8,t:650,w:'veleno',xp:200,boss:1},
  wyvern:{e:'🐲',n:'Viverna',hp:56,ac:15,atk:6,min:4,max:9,t:420,w:'veleno',xp:300,boss:1}, vamplord:{e:'🦇',n:'Conte Vampiro',hp:70,ac:16,atk:7,min:5,max:10,t:380,w:'emorragia',xp:450,boss:1},
  cyclops:{e:'👁️',n:'Ciclope',hp:90,ac:17,atk:8,min:6,max:12,t:800,w:'braccio',xp:650,boss:1},
  // boss del dungeon (al centro, a guardia di scala e tesoro)
  orcking:{e:'👹',n:'Re degli Orchi',hp:70,ac:14,atk:5,min:4,max:9,t:750,w:'braccio',xp:300,boss:1}, dragon:{e:'🐉',n:'Drago Giovane',hp:100,ac:16,atk:7,min:5,max:11,t:550,w:'emorragia',xp:500,boss:1},
  demon:{e:'👿',n:'Signore dei Demoni',hp:130,ac:17,atk:8,min:6,max:12,t:500,w:'veleno',xp:800,boss:1}, lich:{e:'☠️',n:'Re Lich',hp:160,ac:18,atk:9,min:7,max:14,t:650,w:'stordito',xp:1100,boss:1},
  titan:{e:'🗿',n:'Titano',hp:200,ac:19,atk:10,min:8,max:16,t:900,w:'gamba',xp:1500,boss:1} };
const MINORK = ['kinggob','necro','wyvern','vamplord','cyclops'], MAINK = ['orcking','dragon','demon','lich','titan'];
// Classi: 4 poteri a livello 2, 4, 6, 8. cd = round di ricarica. I valori crescono col livello (L).
const CLASSES = [
  { n:'Guerriero', e:'⚔️', hp:4, pw:[
    {k:'forte',n:'Colpo Forte',e:'💥',lvl:2,cd:2,d:'Attacco con +1 a colpire e danni ×1,5'},
    {k:'guardia',n:'Guardia Ferrea',e:'🛡️',lvl:4,cd:3,d:'+4 CA per 3 round'},
    {k:'provoca',n:'Provocazione',e:'😤',lvl:6,cd:4,d:'Il mostro attacca solo te per 2 round; +3 CA'},
    {k:'furia',n:'Furia',e:'🌪️',lvl:8,cd:4,d:'Due attacchi in un round, +1 a colpire'}] },
  { n:'Mago', e:'🔮', hp:-2, pw:[
    {k:'dardo',n:'Dardo Magico',e:'✨',lvl:2,cd:1,d:'Danni sempre a segno: 3-6 + metà livello'},
    {k:'gelido',n:'Raggio Gelido',e:'❄️',lvl:4,cd:3,d:'Danni 5-9 + metà livello; il mostro ha -3 a colpire per 2 round'},
    {k:'palla',n:'Palla di Fuoco',e:'🔥',lvl:6,cd:3,d:'Danni sempre a segno: 10-16 + livello'},
    {k:'tempesta',n:'Tempesta Arcana',e:'⛈️',lvl:8,cd:5,d:'Danni 14-22 + livello; stordisce il mostro (non i boss)'}] },
  { n:'Ladro', e:'🗡️', hp:0, pw:[
    {k:'furtivo',n:'Colpo Furtivo',e:'🥷',lvl:2,cd:2,d:'Attacco con vantaggio (2 dadi) e +2-4 danni + metà livello'},
    {k:'veleno',n:'Lama Avvelenata',e:'☠️',lvl:4,cd:3,d:'Il mostro perde PV a ogni round per 3 round'},
    {k:'schiva',n:'Finta',e:'💨',lvl:6,cd:3,d:'Eviti ogni attacco di questo round e colpisci con +2'},
    {k:'assassinio',n:'Assassinio',e:'💀',lvl:8,cd:5,d:'Colpo critico automatico: danni ×2,5'}] },
  { n:'Chierica', e:'✝️', hp:2, pw:[
    {k:'cura',n:'Cura Leggera',e:'💖',lvl:2,cd:2,d:"Cura l'alleato più ferito: 6-9 + metà livello"},
    {k:'bene',n:'Benedizione',e:'🙏',lvl:4,cd:4,d:'Tutti: +2 colpire e +1 CA per 3 round'},
    {k:'cura2',n:'Cura Maggiore',e:'💗',lvl:6,cd:4,d:"Cura l'alleato più ferito: 14-20 + livello"},
    {k:'luce',n:'Luce Sacra',e:'🌟',lvl:8,cd:6,d:'Cura tutti (8-12 + livello), toglie le ferite, danneggia il mostro'}] }];
const WOUND = { stordito:'😵 Stordito (-2 colpire)', emorragia:'🩸 Emorragia (-1 PV/round)', veleno:'☠️ Veleno (-1 PV/round)', braccio:'💪 Braccio ferito (-2 colpire)', gamba:'🦵 Gamba ferita (fuga -5, lento)' };
const BLEED = w => w === 'emorragia' || w === 'veleno', ELITE = ['minotaur','troll','vampire','ogre'];
const TIERS = [['rat','rat','kobold','kobold','goblin'], ['goblin','skeleton','skeleton','ghoul','ghost','spider'], ['ghoul','ghost','spider','worg','worg','minotaur'], ['worg','minotaur','troll','vampire','ghoul'], ['minotaur','troll','troll','vampire','vampire']];
const zoneOf = (x, y) => { const d = Math.max(Math.abs(x-C), Math.abs(y-C)); return d >= .35*N ? 0 : d >= .2*N ? 1 : 2; };
const pool = (x, y) => TIERS[Math.min(4, zoneOf(x, y) + depth - 1)];
const BASE = { ac: 0, atk: 0, dmg: 2.5, hp: 24 }, expd = () => BASE; // parametri di un eroe appena nato: i mostri crescono con lo scarto da questi valori, in più la profondità del dungeon li rafforza
let world, players = {}, clients = {}, combats = {}, log = [], logId = 0, uid = 0;
const say = t => { log.push({ i: ++logId, t }); if (log.length > 6) log.shift(); };
const clog = (c, t) => { c.log.push(t); if (c.log.length > 14) c.log.shift(); };
const inRef = (x, y) => world.ref.has(x + ',' + y), ref = (x, y) => REF.findIndex(([a,b]) => Math.abs(a-x) <= 1 && Math.abs(b-y) <= 1);
const open = (x, y) => x >= 0 && y >= 0 && x < N && y < N && !world.g[y][x];
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y), monAt = (x, y) => world.mons.find(m => m.x === x && m.y === y);
const floor = () => { const r = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!world.g[y][x]) r.push([x, y]); return r; };
const eqs = p => Object.values(p.eq).filter(Boolean).map(k => ITEMS[k]), sum = (p, f) => eqs(p).reduce((s, i) => s + (i[f] || 0), 0);
const bf = (p, f) => p.buff && p.buff.left > 0 ? p.buff[f] : 0;
const acOf = p => 10 + sum(p, 'a') + sum(p, 'ac') + Math.floor((p.lvl - 1) / 2) + bf(p, 'ac');
const pen = p => (p.wounds.includes('stordito') ? 2 : 0) + (p.wounds.includes('braccio') ? 2 : 0);
const atkBonus = p => PROF + Math.floor(p.lvl / 2) + sum(p, 'b') + sum(p, 'hit') + bf(p, 'hit') - pen(p);
const avgDmg = p => { const w = ITEMS[p.eq.weapon]; return (w.min + w.max) / 2; };
const recalc = p => { p.max = MAXHP + CLASSES[p.cls].hp + 4 * (p.lvl - 1) + sum(p, 'hp'); if (p.hp > p.max) p.hp = p.max; };
const addItem = (x, y, k) => world.items.push({ id: ++world.id, x, y, k });
const grab = (arr, f) => { const c = f ? arr.filter(f) : arr; if (!c.length) return null; const q = pick(c); arr.splice(arr.indexOf(q), 1); return q; };
function addMon(k, x, y, lock) { const B = MON[k], s = B.boss ? 0 : depth - 1, hp = Math.ceil(B.hp * (1 + .2 * s));
  const m = { id: ++world.id, k, x, y, hp, mx: hp, ac: B.ac + s, atk: B.atk + s, dmin: B.min + s, dmax: B.max + s, last: 0, lx: lock && lock.x, ly: lock && lock.y, lr: lock ? lock.r : null };
  m.b = { hp, ac: m.ac, atk: m.atk, dmin: m.dmin, dmax: m.dmax }; world.mons.push(m); return m; }
const nm = m => (m.champ ? 'Campione ' : '') + MON[m.k].n;
function retune(c) { // difficoltà adattiva: calcolata sui partecipanti allo scontro e sul livello del dungeon
  const m = c.m, B = m.b, ps = c.pids.map(i => players[i]).filter(p => p && p.alive); if (!ps.length) return;
  const comp = f => { const v = ps.map(f); return .6 * v.reduce((a, b) => a + b, 0) / v.length + .4 * Math.min(...v); }, E = expd(depth);
  const t = { ac: comp(p => acOf(p) - 10), atk: comp(p => atkBonus(p) - 2), dmg: comp(avgDmg), hp: comp(p => p.max) };
  m.atk = B.atk + Math.round(.85 * TOUGH * Math.max(-2, t.ac - E.ac)); m.ac = B.ac + Math.round(.9 * TOUGH * Math.max(-2, t.atk - E.atk));
  const hm = Math.max(.8, 1 + ((t.dmg / E.dmg) ** .8 - 1) * TOUGH) * (1 + .3 * (ps.length - 1)), dm = Math.max(.8, 1 + .6 * TOUGH * (t.hp / E.hp - 1)), ratio = m.hp / m.mx, ch = m.champ ? 1 : 0;
  m.mx = Math.ceil(B.hp * hm * (ch ? 1.4 : 1)); m.hp = Math.max(1, Math.round(ratio * m.mx));
  m.dmin = Math.max(1, Math.round(B.dmin * dm)) + ch; m.dmax = Math.max(m.dmin, Math.round(B.dmax * dm)) + ch; if (ch) { m.atk += 2; m.ac += 1; }
  m.xm = hm * (ch ? 1.5 : 1); }
function giveXp(p, xp, topLvl) { xp = Math.round(xp * (1 + Math.min(.8, .12 * Math.max(0, topLvl - p.lvl)))); p.xp += xp; // chi è indietro recupera più in fretta
  while (p.lvl < XPT.length && p.xp >= XPT[p.lvl]) { p.lvl++; recalc(p); p.hp = Math.min(p.max, p.hp + 4); say(`⭐ ${p.name} sale al livello ${p.lvl}! (+4 PV${p.lvl % 2 ? ', +1 difesa' : ', +1 colpire'})`); } return xp; }

function newWorld() {
  N = [31, 43, 55][Math.min(depth, 3) - 1]; C = (N - 1) / 2; SP = [[C,0],[N-1,C],[C,N-1],[0,C]];
  let a = Math.floor(N * .23); if (a % 2 === 0) a++; const b = N - 1 - a;
  REF = [[a,a],[b,a],[a,b],[b,b],[a,C],[b,C]].slice(0, Math.max(2, 8 - 2 * depth));
  const g = Array.from({ length: N }, () => Array(N).fill(1)), st = [[1,1]]; g[1][1] = 0;
  while (st.length) { const [x, y] = st[st.length-1];
    const nb = [[2,0],[-2,0],[0,2],[0,-2]].map(([p,q]) => [x+p,y+q,p/2,q/2]).filter(([p,q]) => p>0&&q>0&&p<N-1&&q<N-1&&g[q][p]);
    if (!nb.length) { st.pop(); continue; } const [p,q,hx,hy] = pick(nb); g[y+hy][x+hx] = 0; g[q][p] = 0; st.push([p,q]); }
  for (let i = 0; i < Math.round(N * 1.6); i++) { const x = 1+rnd(N-2), y = 1+rnd(N-2); if (g[y][x] && x%2 !== y%2) g[y][x] = 0; }
  for (let y = C-2; y <= C+2; y++) for (let x = C-2; x <= C+2; x++) g[y][x] = 0;
  const carve = (cx, cy, h, set) => { for (let y = cy-h; y <= cy+h; y++) for (let x = cx-h; x <= cx+h; x++) { g[y][x] = 0; set.add(x+','+y); } };
  const rs = new Set(), used = REF.map(([x,y]) => [x, y, 1]); REF.forEach(([x,y]) => carve(x, y, 1, rs));
  const rooms = (half, count) => { const out = []; for (let t = 0; out.length < count && t < 800; t++) { const x = 3 + 2 * rnd(Math.floor((N - 6) / 2)), y = 3 + 2 * rnd(Math.floor((N - 6) / 2));
    if (Math.max(Math.abs(x-C), Math.abs(y-C)) < 6 || !SP.every(([p,q]) => Math.abs(p-x)+Math.abs(q-y) >= 8) || !used.every(([p,q,h]) => Math.max(Math.abs(p-x), Math.abs(q-y)) >= h + half + 2)) continue; out.push([x, y]); used.push([x, y, half]); } return out; };
  const nr = Math.min(4, 1 + depth), bossRooms = rooms(2, nr), treasure = rooms(1, nr), rt = new Set(); bossRooms.forEach(([x,y]) => carve(x, y, 2, rt)); treasure.forEach(([x,y]) => carve(x, y, 1, rt));
  SP.forEach(([x,y]) => g[y][x] = 0);
  world = { g, items: [], mons: [], id: 0, ref: rs, cleared: false, stairs: null, desc: null, bossRooms, treasure }; combats = {};
  world.noGo = new Set([...rs, ...rt]); for (let y = C-2; y <= C+2; y++) for (let x = C-2; x <= C+2; x++) world.noGo.add(x+','+y);
  const free = floor().filter(([x,y]) => !world.noGo.has(x+','+y) && Math.max(Math.abs(x-C), Math.abs(y-C)) > 3), f = (N / 31) ** 1.5;
  SP.forEach(([sx,sy]) => { const near = ([x,y]) => { const d = Math.abs(x-sx)+Math.abs(y-sy); return d >= 4 && d <= 9; };
    ['pozL','benda'].forEach(k => { const c = grab(free, near); if (c) addItem(c[0], c[1], k); }); });
  for (let i = 0; i < Math.round(36 * f); i++) { const c = grab(free); if (c) addItem(c[0], c[1], lootPick(depth)); }
  for (let i = 0; i < Math.round(32 * f); i++) { const c = grab(free, ([x,y]) => SP.every(([p,q]) => Math.abs(p-x)+Math.abs(q-y) >= 7)); if (c) addMon(pick(pool(c[0], c[1])), c[0], c[1]); }
  treasure.forEach(([x,y]) => { addItem(x, y, lootPick(depth + 1)); if (depth > 2) addItem(x, y, lootPick(depth + 1)); addItem(x, y, potPick(depth + 1));
    [[-1,0],[1,0],[0,-1]].slice(0, depth > 2 ? 3 : 2).forEach(([dx,dy]) => addMon(pick(pool(x, y)), x+dx, y+dy, { x, y, r: 1 })); });
  bossRooms.forEach(([x,y]) => addMon(MINORK[Math.min(4, depth - 1 + (zoneOf(x, y) > 0 ? 1 : 0))], x, y - 1, { x, y, r: 2 }));
  [[-2,-2],[2,2],[2,-2]].slice(0, Math.min(3, depth)).forEach(([dx,dy]) => addMon('ogre', C+dx, C+dy, { x: C, y: C, r: 2 }));
  addMon(MAINK[Math.min(4, depth - 1)], C, C, { x: C, y: C, r: 2 }).main = true; // il boss del dungeon veglia su scala e tesoro
}
function resetPlayer(p, keep) { const [x,y] = SP[p.slot];
  if (!keep) { p.inv = []; p.eq = { weapon: START[p.cls], head:null, body:null, shield:null, charm:null }; }
  Object.assign(p, { x, y, px: null, py: null, alive: true, combat: null, wounds: [], def: false, rest: 0, path: null, goal: null, cds: { 1:0, 2:0, 3:0, 4:0 }, buff: null, dodge: false }); recalc(p); p.hp = p.max; }
function ambush(p) {
  if (Math.random() > 0.03 + 0.003 * (p.lvl - 1) || world.mons.length > 60 || SP.some(([a,b]) => Math.abs(a-p.x)+Math.abs(b-p.y) < 8)) return;
  const c = floor().filter(([x,y]) => { const d = Math.abs(x-p.x)+Math.abs(y-p.y); return d >= 4 && d <= 6 && !monAt(x,y) && !world.noGo.has(x+','+y); }); if (!c.length) return;
  const [x,y] = pick(c), k = pick(pool(x, y)); addMon(k, x, y); say(`Dal buio emerge ${MON[k].n} ${MON[k].e} vicino a ${p.name}!`);
}
function startCombat(m, p) {
  if (p.combat || !p.alive) return; let c = combats[m.id];
  if (!c) { if (!m.rolled) { m.rolled = true; const ps = Object.values(players).filter(q => q.alive), al = ps.reduce((s, q) => s + q.lvl, 0) / Math.max(1, ps.length);
      if (!MON[m.k].boss && m.k !== 'ogre' && Math.random() < Math.min(.3, .03 * al)) m.champ = 1; }
    c = combats[m.id] = { m, pids: [], acts: {}, round: 1, dl: Date.now() + 10000, log: [] }; }
  c.pids.push(p.id); p.combat = m.id; p.path = null; retune(c); say(`⚔️ ${p.name} contro ${nm(m)} ${MON[m.k].e}`);
}
function leave(c, p) { c.pids = c.pids.filter(i => i !== p.id); p.combat = null; delete c.acts[p.id]; if (!c.pids.length) delete combats[c.m.id]; }
function descend() { depth++; newWorld(); Object.values(players).forEach(q => { resetPlayer(q, q.alive); q.home = null; });
  say(`🏰 Livello ${depth} del dungeon: più grande, mostri più forti, meno rifugi!`); sendWorld(); }
function clearLevel(p) { world.cleared = true; world.stairs = { x: C, y: C + 2 };
  const ex = []; Object.values(players).forEach(p => { const k = magicPick(depth + 1, ex, p.cls); ex.push(k); addItem(C, C, k); }); for (let i = 0; i < 2; i++) { const k = magicPick(depth + 1, ex); ex.push(k); addItem(C, C, k); }
  say(`🏆 Il guardiano del dungeon è caduto! Il tesoro è sull'altare: scegliete cosa prendere, poi usate la scala 🪜.`); }
const weightOf = p => eqs(p).reduce((q, i) => q + (i.wt || 0), 0);
const moveCd = p => { let cd = 210 + 12 * weightOf(p) * [.75, 1.1, 1, 1][p.cls]; if (p.wounds.includes('gamba')) cd += 120; if (sum(p, 'speed')) cd *= .75; return Math.round(Math.min(520, cd)); }; // ms per passo
function move(p, dx, dy, viaPath) {
  const now = Date.now();
  if (!p.alive || p.combat || now - (p.last || 0) < moveCd(p) || Math.abs(dx)+Math.abs(dy) !== 1) return false;
  const nx = p.x+dx, ny = p.y+dy; if (!open(nx, ny)) { if (viaPath) p.path = null; return false; }
  const m = monAt(nx, ny);
  if (m) { if (viaPath && !(p.goal && p.goal[0] === nx && p.goal[1] === ny)) { p.path = null; return false; } p.path = null; p.last = now; startCombat(m, p); return true; }
  p.last = now; p.px = p.x; p.py = p.y; p.x = nx; p.y = ny; ambush(p);
  if (inRef(nx, ny)) { const r = ref(nx, ny); if (!p.home || p.home.r !== r) say(`🏕️ ${p.name} trova un rifugio: qui i mostri non entrano, si riposa e si rinasce.`); p.home = { x: nx, y: ny, r }; }
  if (world.cleared && !world.desc && world.stairs && nx === world.stairs.x && ny === world.stairs.y) {
    world.desc = Date.now() + 10000; say(`🪜 ${p.name} apre la discesa: tra 10 secondi il gruppo scende al livello ${depth + 1}!`); setTimeout(descend, 10000); }
  return true;
}
function planPath(p, gx, gy) { // percorso più breve calcolato dal server; i mostri in mezzo si evitano, il bersaglio no
  if (gx < 0) { p.path = null; return; } if (!open(gx, gy)) return;
  const key = (x, y) => x + ',' + y, mons = new Set(world.mons.map(m => key(m.x, m.y))), from = { [key(p.x, p.y)]: null }, q = [[p.x, p.y]];
  while (q.length) { const [x, y] = q.shift(); if (x === gx && y === gy) break;
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const a = x+dx, b = y+dy, k = key(a, b); if (!open(a, b) || k in from) continue; if (mons.has(k) && !(a === gx && b === gy)) continue; from[k] = [x, y]; q.push([a, b]); } }
  if (!(key(gx, gy) in from)) return; const path = []; let c = [gx, gy]; while (c && !(c[0] === p.x && c[1] === p.y)) { path.unshift(c); c = from[key(c[0], c[1])]; }
  p.path = path.length ? path : null; p.goal = [gx, gy]; }
function tickPaths() { for (const p of Object.values(players)) { if (!p.path) continue; if (!p.alive || p.combat) { p.path = null; continue; }
  const n = p.path[0]; if (!n) { p.path = null; continue; }
  if (move(p, n[0] - p.x, n[1] - p.y, true)) { if (p.path) { p.path.shift(); if (!p.path.length) p.path = null; } } else if (p.path && Math.abs(n[0]-p.x) + Math.abs(n[1]-p.y) !== 1) p.path = null; } }
const potIdx = (p, tier) => { let b = -1; p.inv.forEach((k, i) => { const it = ITEMS[k]; if (it.t === 'potion' && it.tier === tier && (b < 0 || (ITEMS[p.inv[b]].m && !it.m))) b = i; }); return b; };
function consume(p, idx, c) {
  const k = p.inv[idx], it = ITEMS[k]; if (!it) return false;
  if (it.t === 'potion') { const h = rr(...it.heal) + (it.m ? 0 : Math.floor(p.lvl * .8)); p.hp = Math.min(p.max, p.hp + h); if (it.cure) p.wounds = []; p.inv.splice(idx, 1); const t = `${p.name} usa ${it.n}: +${h} PV`; c ? clog(c, '+ ' + t) : say(t); return true; }
  if (it.t === 'bandage') { p.inv.splice(idx, 1); p.wounds = []; c ? clog(c, `+ ${p.name} si fascia: ferite curate`) : say(`${p.name} si fascia le ferite`); return true; }
  return false;
}
const findUse = (p, t) => p.inv.findIndex(k => ITEMS[k].t === t);
function die(p, c) {
  p.alive = false; [...p.inv, ...Object.values(p.eq).filter(k => k && k !== 'pugni')].filter(k => !ITEMS[k].st).forEach(k => addItem(p.x, p.y, k)); if (c) leave(c, p); p.combat = null; p.inv = [];
  say(`💀 ${p.name} cade! L'equipaggiamento resta a terra.`);
  setTimeout(() => { if (players[p.id] && !p.alive) { resetPlayer(p, false); if (p.home) { p.x = p.home.x; p.y = p.home.y; } say(`${p.name} rinasce ${p.home ? 'nell\'ultimo rifugio' : 'all\'ingresso'}, a mani nude.`); } }, 6000);
}
function strike(c, p, o = {}) {
  const m = c.m, w = ITEMS[p.eq.weapon], bon = atkBonus(p) + (o.hit || 0); let r = d20(); if (o.adv) r = Math.max(r, d20());
  const tot = r + bon, hit = o.auto || r === 20 || (r !== 1 && tot >= m.ac);
  if (!hit) { clog(c, `= ${p.name} ${r === 1 ? 'inciampa' : 'manca'} (${tot} vs CA ${m.ac})`); return; }
  let dmg = rr(w.min, w.max); const crit = r === 20 || o.crit; if (crit) dmg *= 2; if (o.mult) dmg = Math.round(dmg * o.mult); if (o.sneak) dmg += o.sneak; m.hp -= dmg;
  clog(c, `+ ${p.name} ${crit ? 'CRITICO!' : 'colpisce'}: ${dmg} danni`);
  if (w.ls) p.hp = Math.min(p.max, p.hp + w.ls);
  if (w.stun && Math.random() < w.stun && !MON[m.k].boss) { m.stun = true; clog(c, `+ ${nm(m)} è stordito!`); }
  if (w.pois && Math.random() < .35) { m.dot = { d: 2 + Math.floor(p.lvl / 4), left: 3 }; clog(c, `+ ${nm(m)} è avvelenato!`); }
}
function usePower(c, p, n) {
  const m = c.m, pw = CLASSES[p.cls].pw[n - 1], L = p.lvl, ps = c.pids.map(i => players[i]).filter(q => q && q.alive), boss = MON[m.k].boss, sp = sum(p, 'spw');
  if (!pw || L < pw.lvl || p.cds[n] > 0) { clog(c, `= ${p.name} non può usare il potere`); return; }
  p.cds[n] = pw.cd + 1; clog(c, `+ ${p.name} usa ${pw.n}!`);
  const hit = d => { m.hp -= d; clog(c, `+ ${pw.n}: ${d} danni`); }, low = () => ps.slice().sort((a, b) => a.hp / a.max - b.hp / b.max)[0], heal = (t, h) => { t.hp = Math.min(t.max, t.hp + h); clog(c, `+ ${t.name} recupera ${h} PV`); };
  switch (pw.k) {
    case 'forte': strike(c, p, { hit: 1, mult: 1.5 }); break;
    case 'guardia': p.buff = { hit: 0, ac: 4, left: 3 }; clog(c, `+ ${p.name}: +4 CA per 3 round`); break;
    case 'provoca': c.taunt = { pid: p.id, left: 2 }; p.buff = { hit: 0, ac: 3, left: 2 }; clog(c, `+ ${nm(m)} è costretto ad attaccare ${p.name}`); break;
    case 'furia': strike(c, p, { hit: 1 }); strike(c, p, { hit: 1 }); break;
    case 'dardo': hit(rr(3, 6) + Math.floor(L / 2) + sp); break;
    case 'gelido': hit(rr(5, 9) + Math.floor(L / 2) + sp); m.debuff = { atk: 3, left: 2 }; clog(c, `+ ${nm(m)} è rallentato: -3 a colpire`); break;
    case 'palla': hit(rr(10, 16) + L + sp); break;
    case 'tempesta': hit(rr(14, 22) + L + sp); if (!boss) m.stun = true; else clog(c, `= ${MON[m.k].n} resiste allo stordimento`); break;
    case 'furtivo': strike(c, p, { adv: true, sneak: rr(2, 4) + Math.floor(L / 2) }); break;
    case 'veleno': m.dot = { d: 3 + Math.floor(L / 4), left: 3 }; clog(c, `+ ${nm(m)} è avvelenato (${m.dot.d} PV/round)`); break;
    case 'schiva': p.dodge = true; strike(c, p, { hit: 2 }); break;
    case 'assassinio': strike(c, p, { auto: true, crit: true, mult: 1.25 }); break;
    case 'cura': heal(low(), rr(6, 9) + Math.floor(L / 2) + sp); break;
    case 'bene': ps.forEach(q => { q.buff = { hit: 2, ac: 1, left: 3 }; }); clog(c, '+ Il gruppo è benedetto: +2 colpire, +1 CA'); break;
    case 'cura2': heal(low(), rr(14, 20) + L + sp); break;
    case 'luce': ps.forEach(q => { q.hp = Math.min(q.max, q.hp + rr(8, 12) + L + sp); q.wounds = []; }); clog(c, '+ Il gruppo è curato e purificato'); hit(rr(6, 10) + L + sp); break;
  }
}
function resolve(c) {
  retune(c); const m = c.m, M = MON[m.k], nmz = nm(m); clog(c, `— Round ${c.round} —`);
  for (const id of [...c.pids]) { const p = players[id]; if (!p || !p.alive) continue; const a = c.acts[id] || 'attack'; p.def = false;
    if (a === 'defend') { p.def = true; clog(c, `= ${p.name} si copre (CA +4)`); }
    else if (a === 'flee') { const r = d20() - (p.wounds.includes('gamba') ? 5 : 0) + sum(p, 'flee');
      if (r >= 8) { leave(c, p); clog(c, `= ${p.name} fugge!`); if (p.px != null && !monAt(p.px, p.py)) { p.x = p.px; p.y = p.py; } } else clog(c, `- ${p.name} non riesce a fuggire`); }
    else if (/^pot[123]$/.test(a)) { const i = potIdx(p, +a[3]); if (i < 0 || !consume(p, i, c)) clog(c, `= ${p.name} non ha quella pozione!`); }
    else if (a === 'bandage') { if (!consume(p, findUse(p, 'bandage'), c)) clog(c, `= ${p.name} non ha bende!`); }
    else if (a === 'bomb') { const i = findUse(p, 'bomb'); if (i < 0) clog(c, `= ${p.name} non ha bombe!`); else { const d = rr(...ITEMS[p.inv[i]].dmg); p.inv.splice(i, 1); m.hp -= d; clog(c, `+ ${p.name} lancia una bomba: ${d} danni`); } }
    else if (a.startsWith('pw')) usePower(c, p, +a[2]);
    else strike(c, p);
  }
  if (m.dot && m.dot.left > 0 && m.hp > 0) { m.hp -= m.dot.d; m.dot.left--; clog(c, `+ ${nmz} soffre il veleno: ${m.dot.d} danni`); }
  if (m.hp <= 0) { const ps = c.pids.map(i => players[i]).filter(p => p && p.alive), top = Math.max(...ps.map(p => p.lvl), 1), base = M.xp * (M.boss ? 1 : depth) * (m.xm || 1);
    clog(c, `+ ${nmz} sconfitto!`); say(`${M.e} ${nmz} sconfitto! (+${Math.round(base)} PX)`);
    ps.forEach(p => { p.combat = null; giveXp(p, base, top); }); world.mons = world.mons.filter(o => o !== m); delete combats[m.id];
    if (m.main) clearLevel(ps[0] || {});
    else if (M.boss) { const ex = []; for (let i = 0; i < 2; i++) { const k = magicPick(depth, ex); ex.push(k); addItem(m.lx, m.ly, k); } addItem(m.lx, m.ly, lootPick(depth + 1)); addItem(m.lx, m.ly, potPick(depth + 1)); say(`💰 Il tesoro del ${M.n} è vostro! Cercatelo al centro della stanza.`); }
    else if (m.k === 'ogre') { addItem(m.x, m.y, lootPick(depth + 1, i => ['head','body','shield'].includes(i.t) && !i.m)); if (Math.random() < .35) addItem(m.x, m.y, magicPick(depth)); }
    else if (ELITE.includes(m.k) || m.champ) addItem(m.x, m.y, Math.random() < .4 ? magicPick(depth) : lootPick(depth));
    else if (Math.random() < 0.45) addItem(m.x, m.y, lootPick(depth));
    return; }
  const alive = c.pids.map(i => players[i]).filter(p => p && p.alive && p.combat === m.id);
  if (m.stun) { m.stun = false; clog(c, `= ${nmz} è stordito e salta il turno`); }
  else if (alive.length) { let p = pick(alive); if (c.taunt && c.taunt.left > 0) { const t = players[c.taunt.pid]; if (t && alive.includes(t)) p = t; }
    const r = d20(), ac = acOf(p) + (p.def ? 4 : 0), tot = r + m.atk - (m.debuff && m.debuff.left > 0 ? m.debuff.atk : 0);
    if (p.dodge) clog(c, `= ${nmz} attacca ${p.name} ma lo manca: schivato!`);
    else if (r === 20 || (r !== 1 && tot >= ac)) { const l = rr(1, 10), slot = l <= 2 ? 'head' : l <= 6 ? 'body' : l <= 8 ? 'shield' : null;
      const red = slot && p.eq[slot] ? (ITEMS[p.eq[slot]].a || 0) : 0, dmg = Math.max(0, rr(m.dmin, m.dmax) * (r === 20 ? 2 : 1) - red); p.hp -= dmg;
      clog(c, `- ${nmz} ${r === 20 ? 'CRITICO!' : 'colpisce'} ${p.name}: ${dmg} danni${red ? ` (armatura -${red})` : ''}`);
      if (M.w && (dmg >= 3 || r === 20) && Math.random() < (M.boss ? .6 : .5) && !p.wounds.includes(M.w) && !sum(p, 'immune')) { p.wounds.push(M.w); clog(c, `- ${WOUND[M.w].split(' (')[0]}! ${p.name} è ferito`); }
      if (p.hp <= 0) { clog(c, `- ${p.name} è caduto!`); die(p, c); }
    } else clog(c, `= ${nmz} manca ${p.name} (${tot} vs CA ${ac})`); }
  if (c.taunt) c.taunt.left--; if (m.debuff) m.debuff.left--;
  for (const id of c.pids) { const p = players[id]; if (!p || !p.alive) continue; p.dodge = false;
    if (p.wounds.some(BLEED)) { p.hp -= 1; clog(c, `- ${p.name} perde 1 PV (ferita)`); if (p.hp <= 0) { die(p, c); continue; } }
    if (sum(p, 'regen') && p.hp < p.max) p.hp++;
    if (p.buff && --p.buff.left <= 0) p.buff = null; for (const n of [1,2,3,4]) if (p.cds[n] > 0) p.cds[n]--; }
  c.round++; c.acts = {}; c.dl = Date.now() + 10000;
}
function tickCombats() { const now = Date.now();
  for (const c of Object.values(combats)) { const ps = c.pids.map(i => players[i]).filter(p => p && p.alive); if (!ps.length) { c.pids.forEach(i => players[i] && (players[i].combat = null)); delete combats[c.m.id]; continue; }
    if (ps.every(p => c.acts[p.id]) || now > c.dl) resolve(c); } }
function tickMons() { const now = Date.now(), ps = Object.values(players).filter(p => p.alive);
  for (const m of world.mons) { const M = MON[m.k]; if (combats[m.id]) continue;
    const free = ps.filter(p => !p.combat && !inRef(p.x, p.y)), near = free.filter(p => dist(m, p) <= 5).sort((a, b) => dist(m, a) - dist(m, b))[0];
    if (now - m.last < (near ? M.t : M.t * 2.2)) continue; m.last = now; if (!near && Math.random() < .55) continue; // a riposo o in pattugliamento lento
    if (near && dist(m, near) === 1) { say(`${M.e} ${nm(m)} attacca ${near.name}!`); startCombat(m, near); continue; }
    const opts = [[1,0],[-1,0],[0,1],[0,-1]].filter(([a,b]) => { const x = m.x+a, y = m.y+b; return open(x, y) && !monAt(x, y) && !inRef(x, y) && !ps.some(p => p.x === x && p.y === y) && (m.lr != null ? (Math.abs(x-m.lx) <= m.lr && Math.abs(y-m.ly) <= m.lr) : !world.noGo.has(x+','+y)); });
    if (!opts.length) continue;
    if (near && Math.random() < 0.75) opts.sort((a, b) => dist({x:m.x+a[0],y:m.y+a[1]}, near) - dist({x:m.x+b[0],y:m.y+b[1]}, near)); else opts.sort(() => Math.random() - 0.5);
    m.x += opts[0][0]; m.y += opts[0][1]; } }
function snap(p, base) {
  const c = combats[p.combat], w = ITEMS[p.eq.weapon], cl = CLASSES[p.cls];
  const you = { inv: p.inv, eq: p.eq, wounds: p.wounds, ac: acOf(p), atk: { b: atkBonus(p), min: w.min, max: w.max }, safe: inRef(p.x, p.y), path: p.path ? p.path.slice(0, 80) : [], spd: { w: weightOf(p), cd: moveCd(p) }, lvl: p.lvl, xp: p.xp, buff: p.buff && p.buff.left > 0 ? p.buff : null,
    cls: { i: p.cls, n: cl.n, e: cl.e }, pw: cl.pw.map((q, i) => ({ n: q.n, e: q.e, d: q.d, lvl: q.lvl, ok: p.lvl >= q.lvl, cd: Math.max(0, p.cds[i+1]) })), xpFrom: XPT[p.lvl-1], xpTo: XPT[p.lvl] || null,
    here: world.items.filter(i => i.x === p.x && i.y === p.y).map(i => ({ id: i.id, k: i.k })),
    combat: c ? { id: c.m.id, k: c.m.k, hp: c.m.hp, max: c.m.mx, ac: c.m.ac, name: nm(c.m), boss: !!MON[c.m.k].boss, champ: !!c.m.champ, round: c.round, left: c.dl - Date.now(), acted: !!c.acts[p.id], log: c.log, who: c.pids.map(i => players[i]).filter(Boolean).map(q => ({ n: q.name, hp: q.hp, max: q.max, slot: q.slot })) } : null };
  return JSON.stringify({ ...base, id: p.pid, you });
}
function sendWorld() { const w = JSON.stringify({ g: world.g.map(r => r.join('')), N, C, depth, bag: BAG, allow: ALLOW, spawns: SP, refuges: REF, bossRooms: world.bossRooms, treasure: world.treasure, items: ITEMS, mon: MON, wound: WOUND }); for (const r of Object.values(clients)) r.write(`event: world\ndata: ${w}\n\n`); }

// ---------- rete e sicurezza ----------
const ipOf = req => (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?';
const hits = new Map(); const limited = (key, max, win) => { const now = Date.now(), h = (hits.get(key) || []).filter(t => now - t < win); h.push(now); hits.set(key, h); return h.length > max; };
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.length || now - v[v.length-1] > 600000) hits.delete(k); }, 60000);
const sseByIp = {}; const safeEq = (a, b) => { const A = crypto.createHash('sha256').update(String(a)).digest(), B = crypto.createHash('sha256').update(String(b)).digest(); return crypto.timingSafeEqual(A, B); };
const body = req => new Promise(r => { let b = ''; req.on('data', d => { b += d; if (b.length > 2048) { req.destroy(); r({}); } }); req.on('end', () => { try { r(JSON.parse(b || '{}')); } catch { r({}); } }); });
const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css' };
const SEC = { 'X-Content-Type-Options':'nosniff', 'X-Frame-Options':'DENY', 'Referrer-Policy':'no-referrer', 'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:" };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), ip = ipOf(req); for (const [k, v] of Object.entries(SEC)) res.setHeader(k, v);
  if (url.pathname === '/health') return res.end('ok');
  if (url.pathname === '/info') { res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ auth: !!PASS, players: Object.keys(players).length, max: 4 })); }
  if (url.pathname === '/events') { const id = url.searchParams.get('id'); if (!players[id]) { res.writeHead(404); return res.end(); }
    if ((sseByIp[ip] || 0) >= 8) { res.writeHead(429); return res.end(); } sseByIp[ip] = (sseByIp[ip] || 0) + 1;
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' }); clients[id] = res; sendWorld();
    req.on('close', () => { sseByIp[ip]--; delete clients[id]; const p = players[id]; if (p) { const c = combats[p.combat]; if (c) leave(c, p); say(`${p.name} abbandona il labirinto.`); delete players[id]; } }); return; }
  if (req.method === 'POST') { const b = await body(req); res.setHeader('Content-Type', 'application/json');
    if (url.pathname === '/join') {
      if (limited('join:' + ip, 12, 300000)) { res.statusCode = 429; return res.end('{"error":"Troppi tentativi, riprova tra qualche minuto"}'); }
      if (PASS && !safeEq(b.pass || '', PASS)) { res.statusCode = 401; return res.end('{"error":"Password errata"}'); }
      const slot = [0,1,2,3].find(s => !Object.values(players).some(p => p.slot === s));
      if (slot === undefined) { res.statusCode = 409; return res.end('{"error":"Partita piena (max 4 giocatori)"}'); }
      const token = crypto.randomBytes(18).toString('hex'), cls = Math.min(3, Math.max(0, b.cls | 0));
      const p = players[token] = { id: token, pid: 'p' + (++uid), slot, cls, lvl: 1, xp: 0, name: String(b.name || 'Avventuriero').replace(/[<>&"']/g, '').slice(0, 14) || 'Eroe' }; resetPlayer(p, false);
      say(`${p.name} (${CLASSES[cls].n}) entra dall'ingresso ${['Nord','Est','Sud','Ovest'][slot]}.`); return res.end(JSON.stringify({ token, pid: p.pid })); }
    const p = players[b.id]; if (!p) { res.statusCode = 404; return res.end('{}'); }
    if (limited('t:' + p.id, 40, 1000)) { res.statusCode = 429; return res.end('{}'); }
    const free = p.alive && !p.combat;
    if (url.pathname === '/move') { p.path = null; move(p, b.dx | 0, b.dy | 0); }
    else if (free && url.pathname === '/goto') planPath(p, b.x | 0, b.y | 0);
    else if (p.alive && url.pathname === '/act') { const c = combats[p.combat]; if (c && ['attack','defend','flee','bandage','bomb','pot1','pot2','pot3','pw1','pw2','pw3','pw4'].includes(b.a) && !c.acts[p.id]) c.acts[p.id] = b.a; }
    else if (free && url.pathname === '/use') consume(p, b.i | 0, null);
    else if (free && url.pathname === '/take') { const it = world.items.find(i => i.id === b.iid && i.x === p.x && i.y === p.y);
      if (it) { if (p.inv.length >= BAG) say(`${p.name} ha lo zaino pieno: lascia qualcosa!`); else { world.items = world.items.filter(o => o !== it); p.inv.push(it.k); say(`${p.name} prende ${ITEMS[it.k].e} ${ITEMS[it.k].n}`); } } }
    else if (free && url.pathname === '/drop') { const k = p.inv[b.i | 0]; if (k) { p.inv.splice(b.i | 0, 1); addItem(p.x, p.y, k); } }
    else if (free && url.pathname === '/equip') { const k = p.inv[b.i | 0], it = ITEMS[k]; if (it && ['weapon','head','body','shield','charm'].includes(it.t) && !canUse(p.cls, k)) say(`${p.name} (${CLASSES[p.cls].n}) non può usare ${it.n}.`); else if (it && ['weapon','head','body','shield','charm'].includes(it.t)) { const old = p.eq[it.t]; p.eq[it.t] = k; p.inv.splice(b.i | 0, 1); if (old && old !== 'pugni') p.inv.push(old); recalc(p); } }
    else if (free && url.pathname === '/unequip') { const s = b.slot, k = p.eq[s]; if (k && k !== 'pugni' && p.inv.length < BAG) { p.inv.push(k); p.eq[s] = s === 'weapon' ? 'pugni' : null; recalc(p); } }
    return res.end('{}'); }
  const f = path.join(__dirname, 'public', url.pathname === '/' ? 'index.html' : path.normalize(url.pathname).replace(/^(\.\.[\/\\])+/, ''));
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end('404'); } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
});
server.requestTimeout = 15000; server.listen(PORT, () => console.log('Labirinto Maledetto su http://localhost:' + PORT + (PASS ? ' (password attiva)' : ' (ATTENZIONE: nessuna password, imposta GAME_PASSWORD)')));

newWorld(); setInterval(tickMons, 100); setInterval(tickPaths, 40); setInterval(tickCombats, 200);
setInterval(() => { for (const p of Object.values(players)) if (p.alive && !p.combat) {
  if (sum(p, 'regen') && p.hp < p.max) p.hp++;
  for (const n of [1,2,3,4]) if (p.cds[n] > 0) p.cds[n]--;
  if (inRef(p.x, p.y)) { if (p.hp < p.max) p.hp++; if (++p.rest >= 3) p.wounds = []; } else { p.rest = 0; if (p.wounds.some(BLEED) && p.hp > 1) p.hp--; } } }, 2000);
setInterval(() => { const base = { depth, cleared: world.cleared, stairs: world.stairs, desc: world.desc ? Math.max(0, world.desc - Date.now()) : null, log,
  items: world.items.map(i => [i.x, i.y, i.k]), mons: world.mons.map(m => [m.x, m.y, m.k, m.hp, m.id, combats[m.id] ? 1 : 0, m.mx, m.champ ? 1 : 0]),
  players: Object.values(players).map(p => ({ id: p.pid, name: p.name, slot: p.slot, cls: p.cls, x: p.x, y: p.y, hp: p.hp, max: p.max, alive: p.alive, lvl: p.lvl, eq: p.eq, fight: !!p.combat })) };
  for (const [id, r] of Object.entries(clients)) if (players[id]) r.write(`data: ${snap(players[id], base)}\n\n`); }, 110);

// arresto pulito: Ctrl+C e `docker stop` chiudono subito il server (in un container Node è PID 1 e ignorerebbe i segnali)
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { console.log('Arresto del server…'); server.close(); setTimeout(() => process.exit(0), 200); });
