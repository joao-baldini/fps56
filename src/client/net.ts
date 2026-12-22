import type { DataConnection, Peer, PeerOptions } from 'peerjs';
import { newCode } from '../shared/net.ts';

/** Ligação direta entre os dois navegadores: um canal garantido para eventos e um rápido, sem reenvio, para posições. */
export interface Wire { rel(s: string): void; fast(s: string): void; onmsg: (s: string) => void; onclose: () => void; close(): void }
export type NetError = 'nao-existe' | 'rede' | 'cheia' | 'versao';
const PREFIX = 'rixa-1v1-';

function options(): PeerOptions {
  // ?peer=localhost:9000 usa um servidor PeerJS próprio
  const p = new URLSearchParams(location.search).get('peer'), m = p && /^([\w.-]+)(?::(\d+))?$/.exec(p);
  return m ? { host: m[1], port: +(m[2] ?? 443), path: '/', secure: !m[2] || m[2] === '443' } : {};
}
const load = async (): Promise<typeof Peer> => (await import('peerjs')).Peer;

function wire(c: DataConnection, bye: () => void): Wire {
  let open = true, fast: RTCDataChannel | null = null;
  const end = () => { if (!open) return; open = false; w.onclose(); bye(); };
  const w: Wire = {
    onmsg: () => {}, onclose: () => {},
    rel: (s) => { if (open && c.open) void c.send(s); },
    fast: (s) => { if (fast?.readyState === 'open') { if (fast.bufferedAmount < 65536) try { fast.send(s); } catch { /* o canal caiu entre a verificação e o envio */ } } else w.rel(s); },
    close: () => { if (open) { open = false; setTimeout(() => { c.close(); bye(); }, 150); } },
  };
  const f = c.peerConnection.createDataChannel('rapido', { negotiated: true, id: 100, ordered: false, maxRetransmits: 0 });
  f.onopen = () => { fast = f; }; f.onmessage = (e) => w.onmsg(e.data as string);
  c.on('data', (d) => w.onmsg(d as string)); c.on('close', end); c.on('error', end); c.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed') end(); });
  return w;
}

/** Abre uma sala para até `max` convidados. Com um só, o servidor de códigos é dispensado assim que ele entra. */
export async function openRoom(max: number, onCode: (code: string) => void, onGuest: (w: Wire) => void, onError: (e: NetError) => void): Promise<() => void> {
  const P = await load(); let peer: Peer, n = 0, dead = false, tries = 0;
  // sala de um convidado só: depois que ele entra, a ligação é direta e o código não vale mais
  const idle = () => max > 1 || !n;
  const start = () => {
    const code = newCode(); peer = new P(PREFIX + code, options());
    peer.on('open', () => onCode(code));
    peer.on('connection', (c) => c.on('open', () => {
      if (n >= max) { void c.send(JSON.stringify({ t: 'no', why: 'cheia' })); setTimeout(() => c.close(), 400); return; }
      n++; onGuest(wire(c, () => { if (max === 1) peer.destroy(); else n--; }));
    }));
    // o servidor de códigos pode derrubar conexões paradas; a sala continua valendo ao reconectar
    peer.on('disconnected', () => { if (!dead && idle() && !peer.destroyed) setTimeout(() => { if (!dead && !peer.destroyed) peer.reconnect(); }, 1000); });
    peer.on('error', (e) => { if (e.type === 'unavailable-id' && tries++ < 4) { peer.destroy(); start(); } else if (!n && !dead && e.type !== 'peer-unavailable') { dead = true; peer.destroy(); onError('rede'); } });
  };
  start();
  return () => { dead = true; if (idle()) setTimeout(() => peer.destroy(), 400); };
}

export async function joinRoom(code: string): Promise<Wire> {
  const P = await load();
  return new Promise((ok, no) => {
    const peer = new P(options()), fail = (e: NetError) => { clearTimeout(t); peer.destroy(); no(new Error(e)); }, t = setTimeout(() => fail('rede'), 20000);
    peer.on('error', (e) => fail(e.type === 'peer-unavailable' ? 'nao-existe' : 'rede'));
    peer.on('open', () => { const c = peer.connect(PREFIX + code, { reliable: true, serialization: 'raw' }); c.on('open', () => { clearTimeout(t); ok(wire(c, () => peer.destroy())); }); });
  });
}
