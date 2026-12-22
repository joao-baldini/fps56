import { v3 } from '../math.ts';
import type { GameMap, Theme } from './builder.ts';
import { Town } from './town.ts';

export function duna(day: Theme): GameMap {
  const trim = 0xdfc6a0, wood = 0x7b4f2e, teal = 0x3b7f86;
  const t = new Town([-54, -50, 58, 52], {
    a: { mat: 'stucco', tint: 0xfff0d6, h: 6.6, trim, roof: 'sandstone', roofTint: 0xf0d9b0, win: teal, door: wood, awn: 0xc4553a },
    b: { mat: 'sandbrick', tint: 0xfff6e6, h: 5.8, trim, roof: 'sandstone', roofTint: 0xe6cb9d, win: wood, door: teal },
    c: { mat: 'stucco', tint: 0xf7dab4, h: 7.4, trim: 0xcfae84, roof: 'sandstone', roofTint: 0xdcb988, win: 0x5a6f4a, door: wood, awn: 0x2f7f8c },
    d: { mat: 'sandstone', tint: 0xfff0d6, h: 8.2, trim, roof: 'sandstone', roofTint: 0xe6cb9d, win: teal, door: wood },
    t: { mat: 'sandbrick', tint: 0xf6e4c6, h: 7.2, ceil: 'wood', trim, roof: 'sandstone', roofTint: 0xdcb988 },
  }, ['a', 'b', 'c', 'a', 'd'], [12, 10]);
  const sand = { mat: 'sand' } as const, pave = { mat: 'tiles', tint: 0xf3dfb9 } as const, stone = { mat: 'sandstone' } as const, brick = { mat: 'sandbrick' } as const, tr = { mat: 'sandstone', tint: trim } as const;

  const p = (x:number,z:number) => v3(x,t.at(x,z),z);
  // O casario fecha o espaço entre os pátios. A defesa gira pelo fundo em duas curvas.
  t.open('Base TR',[-16,30,16,42],0,sand);
  t.open('Caravanas',[16,24,32,36],0,sand);
  t.open('Rua das tintas',[24,10,32,24],0,pave);
  t.open('Tinturaria',[24,4,42,13],0,sand);
  t.open('Fundo A',[32,-10,42,4],0,pave);
  t.open('Rampa do sol',[34,-16,40,-10],0,{...pave,y1:1.2,dir:'z-'});
  t.open('Terraço A',[22,-36,43,-16],1.2,pave);
  t.open('Curta A',[23,-16,29,-9],0,{...stone,y1:1.2,dir:'z-'});
  t.open('Jardim',[10,-9,29,-2],0,sand);

  t.open('Fonte',[-10,-10,10,10],0,pave);
  t.open('Bazar',[-6,10,6,30],0,sand);
  t.open('Portão CT',[-5,-28,5,-10],0,pave);
  t.open('Base CT',[-11,-39,11,-28],0,pave);
  t.open('Arquivo',[11,-34,16,-26],0,pave);
  t.open('Subida CT',[16,-32,22,-26],0,{...stone,y1:1.2,dir:'x+'});
  t.open('Oficina',[-18,-35,-11,-28],0,pave);
  t.open('Doca',[-24,-32,-18,-26],0,pave);

  t.open('Rua dos tapetes',[-33,26,-16,36],0,pave);
  t.open('Pátio das palmas',[-41,14,-27,26],0,sand);
  t.open('Galeria',[-40,2,-32,14],0,{...pave,roof:4,over:'t'});
  t.open('Pátio azul',[-41,-9,-27,2],0,pave);
  t.open('Boca B',[-37,-14,-31,-9],0,pave);
  t.open('Mercado B',[-45,-35,-24,-14],0,brick);
  t.open('Especiarias',[-19,-6,-10,1],0,pave);
  t.open('Cotovelo',[-19,-21,-13,-6],0,pave);
  t.open('Lateral B',[-24,-21,-19,-15],0,pave);
  t.house([22,-44,46,-36],'c',8.8);
  t.house([-51,-35,-45,-14],'d',8.2);
  t.house([-45,-42,-24,-35],'a',7.6);
  t.house([29,-16,34,4],'c',6);
  t.house([-31,-14,-24,2],'b',5.8);
  t.raise();

  const gate = (x0:number,x1:number,z:number,a:number,b:number,h=5.5) =>
    t.wall('x',x0,x1,z,0,h,[{a,b,h:3.7,arch:true}],{...brick,trim:tr});
  // Base e centro. O poço baixo divide a praça e o portão fora do eixo corta o tiro de base.
  gate(-6,6,25,-1,4);
  gate(-5,5,-12,-4,0.8);
  t.wall('x',-5,1.6,-24,0,5,[],{...brick,trim:tr});
  t.stack(4.8,15,0.1); t.stall(-5,19,'z',0xb2492f);
  t.car(11,40,'x',0x426b6a,true); t.stall(-13,31.3,'x',0xcc773a);
  t.cyl(2,0,2,2,1.05,{...stone,sides:12});
  t.cyl(2,1.05,2,2.12,0.14,{...tr,sides:12});
  t.cyl(2,1.19,2,1.76,0.04,{mat:'tiles',tint:teal,sides:12});
  t.stack(-8.8,7.4,-0.14); t.box1(-7.2,7.2,1.15);
  t.stack(8.6,-8.7); t.sandbags(-3.6,-16,'x');
  // Anteparo da oficina: a rotação passa pelo fundo, sem tiro entre os pontos.
  t.wall('z',-32,-28,-10.6,0,5,[],{...brick,trim:tr});
  t.stack(4,-20.8); t.car(-7,-37.6,'x',0x964637);
  t.stall(9.6,-30.2,'z',0x32827d);

  // Terraço. Uma pérgola apoiada no muro do fundo, duas pilhas e um parapeito baixo.
  t.prop('minaret',37,8.8,-39,0,1);
  gate(24,32,17,26,31);
  t.stack(25.5,21); t.car(30.6,29,'z',0xc6a67a);
  t.stall(40.8,9,'z',0xb74c2f); t.stack(33.4,5.4,0.13);
  t.stack(40.8,-8.3,-0.1); t.box1(33.3,-3.6,1.4);
  t.stack(21.8,-3.3); t.sandbags(13.4,-8.4,'x');
  for(const x of [24,29,34]){
    t.column(x,-32.8,3.7,stone);
    t.block(x,4.9,-34.4,0.45,0.3,3.2,{mat:'wood'});
  }
  for(let z=-35.8;z<=-32.7;z+=0.55) t.block(29,5.2,z,11,0.13,0.22,{mat:'wood'});
  t.stack(31,-25,0.12,[1.6,0.1]); t.stack(39,-29,-0.09);
  t.box1(25,-24.5,1.45); t.low(31.5,-16.4,4.9,1.05,0.8,stone);
  t.stack(41.6,-19.6); t.sandbags(23.6,-19.8,'z');
  t.cask(23,-34.6); t.cask(24.4,-34.6);
  t.low(42.4,-34.4,1.2,2.3,3,brick);

  // Mercado. A galeria desemboca num pátio descoberto para a execução.
  t.prop('dome',-37,7.6,-38,0,1.4);
  t.stall(-22,27.2,'x',0x347873); t.stack(-31.5,34.5);
  t.tree(-29,16,'palm'); t.tree(-39.5,24,'palm');
  gate(-40,-32,13.6,-38,-33.5,4); gate(-40,-32,2.4,-39,-34.5,4);
  t.box1(-33.2,6,1.25); t.stack(-39.8,-7.5); t.stack(-28.4,0.6);
  t.stack(-14.2,-13); t.cask(-18,-7.4);
  t.wall('z',-32,-26,-24,0,5.6,[{a:-31.5,b:-27.4,h:3.5,arch:true}],{...brick,trim:tr});
  t.stack(-31,-23,0.04,[-1.5,0.2]); t.stack(-39,-26,0.08);
  t.stall(-43.7,-20,'z',0x247c7c,4);
  t.stack(-43.6,-31); t.sandbags(-40.5,-15.4,'x');
  t.car(-27.8,-33.6,'x',0x578581,true);
  t.low(-25,-23.6,2,2.6,2.8,brick); t.cask(-27,-24);
  t.box1(-30.5,-15.3,1.5);
  // Cobertura de lona presa às travessas do mercado, fora do espaço de lançamento.
  for(const x of [-41,-35]){
    t.block(x,0,-30,0.44,4.2,0.44,{mat:'wood'});
    t.block(x,4.2,-32.5,0.44,0.3,5,{mat:'wood'});
  }
  t.block(-38,4.5,-32.5,6.5,0.14,5,{mat:'plaster',tint:teal});
  for(const [x,y,z,r,text,arrow,size] of [
    [13,2.6,30,0,'A',1,1.2],[-12,2.6,30,0,'B',-1,1.2],
    [31.99,2.6,19,-Math.PI/2,'A',1,1.1],[-32.01,2.4,9,-Math.PI/2,'B',1,1],
    [10,2.6,2,-Math.PI/2,'A',1,1.1],[-10,2.6,4,Math.PI/2,'B',-1,1.1],
    [37,4.5,-36,0,'A',0,2],[-32,3,-35,0,'B',0,2],
  ] as const) t.prop('sign',x,y,z,r,size,{text,color:arrow});

  const spots = (points:number[][]) => t.spots(points);
  const a = {
    long:spots([[39.9,-20.8],[37.4,-28],[33.6,-24],[41.3,-24]]),
    cross:spots([[23,-23],[26.3,-25],[29.7,-24],[23.2,-27]]),
    lane:spots([[37,-15],[36,-18],[38,-10]]),link:spots([[26,-15],[25,-17],[27,-12]]),
    choke:p(37,-13),connection:p(26,-13),ready:p(40.7,-17),trail:p(39,-22),
    swing:p(37.6,-12),follow:p(36,-16),flash:p(37,-9),spare:p(35.4,-32)
  };
  const b = {
    long:spots([[-40.7,-25],[-37.4,-27.3],[-43,-23],[-33,-24]]),
    cross:spots([[-28.8,-23],[-30,-21.7],[-28,-18],[-29,-16]]),
    lane:spots([[-34,-13],[-35,-16],[-33,-10]]),link:spots([[-23,-18],[-25,-17],[-21,-19]]),
    choke:p(-34,-12),connection:p(-21,-18),ready:p(-38,-15),trail:p(-36,-20),
    swing:p(-33,-10),follow:p(-35,-14.5),flash:p(-34,-8),spare:p(-42,-30)
  };
  const play = {
    courts:[t.court({
      through:[28,16],via:[2,16],entry:[37,-14],short:[26,-14],
      line:[[36,-7],[39,-7],[37,-5],[35,-4],[39,-3]],balcony:[[26,-7],[24,-6],[26,-4]],
      plant:[33,-27],smoke:[23,-29],cut:[30,-30],fire:[40,-21],splitFire:[24,-23],flash:[37,-21],
      clear:[[41,-22],[28,-23],[35,-30],[24,-28]],
      hold:[[40,-21],[24,-23],[37.4,-28],[29,-25],[34,-31],[23,-28]],
      after:[[40,-21],[30,-27],[34,-31],[25,-22],[37,-17]],recover:[[23,-29],[27,-31],[35,-32],[28,-26]]
    }),t.court({
      through:[-36,10],via:[-3,5],entry:[-34,-13],short:[-23,-18],
      line:[[-35,-7],[-33,-6],[-34,-4],[-36,-4],[-32,-3]],balcony:[[-17,-18],[-16,-16],[-17,-14]],
      plant:[-35,-25],smoke:[-27,-30],cut:[-32,-28],fire:[-40,-23],flash:[-34,-20],
      clear:[[-41,-22],[-28,-20],[-37,-29],[-27,-29]],
      hold:[[-40,-23],[-28,-22],[-37.4,-27],[-33.2,-24],[-42,-30],[-26,-27]],
      after:[[-37.4,-27],[-34,-22],[-42,-30],[-29,-21],[-35,-15]],recover:[[-26,-28],[-32,-30],[-30,-26],[-36,-29]]
    })],
    defense:[a,b],mid:spots([[-3.6,-14],[0.1,-14],[1.3,-10.9],[-4,-10.5]]),
    midLook:spots([[-2,3],[4,-4],[-9,-2],[0,9]]),
    midUtility:{cart:p(2,5),flash:p(-2,-3),smoke:p(0,8),peek:spots([[-2,-10],[-1,-10],[0,-8],[-3,-7]])}
  };
  const T=t.spawns(0,36,0), C=t.spawns(0,-34,Math.PI);
  return {
    id: 'duna', name: 'Duna', place: 'Cidade no deserto', kind: 'bomba', blurb: 'Terraço elevado no A, mercado no B e a praça da fonte ligando as duas rotas.',
    theme: { ...day, sunDir: v3(-0.52, 0.72, 0.44), sun: 0xffedc6, sunI: 3.1, zenith: 0x3f88cf, horizon: 0xf1e3c4, haze: 0xffe9bf, fog: 0xeadbbb, fogNear: 70, fogFar: 230, ground: 0xc6a878 },
    ...t.finish(), play, spawns: [T, C], bombSpawns: [T, C], bounds: [-50, -46, 54, 48],
    sites: [{name:'A',x0:28,x1:37,z0:-31,z1:-21,y:1.2},{name:'B',x0:-40,x1:-30,z0:-29,z1:-20,y:0}],
  };
}
