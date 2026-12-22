import { v3 } from '../math.ts';
import { MapBuilder, type GameMap, type Place, type Theme } from './builder.ts';
import { facades } from './big.ts';

export function azulejo(day: Theme): GameMap {
  const b = new MapBuilder(), places: Place[] = [];
  const grid = Array.from({length:44},(_,r)=>Array.from({length:48},(_,c)=>
    'abcde'[(Math.floor(c/5)*2+Math.floor(r/4)*3)%5]));
  function open(name:string,x0:number,z0:number,x1:number,z1:number) {
    places.push({name,x0,z0,x1,z1});
    for(let z=z0;z<z1;z+=2) for(let x=x0;x<x1;x+=2) grid[22+z/2][24+x/2]='.';
  }
  open('Alameda CT',-12,-40,14,-30);
  open('Jardim',-20,-36,-12,-28);
  open('Termas B',-42,-32,-18,-14);
  open('Biblioteca',14,-36,24,-30);
  open('Escadaria',20,-30,26,-20);
  open('Mirante A',18,-22,42,0);
  open('Arcos',-10,-14,10,16);
  open('Observatório',-6,-30,2,-14);
  open('Sacada',10,-12,18,-6);
  open('Claustro',-26,-12,-10,-6);
  open('Porta B',-26,-14,-20,-12);
  open('Beco da fonte',-38,-14,-30,6);
  open('Lavandaria',-44,2,-32,22);
  open('Vinhas',-38,20,-10,26);
  open('Oficina',-18,24,-10,34);
  open('Pátio TR',-12,28,16,40);
  open('Feira',12,22,34,30);
  open('Viela',30,14,40,28);
  open('Laranjal',24,8,40,16);
  open('Portão A',28,0,36,8);
  open('Túnel',2,16,8,28);
  open('Atalho',-32,10,-10,14);
  open('Passagem',10,10,24,14);
  const rows=grid.map(l=>l.join(''));
  const cap={cap:'roof',capTint:0xbb6241,hip:true} as const;
  b.box(-50,-1,-46,50,0,46,{mat:'tiles',tint:0xffeed3});
  b.plan(rows,2,{
    a:{mat:'plaster',tint:0xffe4ae,h:7,...cap},
    b:{mat:'plaster',tint:0xf3ae79,h:6,...cap},
    c:{mat:'sandbrick',h:5.8,...cap},
    d:{mat:'plaster',tint:0xfef9ea,h:8,...cap},
    e:{mat:'plaster',tint:0x9dbfcd,h:6.7,...cap},
  });
  facades(b,rows,'abd',0x23605f,3.5,0x9b4928);
  const stone={mat:'sandstone'} as const, tile={mat:'azulejo'} as const, marble={mat:'marble'} as const;
  function pier(x:number,z:number,h:number) {
    b.block(x,0,z,1.45,0.39,1.45,marble);
    b.block(x,0.39,z,1.15,h-0.39,1.15,stone);
    b.block(x,0.4,z,1.18,0.8,1.18,tile);
    b.block(x,h-0.28,z,1.6,0.3,1.6,marble);
  }
  function stack(x:number,z:number) {
    b.crate(x,0,z,1.65,0.04); b.crate(x,1.65,z,1.27,-0.13);
    b.barrel(x+1.25,z,0x525f43);
  }
  // Aqueduto de dois andares. Os arcos de baixo são transitáveis.
  for(const x of [-9,-3,3,9]) pier(x,0,4.4);
  b.block(0,4.4,0,20,0.65,1.8,stone);
  for(let x=-9;x<=9;x+=3) b.block(x,5.05,0,0.64,1.85,1.4,stone);
  b.block(0,6.9,0,20,0.81,1.7,tile);
  b.block(-3.6,0,-21,4.8,4.8,2,stone);
  b.block(0,0,-26,4,3,2,stone);
  // Galeria de acesso pelo túnel.
  b.block(6,0,22,4,2.9,2,stone);
  b.block(3.8,0,17,3.6,2.9,1.4,tile);
  b.block(5,3,24,6,2,8,{mat:'brick'});
  b.block(0,0,6,3.8,2.2,3.8,tile);
  b.cyl(0,2.2,6,1.7,0.38,marble);
  b.prop('palm',0,2.55,6);
  b.crate(-7,0,-4,1.3);
  b.block(4,0,9,3.2,2.45,2,stone);
  b.block(2,0,-10,3.8,1.2,2,marble);
  // Sacada elevada sobre o A, acessível pela praça ou pelas escadas do ponto.
  b.ramp(6,-12,10,-6,0,1.7,'x+',stone);
  b.box(10,0,-12,18,1.7,-6,marble);
  b.stairs(18,-12,22,-6,0,1.7,'x-',stone);
  b.block(17.8,1.7,-10.7,0.4,0.9,2.6,tile);
  b.block(13.3,1.7,-7.2,1.5,2.1,2.4,stone);
  b.block(23,3.8,-26,6,2.6,6,{mat:'brick'});
  // A: terraço com campanário, pedestal e caixas de fruta.
  for(const x of [36,40]) for (const z of [-19,-15]) pier(x,z,6);
  b.block(38,6,-17,6,1.1,6,tile);
  b.cyl(38,7,-17,3,1.35,{mat:'roof',sides:16,r1:2.5});
  b.cyl(38,8.35,-17,2.5,1.4,{mat:'roof',sides:16,r1:0.38});
  b.cyl(38,9.75,-17,0.13,1.2,{mat:'metal'});
  b.block(27,0,-12,3.6,2.4,4.6,stone);
  b.block(27,2.4,-12,3.9,0.32,4.9,marble);
  b.block(27,0.38,-12,3.64,0.93,4.64,tile);
  stack(24,-17); stack(38,-5);
  b.crate(33,0,-8,1.32); b.crate(34.5,0,-8,1.32);
  b.block(25,0,-2,6,1.25,1,marble);
  b.block(30.35,0,3,4.7,2.35,1.3,stone);
  b.block(34,0,7,4,2.35,1.3,tile);
  // B: chafariz, galeria coberta, pilares e bancos de pedra.
  b.cyl(-33,0,-23,2.15,0.72,marble);
  b.cyl(-33,0.72,-23,0.55,1.65,tile);
  b.prop('fountain',-33,0.72,-23);
  for(const z of [-30,-24,-18]) pier(-37,z,4.1);
  b.box(-42,4.1,-32,-36,4.55,-14,{mat:'wood'});
  for(let z=-31;z<-14;z+=2) b.block(-39,4.55,z,6,0.26,0.24,{mat:'wood'});
  b.block(-26,0,-22,2.4,2.6,5,tile);
  stack(-35,-29); stack(-21,-18);
  b.block(-39,0,-20,4,1.1,1,marble);
  b.block(-32.55,0,-10,5.1,2.1,1.2,stone);
  b.block(-35.9,0,-6,4.2,2.1,1.2,tile);
  b.box(-18,3.2,-12,-12,6,-6,{mat:'plaster',tint:0xf0c580});
  // Ruas de acesso e proteção das bases.
  stack(21,26); stack(-22,23); stack(-39,12); stack(36,19);
  b.block(-4,0,32,5,1.28,2,tile); b.block(4,0,-34,4,1.4,2,tile);
  for(const [x,z] of [[-41,18],[26,14],[-10,30],[12,37],[39,-2],[-40,-30],[8,-12]]){
    b.cyl(x,0,z,0.83,0.75,tile); b.prop('palm',x,0.75,z);
  }
  for(const [x,z,rot,text,arrow] of [
    [11,28,0,'A',1],[-7,28,0,'B',-1],[10,5,-Math.PI/2,'A',-1],[-10,4,Math.PI/2,'B',1],
    [42,-10,-Math.PI/2,'A',0],[-42,-26,Math.PI/2,'B',0],[8,-30,Math.PI,'A',-1],[-9,-30,Math.PI,'B',1],
  ] as const) b.prop('sign',x,2.2,z,rot,arrow ? 1.08 : 2,{text,color:arrow});
  const spawn=(z:number,yaw:number)=>[0,-2,2,-4,4,-3,1,5].map((x,i)=>({x,y:0,z:z+(i>=5?Math.sign(z)*1.7:0),yaw}));
  const T=spawn(36,0), C=spawn(-37,Math.PI);
  return {id:'azulejo',name:'Azulejo',kind:'bomba',place:'Vila das Termas',
    blurb:'Abra a sacada do A ou divida o B pelo claustro. O aqueduto liga os dois lados.',
    theme:{...day,sunDir:v3(-0.54,0.8,0.3),sun:0xffebcc,zenith:0x5298ca,horizon:0xffecd9,fogNear:65,fogFar:185},
    sites:[{name:'A',x0:24,x1:36,z0:-17,z1:-6,y:0},{name:'B',x0:-36,x1:-24,z0:-28,z1:-18,y:0}],
    props:b.props,solids:b.solids,ladders:b.ladders,places,bounds:[-48,-44,48,44],spawns:[T,C],bombSpawns:[T,C],dmSpawns:[...T,...C]};
}
