import type { Vec3 } from '../shared/math.ts';
import type { WeaponDef } from '../shared/weapons.ts';
import type { StepSound } from '../shared/materials.ts';
import { settings } from './settings.ts';

/** Sons sintetizados na hora: cada efeito é um buffer gerado uma vez e tocado em 3D. */
export class Sound {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private bufs = new Map<string, AudioBuffer>();

  unlock(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 5; this.out = this.ctx.createGain(); this.out.connect(c).connect(this.ctx.destination); this.volume();
  }
  volume(): void { if (this.ctx) this.out.gain.value = settings.volume; }
  listener(p: Vec3, f: Vec3): void {
    const l = this.ctx?.listener; if (!l?.positionX) return;
    l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z;
  }
  private make(key: string, dur: number, fn: (t: number, n: number) => number): AudioBuffer {
    let b = this.bufs.get(key); if (b) return b;
    const sr = this.ctx!.sampleRate, N = Math.floor(sr * dur); b = this.ctx!.createBuffer(1, N, sr); const d = b.getChannelData(0);
    for (let i = 0; i < N; i++) d[i] = Math.tanh(fn(i / sr, Math.random() * 2 - 1)) * Math.min(1, (N - i) / 400);
    this.bufs.set(key, b); return b;
  }
  private play(b: AudioBuffer, vol: number, at?: Vec3, o: { rate?: number; muffled?: boolean; ref?: number; delay?: number } = {}): void {
    const c = this.ctx!, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = o.rate ?? 1; g.gain.value = vol; let n: AudioNode = s;
    if (o.muffled) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; n = n.connect(f); }
    n = n.connect(g);
    if (at) { const p = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = o.ref ?? 4; p.rolloffFactor = 1.3; p.positionX.value = at.x; p.positionY.value = at.y; p.positionZ.value = at.z; n = n.connect(p); }
    n.connect(this.out); s.start(c.currentTime + (o.delay ?? 0));
  }
  /** Cada classe tem corpo, estalo e cauda próprios; o calibre de cada arma desloca o timbre. */
  shot(w: WeaponDef, quiet: boolean, at?: Vec3, muffled = false): void {
    if (!this.ctx) return;
    if (w.cls === 'taser') { const b = this.make('zeus', 0.5, (t, n) => Math.sign(Math.sin(6.28 * 95 * t)) * n * Math.exp(-t * 7) * 0.9 + n * Math.exp(-t * 60) * 1.4); this.play(b, 0.5, at, { muffled, ref: 6 }); return; }
    const hv = w.id === 'deagle' || w.id === 'r8', big = w.id === 'awp' ? 1 : w.cls === 'sniper' ? 0.7 : w.pellets ? 0.8 : w.id === 'm249' || w.id === 'negev' ? 0.55 : w.cls === 'rifle' ? 0.45 : hv ? 0.6 : w.cls === 'smg' ? 0.16 : 0.2;
    // 0,85 a 1,15: armas da mesma classe não soam iguais
    let h = 0; for (const c of w.id) h = (h * 31 + c.charCodeAt(0)) % 997; const tone = 0.85 + (h / 997) * 0.3, dark = w.id === 'ak47' ? 0.8 : 1; let lp = 0, l2 = 0;
    const b = this.make((quiet ? 'q' : 's') + w.id, quiet ? 0.28 : 0.5 + big * 0.7, (t, n) => {
      const k = quiet ? 0.28 : 0.75 * dark; lp += (n - lp) * k; l2 += (n - l2) * 0.06;
      const echo = quiet ? 0 : l2 * Math.exp(-Math.max(0, t - 0.09) * 6) * (t > 0.09 ? 0.7 : 0);
      return lp * Math.exp(-t * (quiet ? 34 : 26 - big * 12)) * (quiet ? 1.1 : 2.4) + l2 * Math.exp(-t * (quiet ? 22 : 9 - big * 4)) * (quiet ? 1.2 : 2.6) + echo + Math.sin(2 * Math.PI * tone * dark * (60 + 110 * Math.exp(-t * 34)) * t) * Math.exp(-t * (16 - big * 7)) * (quiet ? 0.35 : 1.2);
    });
    this.play(b, (quiet ? 0.32 : 0.62) * (at ? 1.5 : 1), at, { rate: 0.97 + Math.random() * 0.06, muffled, ref: quiet ? 4 : 11 });
  }
  step(m: StepSound, at?: Vec3, muffled = false, soft = false): void {
    if (!this.ctx) return;
    if (soft) {
      // Sola no piso empoeirado. Sem ressonância de metal nem pico no ataque.
      const take = Math.floor(Math.random() * 7);
      const toe = 0.049 + take * 0.003, sr = this.ctx.sampleRate;
      const cutoff = (hz: number) => 1 - Math.exp(-2 * Math.PI * hz / sr);
      const low = cutoff(80), mid = cutoff(360), high = cutoff(m === 'sand' ? 950 : 1650);
      let bass = 0, body = 0, grit = 0;
      const b = this.make('dust-' + m + take, 0.25, (t, n) => {
        bass += (n - bass) * low; body += (n - body) * mid; grit += (n - grit) * high;
        const u = Math.max(0, t - toe);
        const heel = (1 - Math.exp(-t * 210)) * Math.exp(-t * 26);
        const roll = (1 - Math.exp(-u * 110)) * Math.exp(-u * 21);
        return (body - bass) * (2.5 * heel + 1.35 * roll) + (grit - body) * (0.27 * heel + 0.58 * roll);
      });
      this.play(b, at ? 0.62 : 0.17, at, { rate: 0.9 + Math.random() * 0.15, muffled, ref: 3 });
      return;
    }
    // Impacto do calcanhar, contato da sola e atrito. Quatro amostras por piso.
    const [weight,grain,decay] = {
      stone:[0.85,0.58,28], metal:[0.72,0.75,24], wood:[1,0.42,23],
      sand:[0.38,0.78,17], grass:[0.32,0.68,19]
    }[m];
    const take=Math.floor(Math.random()*4), toe=0.043+take*0.006;
    let bass=0, body=0, air=0;
    const b=this.make('boot-'+m+take,0.29,(t,n)=>{
      bass+=(n-bass)*0.024; body+=(n-body)*0.13; air+=(n-air)*0.54;
      const u=Math.max(0,t-toe), heel=Math.min(t*750,1)*Math.exp(-t*decay);
      const sole=Math.min(u*270,1)*Math.exp(-u*decay*0.86);
      const scuff=(air-body)*grain*(heel*0.52+sole*0.83);
      const knock=(bass*5.6+body*0.72)*weight*(heel+0.57*sole);
      const ring=m==='metal' ? 0.12*Math.sin(t*2980)*Math.exp(-t*17) :
        m==='wood' ? 0.14*Math.sin(t*845)*Math.exp(-t*24) : 0;
      return knock+scuff+ring;
    });
    this.play(b,at?0.91:0.23,at,{rate:0.94+Math.random()*0.12,muffled,ref:3.4});
  }
  plant(at?: Vec3): void {
    if (!this.ctx) return;
    const buf=this.make('plant-start',0.38,(t,n)=>{
      const snap=(start:number,hz:number,fall:number)=>{
        const u=t-start;
        return u<0?0:(1.45*n+0.68*Math.sin(2*Math.PI*hz*u))*Math.exp(-fall*u);
      };
      return snap(0,460,43)+0.93*snap(0.072,1780,64)+
        (t>0.15?0.38*Math.sin(2*Math.PI*2570*t)*Math.exp(-(t-0.15)*21):0);
    });
    this.play(buf,at?0.91:0.58,at,{ref:8});
  }
  click(kind: 'mag' | 'bolt' | 'dry' | 'draw' | 'ui' | 'buy' | 'pin' | 'bounce' | 'pump' | 'shell' | 'screw' | 'swing' | 'stab', at?: Vec3, delay = 0): void {
    if (!this.ctx) return;
    const [f, d, v] = { mag: [520, 60, 0.3], bolt: [1500, 50, 0.32], dry: [2300, 110, 0.2], draw: [800, 45, 0.18], ui: [900, 90, 0.12], buy: [660, 30, 0.2], pin: [3000, 60, 0.18], bounce: [1100, 40, 0.5], pump: [420, 34, 0.42], shell: [980, 70, 0.26], screw: [1700, 26, 0.2], swing: [160, 26, 0.16], stab: [120, 40, 0.5] }[kind];
    const b = this.make('c' + kind, 0.15, (t, n) => (n * 0.7 + Math.sin(6.28 * f * t) * 0.6 + ((kind === 'bolt' || kind === 'pump') && t > 0.06 ? n * Math.exp(-(t - 0.06) * 70) : 0)) * Math.exp(-t * d)); this.play(b, v, at, { delay });
  }
  /** Porta de chapa: trinco, rangido curto e a batida no fim do curso. */
  door(open: boolean, at: Vec3): void {
    if (!this.ctx) return; let lp = 0;
    const b = this.make('d' + open, 0.75, (t, n) => {
      lp += (n - lp) * 0.2; const end = t - (open ? 0.36 : 0.33), hz = 310 + 90 * Math.sin(t * 9) + (open ? 60 * t : -80 * t);
      return (n * 0.5 + Math.sin(6.28 * 1450 * t)) * 0.5 * Math.exp(-t * 85) + (t > 0.04 && end < 0 ? (Math.sin(6.28 * hz * t + 2.4 * Math.sin(6.28 * 47 * t)) * 0.13 + lp * 0.4) : 0)
        + (end > 0 ? (lp * 2.4 + Math.sin(6.28 * 92 * end) * 0.9 + Math.sin(6.28 * 236 * end) * 0.35) * Math.exp(-end * (open ? 16 : 11)) : 0);
    });
    this.play(b, open ? 0.7 : 0.95, at, { ref: 8 });
  }
  device(at: Vec3, kind: 'pulse' | 'urgent' | 'defuse'): void {
    if (!this.ctx) return;
    const click = kind === 'defuse', freq = kind === 'urgent' ? 2280 : 1690;
    const buf = this.make(kind, click ? 0.36 : 0.115, (t, noise) => {
      const ring = (hz: number) => Math.sin(2 * Math.PI * hz * t);
      if (click) {
        const dt = t < 0.103 ? t : t - 0.103;
        return (noise * 1.8 + ring(t < 0.103 ? 820 : 1230)) * Math.exp(-dt*54)
          + (t > 0.13 ? 0.42 * ring(3100) * Math.exp(-(t-0.13)*14) : 0);
      }
      return Math.min(1,t*600)*Math.exp(-t*21)*(ring(freq)+0.32*ring(freq*2)+0.2*ring(840));
    });
    this.play(buf,click ? 0.88 : 0.56,at,{ref:click ? 9 : 7});
  }

  tone(kind: 'hit' | 'head' | 'kill' | 'beep' | 'win' | 'lose' | 'plant' | 'go', at?: Vec3): void {
    if (!this.ctx) return;
    const N: Record<string, [number[], number, number]> = { hit: [[240], 0.09, 0.3], head: [[1900, 2850], 0.26, 0.32], kill: [[523, 784], 0.3, 0.24], beep: [[1960], 0.09, 0.5], win: [[523, 659, 784, 1046], 0.9, 0.2], lose: [[392, 330, 262], 0.9, 0.2], plant: [[440, 440, 660], 0.6, 0.24], go: [[660, 990], 0.35, 0.18] };
    const [f, d, v] = N[kind], seq = d > 0.29;
    const b = this.make('t' + kind, d, (t) => f.reduce((s, q, i) => { const u = t - (seq ? (i * d) / (f.length + 1) : 0); return u < 0 ? s : s + Math.sin(6.28 * q * u) * Math.exp(-u * (seq ? 9 : 24)); }, 0) * 0.8); this.play(b, v, at, { ref: 6 });
  }
  boom(kind: string, at: Vec3): void {
    if (!this.ctx) return; const s = kind === 'smoke', big = kind === 'bomb'; let lp = 0;
    const b = this.make('b' + kind, s ? 1 : big ? 2.6 : 1.3, (t, n) => { lp += (n - lp) * (s ? 0.5 : 0.14); return s ? lp * 0.6 * Math.exp(-t * 4) : (lp * 3 + Math.sin(6.28 * (38 + 60 * Math.exp(-t * 14)) * t) * 1.5) * Math.exp(-t * (big ? 1.7 : 4)); }); this.play(b, s ? 0.5 : 1.2, at, { ref: big ? 30 : 11 });
  }
}
export const sound = new Sound();
