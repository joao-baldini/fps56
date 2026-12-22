import { v3 } from '../math.ts';
import { MapBuilder, type GameMap, type Place } from './builder.ts';
import type { Theme } from './builder.ts';
import { facades } from './big.ts';

// Coordenadas em metros. Os dois corredores externos abrem em cotovelo antes do ponto.
export function cais(day: Theme): GameMap {
  const b = new MapBuilder(), places: Place[] = [];
  const grid = Array.from({ length: 36 }, (_, r) => Array.from({ length: 40 }, (_, c) =>
    'abc'[(Math.floor(r / 5) + Math.floor(c / 6)) % 3]));
  function rua(name: string, x0: number, z0: number, x1: number, z1: number) {
    places.push({ name, x0, z0, x1, z1 });
    for (let r = z0; r < z1; r += 2) for (let c = x0; c < x1; c += 2) grid[18+r/2][20+c/2] = '.';
  }
  rua('Alfândega', -10,-32,10,-22);
  rua('Pátio TR', -12,22,12,32);
  rua('Praça central', -8,-10,8,12);
  rua('Rampa', -4,12,4,22);
  rua('Fiscalização', -4,-22,4,-10);
  for (const s of [-1,1]) {
    const lane = (name: string, a: number, z: number, c: number, end: number) =>
      rua(name, s < 0 ? -c : a,z,s < 0 ? -a : c,end);
    lane(s > 0 ? 'Doca A' : 'Oficina B',18,-26,36,-6);
    lane(s > 0 ? 'Guarita' : 'Portaria',10,-26,18,-20);
    lane(s > 0 ? 'Curta A' : 'Galeria B',8,-8,22,-2);
    lane(s > 0 ? 'Grua' : 'Carga',24,-6,32,8);
    lane(s > 0 ? 'Longa A' : 'Rua B',28,6,36,26);
    lane('Retorno',4,-18,18,-14);
    lane('Armazém',12,20,30,26);
    lane('Atalho',8,6,28,10);
  }
  const rows = grid.map(r => r.join(''));
  b.box(-42,-1,-38,42,0,38,{mat:'concrete',tint:0xe4d8c2});
  b.plan(rows,2,{
    a:{mat:'brick',h:6.6,cap:'metal'},
    b:{mat:'plaster',tint:0xf6d7a0,h:7.4,cap:'metal'},
    c:{mat:'panel',tint:0x88b3bb,h:5.8,cap:'metal'},
  });
  facades(b,rows,'ab',0x214750,3.35,0xd57838);
  const blue = 0x247482, rust = 0xb44e32, gold = 0xe5a437;
  for (const s of [-1,1]) {
    const color = s > 0 ? rust : blue;
    const text = s > 0 ? 'A' : 'B';
    b.prop('sign',s*8,1.95,22,0,1.05,{text,color:s});
    b.prop('sign',s*7,1.95,-22,Math.PI,1.05,{text,color:-s});
    b.prop('sign',s*8,2.4,1,-s*Math.PI/2,1.1,{text,color:-s});
    b.prop('sign',s*36,2.3,-11,-s*Math.PI/2,2.2,{text});
    b.prop('sign',s*36,2.1,19,-s*Math.PI/2,1.1,{text,color:-s});
    // O anteparo deixa um corredor de entrada e protege a preparação do ataque.
    b.block(s*29.7,0,1,4.6,2.1,1,{mat:'metal',tint:color});
    b.block(s*26.2,0,-4,4.4,2.2,1,{mat:'concrete'});
    b.container(s*32,0,15,'z',color);
    b.crate(s*18,0,21.2,1.65);
    b.crate(s*18,1.65,21.2,1.35,0.12);
    b.box(s*14-2,3.6,-8,s*14+2,6,-2,{mat:'brick'});
    b.block(s*14,3.2,-5,4,0.4,6,{mat:'metal',tint:color});
    b.barrel(s*16.7,-24.9,color);
    b.crate(s*21,0,-11,1.6);
    b.crate(s*21,1.6,-11,1.35);
    b.crate(s*34,0,-21,1.45,0.18);
    // Meia cobertura para o defensor do fundo e proteção na saída da base CT.
    b.block(s*32.8,0,-17.5,2.6,1.27,1.2,{mat:'sandbrick'});
    b.block(s*12,0,-16,2,2.5,1.5,{mat:'concrete'});
    b.barrel(s*34.5,-19.5,gold);
    b.prop('lamp',s*7.3,0,10.8);
    b.prop('cable',s*18,5,-7,0,1,{to:v3(s*36,6,-14)});
    b.prop('cable',s*10,5,20,0,1,{to:v3(s*28,5.6,26)});
    b.crate(s*9,0,30,1.4);
  }
  // A aberto com guindaste, B com cobertura parcial e duas pilhas desencontradas.
  b.container(25,0,-17,'z',rust);
  b.crate(30,0,-13,1.3);
  for (const x of [20,34]) {
    b.block(x,0,-23,0.8,8,0.8,{mat:'metal',tint:gold});
    b.block(x,0,-23,1.6,1,1.6,{mat:'concrete'});
  }
  b.block(27,8,-23,17,1,1,{mat:'metal',tint:gold});
  b.block(29,6.6,-23,2,1.4,1.5,{mat:'metal'});
  b.container(-28,0,-18,'x',blue);
  b.crate(-24,0,-14,1.7); b.crate(-24,1.7,-14,1.35,-0.1);
  b.crate(-25.8,0,-14,1.15);
  b.block(-32,4.6,-20,8,0.35,12,{mat:'panel',tint:blue});
  for (const z of [-15,-24]) b.block(-29,0,z,0.45,4.6,0.45,{mat:'metal'});
  b.container(0,0,0,'x',gold,5);
  b.crate(6,0,-3,1.4); b.crate(-6,0,4,1.45);
  b.block(-6,0,-5,4,1,8,{mat:'tiles'});
  b.ramp(-8,-1,-4,3,0,1,'z-',{mat:'tiles'});
  // Chicanas desencontradas fecham todos os ângulos entre as bases.
  b.box(-4,0,-19,1,3,-17,{mat:'brick'});
  b.box(-1,0,-14,4,3,-12,{mat:'brick'});
  b.box(-4,0,13,1,3,15,{mat:'panel',tint:blue});
  b.box(-1,0,18,4,3,20,{mat:'panel',tint:blue});
  const spawn = (z:number,yaw:number) => [0,-2,2,-4,4,-1,1,3].map((x,i)=>({x,y:0,z:z+(i>4?Math.sign(z)*2:0),yaw}));
  const T=spawn(28,0), C=spawn(-28,Math.PI);
  return {id:'cais',name:'Cais',place:'Terminal de carga',kind:'bomba',
    blurb:'Dispute a praça para dividir o ataque entre a grua do A e a oficina do B.',
    theme:{...day,sunDir:v3(-0.48,0.8,0.35),sun:0xffedcf,zenith:0x4984ad,horizon:0xffefd9,fogNear:60,fogFar:165},
    solids:b.solids,ladders:b.ladders,props:b.props,places,bounds:[-40,-36,40,36],
    spawns:[T,C],bombSpawns:[T,C],dmSpawns:[...T,...C],
    sites:[{name:'A',x0:22,x1:32,z0:-21,z1:-11,y:0},{name:'B',x0:-32,x1:-22,z0:-21,z1:-11,y:0}]};
}
