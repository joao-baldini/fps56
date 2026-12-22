import { clips, floors } from './mirageData.ts';
import { vila } from './vila.ts';
import { MapBuilder, type GameMap, type Theme, type Play, type Floor } from './builder.ts';
import { U } from '../constants.ts';
import { v3 } from '../math.ts';

// Coordenadas em unidades do arquivo, Z para cima. Origem local próxima ao meio.
export const point=(x:number,y:number,h:number)=>v3((x+400)*U,(h+224)*U,(-y-640)*U);
/** Vista para o mar: volumes [x0, x1, y0, y1, altura] sem muro acima da altura. O jogador continua barrado, a bala passa. */
export const VISTA:[number,number,number,number,number][]=[
  [-5000,-2103,-4000,-1000,-900],[-2104,-1984,-2032,-1743,-248],[-2104,-2036,-1744,-1184,-900],[-2104,-1984,-4000,-2032,-152],[-2104,-1576,-4000,-2423,-136],[-2104,-1576,-4000,-2472,-900],
  [776,1552,712,1100,-900],[784,1000,664,712,-184],[1168,1552,736,1100,-200],
];
const bytes=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer;
const p=(x:number,y:number,h=-168)=>point(x,y,h);
const BOUNDS:GameMap['bounds']=[p(-2720,0).x,p(0,980).z,p(1500,0).x,p(0,-2720).z];
const ramp=p(0,-1630), palace=p(-30,-1940,-40), connector=p(-680,-1240);
const apps=p(-1960,740,-48), van=p(-2000,550,-160), short=p(-1290,230);
const top=p(240,-570,-154), cart=p(110,-620,-160), windowMid=p(-1160,-680);
const play:Play={
  courts:[
    {
      through:p(760,-1100,-256),via:p(300,-400,-160),entry:ramp,short:connector,third:palace,
      line:[p(110,-1540),p(50,-1700),ramp,p(60,-1480),p(200,-1510)],
      balcony:[p(-610,-1190),p(-705,-1280),p(-705,-1060,-192)],
      plant:p(-460,-2100,-176),smoke:p(-780,-2190,-176),cut:p(-960,-1510,-160),fire:p(-240,-2006),flash:p(-420,-1860,-176),
      clear:[p(-510,-1890,-176),p(-770,-1920,-176),p(-200,-2230),p(-620,-1620)],
      hold:[p(-680,-2250),p(-970,-1510,-160),p(-262,-1986),p(-760,-1590),p(-775,-1820),p(-760,-2050,-176)],
      after:[p(-380,-1720),p(-200,-2230),p(-410,-2260),p(-620,-1620),p(-770,-1920)],
      recover:[p(-760,-2050,-176),p(-680,-2250),p(-620,-1620),p(-770,-1820)]
    },{
      through:p(600,810,-136),via:p(300,-400,-160),entry:apps,short,third:van,
      line:[p(-2050,708,-48),p(-1740,710,-48),apps,p(-1850,750,-48),p(-1810,790,-48)],
      balcony:[p(-1130,140),short,p(-1050,262)],plant:p(-2060,250,-160),
      smoke:p(-2190,-225,-160),cut:p(-1570,130),fire:p(-2090,360,-160),flash:p(-1960,316,-160),
      clear:[p(-2010,270,-160),p(-1560,190),van,p(-1800,270,-160)],
      hold:[p(-2150,100,-160),p(-1610,-40),p(-2210,490),p(-1760,-90),p(-2190,-150),p(-1820,490)],
      after:[van,p(-1560,190),p(-2150,100,-160),p(-1610,-40),p(-2060,-110,-160)],
      recover:[p(-2190,-150),p(-1760,-90),p(-2150,100,-160),p(-1560,190)]
    }
  ],
  palace:{via:p(400,-2040,-40),exit:palace},
  mid:[windowMid,p(-740,-780,-264),p(-1150,-625),p(-700,-755,-262)],
  midLook:[top,cart,p(-540,-350,-160),p(-870,-630,-262)],
  midUtility:{cart,flash:p(-200,-650,-242),smoke:p(-190,-540,-224),peek:[p(-1150,-625),p(-590,-740,-264),windowMid,p(-830,-710,-264)]},
  defense:[
    {
      long:[p(-680,-2250),p(-262,-1986),p(-770,-1920),p(-775,-1820)],
      cross:[p(-970,-1510,-160),p(-760,-2050,-176),p(-760,-1590),p(-410,-2260)],
      lane:[ramp,p(110,-1540),palace],link:[connector,p(-705,-1280),p(-380,-1720)],
      choke:ramp,connection:connector,ready:p(-510,-1890),trail:p(-680,-2250),
      swing:p(-180,-1900),follow:p(-380,-1720),spare:p(-1090,-1460,-160),flash:p(-100,-1660)
    },{
      long:[p(-2150,100,-160),p(-2190,-150),p(-2090,360,-160),p(-2010,270,-160)],
      cross:[p(-1610,-40),p(-1760,-90),p(-1860,-230,-160),p(-1545,350)],
      lane:[apps,van,p(-1800,270,-160)],link:[short,p(-1560,190),p(-1800,270,-160)],
      choke:van,connection:short,ready:p(-2150,100,-160),trail:p(-2190,-150),
      swing:p(-2090,360,-160),follow:p(-2010,270,-160),spare:p(-1820,490),flash:p(-2000,490)
    }
  ]
};

/** Bloqueios do corpo sobre telhados, beiradas e muretas: a bala e o olhar passam. */
function fences(b:MapBuilder):void {
  const d=new Int16Array(bytes(clips));
  for(let i=0;i<d.length;){
    const n=d[i++],top=d[i++]/4,base:[number,number,number][]=[];
    for(let k=0;k<n;k++,i+=3)base.push([d[i]/4,d[i+1]/4,d[i+2]/4]);
    b.solids.push({verts:[...base.map(([x,y])=>p(x,y,top)),...base.map(([x,y,h])=>p(x,y,h))],
      faces:[base.map((_,k)=>k),base.map((_,k)=>2*n-1-k),...base.map((_,k)=>[n+k,n+(k+1)%n,(k+1)%n,k])],
      mat:'cal',tint:0xffffff,uv:'world',clip:true,shot:false,visible:false});
  }
}

export function mirage(day:Theme):GameMap {
  const theme:Theme={...day,sunDir:v3(-.46,.8,.4),sun:0xfff4e2,sunI:4,sky:0xc2dbfa,ground:0xf2eee6,ambI:1.5,
    zenith:0x0a4fc4,horizon:0x8ec9f5,haze:0xfff0d2,fog:0xa9d3f3,fogNear:70,fogFar:380,clouds:0,sea:-14};
  const b=new MapBuilder(), plan:Floor[]=[];
  // Piso contínuo sob o banco do Forest e sob a plataforma do B. Não interfere nos tiros.
  const slab = (x0:number,x1:number,y0:number,y1:number,h:number) => {
    const a=p(x0,y1,h-32), c=p(x1,y0,h);
    b.box(a.x,a.y,a.z,c.x,c.y,c.z,{visible:false,shot:false,mat:'lages'});
  };
  slab(-2650,-2230,74,520,-168);
  slab(-2224,-1876,78,454,-160);
  fences(b); b.solids.push(...vila());
  // Rampa invisível rente aos bicos dos degraus na escada da TV, íngreme demais para subir aos saltinhos.
  b.ramp(p(716,682).x,p(716,682).z,p(884,580).x,p(884,580).z,p(0,0,-248).y,p(0,0,-136).y,'x-',{visible:false,shot:false});
  // Janela agachada: soleira em rampa, porque o vão não tem altura para o degrau.
  const sill={visible:false,shot:false},z0=p(0,-945).z,z1=p(0,-1015).z,lo=p(0,0,-168.5).y,hi=p(0,0,-164.4).y;
  b.ramp(p(-1376,0).x,z0,p(-1345,0).x,z1,lo,hi,'x+',sill);b.box(p(-1345,0).x,lo-.1,z0,p(-1327,0).x,hi,z1,sill);b.ramp(p(-1327,0).x,z0,p(-1296,0).x,z1,lo,hi,'x-',sill);
  const flat=new Uint16Array(bytes(floors));
  for(let i=0;i<flat.length;i+=5){
    const x=flat[i]*8-4004,y=flat[i+1]*8-4004,a=p(x,y+flat[i+3]*8),c=p(x+flat[i+2]*8,y),kind=flat[i+4]&3;
    plan.push({x0:a.x,z0:a.z,x1:c.x,z1:c.z,y:p(0,0,(flat[i+4]>>2)*12-400).y,roof:kind===1,block:kind>1?kind-1:undefined});
  }
  const T=[[1150,-200,-160],[1250,-240,-160],[1300,-130,-168],[1170,-320,-160],[1290,-380,-168],[1200,-100,-160],[1150,-420,-160],[1300,-280,-168]].map(([x,y,z])=>({...p(x,y,z),yaw:2.45}));
  const C=[[-1650,-1850],[-1700,-1900],[-1600,-1770],[-1740,-1770],[-1550,-1880],[-1750,-1840],[-1600,-1920],[-1570,-2000]].map(([x,y],i)=>({...p(x,y,i===7?-256:-264),yaw:-0.4}));
  const area=(x:number,y:number,w:number,d:number)=>({x0:p(x-w/2,y).x,x1:p(x+w/2,y).x,z0:p(x,y+d/2).z,z1:p(x,y-d/2).z});
  const places=([['A',-500,-2040,850,830],['Forest',-2450,290,350,390],['B',-1900,50,800,930],['Janela',-1180,-810,230,540],
    ['Conector',-670,-1140,300,540],['Palácio',410,-2130,1000,480],['Caverna',220,-1520,640,340],
    ['Apartamentos',-1500,760,1200,240],['Varanda',-1100,80,600,500],['Mercado',-1870,-780,740,560],
    ['Topo do meio',270,-630,430,600],['Meio',-500,-620,1220,600],['Jungle',-1100,-1450,490,300],
    ['Base TR',1240,-180,400,820],['Base CT',-1700,-1800,520,780]] as const).map(([name,x,y,w,d])=>({name,...area(x,y,w,d)}));
  return {id:'mirage',name:'Santorini',kind:'bomba',stage:{...p(-1650,-1850,-265),yaw:1.62},blurb:'Domine o meio e divida a defesa pelo conector ou pela varanda.',place:'Vila branca nas ilhas gregas',theme,solids:b.solids,props:b.props,ladders:b.ladders,plan:{floors:plan,from:b.solids.length},shell:true,bounds:BOUNDS,spawns:[T,C],bombSpawns:[T,C],dmSpawns:[...T,...C],play,places,sites:[{name:'A',...area(-445,-2202,360,280),y:p(0,0,-180).y},{name:'B',tolerance:0.27,...area(-2050,264,348,372),y:p(0,0,-160).y}],painted:true,crawl:[p(-1410,-976),p(-1250,-976)],drops:[[point(-2050,750,-48),point(-2150,750,-128)],[point(-2000,690,-48),point(-2000,575,-168)],[point(-30,-1940,-40),point(-138,-1940,-168)]]};
}

// A malha detalhada e a colisão usam as mesmas cotas, inclusive nas emendas.
export function levelStreets(vertices:Int16Array):void {
  for(let i=0;i<vertices.length;i+=3){
    const x=vertices[i]/4, y=-vertices[i+1]/4, h=vertices[i+2]/4;
    if(x < -1500 && y > -460 && y < 530 && Math.abs(h+168)<=4) vertices[i+2]=-168*4;
    else if(x > -2250 && x < -1850 && y > 60 && y < 470 && Math.abs(h+160)<=2) vertices[i+2]=-160*4;
    else if(Math.abs(h+168)<=1.5) vertices[i+2]=-168*4;
  }
}
