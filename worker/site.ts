/** Quello che vale per tutto il sito: manutenzione, accesso del Superadmin, registro di stanze e partite. */
import { DurableObject } from 'cloudflare:workers';
import { PAGE, type MatchPage, type MatchRow, type MatchState, type Page, type Report, type RoomPage, type RoomRow, type RoomState } from '../src/online/registry';
import type { Env } from './env';

/** Una password più corta non basta contro chi prova a caso: l'accesso resta spento. */
const MIN_PASSWORD = 12;
const TRIES = 5;
const TRIES_MS = 15 * 60_000;
const SESSION_MS = 12 * 3_600_000;

export type LoginResult = { token: string; seconds: number } | { error: 'spento' | 'troppi' | 'errate' };

const hex = (bytes: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const utf8 = (s: string) => new TextEncoder().encode(s);
const sha256 = async (s: string) => hex(await crypto.subtle.digest('SHA-256', utf8(s)));
async function sign(key: string, text: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', utf8(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, utf8(text)));
}

const TABLES = `
CREATE TABLE IF NOT EXISTS stanze (id TEXT PRIMARY KEY, codice TEXT NOT NULL, creata INTEGER NOT NULL, usata INTEGER NOT NULL, modo TEXT NOT NULL,
  host TEXT, persone INTEGER NOT NULL, collegati INTEGER NOT NULL, stato TEXT NOT NULL, chiusa INTEGER);
CREATE TABLE IF NOT EXISTS partite (id TEXT PRIMARY KEY, stanza TEXT NOT NULL, codice TEXT NOT NULL, modo TEXT NOT NULL, inizio INTEGER NOT NULL,
  aggiornata INTEGER NOT NULL, fine INTEGER, giocatori INTEGER NOT NULL, bot INTEGER NOT NULL, notte INTEGER NOT NULL, stato TEXT NOT NULL, vincitore TEXT);
CREATE INDEX IF NOT EXISTS partite_stanza ON partite (stanza);
CREATE TABLE IF NOT EXISTS sessioni (chiave TEXT PRIMARY KEY, prova TEXT NOT NULL, scade INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tentativi (chi TEXT NOT NULL, quando INTEGER NOT NULL);
`;

type Row = Record<string, SqlStorageValue>;

export class SiteDO extends DurableObject<Env> {
  private ready = false;

  private run<T extends Row>(query: string, ...args: SqlStorageValue[]): T[] {
    if (!this.ready) this.ctx.storage.sql.exec(TABLES);
    this.ready = true;
    return this.ctx.storage.sql.exec<T>(query, ...args).toArray();
  }

  /* ---------- Manutenzione ---------- */

  async maintenance(): Promise<boolean> {
    return (await this.ctx.storage.get<boolean>('manutenzione')) ?? false;
  }

  async setMaintenance(on: boolean) {
    await this.ctx.storage.put('manutenzione', on);
  }

  /* ---------- Accesso ---------- */

  private credentials(): string | null {
    const { SUPERADMIN_USER: user, SUPERADMIN_PASSWORD: password } = this.env;
    return user && password && password.length >= MIN_PASSWORD ? JSON.stringify([user, password]) : null;
  }

  /** `who`: l'indirizzo di chi prova. Dopo cinque errori aspetta un quarto d'ora. */
  async login(user: string, password: string, who: string): Promise<LoginResult> {
    const right = this.credentials();
    if (!right) return { error: 'spento' };
    const now = Date.now();
    this.run('DELETE FROM tentativi WHERE quando < ?', now - TRIES_MS);
    const [{ n }] = this.run<{ n: number }>('SELECT COUNT(*) AS n FROM tentativi WHERE chi = ?', who);
    if (n >= TRIES) return { error: 'troppi' };
    // Prima si segna, poi si confronta: tante richieste insieme non passano sotto al limite.
    this.run('INSERT INTO tentativi (chi, quando) VALUES (?, ?)', who, now);
    // Si confrontano due firme con una chiave a caso: il tempo del confronto non dice niente sulla password.
    const key = random();
    const [a, b] = await Promise.all([sign(key, right), sign(key, JSON.stringify([user, password]))]);
    if (a !== b) return { error: 'errate' };
    const token = random();
    const [id, proof] = await Promise.all([sha256(token), sign(token, right)]);
    this.run('DELETE FROM tentativi WHERE chi = ?', who);
    this.run('DELETE FROM sessioni WHERE scade < ?', now);
    this.run('INSERT INTO sessioni (chiave, prova, scade) VALUES (?, ?, ?)', id, proof, now + SESSION_MS);
    return { token, seconds: SESSION_MS / 1000 };
  }

  /** L'accesso è ancora valido? Cambiando le credenziali quelli di prima decadono. */
  async session(token: string): Promise<boolean> {
    const right = this.credentials();
    if (!right || !token) return false;
    const [id, proof] = await Promise.all([sha256(token), sign(token, right)]);
    const [found] = this.run<{ prova: string }>('SELECT prova FROM sessioni WHERE chiave = ? AND scade > ?', id, Date.now());
    return found?.prova === proof;
  }

  async logout(token: string) {
    this.run('DELETE FROM sessioni WHERE chiave = ?', await sha256(token));
  }

  /* ---------- Registro ---------- */

  /** La stanza racconta com'è adesso. */
  async report({ room: r, match: m }: Report) {
    this.run(
      `INSERT INTO stanze VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL) ON CONFLICT (id) DO UPDATE SET usata = excluded.usata, modo = excluded.modo,
        host = excluded.host, persone = excluded.persone, collegati = excluded.collegati, stato = excluded.stato, chiusa = NULL`,
      r.id, r.code, r.created, r.used, r.mode, r.host, r.people, r.online, r.state,
    );
    if (m)
      this.run(
        `INSERT INTO partite VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET aggiornata = excluded.aggiornata,
          fine = CASE WHEN excluded.fine IS NULL THEN NULL ELSE COALESCE(fine, excluded.fine) END, bot = excluded.bot, notte = excluded.notte,
          stato = excluded.stato, vincitore = excluded.vincitore`,
        m.id, r.id, m.code, m.mode, m.started, m.updated, m.ended, m.players, m.bots, m.night, m.state, m.winner,
      );
    this.interrupt(r.id, m?.id ?? '');
  }

  /** La stanza è scaduta senza che nessuno la chiudesse. Quelle chiuse da chi le gestisce si tolgono con `forgetRooms`. */
  async closed(id: string) {
    this.run(`UPDATE stanze SET stato = 'chiusa', collegati = 0, chiusa = ? WHERE id = ?`, Date.now(), id);
    this.interrupt(id, '');
  }

  /** Le partite della stanza rimaste a metà non finiranno più. */
  private interrupt(room: string, except: string) {
    this.run(`UPDATE partite SET stato = 'interrotta', fine = aggiornata WHERE stanza = ? AND id <> ? AND stato IN ('corso', 'pausa')`, room, except);
  }

  async rooms(state: RoomState | null, page: number): Promise<RoomPage> {
    return this.page<RoomRow, RoomState>(
      `SELECT id, codice AS code, creata AS created, usata AS used, modo AS mode, host, persone AS people, collegati AS online, stato AS state,
        chiusa AS closed FROM stanze`, 'stanze', 'usata', state, page,
    );
  }

  async matches(state: MatchState | null, page: number): Promise<MatchPage> {
    return this.page<MatchRow, MatchState>(
      `SELECT id, codice AS code, modo AS mode, inizio AS started, aggiornata AS updated, fine AS ended, giocatori AS players, bot AS bots,
        notte AS night, stato AS state, vincitore AS winner FROM partite`, 'partite', 'inizio', state, page,
    );
  }

  private page<T, S extends string>(select: string, table: 'stanze' | 'partite', order: string, state: S | null, page: number): Page<T, S> {
    // Una riga in più dice se ce ne sono altre.
    const rows = this.run(
      `${select} WHERE ?1 IS NULL OR stato = ?1 ORDER BY ${order} DESC, id LIMIT ${PAGE + 1} OFFSET ?2`, state, page * PAGE,
    ) as unknown as T[];
    const counts = this.run<{ stato: string; n: number }>(`SELECT stato, COUNT(*) AS n FROM ${table} GROUP BY stato`);
    return {
      rows: rows.slice(0, PAGE),
      counts: Object.fromEntries(counts.map((c) => [c.stato, c.n])) as Page<T, S>['counts'],
      more: rows.length > PAGE,
    };
  }

  /** Toglie dal registro le stanze, con tutte le loro partite. */
  async forgetRooms(ids: string[]) {
    for (const id of ids) {
      this.run('DELETE FROM partite WHERE stanza = ?', id);
      this.run('DELETE FROM stanze WHERE id = ?', id);
    }
  }

  async forgetMatches(ids: string[]) {
    for (const id of ids) this.run('DELETE FROM partite WHERE id = ?', id);
  }
}
