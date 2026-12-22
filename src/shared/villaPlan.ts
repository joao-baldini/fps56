import { dist2d, v3, type Vec3 } from './math.ts';
import type { Client, Match } from './match.ts';
import type { Intel, Order } from './squad.ts';
import type { Court, GameMap, Play } from './maps/builder.ts';

const pt = (x:number,z:number,y=0) => v3(x,y,z);
const courts: Court[] = [
  {
    via: pt(4,12), cut: pt(24,-15), through: pt(34,24), entry: pt(34,2), short: pt(17,-8,1.7),
    line: [pt(30,10),pt(33,10),pt(31,12),pt(35,12),pt(28,14)],
    balcony: [pt(12,-9,1.7),pt(11,-11,1.7),pt(15,-9,1.7)],
    plant: pt(29.9,-9), smoke: pt(23,-21), fire: pt(38,-15), flash: pt(32,-11),
    clear: [pt(38,-8),pt(31,-16),pt(34,-5),pt(23,-13)],
    hold: [pt(37,-13),pt(25,-15),pt(34,-20),pt(23,-5),pt(39,-7),pt(22,-19)],
    after: [pt(36,-7),pt(25,-8),pt(31,-15),pt(39,-17),pt(23,-12)],
    recover: [pt(31,-15),pt(23,-10),pt(35,-10),pt(29,-19)],
  },
  {
    via: pt(4,12), cut: pt(-25,-26), through: pt(-39,18), entry: pt(-36,-12), short: pt(-23,-14),
    line: [pt(-33,0),pt(-36,1),pt(-34,3),pt(-37,4),pt(-33,5)],
    balcony: [pt(-21,-9),pt(-18,-10),pt(-23,-11)],
    plant: pt(-29,-20), smoke: pt(-20,-29), fire: pt(-38,-21), flash: pt(-31,-20),
    clear: [pt(-39,-22),pt(-29,-27),pt(-35,-17),pt(-23,-24)],
    hold: [pt(-38,-21),pt(-24,-24),pt(-35,-27),pt(-28,-20),pt(-36,-19),pt(-22,-30)],
    after: [pt(-35,-19),pt(-28,-24),pt(-39,-22),pt(-28,-15),pt(-23,-20)],
    recover: [pt(-29,-26),pt(-24,-19),pt(-36,-26),pt(-31,-16)],
  }
];
const AZULEJO: Play = { courts, mid: [pt(-4,-12),pt(4,-12),pt(-7,-6)], midLook: [pt(3,11),pt(-7,6),pt(9,-5)] };
/** Jogadas escritas para o mapa, se houver. */
export const playOf = (map: GameMap): Play | undefined => map.play ?? (map.id==='azulejo' ? AZULEJO : undefined);
// Cada par mantém uma linha longa e outra cruzada, com recuos junto à cobertura.
const defense = [
  {
    long:[pt(34,-20),pt(29.6,-14),pt(38,-17),pt(37,-13)],
    cross:[pt(25,-15),pt(39,-7),pt(22,-19),pt(23,-5)],
    lane:[pt(34,2),pt(33,0),pt(31,-1)], link:[pt(17,-8,1.7),pt(20,-8,1.35)],
    choke:pt(34,1), connection:pt(19,-8,1.7), swing:pt(33,-2), trail:pt(31,-6), ready:pt(35,-9.5), follow:pt(35,-5),
    spare:pt(23,-13), flash:pt(34,2)
  },
  {
    long:[pt(-36,-19),pt(-37,-28),pt(-34,-26),pt(-30,-25)],
    cross:[pt(-24,-24),pt(-22,-30),pt(-28,-20),pt(-38,-21)],
    lane:[pt(-36,-12),pt(-34,-14),pt(-31,-14)], link:[pt(-22,-12),pt(-23,-14)],
    choke:pt(-36,-12), connection:pt(-23,-12), swing:pt(-36,-15), trail:pt(-32,-18), ready:pt(-36,-19), follow:pt(-34,-17),
    spare:pt(-23,-20), flash:pt(-36,-11)
  }
];
const middle = [pt(-4,-12),pt(4,-12),pt(-7,-6),pt(6,-5)];
const midAngles = [pt(-5,1),pt(6,1),pt(0,2),pt(-7,6)];

const styles = ['split 3+2','entrada longa','pressão no meio','contato','finta e volta','entrada rápida com flash','pinça pelo fundo','finta dupla e corte pelo meio'];

/** Execuções, defesa e retomada com lugares marcados à mão. Os papéis duram a rodada. Perder o primeiro não muda a granada de quem já está alinhado. */
export class VillaPlan {
  private style:number;
  private attackSeed:number;
  private pattern:number;
  private pushSite:number;
  private midFlasher=-1;
  private midPop=0;
  private flasher=-1;
  private pop=0;
  private shift=new Map<number,number>();
  private nextMove=new Map<number,number>();
  private roles = new Map<number,number>();
  private passed = new Set<number>();
  private launch = 0;
  private rotated = -1;
  private rotateUntil = 0;
  private tapAt = -1;
  private announced = false;

  readonly play:Play;

  constructor(round:number, seed:number, play:Play=AZULEJO) {
    this.play = play;
    this.pattern=Math.imul(seed+round*31,0x9e3779b1)>>>0;
    this.pushSite=(this.pattern>>>10)%2;
    this.attackSeed=Math.abs(seed);
    this.style = (round-1 + Math.abs(seed)%5)%5;
  }

  attack(m:Match,bots:Client[],carrier:Client|undefined,site:number,set:(c:Client,o:Order)=>void,say:(msg:string)=>void) {
    const {courts}=this.play, s=courts[site], t=m.time, elapsed=m.phase==='live'?t-m.liveAt:0;
    const style=s.flank ? (m.round-1+this.attackSeed+styles.length)%styles.length : this.style;
    if (!this.roles.size) bots.filter(c=>c!==carrier).forEach((c,i)=>this.roles.set(c.p.id,i));
    const role=(c:Client)=>c===carrier?4:(this.roles.get(c.p.id)??2)%5;
    const mid=(i:number)=>{
      switch(style) {
        case 0: return i===1 || i===3;
        case 2: return i===0 || i===1 || i===3;
        case 3: case 6: return i===3;
        case 7: return i===0 || i===1;
        default: return false;
      }
    };
    const flanking=(i:number)=>style===6 && i===1;
    const palace=site===0 && (style===1 || style===3) ? this.play.palace : undefined;
    const stage=(i:number)=>flanking(i)?s.flank!.stage:palace && i===3 ? palace.exit : mid(i)?s.balcony[i===1?0:i===0?2:1]:s.line[i];
    if (!this.announced && elapsed>0) {
      say(m.map.sites[site].name+' · '+(palace?'caverna e palácio':styles[style])); this.announced=true;
    }
    const ready=bots.filter(c=>dist2d(c.p.pos,stage(role(c)))<3).length;
    if (!this.launch && elapsed>0 && ((style===5 && ready>=Math.min(3,bots.length)) || ready===bots.length || (style!==6 && ready>=bots.length-1 && elapsed>15) || elapsed>(this.play.defense?29:23) || m.phaseEnd-t<28))
      this.launch=t+(style===5?0.15:0.8);
    const age=this.launch ? t-this.launch : -99;
    for (const c of bots) {
      const id=c.p.id, i=role(c), isMid=mid(i), at=stage(i);
      const key='villa'+site+'-'+i+'-';
      const look = [flanking(i)?s.plant:palace && i===3 ? s.plant : isMid?s.short:s.entry,...s.hold.slice(0,2)];
      if (!this.launch && ((style===4 && i===3 && elapsed<9) || (style===7 && i<2 && elapsed<7))) {
        const other=courts[1-site];
        set(c,{kind:'ir',key:key+'fake',to:other.line[style===7?i:2],smoke:i===1?undefined:other.entry,look:[other.entry]});
        continue;
      }
      if (!this.launch && !this.passed.has(id)) {
        const via=flanking(i)?s.flank!.via:palace && i===3 ? palace.via : isMid ? s.via : s.through;
        if (dist2d(c.p.pos,via)<3.5 || elapsed>12 || dist2d(c.p.pos,at)<dist2d(via,at)-2) this.passed.add(id);
        else { set(c,{kind:'ir',key:key+'via',to:via,look,quiet:flanking(i)}); continue; }
      }
      // A fumaça demora a assentar. A luz sai depois, enquanto os primeiros cruzam o portão.
      const delay=style===5?0:[0,0.8,1.55,0.12,0][i];
      const fire=flanking(i)?s.flank!.fire:isMid ? s.splitFire ?? (site===0 && this.play.palace ? s.hold[1] : s.fire) : s.fire;
      const util = style===5 && i!==2 ? {} : i===0 ? {smoke:isMid?s.splitSmoke??s.smoke:s.smoke} : i===1 ? {fire} : i===2 ? {flash:s.flash} :
        i===3 ? {smoke:isMid?s.splitCut??s.cut:s.cut} : {};
      if (age < (style===5?1.3:2.85) + (isMid ? 0.65 : 0) + (c===carrier ? 1.25 : 0)) {
        set(c,{kind:age<delay?'juntar':'segurar',key:key+(age<delay?'prep':'release'),to:at,
          quiet:(style===3 || flanking(i)) && !this.launch,look,site,...util});
      } else if (c===carrier) {
        set(c,{kind:'plantar',key:key+'plant',to:s.plant,check:s.hold,site});
      } else {
        set(c,{kind:'ir',key:key+'take',to:s.clear[i%4],look:[s.smoke,s.short],check:s.hold,site});
      }
    }
  }

  listen(m:Match,team:number) {
    if (this.midFlasher>=0 && !this.midPop) {
      const flash=m.nades.find(n=>n.owner===this.midFlasher && n.kind==='flash');
      if (flash) this.midPop=flash.born+1.55;
    }
    if (this.flasher>=0 && !this.pop) {
      const flash=m.nades.find(n=>n.owner===this.flasher && n.kind==='flash');
      if (flash) this.pop=flash.born+1.55;
    }
    if (m.bomb.state!=='planted' || m.side(team)!==0) return;
    for (const n of m.heard) if (n.kind==='other' && dist2d(n.pos,m.bomb.pos)<2 &&
      [...m.clients.values()].some(c=>c.p.team===team && c.p.alive && dist2d(n.pos,c.p.pos)<n.r))
        this.tapAt=m.time+2;
  }

  // Retomada por dois acessos. Quem tem kit assume o desarme, só o apoio usa a luz.
  private assigned = -1;
  retake(m:Match,bots:Client[],set:(c:Client,o:Order)=>void,eta:Map<Client,number>,foes:number) {
    const bomb=m.bomb, s=this.play.courts[bomb.site==='A'?0:1], left=bomb.end-m.time;
    const finish=(c:Client)=>eta.get(c)!+(c.p.kit?5:10);
    const score=(c:Client)=>finish(c)-(c.p.id===this.assigned?1.5:0)-(foes && c.p.nades.smoke?0.75:0);
    const ranked=[...bots].sort((a,b)=>score(a)-score(b));
    const chosen=ranked.find(c=>finish(c)+0.4<left) ?? ranked[0];
    this.assigned=m.act?.type==='defuse'?m.act.pid:chosen.p.id;
    const defuser=bots.find(c=>c.p.id===this.assigned);
    const cover=ranked.filter(c=>c!==defuser);
    const slack=left-finish(chosen), fighting=foes>0 && !m.act;
    const smoker=fighting && slack>4 && !m.smokes.some(f=>dist2d(f.pos,bomb.pos)<3)
      ? [defuser,...cover].find(c=>c && c.p.nades.smoke && dist2d(c.p.pos,bomb.pos)>6 && dist2d(c.p.pos,bomb.pos)<24)
      : undefined;
    if (defuser) set(defuser,{kind:'desarmar',key:'kit'+(smoker===defuser)+'-'+(slack>9),to:bomb.pos,
      quiet:fighting && slack>9,check:s.clear,smoke:smoker===defuser?bomb.pos:undefined});
    const flasher=fighting && slack>6 && defuser && dist2d(defuser.p.pos,bomb.pos)>11
      ? cover.find(c=>c!==smoker && c.p.nades.flash && dist2d(c.p.pos,bomb.pos)>12) : undefined;
    cover.forEach((c,i)=>{
      const utility=c===smoker?{smoke:bomb.pos}:c===flasher?{flash:s.flash}:{};
      const angle=i%2?s.entry:s.short;
      set(c,{kind:'ir',key:'recover'+i+'-'+!!utility.smoke+'-'+!!utility.flash+'-'+!!m.act,
        to:s.recover[i%4],quiet:fighting && slack>10 && i>0,check:s.clear,look:[angle,...s.after],...utility});
    });
  }

  get crossfire():boolean { return this.style===0 || this.style===3; }

  afterPlant(m:Match,bots:Client[],set:(c:Client,o:Order)=>void) {
    const a=m.bomb.site==='A', s=this.play.courts[a?0:1];
    const posts = s.after;
    const picked=new Set<number>();
    for (const c of bots) {
      let best=0, distance=Infinity;
      posts.forEach((q,i)=>{
        const d=dist2d(c.p.pos,q);
        if (!picked.has(i) && d<distance) { best=i; distance=d; }
      });
      picked.add(best);
      const contest=best<2 && m.time<this.tapAt && dist2d(c.p.pos,m.bomb.pos)<16;
      set(c,{kind:'segurar',key:'after'+best+'-'+contest,to:contest?m.bomb.pos:posts[best],
        look:[best%2?s.short:s.smoke,m.bomb.pos,s.entry]});
    }
  }

  defend(m:Match,bots:Client[],intel:Map<number,Intel>,set:(c:Client,o:Order)=>void) {
    const offset=this.pattern%Math.max(1,bots.length);
    for(let i=0;i<bots.length;i++){
      const id=bots[(i+offset)%bots.length].p.id;
      if (!this.roles.has(id)) this.roles.set(id,this.roles.size);
    }
    const {courts}=this.play, pressure=[0,0];
    for (const entry of intel.values()) {
      if (m.time-entry.t>4) continue;
      courts.forEach((s,i)=>{
        if (Math.min(dist2d(entry.pos,s.entry),dist2d(entry.pos,s.short))<15)
          pressure[i]+=entry.seen ? 1 : 0.45;
      });
    }
    const hot=pressure[0]>pressure[1]?0:1;
    if (pressure[hot]>=1 && pressure[hot]-pressure[1-hot]>=0.65) {
      this.rotated=hot; this.rotateUntil=m.time+5;
    } else if (m.time>this.rotateUntil) this.rotated=-1;
    if (this.play !== AZULEJO && !this.play.defense) {
      const base=bots.length<=3 ? [0,1,2,0,1] : this.style===2 ? [0,1,2,2,1] : this.style===3 ? [0,1,0,2,2] : [0,1,2,0,1];
      const counts=[0,0,0], defenders=bots.slice().sort((a,b)=>(this.roles.get(a.p.id)??0)-(this.roles.get(b.p.id)??0));
      for (const c of defenders) {
        const role=this.roles.get(c.p.id)??4;
        let k=base[role%5];
        if (this.rotated>=0 && (k===2 || (role>2 && pressure[this.rotated]>=2.5)) && counts[this.rotated]<3) k=this.rotated;
        if (k!==2 && counts[k]>=3) k=2;
        const j=counts[k]++;
        if (k===2) {
          const pos = this.play.mid[j%this.play.mid.length];
          set(c,{kind:'segurar',key:'arc'+j,to:pos,look:this.play.midLook});
          continue;
        }
        const s=courts[k], phase=m.phase==='live'?Math.floor((m.time-m.liveAt)/14):0;
        const index=j===2 ? 5 : j===0 ? ((this.style+phase)%2?0:4) : ((this.style+phase)%2?1:3);
        const support=pressure[k]>0.8 && j===1 && dist2d(c.p.pos,s.entry)<24;
        const util=support ? (c.p.nades.inc ? {fire:s.entry} : {smoke:s.entry}) : {};
        set(c,{kind:'segurar',key:'guard'+k+'-'+index+'-'+support,to:s.hold[index],
          look:[...(j===1?[s.short,s.entry]:[s.entry,s.short]),...(s.third?[s.third]:[])],site:k,...util});
      }
      return;
    }
    // Só o apoio roda antes do plant. A primeira dupla continua protegendo os pontos.
    const base = bots.length <= 3 || this.style < 3 ? [0,1,2,0,1] :
      this.style === 3 ? [0,1,2,2,1] : [0,1,2,0,2];
    const counts = [0,0,0];
    const elapsed = m.phase === 'live' ? m.time - m.liveAt : 0;
    const defenders = [...bots].sort((a,b)=>this.roles.get(a.p.id)!-this.roles.get(b.p.id)!);
    let point: Client | undefined;
    for (const c of defenders) {
      const role = this.roles.get(c.p.id)!;
      let k = base[role%5];
      if (this.rotated>=0 && role>=2 && (k===2 || pressure[this.rotated]>=2.5) && counts[this.rotated]<3)
        k=this.rotated;
      if (counts[k]>=3) k=2;
      const j = counts[k]++;
      const variant = (this.pattern + role*7 + k*3) >>> 0;
      if (k===2) {
        if (this.play.midUtility) {
          const targets=this.play.midUtility, variant=(this.pattern>>>6)%5;
          const index=(variant+j)%this.play.mid.length;
          const job:Partial<Order>=elapsed>=22?{}:j===1||variant===1?{priority:'flash',flash:targets.flash}:
            variant===3?{priority:'smoke',smoke:targets.smoke}:{priority:'inc',fire:targets.cart};
          if(job.flash) this.midFlasher=c.p.id;
          // Só abra depois da detonação, pelo mesmo andar e sem atravessar fogo.
          const peek=targets.peek[index];
          const open=this.midPop>0 && m.time>=this.midPop && m.time<this.midPop+2.25 &&
            c.p.hp>55 && dist2d(c.p.pos,peek)<5 && !m.fires.some(f=>dist2d(f.pos,peek)<f.r+1);
          set(c,{kind:'segurar',key:'guard-mid-'+index+'-'+job.priority+'-'+open,to:open?peek:this.play.mid[index],
            look:this.play.midLook,check:this.play.midLook,...job});
          continue;
        }
        const index=(this.pattern+j)%middle.length;
        const to=middle[index];
        const utility = j===0 && this.style===4 && elapsed<12 ? {smoke:pt(-5,2)} : {};
        set(c,{kind:'segurar',key:'guard-mid-'+index+'-'+!!utility.smoke,to,look:midAngles,...utility});
        continue;
      }
      const s=(this.play.defense??defense)[k];
      const look=j===0 ? [...s.lane,...s.link] : [...s.link,...s.lane];
      const period=12+variant%9;
      // Deslocamento individual, sem trocar de canto no meio do contato.
      if (!pressure[k] && k!==this.rotated && elapsed > (this.nextMove.get(c.p.id) ?? period)) {
        this.shift.set(c.p.id, 1+(this.shift.get(c.p.id)??0));
        this.nextMove.set(c.p.id, elapsed+period+variant%5);
      }
      const index=((variant>>>4)+(this.shift.get(c.p.id)??0))%4;
      const to=j===0?s.long[index]:j===1?s.cross[index]:s.spare;
      const paired=this.style===1 && k===this.pushSite && (bots.length>=5 || k===0) && j<2 && bots.length>=4;
      const key='guard-'+k+'-'+j+'-'+index;
      // Espere uma flash de verdade antes de sair. A dupla volta se houver muita pressão.
      if (paired && j===0) point=c;
      if (paired && point && elapsed<(this.play.defense?19:14) && pressure[k]<1.5 && (!this.pop || m.time<=this.pop+(j?0.65:0))) {
        if (j===0) {
          set(c,{kind:'segurar',key:key+'-ready',to:s.ready,look,site:k});
          continue;
        }
        const ready=dist2d(point.p.pos,s.ready)<2.5 && point.p.hp>55 && !this.pop;
        this.flasher=c.p.id;
        set(c,{kind:'segurar',key:key+'-flash-'+ready,to:s.trail,look,site:k,flash:ready?s.flash:undefined,priority:'flash'});
        continue;
      }
      if (paired && this.pop && m.time>this.pop+(j?0.65:0) && m.time<this.pop+3.8 &&
          pressure[k]<1.5 && c.p.hp>55 && !m.fires.some(f=>dist2d(f.pos,s.swing)<f.r+1)) {
        set(c,{kind:'segurar',key:key+'-pair',to:j?s.follow:s.swing,look:s.lane,check:s.lane,site:k});
        continue;
      }
      const opening=elapsed<(this.play.defense?18:11) && (this.style!==2 || k!==this.pushSite);
      const contact=pressure[k]>=0.45 && elapsed>8;
      const utility:Partial<Order>={};
      if (j===0 && !paired && (opening || contact)) {
        const fireFirst=(variant%3)!==0;
        utility.priority=fireFirst?'inc':'smoke';
        if (fireFirst && c.p.nades.inc) utility.fire=s.choke;
        else if (c.p.nades.smoke && !m.fires.some(f=>dist2d(f.pos,s.choke)<5)) utility.smoke=s.choke;
        else if (contact && c.p.nades.he) utility.frag=s.choke;
      } else if (j===1 && !paired && (contact || (opening && this.style===2))) {
        const frag=contact || k===this.pushSite;
        utility.priority=frag?'he':'smoke';
        if (frag && c.p.nades.he) utility.frag=s.choke;
        else if (c.p.nades.smoke) utility.smoke=s.connection;
      }
      if (j===1 && !paired && !utility.priority && this.style===0) utility.priority='he';
      const action=utility.fire?'fire':utility.frag?'frag':utility.smoke?'smoke':'wait-'+(utility.priority??'hold');
      set(c,{kind:'segurar',key:key+'-'+action,to,look,check:look,site:k,...utility});
    }
  }
}
