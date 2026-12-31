import type { Peer } from 'peerjs';
import { ARENAS } from '../arenas';
import type { OnlineLink, OnlineMatchConfig } from '../engine';
import { ROSTER } from '../roster';
import type { ArenaId, KaijuSpecies, MatchRules } from '../types';
import { updateIfOutdated } from './latestVersion';
import { delayForPing } from './lockstep';

const ICE_SERVERS: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
// PeerJS's own relays no longer exist. Without one, networks that block direct connections cannot play.
// Its password ends up readable in the published page, so it must belong to a free, capped account.
if (import.meta.env.VITE_TURN_URLS) {
  ICE_SERVERS.push({
    urls: import.meta.env.VITE_TURN_URLS.split(','),
    username: import.meta.env.VITE_TURN_USERNAME,
    credential: import.meta.env.VITE_TURN_CREDENTIAL,
  });
}
/** Short-lived relay passwords from server/turn-worker.js; without them, the servers above. */
async function findIceServers(): Promise<RTCIceServer[]> {
  if (!import.meta.env.VITE_ICE_URL) return ICE_SERVERS;
  try {
    const answer = await fetch(import.meta.env.VITE_ICE_URL, { signal: AbortSignal.timeout(5000) });
    const { iceServers } = await answer.json();
    if (answer.ok && Array.isArray(iceServers) && iceServers.length) return iceServers;
    console.warn('[Kaiju Brawler] El servidor intermedio no ha dado acceso.', answer.status);
  } catch (error) {
    console.warn('[Kaiju Brawler] No se ha podido pedir acceso al servidor intermedio.', error);
  }
  return ICE_SERVERS;
}

/** Two browsers find each other through PeerJS's public server with a short code, then talk directly. */
const PEER_PREFIX = 'kaijubrawler-';
/** Without letters and digits that look alike. */
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 5;
const PING_EVERY_MS = 500;
/** Loading models can freeze a slow computer for several seconds. */
const LOST_AFTER_MS = 20_000;
const JOIN_TIMEOUT_MS = 20_000;
const NO_ROUTE = 'No se ha podido conectar con esa sala: la red de uno de los dos no deja pasar la conexión directa. Prueba con otra red, por ejemplo con datos móviles.';

const NO_ROOM = 'No existe ninguna sala con ese código. Comprueba que tu amigo la tenga abierta.';
const FULL = 'Esa sala ya está completa.';
const RIVAL_LEFT = 'Tu rival ha salido de la sala.';
const RIVAL_LOST = 'Se ha perdido la conexión con tu rival.';

/** What the room needs from a connection: PeerJS's own, or LocalConnection. */
interface RoomConnection {
  readonly open: boolean;
  send(data: string | Int32Array): unknown;
  close(): void;
  on(event: 'data', listener: (data: unknown) => void): unknown;
  on(event: 'close' | 'error', listener: () => void): unknown;
}

export interface OnlinePick {
  kaiju: KaijuSpecies['speciesId'];
  ready: boolean;
}

export interface OnlineRoomState {
  status: 'opening' | 'waiting' | 'joining' | 'connected' | 'closed';
  isHost: boolean;
  code: string;
  error: string | null;
  notice: string | null;
  pingMs: number;
  mine: OnlinePick;
  rival: OnlinePick;
  /** The host decides these two. */
  arenaId: ArenaId;
  rules: MatchRules;
}

export interface OnlineRoomEvents {
  onChange: (state: OnlineRoomState) => void;
  onStart: (config: OnlineMatchConfig, link: OnlineLink) => void;
  onBegin: () => void;
  onPacket: (packet: Int32Array) => void;
  onRivalQuitMatch: () => void;
}

type Message =
  | { t: 'state'; seq: number; build: string; pick: OnlinePick; arenaId: ArenaId; rules: MatchRules }
  | { t: 'start'; config: Omit<OnlineMatchConfig, 'localSlot'> }
  | { t: 'loaded' | 'quit' | 'loadFailed'; matchId: number }
  | { t: 'ping' | 'pong'; at: number }
  | { t: 'full' };

export function normalizeRoomCode(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
}

function newCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (n) => CODE_LETTERS[n % CODE_LETTERS.length]).join('');
}

const isKaiju = (id: unknown) => ROSTER.some((s) => s.speciesId === id);
const isArena = (id: unknown) => ARENAS.some((a) => a.id === id);
const isRules = (r: MatchRules | undefined) =>
  Boolean(r) && [1, 3, 5].includes(r!.stocks) && [0, 90, 180, 300].includes(r!.timeLimitSeconds) &&
  [0, 50, 100].includes(r!.initialFury) && typeof r!.itemsEnabled === 'boolean' && typeof r!.eventsEnabled === 'boolean';

export class OnlineRoom {
  private peer: Peer | null = null;
  private conn: RoomConnection | null = null;
  private localSocket: WebSocket | null = null;
  private pingTimer = 0;
  private joinTimer = 0;
  private lastHeard = 0;
  private recentPings: number[] = [];
  private seq = 0;
  private rivalSeq = 0;
  private matchId = 0;
  private loaded = { mine: false, rival: 0 };
  private closed = false;

  constructor(
    private state: OnlineRoomState,
    private readonly events: OnlineRoomEvents
  ) {
    window.addEventListener('pagehide', this.leave);
    void updateIfOutdated(state.code).then((updating) => {
      if (updating || this.closed) return;
      if (import.meta.env.MODE === 'sala') this.openLocal();
      else void this.open();
    });
  }

  private update(patch: Partial<OnlineRoomState>): void {
    this.state = { ...this.state, ...patch };
    this.events.onChange(this.state);
  }

  private async open(): Promise<void> {
    const [{ Peer: PeerClass }, iceServers] = await Promise.all([import('peerjs'), findIceServers()]);
    if (this.closed) return;
    const code = this.state.isHost ? newCode() : this.state.code;
    const server = import.meta.env.VITE_PEER_SERVER as string | undefined;
    const [host, port] = server?.split(':') ?? [];
    const options = { config: { iceServers }, ...(server && { host, port: Number(port), secure: false }) };
    const peer = this.state.isHost ? new PeerClass(PEER_PREFIX + code, options) : new PeerClass(options);
    this.peer = peer;
    peer.on('open', () => {
      if (this.closed || this.conn) return;
      if (this.state.isHost) {
        this.update({ status: 'waiting', code });
      } else {
        this.joinTimer = window.setTimeout(
          () => this.fail(NO_ROUTE),
          JOIN_TIMEOUT_MS
        );
        // Unordered: every packet of inputs repeats the unconfirmed ones, so a late packet holds up nothing.
        const conn = peer.connect(PEER_PREFIX + code, { serialization: 'raw', reliable: false });
        this.attach(conn);
        conn.on('open', () => this.connected());
      }
    });
    peer.on('connection', (conn) => {
      // The seat is taken only once the connection opens, so a failed attempt leaves the room waiting.
      conn.on('open', () => {
        if (!this.conn && this.state.isHost && !this.closed) {
          this.attach(conn);
          this.connected();
        } else {
          conn.send(JSON.stringify({ t: 'full' } satisfies Message));
          window.setTimeout(() => conn.close(), 1000);
        }
      });
    });
    peer.on('disconnected', () => {
      // Only the meeting point is gone; a fight in progress does not use it.
      if (!this.closed && !peer.destroyed && !this.conn) window.setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 2000);
    });
    peer.on('error', (error) => {
      if (this.closed) return;
      if (error.type === 'unavailable-id') {
        peer.destroy();
        void this.open();
      } else if (error.type === 'peer-unavailable') {
        this.fail(NO_ROOM);
      } else if (error.type === 'browser-incompatible') {
        this.fail('Este navegador no permite jugar online. Prueba con Chrome o Edge.');
      } else if (this.state.status !== 'connected' && this.state.status !== 'waiting') {
        this.fail('No se ha podido llegar al servidor que une a los jugadores. Revisa tu conexión y vuelve a intentarlo.');
      }
    });
  }

  /** `npm run sala`: both browsers talk through the computer that serves the page (server/local-rooms.mjs). */
  private openLocal(): void {
    const { isHost } = this.state;
    const code = isHost ? newCode() : this.state.code;
    const socket = new WebSocket(`${window.location.origin.replace('http', 'ws')}/sala-local?codigo=${code}${isHost ? '&crear' : ''}`);
    socket.binaryType = 'arraybuffer';
    this.localSocket = socket;
    socket.onmessage = ({ data }) => {
      if (data === 'sala') {
        this.update({ status: 'waiting', code });
      } else if (data === 'rival') {
        const conn: RoomConnection = {
          get open() { return socket.readyState === WebSocket.OPEN; },
          send: (message) => socket.send(message),
          close: () => socket.close(),
          on: (event: string, listener: (data: unknown) => void) => {
            if (event === 'data') socket.onmessage = (message) => listener(message.data);
          },
        };
        this.attach(conn);
        this.connected();
      }
    };
    socket.onclose = ({ code: reason }) => {
      if (this.closed) return;
      if (reason === 4001) this.openLocal();
      else if (reason === 4004) this.fail(NO_ROOM);
      else if (reason === 4009) this.fail(FULL);
      else if (reason === 4000) this.fail(RIVAL_LEFT);
      else this.fail('Se ha perdido la conexión con el ordenador que sirve el juego.');
    };
  }

  private attach(conn: RoomConnection): void {
    this.conn = conn;
    conn.on('data', (data) => {
      this.lastHeard = performance.now();
      if (data instanceof ArrayBuffer) {
        if (data.byteLength % 4 === 0) this.events.onPacket(new Int32Array(data));
      } else if (typeof data === 'string') {
        try {
          this.handle(JSON.parse(data) as Message);
        } catch (error) {
          console.warn('[Kaiju Brawler] Mensaje online ilegible.', error);
        }
      }
    });
    const lost = (reason: string) => this.fail(this.state.status === 'joining' ? NO_ROUTE : reason);
    conn.on('close', () => lost(RIVAL_LEFT));
    conn.on('error', () => lost(RIVAL_LOST));
  }

  private connected(): void {
    window.clearTimeout(this.joinTimer);
    this.lastHeard = performance.now();
    this.update({ status: 'connected', notice: null });
    this.sendState();
    this.pingTimer = window.setInterval(() => {
      if (performance.now() - this.lastHeard > LOST_AFTER_MS) this.fail(RIVAL_LOST);
      else this.sendMessage({ t: 'ping', at: performance.now() });
    }, PING_EVERY_MS);
  }

  private sendMessage(message: Message): void {
    if (this.conn?.open) this.conn.send(JSON.stringify(message));
  }

  private sendState(): void {
    this.seq += 1;
    const { mine: pick, arenaId, rules } = this.state;
    this.sendMessage({ t: 'state', seq: this.seq, build: __BUILD_ID__, pick, arenaId, rules });
  }

  /** Everything here was written by the other browser, so nothing is taken without checking it. */
  private handle(message: Message): void {
    switch (message.t) {
      case 'state': {
        if (message.build !== __BUILD_ID__) {
          this.fail('Tenéis versiones distintas del juego. La antigua se actualiza sola: cread otra sala. Si vuelve a pasar, recargad la página los dos.');
          void updateIfOutdated('');
          return;
        }
        if (message.seq <= this.rivalSeq || !isKaiju(message.pick?.kaiju)) return;
        this.rivalSeq = message.seq;
        const patch: Partial<OnlineRoomState> = { rival: { kaiju: message.pick.kaiju, ready: Boolean(message.pick.ready) } };
        if (!this.state.isHost && isArena(message.arenaId) && isRules(message.rules)) {
          patch.arenaId = message.arenaId;
          patch.rules = message.rules;
        }
        this.update(patch);
        this.startIfReady();
        return;
      }
      case 'start': {
        const { config } = message;
        if (this.state.isHost || !Number.isInteger(config?.matchId) || !Number.isInteger(config.delay) ||
            config.delay < 1 || config.delay > 30 || !config.species?.every(isKaiju) || config.species.length !== 2 ||
            !isArena(config.arenaId) || !isRules(config.rules)) return;
        this.start(config);
        return;
      }
      case 'loaded':
        this.loaded.rival = message.matchId;
        this.beginIfLoaded();
        return;
      case 'loadFailed':
        if (message.matchId === this.matchId) this.fail('A tu rival no se le han cargado los modelos del juego.');
        return;
      case 'quit':
        if (message.matchId !== this.matchId) return;
        this.events.onRivalQuitMatch();
        return;
      case 'ping':
        this.sendMessage({ t: 'pong', at: Number(message.at) });
        return;
      case 'pong': {
        const ping = performance.now() - message.at;
        if (!(ping >= 0)) return;
        this.recentPings = [...this.recentPings, ping].slice(-10);
        this.update({ pingMs: Math.round(this.typicalPing()) });
        return;
      }
      case 'full':
        this.fail(FULL);
    }
  }

  private typicalPing(): number {
    return [...this.recentPings].sort((a, b) => a - b)[Math.floor(this.recentPings.length / 2)] ?? 0;
  }

  private startIfReady(): void {
    const { isHost, status, mine, rival, arenaId, rules } = this.state;
    if (!isHost || status !== 'connected' || !mine.ready || !rival.ready) return;
    const worst = [...this.recentPings].sort((a, b) => a - b)[Math.floor(this.recentPings.length * 0.8)] ?? 0;
    const config = {
      matchId: crypto.getRandomValues(new Int32Array(1))[0] || 1,
      delay: delayForPing(worst),
      species: [mine.kaiju, rival.kaiju] as OnlineMatchConfig['species'],
      arenaId,
      rules,
    };
    this.sendMessage({ t: 'start', config });
    this.start(config);
  }

  private start(config: Omit<OnlineMatchConfig, 'localSlot'>): void {
    const { matchId } = config;
    this.matchId = matchId;
    this.loaded.mine = false;
    this.update({ mine: { ...this.state.mine, ready: false }, rival: { ...this.state.rival, ready: false }, notice: null });
    this.sendState();
    this.events.onStart({ ...config, localSlot: this.state.isHost ? 0 : 1 }, {
      send: (packet) => { if (this.conn?.open) this.conn.send(packet); },
      pingMs: () => this.state.pingMs,
      onLoaded: () => {
        this.loaded.mine = true;
        this.sendMessage({ t: 'loaded', matchId });
        this.beginIfLoaded();
      },
      onLoadFailed: () => {
        this.sendMessage({ t: 'loadFailed', matchId });
        this.fail('No se han podido cargar los modelos del juego. Recarga la página.');
      },
    });
  }

  private beginIfLoaded(): void {
    if (this.loaded.mine && this.loaded.rival === this.matchId) this.events.onBegin();
  }

  public setPick(pick: Partial<OnlinePick>): void {
    this.update({ mine: { ...this.state.mine, ...pick } });
    this.sendState();
    this.startIfReady();
  }

  public setArena(arenaId: ArenaId): void {
    this.update({ arenaId });
    this.sendState();
  }

  public setRules(rules: MatchRules): void {
    this.update({ rules });
    this.sendState();
  }

  public quitMatch(): void {
    this.sendMessage({ t: 'quit', matchId: this.matchId });
  }

  public notify(notice: string): void {
    this.update({ notice });
  }

  private fail(error: string): void {
    if (this.closed) return;
    this.leave();
    this.update({ status: 'closed', error });
  }

  public leave = (): void => {
    this.closed = true;
    window.clearInterval(this.pingTimer);
    window.clearTimeout(this.joinTimer);
    window.removeEventListener('pagehide', this.leave);
    this.conn?.close();
    this.localSocket?.close();
    this.peer?.destroy();
  };
}
