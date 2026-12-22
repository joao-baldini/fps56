import { shell, floors } from './mirageData.ts';
import { MapBuilder, type GameMap, type Theme, type Play, type Floor } from './builder.ts';
import { U } from '../constants.ts';
import { v3 } from '../math.ts';

// Coordenadas em unidades do arquivo, Z para cima. Origem local próxima ao meio.
export const point=(x:number,y:number,h:number)=>v3((x+400)*U,(h+224)*U,(-y-640)*U);
function unpack(s:string) {
  const bytes=Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  return new Uint16Array(bytes.buffer);
}
const p=(x:number,y:number,h=-168)=>point(x,y,h);
const ramp=p(0,-1630), palace=p(-30,-1940,-40), connector=p(-680,-1240);
const apps=p(-1960,740,-48), van=p(-2000,550,-160), short=p(-1290,230);
const top=p(240,-570,-160), cart=p(110,-620,-160), windowMid=p(-1160,-680);
const play:Play={
  courts:[
    {
      through:p(760,-1100,-256),via:p(300,-400,-160),entry:ramp,short:connector,third:palace,
      line:[p(110,-1540),p(50,-1700),ramp,p(60,-1480),p(200,-1510)],
      balcony:[p(-610,-1190),p(-705,-1280),p(-705,-1060,-192)],
      plant:p(-460,-2100,-176),smoke:p(-780,-2190,-176),cut:p(-960,-1510,-160),fire:p(-240,-2006),flash:p(-420,-1860,-176),
      clear:[p(-510,-1890,-176),p(-770,-1920,-176),p(-200,-2230),p(-620,-1620)],
      hold:[p(-680,-2250),p(-970,-1510,-160),p(-270,-2000),p(-760,-1590),p(-775,-1820),p(-760,-2050,-176)],
      after:[p(-380,-1720),p(-200,-2230),p(-410,-2260),p(-620,-1620),p(-770,-1920)],
      recover:[p(-760,-2050,-176),p(-680,-2250),p(-620,-1620),p(-770,-1820)]
    },{
      through:p(600,810,-136),via:p(300,-400,-160),entry:apps,short,third:van,
      line:[p(-2050,708,-48),p(-1740,710,-48),apps,p(-1850,750,-48),p(-1810,790,-48)],
      balcony:[p(-1130,140),short,p(-1050,262)],plant:p(-1960,0),
      smoke:p(-2190,-225,-160),cut:p(-1570,130),fire:p(-2090,360,-160),flash:p(-1960,326,-160),
      clear:[p(-2010,270,-160),p(-1560,190),van,p(-1800,270,-160)],
      hold:[p(-2150,100,-160),p(-1610,-40),p(-2210,490),p(-1760,-90),p(-2190,-150),p(-1820,490)],
      after:[van,p(-1560,190),p(-2150,100,-160),p(-1610,-40),p(-2060,-110,-160)],
      recover:[p(-2190,-150),p(-1760,-90),p(-2150,100,-160),p(-1560,190)]
    }
  ],
  palace:{via:p(400,-2040,-40),exit:palace},
  mid:[windowMid,p(-740,-780,-264),p(-1150,-625),p(-700,-755,-264)],
  midLook:[top,cart,p(-540,-350,-160),p(-870,-630,-272)],
  midUtility:{cart,flash:p(-200,-650,-264),smoke:p(-190,-540,-224),peek:[p(-1150,-625),p(-590,-740,-264),windowMid,p(-830,-710,-264)]},
  defense:[
    {
      long:[p(-680,-2250),p(-270,-2000),p(-770,-1920),p(-775,-1820)],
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

export function mirage(theme:Theme):GameMap {
  const b=new MapBuilder(), plan:Floor[]=[];
  const X=(x:number)=>(8*x-2032)*U, Z=(z:number)=>(8*z-1920)*U, Y=(y:number)=>(8*y-192)*U;
  const data=unpack(shell),flat=unpack(floors);
  for(let i=0;i<data.length;i+=6){
    const x=data[i],z=data[i+1],y=data[i+2];
    b.box(X(x),Y(y),Z(z),X(x+data[i+3]),Y(y+data[i+5]),Z(z+data[i+4]),{visible:false,mat:'sandstone'});
  }
  for(let i=0;i<flat.length;i+=5){
    const x=flat[i],z=flat[i+1];
    plan.push({x0:X(x),x1:X(x+flat[i+3]),z0:Z(z),z1:Z(z+flat[i+4]),y:Y(flat[i+2])});
  }
  // Superfície contínua sobre os degraus da TV.
  b.ramp(point(712,682,0).x,point(712,682,0).z,point(900,580,0).x,point(900,580,0).z,Y(22),Y(35),'x-',{visible:false});
  const T=[[1150,-200,-160],[1250,-240,-160],[1300,-130,-168],[1170,-320,-160],[1290,-380,-168],[1200,-100,-160],[1150,-420,-160],[1300,-280,-168]].map(([x,y,z])=>({...p(x,y,z),yaw:2.45}));
  const C=[[-1650,-1850],[-1700,-1900],[-1600,-1770],[-1740,-1770],[-1550,-1880],[-1750,-1840],[-1600,-1920],[-1570,-2000]].map(([x,y],i)=>({...p(x,y,i===7?-256:-264),yaw:-0.4}));
  const area=(x:number,y:number,w:number,d:number)=>({x0:p(x-w/2,y).x,x1:p(x+w/2,y).x,z0:p(x,y+d/2).z,z1:p(x,y-d/2).z});
  const places=([['A',-500,-2040,850,830],['B',-1900,50,800,930],['Janela',-1180,-810,230,540],
    ['Conector',-670,-1140,300,540],['Palácio',410,-2130,1000,480],['Caverna',220,-1520,640,340],
    ['Apartamentos',-1500,760,1200,240],['Varanda',-1100,80,600,500],['Mercado',-1870,-780,740,560],
    ['Topo do meio',270,-630,430,600],['Meio',-500,-620,1220,600],['Jungle',-1100,-1450,490,300],
    ['Base TR',1240,-180,400,820],['Base CT',-1700,-1800,520,780]] as const).map(([name,x,y,w,d])=>({name,...area(x,y,w,d)}));
  return {id:'mirage',name:'Mirage',kind:'bomba',blurb:'Domine o meio e divida a defesa pelo conector ou pela varanda.',place:'Marrocos',theme,solids:b.solids,props:b.props,ladders:b.ladders,plan:{floors:plan,from:b.solids.length},bounds:[X(0),Z(0),X(512),Z(512)],spawns:[T,C],bombSpawns:[T,C],dmSpawns:[...T,...C],play,places,sites:[{name:'A',...area(-510,-2110,430,390),y:p(0,0,-176).y},{name:'B',...area(-1940,60,360,340),y:p(0,0).y}],painted:true,crawl:[p(-1410,-976),p(-1250,-976)],drops:[[point(-2050,750,-48),point(-2150,750,-128)],[point(-2000,690,-48),point(-2000,575,-168)],[point(-30,-1940,-40),point(-138,-1940,-168)]]};
}
