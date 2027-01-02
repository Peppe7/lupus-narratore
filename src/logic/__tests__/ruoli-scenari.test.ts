import { describe, expect, it } from 'vitest';
import {
  EXTRA_ROLES, awakeWolves, boardTags, checkWinner, createGame, cupidLeft, dayVoters, ghostsOf, gossipLeft, hamsterWinner, isWolf, mediumAnswer, mythoMustCopy, seerAnswer, teamOf, validateAction,
  type ExtraRole, type GameAction, type GameState, type Pair, type Role,
} from '..';
import { act } from './helpers';

/** Un tavolo con i ruoli dati, in ordine: G1 è p1. Il resto sono cittadini. */
function table(roles: Role[], { size = 12, ghosts = false, coins = false } = {}): GameState {
  const all: Role[] = [...roles];
  while (all.length < size) all.push('cittadino');
  const extras: ExtraRole[] = [...EXTRA_ROLES.filter((r) => all.includes(r)), ...(ghosts ? (['fantasma'] as const) : [])];
  return createGame({ players: all.map((role, i) => ({ name: `G${i + 1}`, role })), wolves: all.filter((r) => r === 'lupo').length, extras, coins, seed: 4 });
}
const CORE: Role[] = ['lupo', 'lupo', 'veggente', 'tenente'];
const of = (g: GameState, role: Role, n = 0) => g.players.filter((p) => p.role === role)[n].id;
const tags = (g: GameState, id: string) => (boardTags(g)[id] ?? []).map((t) => t.text);
const man = (g: GameState, id: string) => g.players.find((p) => p.id === id)!;

interface Plan {
  kill?: string; braccia?: boolean; trail?: string; protect?: string; see?: string; mySee?: string; copy?: string; revive?: string;
  owl?: string; puppet?: string; gossip?: string; scare?: string; rig?: string;
  /** `cupid`: la prima freccia è già partita, stanotte parte la seconda. `arrow`: la freccia di stanotte. */
  cupid?: Pair; arrow?: string;
}
/** Una notte secondo il piano; chi non è nel piano sceglie una persona che non cambia l'esito, o nessuno. */
function night(state: GameState, plan: Plan): GameState {
  let s = act(state, { type: 'NEXT' });
  for (let i = 0; i < 80 && s.phase === 'notte'; i++) {
    const calm = (make: (id: string) => GameAction): GameAction =>
      s.players.filter((p) => p.alive && p.role !== 'criceto' && p.id !== plan.kill).map((p) => make(p.id)).find((a) => !validateAction(s, a))!;
    const next: GameAction = { type: 'NEXT' };
    if (!validateAction(s, next) && !(s.nightStep === 'guaritrice' && plan.revive)) { s = act(s, next); continue; }
    switch (s.nightStep) {
      case 'sospetti': s = act(s, { type: 'SUSPECT', target: null }); break;
      case 'lupi': s = act(s, { type: 'WOLVES', choice: plan.braccia ? { kind: 'braccia' } : { kind: 'uccidi', target: plan.kill! }, falseTrail: plan.trail }); break;
      case 'tenente': s = act(s, plan.protect ? { type: 'PROTECT', target: plan.protect } : calm((target) => ({ type: 'PROTECT', target }))); break;
      case 'veggente': s = act(s, plan.see ? { type: 'SEE', targets: [plan.see] } : calm((id) => ({ type: 'SEE', targets: [id] }))); break;
      case 'mitomane': s = act(s, mythoMustCopy(s) ? { type: 'COPY', target: plan.copy ?? s.players.find((p) => p.alive && p.role === 'cittadino')!.id } : plan.mySee ? { type: 'SEE', targets: [plan.mySee] } : calm((id) => ({ type: 'SEE', targets: [id] }))); break;
      case 'guaritrice': s = act(s, { type: 'REVIVE', target: plan.revive ?? null }); break;
      case 'gufo': s = act(s, { type: 'OWL', target: plan.owl ?? null }); break;
      case 'burattinaio': s = act(s, plan.puppet ? { type: 'PUPPET', target: plan.puppet } : calm((target) => ({ type: 'PUPPET', target }))); break;
      case 'pettegola': s = act(s, plan.gossip ? { type: 'GOSSIP', target: plan.gossip } : calm((target) => ({ type: 'GOSSIP', target }))); break;
      case 'fantasma': s = act(s, plan.scare ? { type: 'SCARE', target: plan.scare } : calm((target) => ({ type: 'SCARE', target }))); break;
      case 'cupido': s = plan.cupid ? act({ ...s, cupidFirst: plan.cupid[0] }, { type: 'CUPID', target: plan.cupid[1] }) : act(s, { type: 'CUPID', target: plan.arrow ?? null }); break;
      case 'truccavoti': s = act(s, plan.rig ? { type: 'RIG', target: plan.rig } : calm((target) => ({ type: 'RIG', target }))); break;
      default: throw new Error(`Notte ferma a ${s.nightStep}`);
    }
  }
  expect(s.phase).not.toBe('notte');
  return s;
}
/** Dal mattino al voto. */
const toVote = (s: GameState) => act(act(s, { type: 'NEXT' }), { type: 'NEXT' });
const cast = (s: GameState, votes: Record<string, string | null>) => act(s, { type: 'DAY_VOTES', votes: { ...Object.fromEntries(dayVoters(s).map((p) => [p.id, null])), ...votes } });
/** `n` voti per ognuno, da chi può darli, nell'ordine del tavolo. */
function votes(s: GameState, wanted: [string, number][]) {
  const out: Record<string, string> = {};
  for (const [target, n] of wanted) dayVoters(s).filter((p) => p.id !== target && !(p.id in out) && p.id !== s.doubleVote).slice(0, n).forEach((p) => (out[p.id] = target));
  return out;
}
/** Chi esce al voto (o nessuno), e la notte dopo. */
const out = (s: GameState, id: string | null) => {
  const d = act(toVote(s), { type: 'DAY_ELIMINATE', target: id });
  return d.day!.step === 'voto' ? act(d, { type: 'DAY_ELIMINATE', target: id }) : d;
};
const sleep = (s: GameState, id: string | null = null) => { const d = out(s, id); return d.phase === 'fine' ? d : act(d, { type: 'NEXT' }); };
const alive = (s: GameState, ...ids: string[]) => ids.map((id) => man(s, id).alive);

describe('guaritrice: ogni ruolo può tornare in vita', () => {
  const ALL: Role[] = [...CORE, 'guaritrice', ...EXTRA_ROLES.filter((r) => r !== 'guaritrice')];
  it.each(ALL.slice(1).filter((r) => r !== 'guaritrice'))('%s torna con la sua carta, il suo potere e la sua fazione', (role) => {
    const start = table(ALL, { size: 20, ghosts: true });
    const id = of(start, role);
    // Esce al voto del primo giorno e torna la notte dopo.
    const first = night(start, { kill: of(start, 'cittadino'), copy: of(start, 'cittadino', 1) });
    const gone = sleep(first, id);
    expect(alive(gone, id)).toEqual([false]);
    // Chi sta con i lupi non diventa fantasma.
    expect(ghostsOf(gone).some((p) => p.id === id)).toBe(teamOf(start, man(start, id)) !== 'lupi');
    const back = night(gone, { kill: of(start, 'cittadino', 2), revive: id });
    expect(man(back, id)).toEqual({ id, name: man(start, id).name, role, alive: true });
    expect(ghostsOf(back).map((p) => p.id)).not.toContain(id);
    expect(back.morning).toMatchObject({ revived: id });
    expect(teamOf(back, man(back, id))).toBe(teamOf(start, man(start, id)));
    // Il giorno stesso vota e può essere votato.
    expect(dayVoters(toVote(back)).map((p) => p.id)).toContain(id);
    // La notte dopo agisce di nuovo come gli altri vivi.
    const again = night(sleep(back), { kill: of(start, 'cittadino', 3) });
    expect(again.phase).toBe('mattina');
    expect(back.revives).toBe(1);
  });

  it('non più di due volte, mai chi è vivo, e la guaritrice morta non torna da sola', () => {
    const g = table([...CORE, 'guaritrice']);
    const [a, b, c] = [0, 1, 2].map((n) => of(g, 'cittadino', n));
    let s = sleep(night(g, { kill: a }));
    s = sleep(night(s, { kill: b, revive: a }));
    s = sleep(night(s, { kill: c, revive: b }));
    expect(s.revives).toBe(2);
    let last = act(s, { type: 'NEXT' });
    last = act(last, { type: 'WOLVES', choice: { kind: 'uccidi', target: a } });
    last = act(act(last, { type: 'PROTECT', target: a }), { type: 'SEE', targets: [b] });
    last = act(last, { type: 'NEXT' });
    expect(last.nightStep).toBe('guaritrice');
    expect(validateAction(last, { type: 'REVIVE', target: c })).toBe('La guaritrice ha già usato tutte le risurrezioni.');
    expect(validateAction(last, { type: 'NEXT' })).toBeNull();
  });

  it('un lupo che torna può ribaltare il conto dei vivi', () => {
    const g = table([...CORE, 'guaritrice'], { size: 7 });
    let s = sleep(night(g, { kill: of(g, 'cittadino') }), of(g, 'lupo', 1));
    // Restano lupo, veggente, tenente, guaritrice, cittadino. Muore il cittadino e torna il lupo: 2 contro 3.
    s = night(s, { kill: of(g, 'cittadino', 1), revive: of(g, 'lupo', 1) });
    expect(s).toMatchObject({ phase: 'mattina', winner: null });
    s = night(sleep(s), { kill: of(g, 'guaritrice') });
    expect(s).toMatchObject({ phase: 'fine', winner: 'lupi' });
  });
});

describe('tenente', () => {
  it('protegge se stesso ma non due notti di fila; se muore e torna può proteggere chi vuole', () => {
    const g = table([...CORE, 'guaritrice']);
    const t = of(g, 'tenente');
    let s = night(g, { kill: t, protect: t });
    expect(alive(s, t)).toEqual([true]);
    s = act(act(sleep(s), { type: 'NEXT' }), { type: 'WOLVES', choice: { kind: 'uccidi', target: t } });
    expect(validateAction(s, { type: 'PROTECT', target: t })).toMatch(/la notte scorsa/);
    let dead = night(sleep(night(g, { kill: t })), { kill: of(g, 'cittadino') });
    expect(alive(dead, t)).toEqual([false]);
    dead = night(sleep(dead), { kill: of(g, 'cittadino', 1), revive: t });
    expect(alive(dead, t)).toEqual([true]);
    expect(alive(night(sleep(dead), { kill: t, protect: t }), t)).toEqual([true]);
  });

  it('chi salva un legato da Cupido salva la coppia, non chi muore per primo', () => {
    const g = table([...CORE, 'cupido']);
    const [a, b] = [of(g, 'cittadino'), of(g, 'cittadino', 1)];
    expect(alive(night(g, { kill: a, protect: a, cupid: [a, b] }), a, b)).toEqual([true, true]);
    expect(alive(night(g, { kill: a, protect: b, cupid: [a, b] }), a, b)).toEqual([false, false]);
  });
});

describe('veggente, lupetto e mitomane nella stessa notte', () => {
  const g = table([...CORE, 'lupetto', 'mitomane', 'medium', 'guaritrice', 'criceto', 'pettegola'], { size: 16 });
  const cub = of(g, 'lupetto');
  const mito = of(g, 'mitomane');

  it('il lupetto risulta innocente nella notte in cui si trasforma, lupo da quella dopo', () => {
    let s = act(act(g, { type: 'NEXT' }), { type: 'WOLVES', choice: { kind: 'uccidi', target: cub } });
    expect(seerAnswer(s, cub)).toBe(false);
    s = sleep(night(g, { kill: cub, see: cub }));
    expect(isWolf(s, man(s, cub))).toBe(true);
    expect(seerAnswer(s, cub)).toBe(true);
    expect(awakeWolves(s).map((p) => p.id)).toContain(cub);
  });

  it('il mitomane che copia il lupetto morso resta senza poteri; se copia un lupo entra nel branco', () => {
    const none = sleep(night(g, { kill: cub, copy: cub }));
    expect(none.mythoman).toBeNull();
    expect(isWolf(none, man(none, mito))).toBe(false);
    const wolf = sleep(night(g, { kill: cub, copy: of(g, 'lupo') }));
    expect(awakeWolves(wolf)).toHaveLength(4);
    expect(teamOf(wolf, man(wolf, mito))).toBe('lupi');
  });

  it('due veggenti nella stessa notte: il criceto muore una volta sola e il tenente lo salva da entrambi', () => {
    const h = of(g, 'criceto');
    const s = sleep(night(g, { kill: of(g, 'cittadino'), copy: of(g, 'veggente') }));
    const both = night(s, { kill: of(g, 'cittadino', 1), see: h, mySee: h });
    expect(alive(both, h)).toEqual([false]);
    expect(both.log.filter((e) => e.ev?.k === 'smascherato')).toHaveLength(1);
    expect(alive(night(s, { kill: of(g, 'cittadino', 1), see: h, mySee: h, protect: h }), h)).toEqual([true]);
  });

  it('una falsa traccia inganna il veggente e il mitomane veggente, ma si consuma una volta', () => {
    const x = of(g, 'cittadino', 1);
    const s = sleep(night(g, { kill: of(g, 'cittadino'), copy: of(g, 'veggente') }));
    const fooled = night(s, { kill: of(g, 'medium'), trail: x, see: x, mySee: x });
    expect(fooled.draft.seer!.results[x]).toBe(true);
    expect(fooled.draft.mythoSeer!.results[x]).toBe(true);
    expect(fooled.powers).toMatchObject({ falsaTraccia: 1, tracceRiuscite: 1 });
    expect(fooled.used.falsaTraccia).toBe(true);
  });

  it('il mitomane che torna in vita è quello dell’inizio: sceglie di nuovo la notte dopo, una volta sola', () => {
    let s = sleep(night(g, { kill: mito, copy: of(g, 'lupo') }));
    expect(alive(s, mito)).toEqual([false]);
    expect(isWolf(s, man(s, mito))).toBe(true);
    s = night(s, { kill: of(g, 'cittadino'), revive: mito });
    // Il giorno in cui torna non è più un lupo.
    expect(isWolf(s, man(s, mito))).toBe(false);
    s = sleep(s);
    expect(awakeWolves(s).map((p) => p.id)).not.toContain(mito);
    expect(mythoMustCopy(s)).toBe(true);
    s = sleep(night(s, { kill: of(g, 'cittadino', 1), copy: of(g, 'veggente') }));
    expect(s).toMatchObject({ mythoman: 'veggente', mythoAgain: false });
    expect(mythoMustCopy(s)).toBe(false);
    expect(night(s, { kill: of(g, 'cittadino', 2), mySee: of(g, 'lupo') }).draft.mythoSeer!.results).toEqual({ [of(g, 'lupo')]: true });
  });

  it('se esce prima di aver scelto, torna in vita e sceglie la notte dopo', () => {
    let s = sleep(night(g, { kill: mito, copy: of(g, 'veggente') }));
    s = sleep(night(s, { kill: of(g, 'cittadino'), revive: mito }), mito);
    expect(mythoMustCopy(s)).toBe(false);
    s = sleep(night(s, { kill: of(g, 'cittadino', 1), revive: mito }));
    expect(mythoMustCopy(s)).toBe(true);
  });

  it('se la trasformazione dà la parità, i lupi vincono all’alba', () => {
    const small = table(['lupo', 'veggente', 'tenente', 'mitomane'], { size: 4 });
    expect(night(small, { kill: of(small, 'tenente'), protect: of(small, 'veggente'), copy: of(small, 'lupo') })).toMatchObject({ phase: 'fine', winner: 'lupi' });
  });
});

describe('medium: sente solo chi è uscito al voto', () => {
  const g = table([...CORE, 'medium', 'lupetto', 'mitomane', 'indemoniato', 'truccavoti', 'cupido', 'guaritrice'], { size: 16 });
  const asks = (first: Plan, voted: string | null) => mediumAnswer(sleep(night(g, first), voted));
  const kill = of(g, 'cittadino');
  it('lupi veri e trasformati SÌ; alleati, lupetto e nessuno no', () => {
    expect(asks({ kill }, null)).toBeNull();
    expect(asks({ kill }, of(g, 'lupo'))).toEqual({ id: of(g, 'lupo'), wolf: true });
    expect(asks({ kill: of(g, 'lupetto') }, of(g, 'lupetto'))).toEqual({ id: of(g, 'lupetto'), wolf: true });
    expect(asks({ kill, copy: of(g, 'lupo') }, of(g, 'mitomane'))).toEqual({ id: of(g, 'mitomane'), wolf: true });
    for (const role of ['lupetto', 'indemoniato', 'truccavoti', 'mitomane'] as const) expect(asks({ kill }, of(g, role))).toEqual({ id: of(g, role), wolf: false });
  });
  it('non chi è morto per il legame; e la risposta è la stessa anche se chi è uscito torna in vita', () => {
    const [a, wolf] = [of(g, 'cittadino', 1), of(g, 'lupo')];
    const s = sleep(night(g, { kill, cupid: [a, wolf] }), a);
    expect(alive(s, a, wolf)).toEqual([false, false]);
    expect(mediumAnswer(s)).toEqual({ id: a, wolf: false });
    const back = night(sleep(night(g, { kill }), wolf), { kill: a, revive: wolf });
    expect(mediumAnswer(back)).toEqual({ id: wolf, wolf: true });
    // Il giorno dopo non è uscito nessuno: il medium non sente niente.
    expect(mediumAnswer(sleep(back))).toBeNull();
  });
});

describe('gufo, burattinaio e pettegola', () => {
  const g = table([...CORE, 'gufo', 'burattinaio', 'pettegola', 'guaritrice', 'lupetto', 'indemoniato', 'criceto', 'scemo'], { size: 18 });
  const [a, b, c] = [0, 1, 2].map((n) => of(g, 'cittadino', n));

  it('l’indicato dal gufo che muore nella notte non va al ballottaggio, e l’indicazione dura un giorno', () => {
    expect(night(g, { kill: a, owl: a }).owlToday).toBeNull();
    const s = night(g, { kill: a, owl: b });
    expect(s.owlToday).toBe(b);
    expect(sleep(s).owlToday).toBeNull();
  });

  it('la penitenza vale un giorno solo, si perde se chi la riceve muore, e il burattinaio risorto ne dà un’altra', () => {
    const first = night(g, { kill: a, puppet: b });
    expect(first.morning!.penance).toMatchObject({ id: b });
    expect(night(g, { kill: b, puppet: b }).morning!.penance).toBeNull();
    const puppeteer = of(g, 'burattinaio');
    let s = night(sleep(first), { kill: puppeteer, puppet: c });
    // Ha scelto prima di morire: la penitenza vale lo stesso, ma non quella del giorno prima.
    expect(s.morning!.penance).toMatchObject({ id: c });
    s = night(sleep(s), { kill: c });
    expect(s.morning!.penance).toBeNull();
    s = night(sleep(s), { kill: b, revive: puppeteer });
    s = night(sleep(s), { kill: of(g, 'cittadino', 3), puppet: of(g, 'gufo') });
    expect(s.morning!.penance).not.toBeNull();
  });

  it('la pettegola confronta le fazioni di inizio notte, anche con ruoli neutrali, alleati e morti di stanotte', () => {
    const cases: [Role, Role, boolean][] = [
      ['lupo', 'indemoniato', true], ['lupo', 'gufo', false], ['veggente', 'cittadino', true],
      ['criceto', 'scemo', false], ['criceto', 'lupo', false], ['scemo', 'cittadino', false], ['lupetto', 'cittadino', true],
    ];
    for (const [x, y, same] of cases) {
      const s = sleep(night(g, { kill: a, gossip: of(g, x) }));
      const target = y === 'cittadino' ? b : of(g, y);
      expect(night(s, { kill: c, gossip: target }).morning!.gossip, `${x} e ${y}`).toEqual({ pair: [of(g, x), target], same });
    }
  });

  it('la pettegola: A con B, poi C con D; chi esce prima del confronto lascia il posto al nome dopo', () => {
    const gufo = of(g, 'gufo');
    const d = of(g, 'cittadino', 3);
    const first = night(g, { kill: a, gossip: b });
    expect(first).toMatchObject({ lastGossip: b, morning: { gossip: null } });
    // Il secondo nome muore nella notte in cui viene indicato: il primo aspetta quello dopo.
    let s = night(sleep(first), { kill: c, gossip: c });
    expect(s).toMatchObject({ lastGossip: b, gossipNames: [b, c], morning: { gossip: null } });
    s = night(sleep(s), { kill: d, gossip: gufo });
    expect(s).toMatchObject({ lastGossip: null, morning: { gossip: { pair: [b, gufo], same: true } } });
    // Dopo il confronto si ricomincia: servono due nomi nuovi.
    s = sleep(s);
    const wolf = of(g, 'lupo');
    for (const id of [b, gufo]) expect(validateAction({ ...s, nightStep: 'pettegola' }, { type: 'GOSSIP', target: id })).toMatch(/una volta sola/);
    s = night(s, { kill: of(g, 'scemo'), gossip: wolf });
    expect(s).toMatchObject({ lastGossip: wolf, morning: { gossip: null } });
    // Il primo nome muore di notte, al voto o viene tolto: il secondo prende il suo posto.
    for (const t of [night(sleep(first), { kill: b, gossip: c }), night(sleep(first, b), { kill: d, gossip: c }), night(act(sleep(first), { type: 'EXPEL', target: b }), { kill: d, gossip: c })])
      expect(t).toMatchObject({ lastGossip: c, morning: { gossip: null } });
    // Se muore la pettegola il confronto di quella notte vale, poi non ce ne sono più.
    const last = night(sleep(first), { kill: of(g, 'pettegola'), gossip: c });
    expect(last.morning!.gossip).toEqual({ pair: [b, c], same: true });
    expect(night(sleep(last), { kill: d }).morning!.gossip).toBeNull();
  });

  it('con tutti già indicati la pettegola si chiama per copertura', () => {
    const s = { ...sleep(night(g, { kill: a })), gossipNames: g.players.filter((p) => p.role !== 'pettegola').map((p) => p.id), lastGossip: null, nightStep: 'pettegola' as const };
    expect(gossipLeft(s)).toBe(false);
    expect(validateAction(s, { type: 'NEXT' })).toBeNull();
  });
});

describe('cupido', () => {
  const g = table([...CORE, 'cupido', 'criceto', 'guaritrice', 'lupetto'], { size: 14 });
  const [a, b, c, d] = [0, 1, 2, 3].map((n) => of(g, 'cittadino', n));
  const h = of(g, 'criceto');

  it('due legati colpiti nella stessa notte da cause diverse muoiono una volta sola', () => {
    const s = night(g, { kill: a, see: h, cupid: [a, h] });
    expect(alive(s, a, h)).toEqual([false, false]);
    expect(s.morning).toMatchObject({ dead: a, seerDead: h, heartbroken: null });
    expect(s.lovers).toBeNull();
    expect(s.log.filter((e) => e.ev?.k === 'cuore')).toHaveLength(0);
  });

  it('una freccia a notte: il legame parte con la seconda, già da quella notte', () => {
    let s = night(g, { kill: c, arrow: a });
    expect(s).toMatchObject({ cupidFirst: a, used: { braccia: false, falsaTraccia: false } });
    expect(s.lovers ?? null).toBeNull();
    // Aspettare una notte non fa perdere la prima.
    s = night(sleep(s), { kill: d });
    expect(s.cupidFirst).toBe(a);
    s = night(sleep(s), { kill: a, arrow: b });
    expect(alive(s, a, b)).toEqual([false, false]);
    expect(s).toMatchObject({ cupidFirst: null, lovers: null, cupidNames: [a, b], morning: { dead: a, heartbroken: b } });
  });

  it('se chi ha ricevuto la prima freccia esce, di notte, al voto o tolto da chi narra, Cupido ricomincia', () => {
    const shot = night(g, { kill: c, arrow: a });
    const fresh = [night(g, { kill: a, arrow: a }), out(shot, a), act(shot, { type: 'EXPEL', target: a })];
    for (const s of fresh) {
      expect(s.players.filter((p) => !p.alive).map((p) => p.id)).toContain(a);
      expect(s.cupidFirst ?? null).toBeNull();
      expect(s.cupidNames).toEqual([a]);
    }
    // Chi torna in vita è libero: la freccia dopo è di nuovo la prima.
    const s = night(sleep(fresh[0]), { kill: c, revive: a, arrow: b });
    expect(alive(s, a, b)).toEqual([true, true]);
    expect(s).toMatchObject({ cupidFirst: b });
    expect(s.lovers ?? null).toBeNull();
  });

  it('se Cupido esce prima della seconda non si forma nessun legame; se torna in vita può scoccarla', () => {
    const cupid = of(g, 'cupido');
    let s = sleep(night(g, { kill: cupid, arrow: a }));
    expect(tags(s, a)).not.toContain('prima freccia');
    expect(alive(out(night(s, { kill: c }), a), a, b)).toEqual([false, true]);
    s = sleep(night(s, { kill: c, revive: cupid }));
    expect(tags(s, a)).toContain('prima freccia');
    s = night(s, { kill: d, arrow: b });
    expect(s.lovers).toEqual([a, b]);
  });

  it('se il criceto è legato, i lupi non lo uccidono ma il cuore spezzato sì', () => {
    expect(alive(night(g, { kill: h, cupid: [a, h] }), a, h)).toEqual([true, true]);
    expect(alive(night(g, { kill: a, cupid: [a, h] }), a, h)).toEqual([false, false]);
  });

  it('finito un legame ne forma un altro con due persone nuove, mai due insieme', () => {
    let s = sleep(night(g, { kill: c, cupid: [a, b] }));
    expect(cupidLeft(s)).toBe(false);
    s = { ...sleep(night(s, { kill: a })), nightStep: 'cupido' };
    expect(alive(s, a, b)).toEqual([false, false]);
    expect(cupidLeft(s)).toBe(true);
    const back = { ...s, players: s.players.map((p) => (p.id === a ? { ...p, alive: true, death: undefined } : p)) };
    expect(validateAction(back, { type: 'CUPID', target: a })).toMatch(/una volta sola/);
    s = sleep(night({ ...s, nightStep: 'intro' }, { kill: of(g, 'guaritrice'), arrow: d }));
    expect(s).toMatchObject({ cupidFirst: d, lovers: null });
    s = night(s, { kill: d, arrow: h });
    expect(alive(s, d, h)).toEqual([false, false]);
  });

  it('se chi narra toglie uno dei due legati, l’altro resta con la prima freccia', () => {
    const s = act(night(g, { kill: c, cupid: [a, b] }), { type: 'EXPEL', target: a });
    expect(s).toMatchObject({ lovers: null, cupidFirst: b });
    expect(night(sleep(s), { kill: of(g, 'guaritrice'), arrow: d }).lovers).toEqual([b, d]);
  });

  it('chi risorge non è più legato a nessuno, e non si può colpire di nuovo', () => {
    let s = sleep(night(g, { kill: a, cupid: [a, b] }));
    s = sleep(night(s, { kill: c, revive: a }));
    expect(alive(s, a, b)).toEqual([true, false]);
    expect(validateAction({ ...s, nightStep: 'cupido' }, { type: 'CUPID', target: a })).toMatch(/una volta sola/);
    s = night(s, { kill: a, revive: b });
    expect(alive(s, a, b)).toEqual([false, true]);
  });

  it('il lupetto legato e morso diventa lupo: non muore, e nemmeno l’altro', () => {
    const cub = of(g, 'lupetto');
    const s = night(g, { kill: cub, cupid: [cub, d] });
    expect(alive(s, cub, d)).toEqual([true, true]);
    expect(isWolf(s, man(s, cub))).toBe(true);
    // Al voto esce l'altro: muore anche il lupetto ormai lupo.
    expect(alive(out(s, d), cub, d)).toEqual([false, false]);
  });

  it('morti a catena che tolgono l’ultimo lupo, o che danno la parità, chiudono la partita', () => {
    const one = table(['lupo', 'veggente', 'tenente', 'cupido'], { size: 8 });
    const wolf = of(one, 'lupo');
    expect(night(one, { kill: of(one, 'cittadino'), cupid: [of(one, 'cittadino'), wolf] })).toMatchObject({ phase: 'fine', winner: 'villaggio' });
    const two = table(['lupo', 'veggente', 'tenente', 'cupido'], { size: 5 });
    const s = night(two, { kill: of(two, 'cittadino'), cupid: [of(two, 'veggente'), of(two, 'tenente')] });
    expect(s.phase).toBe('mattina');
    expect(out(s, of(two, 'tenente'))).toMatchObject({ phase: 'fine', winner: 'lupi' });
  });
});

describe('criceto mannaro', () => {
  it('lo scudo non lo salva dallo sguardo, il tenente sì; la falsa traccia non cambia niente', () => {
    const g = table([...CORE, 'criceto', 'guaritrice'], { coins: true });
    const h = of(g, 'criceto');
    expect(alive(night({ ...g, shield: h }, { kill: of(g, 'cittadino'), see: h }), h)).toEqual([false]);
    expect(alive(night({ ...g, shield: h }, { kill: of(g, 'cittadino'), see: h, protect: h }), h)).toEqual([true]);
    expect(alive(night(g, { kill: of(g, 'cittadino'), see: h, trail: h }), h)).toEqual([false]);
  });

  it('risorto, può vincere con i lupi; da morto no', () => {
    const g = table(['lupo', 'veggente', 'tenente', 'criceto', 'guaritrice'], { size: 6 });
    const h = of(g, 'criceto');
    let s = sleep(night(g, { kill: of(g, 'cittadino'), see: h }));
    s = night(s, { kill: of(g, 'veggente'), revive: h });
    expect(s.phase).toBe('mattina');
    const end = night(sleep(s, of(g, 'tenente')), { kill: of(g, 'guaritrice') });
    expect(end).toMatchObject({ phase: 'fine', winner: 'lupi' });
    expect(hamsterWinner(end)?.id).toBe(h);
    expect(end.log.at(-1)!.text).toBe('Vincono i lupi e il criceto mannaro.');
  });
});

describe('indemoniato', () => {
  it('non conta fra i lupi: può essere sbranato, per il veggente è NO, e da solo non fa vincere nessuno', () => {
    const g = table(['lupo', 'veggente', 'tenente', 'indemoniato'], { size: 7 });
    const x = of(g, 'indemoniato');
    expect(validateAction(act(g, { type: 'NEXT' }), { type: 'WOLVES', choice: { kind: 'uccidi', target: x } })).toBeNull();
    expect(seerAnswer(g, x)).toBe(false);
    expect(teamOf(g, man(g, x))).toBe('lupi');
    // Fuori l'unico lupo vince il villaggio, anche se l'indemoniato è vivo.
    expect(out(night(g, { kill: of(g, 'cittadino') }), of(g, 'lupo'))).toMatchObject({ phase: 'fine', winner: 'villaggio' });
    expect(checkWinner(g)).toBeNull();
  });
});

describe('truccavoti', () => {
  const g = table([...CORE, 'truccavoti', 'guaritrice', 'scemo', 'gufo'], { size: 14 });
  const t = of(g, 'truccavoti');
  const [a, b, c, d, e] = [0, 1, 2, 3, 4].map((n) => of(g, 'cittadino', n));
  /** La notte in cui si completa la coppia: la prima persona è della notte prima. */
  const pair = (x: string, y: string, plan: Plan = {}, state = g) => night({ ...state, rigFirst: x, rigNames: [x] }, { kill: c, ...plan, rig: y });
  /** Fino al ballottaggio fra due persone. */
  const runoff = (s: GameState, x: string, y: string, n = 3) => { const v = toVote(s); return cast(v, votes(v, [[x, n], [y, n]])); };
  /** Fino al turno del truccavoti. */
  const turn = (state: GameState) => {
    let s = act(state, { type: 'NEXT' });
    s = act(s, { type: 'WOLVES', choice: { kind: 'uccidi', target: a } });
    s = act(act(act(s, { type: 'PROTECT', target: b }), { type: 'SEE', targets: [b] }), { type: 'NEXT' });
    while (s.nightStep !== 'truccavoti') s = act(s, s.nightStep === 'gufo' ? { type: 'OWL', target: null } : { type: 'NEXT' });
    return s;
  };
  const gone = (state: GameState, ...ids: string[]) => ({ ...state, players: state.players.map((p) => (ids.includes(p.id) ? { ...p, alive: false } : p)) });

  it('indica una persona viva, mai se stesso né chi ha già indicato, e non può saltare il turno', () => {
    const s = turn(gone({ ...g, rigFirst: b, rigNames: [c, b] }, d));
    expect(validateAction(s, { type: 'RIG', target: e })).toBeNull();
    expect(validateAction(s, { type: 'RIG', target: t })).toBe('Il truccavoti deve indicare un’altra persona.');
    for (const used of [b, c]) expect(validateAction(s, { type: 'RIG', target: used })).toMatch(/ogni persona si può indicare una volta sola/);
    expect(validateAction(s, { type: 'RIG', target: d })).toMatch(/è già morto/);
    expect(validateAction(s, { type: 'NEXT' })).toBe('Scegli chi indica il truccavoti.');
  });

  it('con la coppia pronta, o se ha già indicato tutti, viene chiamato e si va avanti', () => {
    const ready = turn({ ...g, rigged: [b, c], rigNames: [b, c] });
    expect(validateAction(ready, { type: 'RIG', target: e })).toMatch(/ha già una coppia pronta/);
    expect(validateAction(ready, { type: 'NEXT' })).toBeNull();
    const all = turn({ ...g, rigFirst: b, rigNames: g.players.filter((p) => p.id !== t).map((p) => p.id) });
    expect(validateAction(all, { type: 'NEXT' })).toBeNull();
    expect(night(sleep(night({ ...g, rigFirst: b, rigNames: all.rigNames }, { kill: c })), { kill: d })).toMatchObject({ rigged: null, rigFirst: b });
  });

  it('A la prima notte, B la seconda: la coppia resta finché lo scambio non viene annunciato, poi si ricomincia con C e D', () => {
    const first = night(g, { kill: c, rig: a });
    expect(first).toMatchObject({ rigged: null, rigFirst: a });
    // Il primo giorno non c'è ancora nessuno scambio.
    expect(out(first, a).day).toMatchObject({ eliminated: a });
    let s = night(sleep(first), { kill: d, rig: b });
    expect(s).toMatchObject({ rigged: [a, b], rigFirst: null });
    // Un giorno senza scambio: la coppia è ancora quella, e il truccavoti non indica nessuno.
    s = night(sleep(s), { kill: of(g, 'scemo') });
    expect(s).toMatchObject({ rigged: [a, b], rigNames: [a, b] });
    const v = toVote(s);
    const shown = cast(v, votes(v, [[a, 7], [b, 1]]));
    expect(shown.day).toMatchObject({ eliminated: b, swapped: [a, b] });
    s = act(shown, { type: 'NEXT' });
    expect(s).toMatchObject({ rigged: null, rigFirst: null, rigShown: false });
    // Restano fuori A, B e chi è morto: C e D sono persone nuove, una a notte.
    s = night(s, { kill: of(g, 'guaritrice'), rig: e });
    expect(s).toMatchObject({ rigged: null, rigFirst: e });
    s = night(sleep(s), { kill: of(g, 'gufo'), rig: of(g, 'tenente') });
    expect(s).toMatchObject({ rigged: [e, of(g, 'tenente')], rigNames: [a, b, e, of(g, 'tenente')] });
  });

  it('se la prima persona muore prima della seconda, la seconda aspetta la terza', () => {
    // Notte 1 indica A, giorno 1 A esce, notte 2 indica B, notte 3 indica D: la coppia è B e D.
    let s = sleep(night(g, { kill: c, rig: a }), a);
    expect(s).toMatchObject({ rigged: null, rigFirst: null });
    s = night(s, { kill: of(g, 'scemo'), rig: b });
    expect(s).toMatchObject({ rigged: null, rigFirst: b });
    s = night(sleep(s), { kill: e, rig: d });
    expect(s).toMatchObject({ rigged: [b, d], rigFirst: null });
  });

  it('se esce uno dei due della coppia, di notte, al voto o tolto da chi narra, l’altro aspetta un nome nuovo', () => {
    const killed = pair(a, b, { kill: a });
    expect(killed).toMatchObject({ rigged: null, rigFirst: b });
    expect(night(sleep(killed), { kill: c, rig: d }).rigged).toEqual([b, d]);
    // B non riceve voti: niente scambio, esce A.
    const voted = act(toVote(pair(a, b)), { type: 'DAY_ELIMINATE', target: a, both: false });
    expect(voted.day).toMatchObject({ eliminated: a });
    expect(act(voted, { type: 'NEXT' })).toMatchObject({ rigged: null, rigFirst: b, rigNames: [a, b] });
    expect(act(pair(a, b), { type: 'EXPEL', target: b })).toMatchObject({ rigged: null, rigFirst: a });
    // Tolto di notte, prima che tocchi al truccavoti: indica subito un altro nome.
    const again = act(turn({ ...g, rigged: [b, e], rigNames: [b, e] }), { type: 'EXPEL', target: e });
    expect(validateAction(again, { type: 'NEXT' })).toBe('Scegli chi indica il truccavoti.');
    // Chi torna in vita non rientra nella coppia, e non si può indicare di nuovo.
    const back = night(act(voted, { type: 'NEXT' }), { kill: d, revive: a, rig: e });
    expect(alive(back, a)).toEqual([true]);
    expect(back.rigged).toEqual([b, e]);
  });

  it('già al primo turno i voti si scambiano, dopo il doppio voto', () => {
    const v = toVote({ ...pair(a, b), doubleVote: d });
    // A riceve 6 voti semplici e uno doppio.
    const r = cast(v, { ...votes(v, [[a, 6], [b, 1]]), [d]: a });
    expect(r.day).toMatchObject({ step: 'esito', round: 1, swapped: [a, b], eliminated: b, lastTally: { [a]: 8, [b]: 1 } });
  });

  it('senza almeno un voto a testa non si scambia niente, e la coppia resta', () => {
    const v = toVote(pair(a, b));
    const r = cast(v, votes(v, [[a, 8]]));
    expect(r.day).toMatchObject({ step: 'esito', eliminated: a });
    expect(r.day!.swapped).toBeUndefined();
    const none = cast(v, votes(v, [[e, 8]]));
    expect(act(none, { type: 'NEXT' }).rigged).toEqual([a, b]);
    // Vale anche al ballottaggio.
    const second = runoff(pair(a, b), a, b);
    expect(cast(second, votes(second, [[a, 8]])).day).toMatchObject({ eliminated: a });
    expect(cast(second, votes(second, [[a, 8], [b, 1]])).day).toMatchObject({ eliminated: b, swapped: [a, b] });
  });

  it('con la conta a voce serve sapere se ha ricevuto voti anche l’altra persona', () => {
    const v = toVote(pair(a, b));
    expect(validateAction(v, { type: 'DAY_ELIMINATE', target: a })).toMatch(/ha ricevuto almeno un voto/);
    expect(validateAction(v, { type: 'DAY_ELIMINATE', target: e })).toBeNull();
    expect(act(v, { type: 'DAY_ELIMINATE', target: a, both: true }).day).toMatchObject({ eliminated: b, swapped: [a, b] });
    expect(act(v, { type: 'DAY_ELIMINATE', target: a, both: false }).day).toMatchObject({ eliminated: a });
  });

  it('se cambia chi va al ballottaggio si svela subito, e al ballottaggio non si ripete se non cambia niente', () => {
    const v = toVote(pair(a, b));
    const r = cast(v, votes(v, [[a, 4], [d, 4], [b, 1]]));
    expect([...r.day!.candidates!].sort()).toEqual([b, d].sort());
    expect(r.day!.swapped).toEqual([a, b]);
    // A non è più votabile: qui lo scambio non c'è. Annunciato al primo turno, la coppia si scioglie lo stesso.
    const end = cast(r, votes(r, [[d, 8]]));
    expect(end.day).toMatchObject({ eliminated: d, swapped: null });
    expect(act(end, { type: 'NEXT' })).toMatchObject({ rigged: null, rigFirst: null });
  });

  it('se i finalisti sono gli stessi resta segreto, e vale di nuovo al ballottaggio', () => {
    const v = toVote(pair(a, b));
    let r = cast(v, votes(v, [[a, 3], [b, 3]]));
    expect([...r.day!.candidates!].sort()).toEqual([a, b].sort());
    expect(r.day!.swapped).toBeUndefined();
    expect(r.log.some((l) => /truccati/.test(l.text))).toBe(false);
    // A pari voti non cambia niente nemmeno qui: non si annuncia, e la coppia resta.
    const tie = cast(r, votes(r, [[a, 4], [b, 4]]));
    expect(tie.day).toMatchObject({ step: 'esito', eliminated: null, finalTie: true });
    expect(act(tie, { type: 'NEXT' }).rigged).toEqual([a, b]);
    r = cast(r, votes(r, [[a, 8], [b, 1]]));
    expect(r.day).toMatchObject({ eliminated: b, swapped: [a, b] });
  });

  it('con uno solo dei due al ballottaggio non succede niente', () => {
    const v = runoff(pair(a, b), e, d);
    expect(cast(v, votes(v, [[e, 8]])).day).toMatchObject({ eliminated: e });
    const owl = toVote(pair(a, b, { owl: a }));
    const only = cast(owl, {});
    expect(only.day!.candidates).toEqual([a]);
    expect(cast(only, votes(only, [[a, 8]])).day).toMatchObject({ eliminated: a });
  });

  it('se il truccavoti muore la coppia vale lo stesso, finché non viene annunciata', () => {
    let s = pair(a, b, { kill: t });
    expect(alive(s, t)).toEqual([false]);
    s = night(sleep(s), { kill: c });
    expect(s.rigged).toEqual([a, b]);
    const v = toVote(s);
    const r = cast(v, votes(v, [[a, 7], [b, 1]]));
    expect(r.day).toMatchObject({ eliminated: b, swapped: [a, b] });
    // Con un nome solo, invece, non succede più niente.
    const half = night(sleep(night(g, { kill: t, rig: a })), { kill: c });
    expect(half).toMatchObject({ rigged: null, rigFirst: a });
  });

  it('nel ballottaggio decisivo a zero voti si sorteggia, e lo scemo scambiato vince col villaggio', () => {
    const fool = of(g, 'scemo');
    const s = { ...pair(a, fool), quietNights: 3 };
    const v = toVote(s);
    expect(v.day!.decisive).toBe(true);
    const r = cast(v, votes(v, [[a, 3], [fool, 3]]));
    const zero = cast(r, {});
    expect([a, fool]).toContain(zero.day!.eliminated);
    expect(zero.day).toMatchObject({ drawn: true });
    expect(zero.day!.swapped).toBeUndefined();
    const won = cast(r, votes(r, [[a, 2], [fool, 1]]));
    expect(won.day).toMatchObject({ eliminated: fool, swapped: [a, fool] });
    let end = act(won, { type: 'NEXT' });
    end = night(end, { kill: b });
    end = sleep(end, of(g, 'lupo'));
    end = out(night(end, { kill: d }), of(g, 'lupo', 1));
    expect(end).toMatchObject({ winner: 'villaggio', fool });
  });

  it('una partita salvata con la coppia di una volta va avanti con la regola nuova', () => {
    const old = { ...night(g, { kill: c }), rigged: [a, b] as Pair, used: { ...g.used, truccavoti: true } } as GameState;
    for (const k of ['rigFirst', 'rigNames', 'rigShown'] as const) delete old[k];
    delete old.draft.rig;
    const v = toVote(old);
    const r = cast(v, votes(v, [[a, 8], [b, 1]]));
    expect(r.day).toMatchObject({ eliminated: b, swapped: [a, b] });
    // Dopo l'annuncio può indicare di nuovo, ma non quei due.
    const next = act(r, { type: 'NEXT' });
    expect(next).toMatchObject({ rigged: null, rigNames: [a, b] });
    expect(night(next, { kill: d, rig: e })).toMatchObject({ rigged: null, rigFirst: e });
    // Una coppia già spesa non torna.
    expect(night(sleep({ ...old, rigged: null }), { kill: d, rig: a })).toMatchObject({ rigged: null, rigFirst: a });
  });
});

describe('fantasmi', () => {
  const g = table([...CORE, 'guaritrice'], { size: 9, ghosts: true });
  const c = (n: number) => of(g, 'cittadino', n);
  const first = sleep(night(g, { kill: c(0) }));

  it('chi è spaventato non vota nei due turni, né con il voto doppio', () => {
    const s = toVote(night(first, { kill: c(1), scare: c(2) }));
    expect(s.morning!.scared).toBe(c(2));
    expect(dayVoters(s).map((p) => p.id)).not.toContain(c(2));
    expect(dayVoters(s)).toHaveLength(6); // 7 vivi
    expect(validateAction(s, { type: 'DAY_VOTES', votes: { ...Object.fromEntries(dayVoters(s).map((p) => [p.id, null])), [c(2)]: null } })).toMatch(/ha visto un fantasma/);
    const r = cast(s, votes(s, [[c(3), 2], [c(2), 2]]));
    expect(r.day!.round).toBe(2);
    expect(dayVoters(r).map((p) => p.id)).not.toContain(c(2));
    // Può però essere votato, ed essere eliminato.
    expect(cast(r, votes(r, [[c(2), 4]])).day).toMatchObject({ eliminated: c(2) });
  });

  it('se il bersaglio muore nella notte lo spavento si perde; con tre vivi o meno pure', () => {
    expect(night(first, { kill: c(1), scare: c(1) }).morning!.scared).toBeNull();
    let s = sleep(night(first, { kill: c(1) }), of(g, 'lupo', 1));
    // Vivi: lupo, veggente, tenente, guaritrice, due cittadini.
    s = sleep(night(s, { kill: c(2) }), c(3));
    s = night(s, { kill: of(g, 'guaritrice'), scare: of(g, 'veggente') });
    expect(s.players.filter((p) => p.alive)).toHaveLength(3);
    expect(s).toMatchObject({ phase: 'mattina', morning: { scared: null } });
  });
});
