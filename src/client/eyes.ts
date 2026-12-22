import { clamp, dist2d, lerp, lerpAngle, v3 } from '../shared/math.ts';
import { C4_SLOT, newPlayer, type PlayerState } from '../shared/player.ts';
import { NADES, WEAPONS, type NadeId } from '../shared/weapons.ts';
import type { PublicPlayer } from '../shared/protocol.ts';

/** Os olhos de um companheiro: monta, com o que se sabe dele, o estado que a arma na mão, a mira e o placar de vida esperam. */
export class Eyes {
  p: PlayerState; yaw = 0; pitch = 0; private w = ''; private reloading = false;
  constructor(o: PublicPlayer) { this.p = newPlayer(o.id, o.name, o.team, o.bot); this.p.alive = true; }
  update(l: PublicPlayer, o: PublicPlayer, k: number, dt: number): void {
    const p = this.p, w = WEAPONS[o.w] ?? WEAPONS.knife; p.t += dt; if (dist2d(l.pos, o.pos) > 1.5) k = 1;
    p.pos = v3(lerp(l.pos.x, o.pos.x, k), lerp(l.pos.y, o.pos.y, k), lerp(l.pos.z, o.pos.z, k)); p.vel = o.vel; p.crouch = lerp(l.crouch, o.crouch, k); p.onGround = o.ground;
    this.yaw = p.yaw = lerpAngle(l.yaw, o.yaw, k); this.pitch = p.pitch = lerp(l.pitch, o.pitch, k); p.px = lerp(l.px, o.px, k); p.py = lerp(l.py, o.py, k);
    p.hp = o.hp; p.armor = o.ap; p.helmet = o.helmet; p.knife = o.knife; p.bomb = o.bomb; p.using = o.using; p.shots = o.shots; p.zoom = clamp(o.zoom, 0, w.zoom?.length ?? 0); p.pin = o.pin; p.level = o.level;
    p.guns = [null, null]; p.nade = '';
    if (o.w === 'c4') p.slot = C4_SLOT; else if (o.w === 'zeus') p.slot = 5; else if ((NADES as readonly string[]).includes(o.w)) { p.slot = 4; p.nade = o.w as NadeId; p.nades = { ...p.nades, [o.w]: 1 }; }
    else if (w.cls === 'knife') p.slot = 3; else { const pistol = w.cls === 'pistol'; p.slot = pistol ? 2 : 1; p.guns[pistol ? 1 : 0] = { id: w.id, mag: o.mag, res: o.res, alt: o.alt }; }
    // saque e recarga começam quando se vê a mudança; no primeiro quadro a arma já está na mão
    if (this.w !== o.w) { p.drawEnd = this.w ? p.t + w.draw : 0; this.w = o.w; }
    if (this.reloading !== o.reloading) { this.reloading = o.reloading; p.reloadEnd = o.reloading ? p.t + w.reload : 0; }
  }
}
