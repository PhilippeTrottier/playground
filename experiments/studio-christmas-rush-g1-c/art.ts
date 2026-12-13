import type { Choice, Game, Foe } from './core.ts';

type Brush = CanvasRenderingContext2D;
const ink='#241e40', snow='#fff8ea', sky='#b8e5f7', pine='#125669', amber='#ffbe40';
export function block(c:Brush,x:number,y:number,w:number,h:number,color:string) {
  c.fillStyle=color;
  c.fillRect(Math.round(x),Math.round(y),w,h);
}
export function disk(c:Brush,x:number,y:number,w:number,h:number,color:string) {
  for(let yy=-h;yy<=h;yy++) {
    const span=Math.floor(w*Math.sqrt(1-yy*yy/(h*h+.2)));
    block(c,x-span,y+yy,1+span*2,1,color);
  }
}
const palette:Record<string,string>={
  '#':ink,'*':snow,w:'#ddeaff',b:'#91b2d9',j:'#5d72a0',k:'#433657',
  r:'#b81542',R:'#e63438',p:'#ff7352',d:'#7c193c',f:'#ffc084',F:'#ffe0ac',c:'#ed8864',
  g:'#1ca982',G:'#12636a',A:'#ffc22f',a:'#ba5b27',t:'#752f36',T:'#ac5036',m:'#482641',
  B:'#314470',H:'#48609a',I:'#6678af',U:'#854f8e',u:'#562f65',l:'#d48abc',
  s:'#ffdc54',o:'#f28b2b',e:'#472c4d',E:'#ab7434',Y:'#f7ce6b'
};
function drawRows(c:Brush,x:number,y:number,rows:string[],colors:Record<string,string>=palette) {
  for(const [i,row] of rows.entries()) {
    for(let j=0;j<row.length;j++) {
      const color=colors[row[j]!];
      if(color)block(c,x+j,y+i,1,1,color);
    }
  }
}
export function tile(w:number,h:number,render:(c:Brush)=>void) {
  const out=document.createElement('canvas');
  out.width=w;out.height=h;
  const c=out.getContext('2d')!;
  c.imageSmoothingEnabled=false;
  render(c);
  return out;
}
const courier=[
  '          #####       ',
  '       ###ppRRR##     ',
  '     ##RRRppRRRRR#    ',
  '   ##rRRRRRRRRRRr#    ',
  '  #rRrrddrRRRRRrrr#   ',
  ' #rrd##***********##  ',
  ' #rd#****wwwww*****#  ',
  '  ##wwwww*********b#  ',
  '   #ttTaTTaAFffaa##   ',
  '   #tTaaAFfFFFFFf#    ',
  '   #tTaAFffF#FFF##    ',
  '   #ttfffcfF#FFF#c#   ',
  '    #tTffcpcFFFFf#    ',
  '    #tTaaFfFFttFf#    ',
  '     ##GGgccccff#     ',
  '    #rr#Gggggggg#     ',
  '   #rRRp#GGGGGG#      ',
  '  #drRRRr#RRAsR#      ',
  '   #drr#rrRRArr#      ',
  '    #ddk##ttAst#      ',
  '    #rrrRRRRRRr#      ',
  '    #ww*********#     ',
  '     ###########      '
];
const biscuit=[
  '       #######        ',
  '    ###oosAAao##      ',
  '   #oAaaaaooAAao##    ',
  '  #oaaTtttttaaaaAo#   ',
  ' #oaattaaAaaattaaa#   ',
  ' #aattawwaawwaaaaa#   ',
  ' #attawwwaawwwaaaat#  ',
  ' #attaaaaooaaaaaaat#  ',
  ' #atTaaaooooaaoaaat#  ',
  ' #tTaaaooaoo#aaa#a#   ',
  '  #tTaaaaaaa#aaa#a#   ',
  '  #tTaaaRRaaaoaoaR#   ',
  '   #ttaaapa*aaaa*a#   ',
  '    #ttaaaaa****a#    ',
  '     ##rRrtttaaa#     ',
  '     #pRrRrRRrRr#     ',
  '    #rrrRRrRRrRr#     ',
  '   #oaaoaaaaaAaa#     ',
  '   #tttattttrrat#     ',
  '    #aaaaaaRRRa#      ',
  '    #taaaaaaaAa#      ',
  '   #aawwawwwawwa#     ',
  '    ############      '
];
const clerk=[
  '      ########     ',
  '     #kHBBBBBk#    ',
  '     #kIBBBBBk#    ',
  '     #kkBBkkBk#    ',
  '     #ddrrrrrd#    ',
  '   ##kkBBBBBBkk##  ',
  '  #BBBBkkkkkkkkkk# ',
  '   ##############  ',
  '    #kbbkbbbkkb#   ',
  '    #bw*#wb#w*#b#  ',
  '    #bb##ffb###b#  ',
  '     #kk#ccf#kk#   ',
  '    #kkkktkkkkkk#  ',
  '     ##kwbbbw##    ',
  '    #HBk*wR*wBk#   ',
  '    #IBBkbrbBBk#   ',
  '   #b#BBBkRkBBB#   ',
  '   #j#BkAkdkAkB#   ',
  '    ##BBkk#kkBB#   ',
  '     ##########    '
];
const chief=[
  '       ############    ',
  '      #UllUUUuUkUUu#   ',
  '      #UlUUUuuuuuuk#   ',
  '      #Uluuuuuuuuuk#   ',
  '      #uaAAsAAAAaAa#   ',
  '      #aAAAYYAAAsAa#   ',
  '    ##uuuuuukkkkkku##  ',
  '   #UUUUuuuuuukkkkkkk# ',
  '    #################  ',
  '      #bwjkbbjjkkbj#   ',
  '     #bbaAA#bbb##wb#   ',
  '     #jbA*#Afffb#wb#   ',
  '     #bbaAAacccffb#    ',
  '    #bbwwkkkpkww*ww#   ',
  '    #wwwwwwkwwwwwww#   ',
  '   #wbwwbbbbbbbwwbbw#  ',
  '    ##b##kmmmkk##b##   ',
  '    #UUl#b*rr*w#uuk#   ',
  '   #UlUuU#*RRw#UUuuk#  ',
  '   #UUuuUu#rr#Uuukku#  ',
  '   #w#UUuuaAAauuuu#b#  ',
  '   #b#uuUUuAAuUUuu#j#  ',
  '    ##UuaUukkUUaUu##   ',
  '     #uUUuukkUUUuu#    ',
  '     ##############    '
];
const express=[
  '       #######      ',
  '     ##soooaaa##    ',
  '    #oAooooaaaat#   ',
  '   #oAooaaaaattat#  ',
  '   #******wwwwwbb#  ',
  '    #kk###########  ',
  '    #jb#H*w#H*w##   ',
  '    #jb#wwb#wwb#    ',
  '     #kbkkffckb#    ',
  '      #kbbbpkb#     ',
  '     #aaAttttaa#    ',
  '   ##oaaaoAAaao#    ',
  '   #b#aaaaAaaAaa#   ',
  '   #j#tAAAAAaaAt#   ',
  '    #taaatttaatt#   ',
  '     ###########    '
];
function sprite(type:'hero'|'biscuit'|Foe['kind'],step:number) {
  const art={hero:courier,biscuit,clerk,chief,express}[type];
  const hero=type==='hero'||type==='biscuit',big=type==='chief';
  return tile(42,40,c=>{
    c.translate(21,36);
    const bob=[0,-1,0,1][step]!;
    const kick=[0,3,0,-3][step]!;
    for(const leg of [-1,1]) {
      const x=leg*4+leg*kick;
      const y=leg*kick>0?-1:0;
      block(c,x-2,y-7,5,7,ink);
      block(c,x-1,y-5,3,4,hero?'#844037':'#4b4169');
      block(c,x-2,y-2,7,2,ink);
      if(hero) {
        block(c,x-1,y,7,1,snow);
        block(c,x+5,y-1,1,1,'#9cf4ff');
      }
    }
    c.translate(0,bob-4);
    if(hero || type==='express') {
      for(let i=0;i<13;i++) {
        const y=-7-Math.round(1.6*Math.sin(i*.45+step*1.57));
        block(c,-5-i,y-1,1,5,type==='hero'?'#155469':'#8c273b');
        block(c,-5-i,y,1,2,i%5===3?'#ffe778':type==='hero'?'#39d195':'#f14b41');
      }
    }
    drawRows(c,-Math.floor(art[0]!.length/2),-art.length,art);
    if(type==='biscuit') {
      drawRows(c,-8+Math.round(kick*.75),-7,['#aaa#','#wwww#','#aAAa#',' #aa#','  ## ']);
      drawRows(c,5,-7,[' #ww#','#aAAa#','#aaa#',' ### ']);
    } else if(hero) {
      const py=-17+Math.round(kick*.6);
      disk(c,-10,py,3,3,ink);
      disk(c,-10,py,2,2,'#fff5c4');
      block(c,-11,py-1,2,2,'#fff');
      drawRows(c,-8+Math.round(kick*.75),-7,['#rrr#','#wwww#','#Gggg#',' #Gg#','  ## ']);
      drawRows(c,5,-7,[' #ww#','#Gggg#','#Ggg#',' ### ']);
    } else if(big) {
      drawRows(c,7,-10,['  #### ',' #rrrR#',' #drrr#','  #tt# ',' #aAAa#','#######','#Ttttt#','#######']);
    } else {
      drawRows(c,-10-Math.round(kick*.4),-5,['  ###  ',' #k k# ','#######','#TTTta#','#ttAtt#','#ttttt#','#######']);
    }
  });
}
export function artSet() {
  const make=(type:Parameters<typeof sprite>[0])=>[0,1,2,3].map(i=>sprite(type,i));
  return {
    hero:make('hero'),biscuit:make('biscuit'),clerk:make('clerk'),chief:make('chief'),express:make('express'),
    gift:tile(21,21,c=>drawRows(c,0,0,[
      '     ###     ###   ',
      '    #AAs#   #AAa#  ',
      '    #a As###Aa a#  ',
      '     #AAaAssaAA#   ',
      '  #################',
      ' #pRRRRRRsAARRRRRr#',
      ' #RRRrRrrsAArrrrrd#',
      '  #ddddddYAAddddd# ',
      '  #RppRRRsAARRRrr# ',
      '  #RpRRRRsAARRRrr# ',
      '  #RRRRRRsAARRRrr# ',
      '  #RRRRRRsAARRrrr# ',
      '  #RRRRRrsAArrrrd# ',
      '  #rrrrrraAArrrrd# ',
      '  ###############  '
    ])),
    bell:tile(11,11,c=>drawRows(c,0,0,[
      '    ###    ','   #Asa#   ','  #A*AAa#  ','  #*sAAa#  ','  #sAAoa#  ',' #sAAoooA# ',' #AAooooa# ','  ###a###  ','    ##     '
    ])),
    mint:[0,1,2,3].map(i=>tile(11,11,c=>{
      disk(c,5,5,5,5,'#76223c');
      disk(c,5,5,4,4,snow);
      for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++) {
        const d=Math.hypot(x,y);
        if(d<4.2 && Math.sin(Math.atan2(x,y)*4+d*.78-i*1.57)>0)block(c,x+5,y+5,1,1,'#f63239');
      }
      block(c,3,2,2,1,'#fff');
    }))
  };
}
function tree(c:Brush,x:number,y:number,h:number,lights:boolean) {
  disk(c,x+3,y,Math.floor(h*.29),4,'#496392');
  block(c,x-3,y-14,7,14,ink);
  block(c,x,y-14,2,13,'#945552');
  for(let i=3;i>=0;i--) {
    const top=y-h+Math.round(i*h*.185);
    const height=Math.round(h*(.23+.04*i));
    for(let row=0;row<height;row++) {
      const w=Math.floor(row*(.64+Math.sin(i*50+row)*.05));
      const stripe=row/height;
      const color=stripe<.33?snow:stripe<.48?'#b8e2f5':stripe<.54?'#72add3':stripe<.72?'#207b82':stripe<.87?pine:'#253558';
      block(c,x-w,top+row,w*2+1,1,color);
      block(c,x,top+row,w,1,stripe<.32?sky:stripe<.5?'#8ab6db':stripe<.73?pine:'#253558');
      if(row%4===2) {
        block(c,x-w-1,top+row,3,2,color);
        block(c,x+w-2,top+row,3,2,color);
      }
    }
    if(lights) {
      const w=Math.round(height*.47);
      for(let k=-w;k<=w;k++) {
        const py=top+Math.round(height*.69+2*Math.cos(k*.28));
        block(c,x+k,py,1,1,amber);
        if(k%5===0) {
          const color=k%10===0?'#ff765c':'#ffef89';
          block(c,x+k-1,py,3,3,'#884039');
          block(c,x+k-1,py,2,2,color);
          block(c,x+k-1,py,1,1,snow);
        }
      }
    }
  }
  if(lights) drawRows(c,x-4,y-h-6,['    s    ','   sAs   ','sssA*Asss','  As*sa  ','  sAAAs  ',' sA   As ']);
}
function house(c:Brush,x:number,y:number,w:number,paint:string) {
  const l=x-w;
  const base=y-24;
  block(c,l-2,base,w*2+4,24,ink);
  block(c,l,base,w*2,22,paint);
  for(let i=1;i<22;i+=4)block(c,l,base+i,w*2,1,'#502847');
  block(c,x+8,base-20,7,20,'#6d3542');
  block(c,x+7,base-21,9,3,snow);
  for(let i=0;i<17;i++) {
    const a=w+6-i;
    block(c,x-a,base-i,2*a,1,i<4?'#361f43':i<8?'#654168':'#798ebc');
    if(i>7)block(c,x-a+2,base-i,2*a-4,1,i===16?snow:'#d9ebfe');
  }
  for(let i=l-4;i<=x+w+4;i+=4) {
    block(c,i,base-8,4,Math.round(2+Math.sin(i*77)),sky);
    block(c,i,base+1,2,2,i%3===0?'#ff785c':'#ffd377');
  }
  for(const a of [x-Math.round(w*.6),x+Math.round(w*.6)]) {
    block(c,a-6,y-18,12,13,'#392440');
    block(c,a-4,y-16,9,10,'#ffe777');
    block(c,a-4,y-16,9,3,'#ff9f36');
    block(c,a,y-16,1,10,'#a0522a');
    block(c,a-4,y-12,9,1,'#a0522a');
    block(c,a-6,y-5,13,2,snow);
  }
  block(c,x-5,y-16,11,16,'#442543');
  block(c,x-3,y-15,7,14,'#ad5040');
  block(c,x+2,y-8,1,2,amber);
  disk(c,x,y-13,4,4,'#154849');disk(c,x,y-13,3,3,'#29816c');disk(c,x,y-13,1,1,'#8f4252');
  block(c,x-1,y-11,3,2,'#ff4c3b');
  block(c,l-2,y-2,2*w+4,3,sky);
}
function lamp(c:Brush,x:number,y:number) {
  block(c,x-2,y-23,5,24,ink);
  block(c,x-1,y-19,1,16,'#b06456');
  block(c,x-4,y-3,9,4,ink);
  disk(c,x,y-19,6,3,'#205361');
  block(c,x-2,y-21,5,5,'#db3452');
  drawRows(c,x-5,y-33,['     #     ','    #A#    ','  ##***##  ',' #**wwww*# ','###########',' #A#***#A# ',' #A#***#A# ',' #o#AsA#o# ',' #o#AsA#o# ',' ######### ','   #####   ']);
}
function frost(c:Brush,x:number,y:number,r:number) {
  const paint='#d1effa';
  for(let i=0;i<6;i++) {
    const a=i*Math.PI/3;
    const stroke=(ox:number,oy:number,angle:number,n:number)=>{
      for(let k=0;k<n;k++)block(c,x+ox+k*Math.sin(angle),y+oy+k*Math.cos(angle)*.78,2,2,paint);
    };
    stroke(0,0,a,r);
    for(const t of [.44,.75]) {
      const ox=Math.sin(a)*r*t,oy=Math.cos(a)*r*t*.78;
      stroke(ox,oy,a+.86,r*.23);
      stroke(ox,oy,a-.86,r*.23);
    }
  }
}
function snowman(c:Brush,x:number,y:number) {
  disk(c,x,y,13,3,'#5882ae');
  disk(c,x,y-8,10,9,'#86abd1');
  disk(c,x-2,y-10,8,8,snow);
  disk(c,x,y-22,8,7,'#96c0db');
  disk(c,x-1,y-23,7,6,snow);
  block(c,x-8,y-17,16,3,'#c53c51');
  block(c,x+4,y-15,3,7,'#c53c51');
  block(c,x+4,y-12,3,2,'#f6b543');
  block(c,x-2,y-12,2,2,ink);
  block(c,x-2,y-7,2,2,ink);
  block(c,x-4,y-25,2,2,ink);
  block(c,x+2,y-25,2,2,ink);
  block(c,x-7,y-21,7,1,'#e87c25');
  block(c,x-5,y-22,5,2,'#ff9732');
  block(c,x-9,y-29,18,2,ink);
  block(c,x-5,y-36,11,9,ink);
  block(c,x-5,y-31,11,2,'#d13343');
  block(c,x-6,y-37,13,2,snow);
}
export const sceneryWidth=1024, sceneryHeight=620;
export const lamps=[-202,-126,-55,55,126,202];
export function village() {
  return tile(sceneryWidth,sceneryHeight,c=>{
    c.translate(sceneryWidth/2,sceneryHeight/2);
    let seed=123;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    block(c,-512,-310,1024,620,'#364268');
    for(let y=-286;y<=300;y+=38)for(let x=-510;x<=510;x+=29) {
      if(y<-80 || y>130 || Math.abs(x)>228)tree(c,x+Math.floor(random()*11),y,40+Math.floor(random()*27),false);
    }
    for(let i=-4;i<=4;i++)house(c,i*61,-101-(i%2)*4,26,['#86404f','#995046','#446083'][Math.abs(i)%3]!);
    for(let i=-4;i<=4;i++)tree(c,i*61+30,-96,38+Math.floor(random()*16),i%2===0);
    for(const s of [-1,1]) {
      for(let y=-64;y<122;y+=29)tree(c,s*(247+Math.floor(random()*13)),y,46+Math.floor(random()*26),y%3===0);
    }
    // Snow banks around the frozen square
    for(let i=0;i<3;i++) {
      const w=245-i*6,h=111-i*5;
      for(let y=-h;y<h;y++) {
        const cut=Math.max(0,Math.abs(y)-h+19);
        block(c,-w+cut,y,2*(w-cut),1,['#5c7ea9','#95bedc','#ebf8ff'][i]!);
      }
    }
    for(let y=-94;y<=94;y++) {
      const cut=Math.max(0,Math.abs(y)-82);
      const w=225-cut;
      block(c,-w,y,2*w,1,Math.abs(y)>88?'#91b6d7':'#b2d6eb');
    }
    for(let i=0;i<300;i++) {
      const x=random()*414-207,y=random()*166-83;
      disk(c,x,y,Math.floor(random()*17)+4,1+Math.floor(random()*5),['#b9dcef','#b6d9ee','#aed3ea','#b8dbef'][i%4]!);
    }
    c.globalAlpha=.46;
    for(const s of [-1,1]) {
      frost(c,151*s,0,30);
      frost(c,190*s,-54,12);
      frost(c,190*s,54,12);
      for(let i=-72;i<72;i+=4) {
        block(c,211*s,i,1,2,'#8cb5d9');
      }
      for(let i=-196;i<196;i+=4) {
        block(c,i,79*s,2,1,'#8cb5d9');
      }
    }
    frost(c,0,0,64);
    c.globalAlpha=.26;
    for(let i=0;i<11;i++) {
      const ox=random()*296-148,oy=random()*92-46;
      for(let j=0;j<64;j++) {
        const a=j*.027+i*3;
        const x=ox+Math.sin(a)*48,y=oy+Math.cos(a)*36;
        block(c,x,y,2,1,'#82b1cd');block(c,x+2,y+2,2,1,'#82b1cd');
      }
    }
    c.globalAlpha=1;
    const shade=c.createRadialGradient(0,0,66,0,0,235);
    shade.addColorStop(0,'#edf8ff11');
    shade.addColorStop(1,'#3457ab40');
    c.fillStyle=shade;c.fillRect(-221,-88,442,176);
    for(let i=0;i<1320;i++) {
      const x=random()*436-218,y=random()*176-88;
      block(c,x,y,1+Math.floor(random()*5),1,['#c9eafa','#a9cee6','#d0eeff'][i%3]!);
      if(i%18===0)block(c,x+1,y-1,1,3,'#d7f2ff');
    }
    for(const s of [-1,1]) {
      for(let y=-91;y<95;y+=14) {
        block(c,228*s-2,y,5,14,'#784452');
        block(c,228*s-3,y,7,4,snow);
        block(c,228*s-2,y+6,5,3,'#d44d51');
      }
      for(let i=-218;i<219;i+=13) {
        const y=s<0?-95:101;
        block(c,i,y-4,14,5,'#572d48');
        block(c,i,y-4,14,2,'#9e5751');
        block(c,i,y-5,14,1,sky);
        block(c,i-1,y-9,5,12,'#673649');
        block(c,i,y-8,2,10,'#ba7354');
        block(c,i-2,y-10,7,3,snow);
        block(c,i+5,y-3,3,2,i%2===0?amber:'#ff6153');
      }
      for(const x of lamps)lamp(c,x,s<0?-95:122);
      for(const y of [-67,8,79,121]) tree(c,s*236,y,y===121?70:54,true);
      snowman(c,s*234,51);
    }
    for(let x=-240;x<=240;x+=26) {
      disk(c,x,115+Math.floor(random()*4),18,6,'#8eb1d5');
      disk(c,x,113,17,4,'#e1f6ff');
    }
    for(let x=-240;x<=240;x+=24)tree(c,x,167+Math.floor(random()*4),36+Math.floor(random()*18),x%48===0);
    for(const side of [-1,1]) {
      tree(c,side*190,139,48,true);
      tree(c,side*216,150,57,false);
      for(const i of [137,160]) {
        const x=side*i;
        block(c,x-8,111,17,13,i===137?'#cc3448':'#228574');
        block(c,x-1,111,3,13,amber);
        block(c,x-8,115,17,2,amber);
        block(c,x-9,110,19,2,snow);
      }
    }
  });
}
export function pose(c:Brush,g:Game,art:ReturnType<typeof artSet>,p:Foe|Game,phase:number) {
  const hero='hp' in p;
  const kind=hero?(p.biscuit?'biscuit':'hero'):p.kind;
  const sprite=art[kind][Math.floor(phase)%4]!;
  const x=Math.round(p.x),y=Math.round(p.y)+6;
  disk(c,x,y,kind==='chief'?13:10,3,'#7798be');
  c.save();
  c.translate(x,y);
  if(hero?!g.right:p.x>g.x)c.scale(-1,1);
  c.save();
  c.scale(1,-.48);
  c.globalAlpha=.12;
  c.drawImage(sprite,-21,-37);
  c.restore();
  if(hero && g.invincible && Math.floor(g.frame/4)%2)c.globalAlpha=.79;
  if(!hero && p.flash) c.filter='brightness(2)';
  const lean=hero && g.cooldown>=g.delay-4 ? -1 : 0;
  c.drawImage(sprite,-21+lean,-36);
  c.restore();
}

// Small painted badges in the gift ledger.
export function paintBadge(c:Brush,choice:Choice) {
  c.clearRect(0,0,24,24);
  const stamp=(rows:string[])=>drawRows(c,Math.round((24-rows[0]!.length)/2),Math.round((24-rows.length)/2),rows);
  block(c,2,4,3,1,snow);block(c,3,3,1,3,snow);
  block(c,19,18,3,1,snow);block(c,20,17,1,3,snow);
  switch(choice) {
    case 'bow':
    case 'bonus':
    case 'spool':
      if(choice==='spool') {
        stamp(['  ###########  ',' #AAsYYYYYYAa# ',' #oaAAAAAoooa# ','  #drrrrrrrd#  ','  #rRppRRRrr#  ','  #rRRrrrppp#  ','  #rrrpppRRr#  ','  #rppRRRRrr#  ','  #RRRRRrrrd#  ','  #Rrrrrdddr#  ',' #YssssAAAoaa# ',' #ooaaaaaaaao# ','  ###########  ']);
        break;
      }
      stamp([' ####      ##### ','#ppRr#    #pRRRr#','#pRRRr####RRRRrd#','#RrdrRaAAarRddrr#','#rddrrAYYarrrdrd#','#rrrrrAAAarrrrrd#',' ###rRr##rRrd### ','   #Rr#  #RRr#   ','  #Rr#   #rRrr#  ',' #Rrr#   #rRrr#  ',' ####     ####   ']);
      break;
    case 'mint':
    case 'sugar':
      for(const side of [-1,1]) {
        const x=12+side*4,y=12-side*3;
        disk(c,x,y,5,5,ink);
        disk(c,x,y,4,4,snow);
        for(let u=-4;u<=4;u++)for(let v=-4;v<=4;v++) {
          const r=Math.hypot(u,v);
          if(r<=4.2 && Math.cos(4*Math.atan2(u,v)+r*.82)>0)block(c,x+u,y+v,1,1,choice==='mint'?'#ee3c43':'#1b9c78');
        }
      }
      break;
    case 'cocoa':
    case 'leave':
      stamp(['    w   w      ','   *   *       ','    w   w      ','  ##########   ',' #wwtttTtttw#  ',' #rr*******r###',' #rrpRRRRrrr#w#',' #rRpp**RRrr# #',' #rRp****Rrr#w#',' #rRRR**Rrrr###',' #rrRRRRrrrd#  ','  #rrrRRrrd#   ','   ########    ']);
      break;
    case 'paper':
    case 'mail':
      stamp(['    #########  ','   #*******bb# ','   #*kjjjj*bb# ',' #########*bb# ','#*******bb#bb# ','#*jjkjj*bb#bb# ','#*******bb#bb# ','#*kjjjj*bb#bb# ','#*******bb#### ','#*jjkjj*bb#    ','#*****rrrb#    ','#wwwbbrArb#    ',' #####rrr#     ']);
      break;
    case 'laces':
    case 'sprint':
      stamp(['  ########       ',' #********#      ',' #bbwwwbbb#      ','  #bjjjjbk#      ','  #bw###bb#      ','  #bwjjjbb#      ','  #bw###bbb#     ',' #bbwwwwbbbb###  ',' #bbbbwwwwwwwbb# ',' #jjjjbbbbbbbbb# ','  #############  ','    w       w  * ',' **************  ','  bbbbbbbbbbb    ']);
      break;
    case 'coal':
      stamp(['     #####     ','   ##BjBkk#    ','  #BjjjBBkk#   ',' #BjjBBkkBkk#  ',' #BBkkBBkkkkk# ',' #kkBkkkBBkkk# ','  #kkBkkkkkk#  ','   #########   ']);
      break;
    case 'overtime':
      disk(c,12,12,8,8,ink);disk(c,12,12,7,7,amber);disk(c,12,12,6,6,snow);
      block(c,12,7,1,6,ink);block(c,12,12,4,1,ink);break;
    case 'chime':
    case 'levy':
      stamp(['     ###     ','    #aAa#    ','   ##A#A##   ','  #AAsYYAa#  ','  #As*sAAa#  ',' #As*ssAAoa# ',' #As*sAAAoa# ',' #AssAAAooa# ',' #AAaoooooa# ','#AYssssAAAoa#','#AAAAAoooooa#',' ####aoa#### ','     ###     ']);
      break;
  }
}
