import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

/* =====================================================================
   PLANTA (metros). x: largura do lote (0 = divisa esquerda, 5 = direita)
   z: profundidade (0 = alinhamento da rua, 40 = fundo). y: altura.
   Paredes 0,15 m. Pé-direito 2,80 m. Janelas L×H/peitoril conforme planta.
   ===================================================================== */
const H_CEIL = 2.80, H_EXT = 3.05, FLOOR_IN = 0.05;

RectAreaLightUniformsLib.init();
const renderer = new THREE.WebGLRenderer({ antialias:true, powerPreference:'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const maxAniso = renderer.capabilities.getMaxAnisotropy();

const scene = new THREE.Scene();
const world = new THREE.Group(), roofG = new THREE.Group(), ceilG = new THREE.Group(),
      coverG = new THREE.Group(), labelG = new THREE.Group(), markerG = new THREE.Group();
// A planta é desenhada vista de cima (casa à esquerda, rua embaixo). Como o Three.js usa um
// sistema destro, espelhamos o eixo x para que a casa fique na divisa ESQUERDA de quem olha da rua.
const root = new THREE.Group(); root.scale.x = -1; scene.add(root);
root.add(world, roofG, ceilG, coverG, labelG, markerG);

/* ---------------- utilidades ---------------- */
function rng(seed){ return () => { seed|=0; seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }

function makeTex(sizeM, px, draw, seed=7){
  const c = document.createElement('canvas'); c.width = c.height = px;
  const g = c.getContext('2d'); draw(g, px, rng(seed));
  const mk = srgb => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1/sizeM, 1/sizeM); t.anisotropy = maxAniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: mk(true), bump: mk(false), canvas: c };
}
function grain(g, px, R, n, alpha, colors, sz=2){
  for (let i=0;i<n;i++){ g.globalAlpha = alpha*R(); g.fillStyle = colors[(R()*colors.length)|0];
    const s = sz*(0.4+R()); g.fillRect(R()*px, R()*px, s, s); }
  g.globalAlpha = 1;
}
const hsl = (h,s,l,a=1) => `hsla(${h},${s}%,${l}%,${a})`;

/* ---------------- texturas procedurais ---------------- */
const T = {};
// Assoalho de madeira (tábuas 0,16 m)
T.wood = makeTex(1.6, 1024, (g, px, R) => {
  g.fillStyle = '#7a5232'; g.fillRect(0,0,px,px);
  const rows = 10, pw = px/rows;
  for (let r=0;r<rows;r++){
    const y = r*pw; let x = -R()*px*0.6;
    while (x < px){
      const len = px*(0.32+R()*0.4), h = 26+R()*8, s = 42+R()*14, l = 36+R()*12;
      const lines = []; for (let k=0;k<34;k++) lines.push([R()*pw, 0.12+R()*0.28, 0.5+R()*1.6, R()*6, 8+R()*14]);
      const knot = R()<0.25 ? [R()*len, R()*pw, 3+R()*6] : null;
      const plank = ox => {
        g.fillStyle = hsl(h,s,l); g.fillRect(ox, y, len, pw);
        for (const [yy,a,w,ph,dl] of lines){
          g.strokeStyle = hsl(h-4,s,l-dl,a); g.lineWidth = w; g.beginPath(); g.moveTo(ox, y+yy);
          for (let xx=0; xx<=len; xx+=24) g.lineTo(ox+xx, y+yy+Math.sin(xx*0.015+ph)*1.6);
          g.stroke();
        }
        if (knot){ g.fillStyle = hsl(h-6,s,l-20,.55); g.beginPath(); g.ellipse(ox+knot[0], y+knot[1], knot[2]*2.2, knot[2], 0, 0, Math.PI*2); g.fill(); }
        g.fillStyle = 'rgba(35,22,12,.85)'; g.fillRect(ox, y, 2, pw);
      };
      plank(x); if (x+len > px) plank(x-px); if (x < 0) plank(x+px);
      x += len;
    }
    g.fillStyle = 'rgba(35,22,12,.75)'; g.fillRect(0, y, px, 2);
  }
}, 11);
// Madeira de móveis (sem juntas)
T.furn = makeTex(1.0, 512, (g, px, R) => {
  g.fillStyle = hsl(30,38,46); g.fillRect(0,0,px,px);
  for (let k=0;k<140;k++){ const y = R()*px; g.strokeStyle = hsl(26,40,30+R()*14,.12+R()*.2); g.lineWidth = .5+R()*2;
    g.beginPath(); g.moveTo(0,y); for (let x=0;x<=px;x+=16) g.lineTo(x, y+Math.sin(x*.02+k)*2); g.stroke(); }
}, 21);
// Revestimentos cerâmicos genéricos
function tiles(sizeM, px, nx, ny, base, o={}){
  return makeTex(sizeM, px, (g, px, R) => {
    g.fillStyle = o.grout || '#bdb8ae'; g.fillRect(0,0,px,px);
    const tw = px/nx, th = px/ny, gw = o.gw ?? 3;
    for (let i=0;i<nx;i++) for (let j=0;j<ny;j++){
      const x = i*tw+gw/2, y = j*th+gw/2, w = tw-gw, h = th-gw;
      g.fillStyle = hsl(base[0], base[1], base[2] + (R()-.5)*(o.vary ?? 4)); g.fillRect(x,y,w,h);
      g.save(); g.beginPath(); g.rect(x,y,w,h); g.clip();
      if (o.marble){ for (let v=0; v<5; v++){ g.strokeStyle = hsl(base[0], base[1]-6, base[2]-14-R()*10, .10+R()*.16); g.lineWidth = .6+R()*1.8;
        g.beginPath(); g.moveTo(x+R()*w, y); g.bezierCurveTo(x+R()*w, y+h*.3, x+R()*w, y+h*.7, x+R()*w, y+h); g.stroke(); } }
      grain(g, px, R, o.speck ?? 400, .18, ['#000','#fff'], 1.6);
      if (o.glossEdge){ const gr = g.createLinearGradient(x,y,x+w,y+h); gr.addColorStop(0,'rgba(255,255,255,.10)'); gr.addColorStop(1,'rgba(0,0,0,.06)'); g.fillStyle = gr; g.fillRect(x,y,w,h); }
      g.restore();
    }
  }, (base[0]*7+nx*3+ny)|0);
}
T.porc   = tiles(1.2, 1024, 2, 2, [38,16,84], { grout:'#cfc6b8', gw:2, vary:2, marble:true, speck:600 });  // sala/circulação 60×60
T.kitch  = tiles(0.9,  512, 2, 2, [30,10,70], { grout:'#a9a296', gw:3, vary:5, speck:900 });            // cozinha 45×45
T.bwcF   = tiles(0.6,  512, 2, 2, [205,6,60], { grout:'#8d9196', gw:3, vary:4, speck:900 });            // piso BWC 30×30
T.bwcW   = tiles(1.2,  512, 2, 4, [45,8,94],  { grout:'#cfd2d2', gw:3, vary:2, speck:120, glossEdge:true }); // parede BWC 60×30
T.splash = tiles(0.4,  512, 4, 4, [175,22,86],{ grout:'#d7dbd8', gw:4, vary:6, speck:80, glossEdge:true }); // azulejo cozinha 10×10
T.asF    = tiles(0.6,  512, 2, 2, [18,30,46], { grout:'#8e8174', gw:4, vary:6, speck:900 });             // A/S cerâmica rústica
// Reboco pintado (neutro, tingido pela cor do material)
T.plaster = makeTex(1.5, 512, (g, px, R) => {
  g.fillStyle = '#f1f1f1'; g.fillRect(0,0,px,px);
  grain(g, px, R, 9000, .10, ['#cfcfcf','#ffffff','#dedede'], 2.2);
  for (let i=0;i<40;i++){ const x=R()*px, y=R()*px, r=20+R()*60; const gr=g.createRadialGradient(x,y,0,x,y,r);
    gr.addColorStop(0,'rgba(0,0,0,.025)'); gr.addColorStop(1,'rgba(0,0,0,0)'); g.fillStyle=gr; g.fillRect(x-r,y-r,2*r,2*r); }
}, 3);
T.ext = makeTex(1.2, 512, (g, px, R) => {   // reboco externo texturizado
  g.fillStyle = '#eeeeee'; g.fillRect(0,0,px,px);
  grain(g, px, R, 26000, .16, ['#bdbdbd','#ffffff','#d6d6d6'], 2.6);
}, 5);
T.concrete = makeTex(2.0, 512, (g, px, R) => {
  g.fillStyle = '#a3a09a'; g.fillRect(0,0,px,px);
  for (let i=0;i<70;i++){ const x=R()*px, y=R()*px, r=20+R()*90; const gr=g.createRadialGradient(x,y,0,x,y,r);
    const d = R()<.5 ? '0,0,0' : '255,255,255'; gr.addColorStop(0,`rgba(${d},.07)`); gr.addColorStop(1,`rgba(${d},0)`); g.fillStyle=gr; g.fillRect(x-r,y-r,2*r,2*r); }
  grain(g, px, R, 22000, .22, ['#6d6b66','#c9c6c0','#8a8780'], 1.8);
  g.fillStyle = 'rgba(60,58,55,.6)'; g.fillRect(0,0,px,2); g.fillRect(0,0,2,px);
}, 9);
T.grass = makeTex(1.5, 512, (g, px, R) => {
  g.fillStyle = '#4f7a31'; g.fillRect(0,0,px,px);
  for (let i=0;i<14000;i++){ const x=R()*px, y=R()*px, l=3+R()*7, a=R()*Math.PI*2;
    g.strokeStyle = hsl(85+R()*30, 40+R()*25, 22+R()*26, .8); g.lineWidth = 1;
    g.beginPath(); g.moveTo(x,y); g.lineTo(x+Math.cos(a)*l, y+Math.sin(a)*l); g.stroke(); }
}, 13);
T.roof = makeTex(1.2, 512, (g, px, R) => {   // telha cerâmica colonial: canais ao longo do caimento (u)
  const bands = 6, bh = px/bands, segs = 3, sw = px/segs;
  for (let j=0;j<bands;j++) for (let k=0;k<segs;k++){
    const y=j*bh, x=k*sw, h=12+R()*8, l=40+R()*8;
    const gr = g.createLinearGradient(0,y,0,y+bh);
    gr.addColorStop(0, hsl(h,52,l-16)); gr.addColorStop(.45, hsl(h,55,l+6)); gr.addColorStop(1, hsl(h,52,l-20));
    g.fillStyle = gr; g.fillRect(x,y,sw,bh);
    const sh = g.createLinearGradient(x,0,x+26,0); sh.addColorStop(0,'rgba(30,10,5,.55)'); sh.addColorStop(1,'rgba(30,10,5,0)');
    g.fillStyle = sh; g.fillRect(x,y,26,bh);
  }
  grain(g, px, R, 6000, .25, ['#3a1a0e','#e7a27f'], 2);
}, 17);
function corrugated(vertical){
  return makeTex(0.456, 256, (g, px) => {
    const waves = 6, w = px/waves;
    for (let i=0;i<waves;i++){
      const gr = vertical ? g.createLinearGradient(i*w,0,(i+1)*w,0) : g.createLinearGradient(0,i*w,0,(i+1)*w);
      gr.addColorStop(0,'#8e9398'); gr.addColorStop(.35,'#d9dde0'); gr.addColorStop(.6,'#b5babe'); gr.addColorStop(1,'#80858a');
      g.fillStyle = gr; vertical ? g.fillRect(i*w,0,w,px) : g.fillRect(0,i*w,px,w);
    }
  }, 2);
}
T.metalV = corrugated(true); T.metalH = corrugated(false);
T.fabric = makeTex(0.25, 256, (g, px, R) => {
  g.fillStyle = '#eeeeee'; g.fillRect(0,0,px,px);
  for (let i=0;i<px;i+=3){ g.fillStyle = `rgba(0,0,0,${.05+R()*.05})`; g.fillRect(i,0,1,px); g.fillRect(0,i,px,1); }
  grain(g, px, R, 3000, .15, ['#000','#fff'], 1.5);
}, 4);
T.granite = makeTex(0.8, 512, (g, px, R) => {
  g.fillStyle = '#2d2c2e'; g.fillRect(0,0,px,px);
  grain(g, px, R, 9000, .75, ['#8f8a86','#1b1a1b','#c9c2bb','#5a4e47','#444'], 3.2);
}, 8);
T.graniteL = makeTex(0.8, 512, (g, px, R) => {
  g.fillStyle = '#d8d3cb'; g.fillRect(0,0,px,px);
  grain(g, px, R, 9000, .7, ['#8f8a86','#4a4644','#efe9e1','#a39486'], 3);
}, 18);
T.asphalt = makeTex(3, 512, (g, px, R) => { g.fillStyle = '#4a4b4d'; g.fillRect(0,0,px,px); grain(g, px, R, 30000, .4, ['#2b2c2e','#77787a','#5d5e60'], 2); }, 6);
// Porcelanato amadeirado (réguas 20 × 120 cm, carvalho claro)
T.wp = makeTex(2.4, 1024, (g, px, R) => {
  g.fillStyle = '#b9ab96'; g.fillRect(0,0,px,px);
  const rows = 12, pw = px/rows, len = px/2, jw = 1.5;
  const faces = [];
  for (let f=0; f<8; f++){
    const lines = []; for (let k=0;k<30;k++) lines.push([R()*pw, .05+R()*.16, .4+R()*1.4, R()*6, 6+R()*12, .004+R()*.01]);
    const cath = []; for (let c=0; c<(R()<.7?2:1); c++) cath.push([R()*len, R()*pw, 6+R()*8, 30+R()*90]);
    faces.push({ h:31+R()*5, s:34+R()*10, l:60+R()*9, lines, cath });
  }
  for (let r=0; r<rows; r++){
    const y = r*pw, off = ((r*0.37)%1)*len;
    for (let x = off-len; x < px; x += len){
      const f = faces[(R()*faces.length)|0];
      const draw = ox => {
        g.save(); g.beginPath(); g.rect(ox+jw/2, y+jw/2, len-jw, pw-jw); g.clip();
        const gr = g.createLinearGradient(ox, 0, ox+len, 0);
        gr.addColorStop(0, hsl(f.h, f.s, f.l-2)); gr.addColorStop(.5, hsl(f.h, f.s, f.l+2)); gr.addColorStop(1, hsl(f.h, f.s, f.l-3));
        g.fillStyle = gr; g.fillRect(ox, y, len, pw);
        for (const [yy,a,w,ph,dl,fr] of f.lines){ g.strokeStyle = hsl(f.h-3, f.s+4, f.l-dl, a); g.lineWidth = w; g.beginPath();
          for (let xx=0; xx<=len; xx+=16){ const yv = y+yy+Math.sin(xx*fr+ph)*2.2; xx ? g.lineTo(ox+xx, yv) : g.moveTo(ox, yv); } g.stroke(); }
        for (const [cx,cy,n,sp] of f.cath){ for (let i=0;i<n;i++){ const rx = sp*(1-i/n)+8, ry = pw*.45*(1-i/n)+2;
          g.strokeStyle = hsl(f.h-4, f.s+6, f.l-14, .18); g.lineWidth = 1.2; g.beginPath(); g.ellipse(ox+cx, y+cy, rx, ry, 0, -Math.PI/2, Math.PI/2); g.stroke(); } }
        grain(g, px, R, 60, .08, ['#fff'], 1);
        g.restore();
      };
      draw(x); if (x+len > px) draw(x-px); if (x < 0) draw(x+px);
    }
  }
  grain(g, px, R, 9000, .05, ['#000','#fff'], 1.4);
}, 23);
T.rugGray = soloTex(512, (g, px, R) => { g.fillStyle = '#8f908c'; g.fillRect(0,0,px,px); grain(g, px, R, 60000, .25, ['#6f706c','#b0b1ad','#7e7f7b'], 1.6);
  g.strokeStyle = 'rgba(60,60,58,.35)'; g.lineWidth = 6; g.strokeRect(14,14,px-28,px-28); }, 33);
T.sidewalk = tiles(1.0, 512, 2, 2, [30,6,68], { grout:'#77746f', gw:5, vary:6, speck:2500 });

function soloTex(px, draw, seed=1){ const c=document.createElement('canvas'); c.width=c.height=px; draw(c.getContext('2d'), px, rng(seed)); const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=maxAniso; return t; }
T.rug = soloTex(512, (g, px, R) => {
  g.fillStyle = '#d9cbb5'; g.fillRect(0,0,px,px);
  g.strokeStyle = '#6b4f3a'; g.lineWidth = 14; g.strokeRect(22,22,px-44,px-44);
  g.strokeStyle = '#a8754f'; g.lineWidth = 4; g.strokeRect(46,46,px-92,px-92);
  for (let i=0;i<7;i++) for (let j=0;j<7;j++){ const cx=96+i*53.5, cy=96+j*53.5; g.fillStyle = (i+j)%2 ? 'rgba(107,79,58,.35)' : 'rgba(168,117,79,.3)';
    g.beginPath(); g.moveTo(cx,cy-16); g.lineTo(cx+16,cy); g.lineTo(cx,cy+16); g.lineTo(cx-16,cy); g.closePath(); g.fill(); }
  grain(g, px, R, 20000, .18, ['#000','#fff'], 1.6);
}, 30);
T.rug2 = soloTex(512, (g, px, R) => {
  g.fillStyle = '#7d8b84'; g.fillRect(0,0,px,px);
  for (let y=0;y<px;y+=32){ g.fillStyle = y%64 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.08)'; g.fillRect(0,y,px,16); }
  grain(g, px, R, 20000, .2, ['#000','#fff'], 1.6);
}, 31);
T.art = soloTex(512, (g, px, R) => {
  g.fillStyle = '#efe6d6'; g.fillRect(0,0,px,px);
  const cols = ['#d1784c','#2f5d62','#e9b44c','#9b4d3a','#5e8c7a','#1f2a33'];
  for (let i=0;i<9;i++){ g.fillStyle = cols[i%cols.length]; g.globalAlpha = .85; g.beginPath();
    const x=R()*px, y=R()*px, r=40+R()*130; if (R()<.5) g.arc(x,y,r,0,Math.PI*2); else g.rect(x-r/2,y-r/3,r,r*.66); g.fill(); }
  g.globalAlpha = 1;
}, 41);
T.art2 = soloTex(512, (g, px, R) => {
  const gr = g.createLinearGradient(0,0,0,px); gr.addColorStop(0,'#a7c4cf'); gr.addColorStop(.55,'#efe3cf'); gr.addColorStop(.56,'#6b8f71'); gr.addColorStop(1,'#3d5a45');
  g.fillStyle = gr; g.fillRect(0,0,px,px);
  g.fillStyle = '#f3c26b'; g.beginPath(); g.arc(px*.7, px*.3, 46, 0, Math.PI*2); g.fill();
  for (let i=0;i<5;i++){ g.fillStyle = `rgba(40,70,50,${.4+R()*.4})`; g.beginPath(); g.moveTo(R()*px, px*.56); g.lineTo(R()*px, px*(.38+R()*.12)); g.lineTo(R()*px, px*.56); g.fill(); }
}, 42);
T.sky = soloTex(1024, (g, px) => {
  const gr = g.createLinearGradient(0,0,0,px);
  gr.addColorStop(0,'#3f7fc4'); gr.addColorStop(.32,'#87b5e0'); gr.addColorStop(.49,'#e4eef5'); gr.addColorStop(.52,'#c9cfc6'); gr.addColorStop(1,'#8a8f84');
  g.fillStyle = gr; g.fillRect(0,0,px,px);
});
T.sky.mapping = THREE.EquirectangularReflectionMapping;
scene.background = T.sky;
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromEquirectangular(T.sky).texture;

/* ---------------- materiais ---------------- */
const std = o => new THREE.MeshStandardMaterial(Object.assign({ roughness:.85, metalness:0, envMapIntensity:.35 }, o));
const texMat = (t, o={}) => std(Object.assign({ map:t.map, bumpMap:t.bump, bumpScale:o.bs ?? 1 }, o));
const M = {
  wood: texMat(T.wood, { roughness:.5, bs:1.2, envMapIntensity:.5 }),
  porc: texMat(T.porc, { roughness:.25, bs:.6, envMapIntensity:.6 }),
  kitch: texMat(T.kitch, { roughness:.4, bs:1 }),
  bwcF: texMat(T.bwcF, { roughness:.4 }),
  bwcW: texMat(T.bwcW, { roughness:.18, envMapIntensity:.6 }),
  splash: texMat(T.splash, { roughness:.2, envMapIntensity:.6 }),
  asF: texMat(T.asF, { roughness:.7 }),
  concrete: texMat(T.concrete, { roughness:.95, bs:1.2 }),
  grass: texMat(T.grass, { roughness:1, bs:2 }),
  ext: texMat(T.ext, { color:'#ead9bd', roughness:.95, bs:2 }),
  muro: texMat(T.ext, { color:'#d8d2c6', roughness:.95, bs:2 }),
  ceiling: texMat(T.plaster, { color:'#fbfaf6', roughness:.95, bs:.3 }),
  top: texMat(T.plaster, { color:'#f2eee6', roughness:.95, bs:.3 }),
  paintSala: texMat(T.plaster, { color:'#efe6d8', roughness:.9, bs:.4 }),
  paintKitch: texMat(T.plaster, { color:'#85837d', roughness:.9, bs:.4 }),
  woodPorc: texMat(T.wp, { roughness:.32, bs:.5, envMapIntensity:.55 }),
  rodape: texMat(T.wp, { roughness:.4, bs:.3 }),
  cabGray: std({ color:'#c3c8c8', roughness:.12, metalness:.05, envMapIntensity:1.0 }),
  stone: texMat(T.graniteL, { color:'#e4e1dc', roughness:.25, envMapIntensity:.7, bs:.3 }),
  chairFab: texMat(T.fabric, { color:'#72766b', roughness:1, bs:.6 }),
  amber: std({ color:'#d39a4c', transparent:true, opacity:.6, roughness:.08, metalness:.1, emissive:'#8a5418', emissiveIntensity:.5, envMapIntensity:1.2 }),
  brass: std({ color:'#b58a4a', metalness:.9, roughness:.3 }),
  clockFace: std({ color:'#24344a', roughness:.4 }),
  leather: std({ color:'#4a3426', roughness:.7 }),
  aluWhite: std({ color:'#f3f3f1', metalness:.3, roughness:.33, envMapIntensity:.6 }),
  aluGroove: std({ color:'#d4d5d3', metalness:.3, roughness:.4 }),
  potGray: texMat(T.concrete, { color:'#9a9894', roughness:.9 }),
  led: std({ color:'#ffffff', emissive:'#fff6e8', emissiveIntensity:1.4 }),
  glass2: std({ color:'#e8e2d4', transparent:true, opacity:.55, roughness:.1 }),
  rugGray: std({ map:T.rugGray, roughness:1 }),
  blindWood: texMat(T.furn, { color:'#7a5638', roughness:.6, side:THREE.DoubleSide }),
  paintD1: texMat(T.plaster, { color:'#cdd6c5', roughness:.9, bs:.4 }),   // verde-sálvia
  paintD2: texMat(T.plaster, { color:'#d5dde4', roughness:.9, bs:.4 }),   // azul acinzentado
  roof: texMat(T.roof, { roughness:.75, bs:2 }),
  soffit: texMat(T.furn, { color:'#a57c58', roughness:.8 }),
  metalV: texMat(T.metalV, { metalness:.6, roughness:.4, envMapIntensity:.8 }),
  metalH: texMat(T.metalH, { metalness:.6, roughness:.4, envMapIntensity:.8 }),
  furn: texMat(T.furn, { roughness:.55, bs:.5 }),
  furnDark: texMat(T.furn, { color:'#6a4a35', roughness:.5, bs:.5 }),
  furnLight: texMat(T.furn, { color:'#f0dcc2', roughness:.55, bs:.5 }),
  lacquer: std({ color:'#f3f1ec', roughness:.35, envMapIntensity:.5 }),
  lacquerSage: std({ color:'#9fae98', roughness:.4 }),
  doorWood: texMat(T.furn, { color:'#c9a27e', roughness:.5 }),
  doorWhite: std({ color:'#f4f2ed', roughness:.4 }),
  sofa: texMat(T.fabric, { color:'#8d8f8c', roughness:1, bs:.5 }),
  cushion: texMat(T.fabric, { color:'#c27a4f', roughness:1, bs:.5 }),
  cushion2: texMat(T.fabric, { color:'#2f5d62', roughness:1, bs:.5 }),
  sheet: texMat(T.fabric, { color:'#f5f3ee', roughness:1, bs:.3 }),
  duvet1: texMat(T.fabric, { color:'#e9dcc6', roughness:1, bs:.5 }),
  duvet2: texMat(T.fabric, { color:'#9fb3c4', roughness:1, bs:.5 }),
  throw1: texMat(T.fabric, { color:'#7f8f6b', roughness:1, bs:.5 }),
  throw2: texMat(T.fabric, { color:'#33465a', roughness:1, bs:.5 }),
  head: texMat(T.fabric, { color:'#b9ab97', roughness:1, bs:.6 }),
  curtain: texMat(T.fabric, { color:'#f1ebdf', roughness:1, side:THREE.DoubleSide, bs:.3 }),
  granite: texMat(T.granite, { roughness:.18, envMapIntensity:.7 }),
  graniteL: texMat(T.graniteL, { roughness:.25, envMapIntensity:.6 }),
  steel: std({ color:'#c6c9cc', metalness:.9, roughness:.32, envMapIntensity:1 }),
  chrome: std({ color:'#e6e8ea', metalness:1, roughness:.08, envMapIntensity:1.2 }),
  alu: std({ color:'#eceae6', metalness:.3, roughness:.4 }),
  aluDark: std({ color:'#3a3634', metalness:.5, roughness:.45 }),
  iron: std({ color:'#2f3133', metalness:.6, roughness:.5 }),
  porcelainW: std({ color:'#fbfbf9', roughness:.12, envMapIntensity:.8 }),
  black: std({ color:'#111214', roughness:.12, metalness:.2, envMapIntensity:.9 }),
  blackMatte: std({ color:'#1d1e20', roughness:.6 }),
  glass: std({ color:'#a9c3cc', transparent:true, opacity:.16, roughness:.04, envMapIntensity:1.2, depthWrite:false }),
  frosted: std({ color:'#eef3f3', transparent:true, opacity:.55, roughness:.4, depthWrite:false }),
  showerGlass: std({ color:'#cfe2e6', transparent:true, opacity:.14, roughness:.04, envMapIntensity:1.2, depthWrite:false }),
  mirror: std({ color:'#dfe6ea', metalness:1, roughness:.03, envMapIntensity:1.4 }),
  leaf: std({ color:'#3f6b34', roughness:.8, flatShading:true }),
  leaf2: std({ color:'#5b8a3a', roughness:.8, flatShading:true }),
  trunk: std({ color:'#5b4433', roughness:.95 }),
  pot: std({ color:'#b0603e', roughness:.85 }),
  carPaint: new THREE.MeshPhysicalMaterial({ color:'#7c1f24', roughness:.3, metalness:.5, clearcoat:1, clearcoatRoughness:.08, envMapIntensity:1 }),
  carGlass: std({ color:'#1d262c', roughness:.05, metalness:.3, envMapIntensity:1.2 }),
  tire: std({ color:'#1a1a1a', roughness:.9 }),
  rim: std({ color:'#b9bcbf', metalness:.9, roughness:.3 }),
  lampOn: std({ color:'#fff4dc', emissive:'#ffe7bd', emissiveIntensity:.6, roughness:.6 }),
  shade: std({ color:'#efe3cf', roughness:.9, side:THREE.DoubleSide, emissive:'#ffe2b0', emissiveIntensity:.08 }),
  red: std({ color:'#a5161a', emissive:'#5a0000', emissiveIntensity:.3, roughness:.3 }),
  white: std({ color:'#fafafa', roughness:.5 }),
  book: [std({color:'#8a3b2e'}), std({color:'#2e4a6b'}), std({color:'#d8b45a'}), std({color:'#3f6b4b'}), std({color:'#e5ddd0'})],
  rug: std({ map:T.rug, roughness:1 }),
  rug2: std({ map:T.rug2, roughness:1 }),
  art: std({ map:T.art, roughness:.8 }),
  art2: std({ map:T.art2, roughness:.8 }),
  screen: std({ color:'#0b0d10', roughness:.08, metalness:.1, envMapIntensity:1.1 }),
  asphalt: texMat(T.asphalt, { roughness:.95 }),
  sidewalk: texMat(T.sidewalk, { roughness:.9 }),
  stripe: std({ color:'#e8c24a', roughness:.7 }),
  hidden: new THREE.MeshBasicMaterial({ visible:false })
};


/* ---------------- acabamentos da mureta (comparáveis) ---------------- */
function marbleTex(o, seed){
  return makeTex(2.6, 1024, (g, px, R) => {
    g.fillStyle = o.base; g.fillRect(0,0,px,px);
    for (let i=0;i<60;i++){ const x=R()*px, y=R()*px, r=60+R()*220, gr=g.createRadialGradient(x,y,0,x,y,r);
      gr.addColorStop(0, o.cloud); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle=gr; g.fillRect(x-r,y-r,2*r,2*r); }
    if (o.bands){ for (let y=0;y<px;y+=2+R()*7){ g.fillStyle = R()<.5 ? 'rgba(120,90,50,.10)' : 'rgba(255,245,225,.10)'; g.fillRect(0,y,px,1+R()*4); }
      for (let i=0;i<900;i++){ g.fillStyle='rgba(110,85,55,.35)'; g.beginPath(); g.ellipse(R()*px,R()*px,2+R()*9,.8+R()*1.6,0,0,Math.PI*2); g.fill(); } }
    for (let v=0; v<o.veins; v++){
      let x = R()*px, y = -20, ang = Math.PI/2 + (R()-.5)*1.2; const pts = [[x,y]];
      while (y < px+20 && x > -50 && x < px+50){ ang += (R()-.5)*.5; x += Math.cos(ang)*14; y += Math.abs(Math.sin(ang))*14+3; pts.push([x,y]); }
      for (const [w,a] of [[o.vw*4, o.va*.18], [o.vw*1.6, o.va*.45], [o.vw*.6, o.va]]){
        g.strokeStyle = o.vein.replace('A', a); g.lineWidth = w*(.5+R()); g.beginPath(); pts.forEach(([px_,py],i)=> i ? g.lineTo(px_,py) : g.moveTo(px_,py)); g.stroke(); }
      if (R()<.6){ const k=(R()*pts.length)|0, [bx,by]=pts[k]; g.lineWidth=o.vw*.5; g.beginPath(); g.moveTo(bx,by);
        let cx=bx, cy=by; for (let i=0;i<14;i++){ cx+=(R()-.3)*16; cy+=R()*12; g.lineTo(cx,cy);} g.stroke(); }
    }
    grain(g, px, R, 5000, .06, ['#000','#fff'], 1.5);
  }, seed);
}
function boardTex(h, s, l, seed){
  return makeTex(1.2, 1024, (g, px, R) => {
    const rows = 8, pw = px/rows;
    for (let r=0;r<rows;r++){ const y=r*pw, dl=(R()-.5)*7;
      g.fillStyle = hsl(h, s, l+dl); g.fillRect(0,y,px,pw);
      for (let k=0;k<46;k++){ const yy=y+R()*pw, fr=.004+R()*.01, ph=R()*6; g.strokeStyle = hsl(h-3, s+5, l+dl-8-R()*14, .12+R()*.25); g.lineWidth=.6+R()*2;
        g.beginPath(); for (let x=0;x<=px;x+=16){ const yv=yy+Math.sin(x*fr+ph)*3; x ? g.lineTo(x,yv) : g.moveTo(0,yv); } g.stroke(); }
      g.fillStyle='rgba(20,12,6,.55)'; g.fillRect(0,y,px,2.5);
    }
    grain(g, px, R, 6000, .07, ['#000','#fff'], 1.4);
  }, seed);
}
const FINISHES = [
  { id:'carrara',   group:'Mármore', name:'Carrara',        t: marbleTex({ base:'#eceae6', cloud:'rgba(150,152,158,.07)', vein:'rgba(95,100,110,A)', va:.55, vw:1.6, veins:22 }, 101), r:.12 },
  { id:'calacatta', group:'Mármore', name:'Calacatta',      t: marbleTex({ base:'#f4f1ea', cloud:'rgba(180,165,140,.06)', vein:'rgba(120,100,75,A)', va:.85, vw:4, veins:7 }, 102), r:.1 },
  { id:'travertino',group:'Mármore', name:'Travertino',     t: marbleTex({ base:'#d8c6a6', cloud:'rgba(170,140,100,.10)', vein:'rgba(150,120,85,A)', va:.25, vw:1, veins:3, bands:true }, 103), r:.35 },
  { id:'nero',      group:'Mármore', name:'Nero Marquina',  t: marbleTex({ base:'#1c1c1e', cloud:'rgba(80,80,85,.10)', vein:'rgba(235,235,230,A)', va:.8, vw:1.4, veins:12 }, 104), r:.1 },
  { id:'freijo',    group:'Madeira', name:'Freijó',         t: boardTex(36, 45, 56, 201), r:.55 },
  { id:'carvalho',  group:'Madeira', name:'Carvalho claro', t: boardTex(34, 35, 68, 202), r:.55 },
  { id:'nogueira',  group:'Madeira', name:'Nogueira',       t: boardTex(24, 38, 34, 203), r:.5 },
  { id:'imbuia',    group:'Madeira', name:'Imbuia',         t: boardTex(20, 30, 24, 204), r:.5 },
];
for (const f of FINISHES) f.mat = std({ map:f.t.map, bumpMap:f.t.bump, bumpScale:f.group==='Madeira' ? 1 : .2, roughness:f.r, envMapIntensity:f.group==='Mármore' ? .9 : .45 });
const FIN = Object.fromEntries(FINISHES.map(f => [f.id, f]));
let activeFinish = FIN.carrara; const lastOf = { 'Mármore': FIN.carrara, 'Madeira': FIN.freijo };
function applyFinish(f){ for (const m of muretaMeshes) m.material = f.mat; }

/* ---------------- geometria utilitária ---------------- */
function worldUV(geo){
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i=0;i<p.count;i++){
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    if (ax > .5) uv.setXY(i, p.getZ(i), p.getY(i));
    else if (ay > .5) uv.setXY(i, p.getX(i), p.getZ(i));
    else uv.setXY(i, p.getX(i), p.getY(i));
  }
  uv.needsUpdate = true; return geo;
}
const colliders = [];
// Caixa em coordenadas de mundo (x1..x2, y1..y2, z1..z2)
function B(x1,x2,y1,y2,z1,z2, mat, o={}){
  if (x2-x1 < 1e-4 || y2-y1 < 1e-4 || z2-z1 < 1e-4) return null;
  const g = new THREE.BoxGeometry(x2-x1, y2-y1, z2-z1); g.translate((x1+x2)/2, (y1+y2)/2, (z1+z2)/2); worldUV(g);
  const m = new THREE.Mesh(g, mat); m.castShadow = o.cast ?? true; m.receiveShadow = true;
  (o.parent || world).add(m);
  if (o.solid && y1 < 1.7 && y2 > 0.25) colliders.push({ x1, x2, z1, z2 });
  return m;
}
// Caixa local (centrada) para grupos/rotações
function Bc(parent, cx,cy,cz, w,h,d, mat, o={}){
  const g = new THREE.BoxGeometry(w,h,d); worldUV(g);
  const m = new THREE.Mesh(g, mat); m.position.set(cx,cy,cz); m.castShadow = o.cast ?? true; m.receiveShadow = true;
  if (o.ry) m.rotation.y = o.ry; if (o.rx) m.rotation.x = o.rx; if (o.rz) m.rotation.z = o.rz;
  parent.add(m); return m;
}
// Caixa local por limites (para grupos)
function L(parent, x1,x2,y1,y2,z1,z2, mat, o={}){ return Bc(parent, (x1+x2)/2,(y1+y2)/2,(z1+z2)/2, x2-x1,y2-y1,z2-z1, mat, o); }
function Cyl(parent, x,y1,z, r, y2, mat, o={}){
  const g = new THREE.CylinderGeometry(o.rTop ?? r, r, y2-y1, o.seg ?? 28, 1, o.open ?? false);
  const m = new THREE.Mesh(g, mat); m.position.set(x,(y1+y2)/2,z); m.castShadow = o.cast ?? true; m.receiveShadow = true;
  if (o.sx || o.sz) m.scale.set(o.sx||1, 1, o.sz||1);
  parent.add(m); return m;
}
function Plane(parent, w, h, mat, pos, rot){
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w,h), mat); m.position.set(...pos); m.rotation.set(...rot); m.receiveShadow = true; parent.add(m); return m;
}
function solid(x1,x2,z1,z2){ colliders.push({x1,x2,z1,z2}); }

/* ---------------- cômodos (planta) ---------------- */
const rooms = [
  { id:'abrigo', name:'Abrigo p/ auto', dim:'4,70 × 4,90 m', x1:.15, x2:4.85, z1:.15, z2:5.05, out:true, floor:M.concrete },
  { id:'dormF',  name:'Dormitório 1', dim:'3,50 × 3,80 m', x1:.15, x2:3.65, z1:5.20, z2:9.00, floor:M.woodPorc, wall:M.paintD2 },
  { id:'cob',    name:'Área coberta', dim:'1,05 × 4,10 m', x1:3.80, x2:4.85, z1:5.05, z2:9.15, out:true, floor:M.concrete },
  { id:'corr',   name:'Corredor lateral', dim:'1,05 m de largura', x1:3.80, x2:4.85, z1:9.15, z2:23.05, out:true, floor:M.concrete },
  { id:'hall',   name:'Circulação', dim:'0,85 m de largura', x1:.15, x2:1.00, z1:9.15, z2:15.15, floor:M.woodPorc, wall:M.paintSala },
  { id:'dormM',  name:'Dormitório 2', dim:'2,50 × 3,95 m', x1:1.15, x2:3.65, z1:9.15, z2:13.10, floor:M.woodPorc, wall:M.paintD1 },
  { id:'bwc',    name:'B.W.C.', dim:'2,50 × 1,75 m', x1:1.15, x2:3.65, z1:13.25, z2:15.00, floor:M.bwcF, wall:M.bwcW },
  { id:'sala',   name:'Sala', dim:'3,50 × 4,05 m', x1:.15, x2:3.65, z1:15.15, z2:19.20, floor:M.woodPorc, wall:M.paintSala },
  { id:'coz',    name:'Cozinha', dim:'3,50 × 3,55 m', x1:.15, x2:3.65, z1:19.20, z2:22.90, floor:M.woodPorc, wall:M.paintKitch },
  { id:'as',     name:'Área de serviço', dim:'1,00 × 3,30 m', x1:.15, x2:1.15, z1:23.05, z2:26.35, out:true, floor:M.asF },
  { id:'quintal',name:'Quintal', dim:'3,70 × 3,30 m', x1:1.15, x2:4.85, z1:23.05, z2:26.35, out:true, floor:M.grass },
  { id:'fundo',  name:'Fundo do lote', dim:'níveis −1,00 a −2,20', x1:.15, x2:4.85, z1:26.50, z2:39.85, out:true, floor:null },
];
function roomAt(x,z){ for (const r of rooms) if (x>=r.x1 && x<=r.x2 && z>=r.z1 && z<=r.z2) return r; return null; }
const splitX = [...new Set(rooms.flatMap(r=>[r.x1,r.x2]))], splitZ = [...new Set(rooms.flatMap(r=>[r.z1,r.z2]))];

/* ---------------- pisos ---------------- */
B(0, 3.80, -0.30, 0, 5.05, 23.05, M.concrete, { cast:false });            // radier sob a casa
for (const r of rooms){
  if (!r.floor) continue;
  if (r.out) B(r.x1, r.x2, -0.10, 0, r.z1, r.z2, r.floor, { cast:false });
  else B(r.x1, r.x2, 0, FLOOR_IN, r.z1, r.z2, r.floor, { cast:false });
}
B(3.80, 4.85, 0, .004, 23.05, 26.35, M.concrete, { cast:false });           // passagem cimentada no quintal
B(.15, 4.85, -0.10, 0, 0, .15, M.concrete, { cast:false });                 // soleira do portão

/* ---------------- paredes com vãos ---------------- */
function faceMat(x,z){ const r = roomAt(x,z); return (!r || r.out) ? M.ext : r.wall; }
function wallPiece(x1,x2,y1,y2,z1,z2){
  const cx=(x1+x2)/2, cz=(z1+z2)/2, e=.05;
  const mats = [ faceMat(x2+e,cz), faceMat(x1-e,cz), M.top, M.top, faceMat(cx,z2+e), faceMat(cx,z1-e) ];
  return B(x1,x2,y1,y2,z1,z2, mats, { solid:true });
}
const floorOpenings = [];
function wall(x1,x2,z1,z2, y0, y1, openings=[]){
  const alongX = (x2-x1) >= (z2-z1);
  const a0 = alongX ? x1 : z1, a1 = alongX ? x2 : z2;
  const cuts = new Set([a0, a1]);
  for (const o of openings){ cuts.add(o.a); cuts.add(o.b); }
  for (const s of (alongX ? splitX : splitZ)) if (s > a0 && s < a1) cuts.add(s);
  const pts = [...cuts].sort((p,q)=>p-q);
  for (let i=0;i<pts.length-1;i++){
    const s = pts[i], e = pts[i+1]; if (e-s < 1e-4) continue;
    const o = openings.find(o => o.a <= s+1e-6 && o.b >= e-1e-6);
    const spans = o ? [[y0, o.y0], [o.y1, y1]] : [[y0, y1]];
    for (const [ya,yb] of spans){ if (yb-ya < 1e-3) continue;
      alongX ? wallPiece(s,e,ya,yb,z1,z2) : wallPiece(x1,x2,ya,yb,s,e); }
  }
  for (const o of openings){
    const c1 = alongX ? z1 : x1, c2 = alongX ? z2 : x2;
    if (o.y0 <= .001) floorOpenings.push({ alongX, a:o.a, b:o.b, c1, c2 });
    if (o.door) doorFrame(alongX, c1, c2, o);
    if (o.win)  windowUnit(alongX, c1, c2, o);
  }
}
// batente + guarnição + soleira
function doorFrame(alongX, c1, c2, o){
  const mk = (u1,u2,y1,y2,d1,d2,mat,opt) => alongX ? B(u1,u2,y1,y2,d1,d2,mat,opt) : B(d1,d2,y1,y2,u1,u2,mat,opt);
  const fm = o.alu ? M.aluWhite : o.ext ? M.doorWood : M.doorWhite, t = .025, g = .06;
  mk(o.a, o.a+t, 0, o.y1, c1-.005, c2+.005, fm); mk(o.b-t, o.b, 0, o.y1, c1-.005, c2+.005, fm);
  mk(o.a, o.b, o.y1-t, o.y1, c1-.005, c2+.005, fm);
  for (const [d1,d2] of [[c1-.012, c1], [c2, c2+.012]]){
    mk(o.a-g, o.a, 0, o.y1+g, d1, d2, fm); mk(o.b, o.b+g, 0, o.y1+g, d1, d2, fm); mk(o.a-g, o.b+g, o.y1, o.y1+g, d1, d2, fm);
  }
  if (o.sill !== false) mk(o.a, o.b, 0, FLOOR_IN+.005, c1, c2, M.graniteL, { cast:false });
}
// caixilho de alumínio (correr 2 folhas ou maxim-ar), peitoris
function windowUnit(alongX, c1, c2, o){
  const mk = (u1,u2,y1,y2,d1,d2,mat,opt) => alongX ? B(u1,u2,y1,y2,d1,d2,mat,opt) : B(d1,d2,y1,y2,u1,u2,mat,opt);
  const cm = (c1+c2)/2, f = .04, fd = .07, a = o.a, b = o.b, y0 = o.y0, y1 = o.y1;
  mk(a,b,y0,y0+f,cm-fd/2,cm+fd/2,M.alu); mk(a,b,y1-f,y1,cm-fd/2,cm+fd/2,M.alu);
  mk(a,a+f,y0,y1,cm-fd/2,cm+fd/2,M.alu); mk(b-f,b,y0,y1,cm-fd/2,cm+fd/2,M.alu);
  if (o.win === 'slide'){
    const mid = (a+b)/2, s = .032;
    for (const [s1,s2,dd] of [[a+f, mid+.03, -.016], [mid-.03, b-f, .016]]){
      const d1 = cm+dd-.011, d2 = cm+dd+.011;
      mk(s1,s2,y0+f,y0+f+s,d1,d2,M.alu); mk(s1,s2,y1-f-s,y1-f,d1,d2,M.alu);
      mk(s1,s1+s,y0+f,y1-f,d1,d2,M.alu); mk(s2-s,s2,y0+f,y1-f,d1,d2,M.alu);
      mk(s1+s,s2-s,y0+f+s,y1-f-s,cm+dd-.003,cm+dd+.003,M.glass,{cast:false});
    }
  } else {
    const s=.035; mk(a+f,b-f,y0+f,y0+f+s,cm-.012,cm+.012,M.alu); mk(a+f,b-f,y1-f-s,y1-f,cm-.012,cm+.012,M.alu);
    mk(a+f,a+f+s,y0+f,y1-f,cm-.012,cm+.012,M.alu); mk(b-f-s,b-f,y0+f,y1-f,cm-.012,cm+.012,M.alu);
    mk(a+f+s,b-f-s,y0+f+s,y1-f-s,cm-.003,cm+.003,M.frosted,{cast:false});
  }
  const outHi = o.out > 0;   // lado externo em c2?
  if (outHi){ mk(a-.03,b+.03,y0-.03,y0,cm,c2+.045,M.graniteL); mk(a,b,y0-.02,y0,c1-.025,cm,M.graniteL); }
  else      { mk(a-.03,b+.03,y0-.03,y0,c1-.045,cm,M.graniteL); mk(a,b,y0-.02,y0,cm,c2+.025,M.graniteL); }
  windows.push({ alongX, cm, c1, c2, a, b, y0, y1, outHi });
}
const windows = [];
const DOOR_H = 2.10, WIN = (a,b,y0=1.10,y1=2.10,kind='slide',out=1) => ({a,b,y0,y1,win:kind,out});
const DOOR = (a,b,ext=false,sill=true) => ({a,b,y0:0,y1:DOOR_H,door:true,ext,sill});

// Externas
wall(0, .15, 5.05, 23.05, -0.30, H_EXT);                                     // divisa esquerda (casa encostada)
wall(.15, 3.80, 5.05, 5.20, -0.30, H_EXT, [ WIN(1.15, 2.65, 1.10, 2.10, 'slide', -1) ]);   // fachada (dorm. 1)
wall(.15, 3.80, 22.90, 23.05, -0.30, H_EXT, [ WIN(1.15, 2.65, 1.10, 2.10, 'slide', 1) ]);  // fundos (cozinha)
wall(3.65, 3.80, 5.20, 22.90, -0.30, H_EXT, [
  WIN(10.20, 11.70),                         // dorm. 2  1,50×1,00/1,10
  WIN(13.45, 14.35, 1.40, 2.10, 'maxim'),    // BWC      0,90×0,70/1,40
  DOOR(15.35, 16.15, true),                  // entrada sala
  WIN(16.80, 18.30),                         // sala     1,50×1,00/1,10
  Object.assign(DOOR(21.30, 22.10, true), { alu:true }),   // cozinha → corredor (alumínio branco)
]);
// Internas
wall(.15, 3.65, 9.00, 9.15, 0, H_CEIL, [ DOOR(.17, .97) ]);                 // dorm.1 | circulação/dorm.2
wall(1.00, 1.15, 9.15, 13.10, 0, H_CEIL, [ DOOR(12.25, 13.05) ]);           // circulação | dorm.2
wall(1.00, 1.15, 13.25, 15.00, 0, H_CEIL, [ DOOR(14.20, 14.90) ]);          // circulação | BWC (0,70)
wall(.15, 3.65, 13.10, 13.25, 0, H_CEIL, [ { a:.15, b:1.00, y0:0, y1:DOOR_H } ]);   // dorm.2 | BWC (verga na circulação)
wall(.15, 3.65, 15.00, 15.15, 0, H_CEIL, [ { a:.15, b:1.00, y0:0, y1:DOOR_H } ]);   // BWC | sala (verga na circulação)
// Mureta h=1,20 entre sala e cozinha + passagem, viga acima
const muretaMeshes = [ B(1.10, 3.65, 0, 1.20, 19.20, 19.35, M.ext, { solid:true }), B(1.08, 3.65, 1.20, 1.24, 19.14, 19.50, M.ext) ];
applyFinish(activeFinish);
B(.15, 3.65, 2.50, H_CEIL, 19.20, 19.35, [M.paintKitch, M.paintKitch, M.top, M.top, M.paintKitch, M.paintSala]);
// rodapé em porcelanato amadeirado (interrompido nos vãos de porta e passagens)
floorOpenings.push({ alongX:true, a:.15, b:1.10, c1:19.20, c2:19.35 });
for (const r of rooms){
  if (r.out || r.id === 'bwc') continue;
  const z1 = r.id === 'coz' ? 19.35 : r.z1, hgt = .07, t = .012;
  const sides = [ { ax:true, P:z1, a:r.x1, b:r.x2, inw:1 }, { ax:true, P:r.z2, a:r.x1, b:r.x2, inw:-1 },
                  { ax:false, P:r.x1, a:z1, b:r.z2, inw:1 }, { ax:false, P:r.x2, a:z1, b:r.z2, inw:-1 } ];
  for (const sd of sides){
    const gaps = floorOpenings.filter(o => o.alongX === sd.ax && (Math.abs(o.c1-sd.P) < .02 || Math.abs(o.c2-sd.P) < .02)).map(o => [o.a, o.b]).sort((p,q) => p[0]-q[0]);
    let cur = sd.a; const segs = [];
    for (const [ga,gb] of gaps){ if (gb <= cur || ga >= sd.b) continue; if (ga > cur) segs.push([cur, ga]); cur = Math.max(cur, gb); }
    if (cur < sd.b) segs.push([cur, sd.b]);
    const d1 = sd.inw > 0 ? sd.P : sd.P - t, d2 = sd.inw > 0 ? sd.P + t : sd.P;
    for (const [u1,u2] of segs){ if (u2-u1 < .03) continue;
      sd.ax ? B(u1, u2, FLOOR_IN, FLOOR_IN+hgt, d1, d2, M.rodape, { cast:false }) : B(d1, d2, FLOOR_IN, FLOOR_IN+hgt, u1, u2, M.rodape, { cast:false }); }
  }
}
// platibanda na divisa esquerda e oitões
B(0, .15, H_EXT, 4.30, 5.05, 23.55, M.ext);
function gable(z1, z2){
  const s = new THREE.Shape(); s.moveTo(.15, H_EXT); s.lineTo(3.80, H_EXT); s.lineTo(.15, roofY(.15)-.06); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: z2-z1, bevelEnabled:false }); g.translate(0,0,z1);
  const m = new THREE.Mesh(g, M.ext); m.castShadow = m.receiveShadow = true; roofG.add(m);
}
const roofY = x => 4.15 - 0.30*(x-.15);
gable(5.05, 5.20); gable(22.90, 23.05);

/* ---------------- forro e telhado ---------------- */
B(0, 3.80, H_CEIL, H_CEIL+.10, 5.05, 23.05, M.ceiling, { parent:ceilG });
{ // telhado cerâmico, caimento 30% para o corredor, beiral 0,50 (lateral e fundos)
  const x1 = .15, x2 = 4.30, run = x2-x1, drop = run*.30, len = Math.hypot(run, drop), z1 = 4.95, z2 = 23.55;
  const g = new THREE.BoxGeometry(len, .05, z2-z1);
  const p = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal;
  for (let i=0;i<p.count;i++){ if (Math.abs(n.getY(i))>.5) uv.setXY(i, p.getX(i), p.getZ(i)); else if (Math.abs(n.getX(i))>.5) uv.setXY(i,p.getZ(i),p.getY(i)); else uv.setXY(i,p.getX(i),p.getY(i)); }
  const m = new THREE.Mesh(g, [M.roof, M.roof, M.roof, M.soffit, M.roof, M.roof]);
  m.position.set((x1+x2)/2, roofY((x1+x2)/2)+.03, (z1+z2)/2); m.rotation.z = -Math.atan(.30);
  m.castShadow = m.receiveShadow = true; roofG.add(m);
  // cumeeira/rufo junto à platibanda e testeira
  B(.15, .30, 4.12, 4.22, z1, z2, M.iron, { parent:roofG });
  B(4.24, 4.30, 2.80, 2.95, z1, z2, M.furnDark, { parent:roofG });
}
// lâmpadas de teto (plafons) — ficam com o forro
for (const r of rooms){ if (r.out || !r.wall) continue; const cx=(r.x1+r.x2)/2, cz=(r.z1+r.z2)/2 + (r.id==='coz' ? .6 : 0);
  Cyl(ceilG, cx, H_CEIL-.05, cz, r.id==='hall' ? .12 : .2, H_CEIL, M.lampOn, { cast:false }); }

/* ---------------- coberturas externas ---------------- */
{ // abrigo: telha metálica, 2,80 → 2,62 em direção à rua
  const zA=.25, zB=5.05, yA=2.62, yB=2.80, len=Math.hypot(zB-zA, yB-yA);
  const m = Bc(coverG, (0.15+3.80)/2, (yA+yB)/2+.015, (zA+zB)/2, 3.65, .03, len, M.metalV); m.rotation.x = -Math.atan((yB-yA)/(zB-zA));
  B(.15, 3.80, 2.50, 2.60, .25, .35, M.iron, { parent:coverG });
  for (const x of [.19, 3.76]) B(x-.04, x+.04, 0, 2.55, .26, .34, M.iron, { parent:coverG, solid:true });
  B(3.72, 3.80, 2.50, 2.62, .30, 5.05, M.iron, { parent:coverG });
}
{ // área coberta lateral 1,05 × 4,10
  const xA=3.80, xB=4.85, yA=2.80, yB=2.64, len=Math.hypot(xB-xA, yA-yB);
  const m = Bc(coverG, (xA+xB)/2, (yA+yB)/2+.015, (5.05+9.15)/2, len, .03, 4.10, M.metalH); m.rotation.z = -Math.atan((yA-yB)/(xB-xA));
  for (const z of [5.10, 9.10]) B(4.77, 4.84, 0, 2.62, z-.035, z+.035, M.iron, { parent:coverG });
  B(4.77, 4.84, 2.55, 2.64, 5.05, 9.15, M.iron, { parent:coverG });
}
{ // A/S: laje leve com pilarete
  B(0, 1.20, 2.45, 2.55, 23.05, 26.35, [M.ext, M.ext, M.ext, M.ceiling, M.ext, M.ext], { parent:coverG });
  B(1.10, 1.20, 0, 2.45, 26.22, 26.32, M.ext, { parent:coverG, solid:true });
}

/* ---------------- muros, portões, terreno ---------------- */
const MURO_H = 2.00;
function muro(x1,x2,z1,z2,yb,yt){ B(x1,x2,yb,yt,z1,z2, M.muro, { solid:true }); B(x1-.02,x2+.02,yt,yt+.04,z1,z2, M.concrete); }
muro(4.85, 5.00, .15, 26.50, -0.30, MURO_H);                     // divisa direita (a executar)
muro(0, .15, .15, 5.05, -0.30, MURO_H);                          // divisa esquerda — abrigo
muro(0, .15, 23.05, 26.50, -0.30, MURO_H);                       // divisa esquerda — quintal
const groundRear = z => -1.0 - 1.2*(z-26.5)/(39.85-26.5);
for (let i=0;i<10;i++){ const zA = 26.5 + i*1.335, zB = zA + 1.335, top = groundRear(zA) + MURO_H;
  muro(0, .15, zA, zB, -2.6, top); muro(4.85, 5.00, zA, zB, -2.6, top); }
muro(0, 5.00, 39.85, 40.00, -2.6, groundRear(39.85) + MURO_H);
// muro de arrimo entre quintal (±0,05) e fundo (−1,00)
B(.15, 4.85, -1.05, 0, 26.35, 26.50, M.concrete); B(.15, 4.85, 0, .06, 26.35, 26.50, M.concrete);
solid(0, 5, 26.30, 26.60);
// frente: pilares + portões (3,00×2,50 e 0,80×2,10)
B(0, .72, -0.3, 2.55, 0, .15, M.muro, { solid:true });
B(3.72, 3.90, -0.3, 2.55, 0, .15, M.muro, { solid:true });
B(4.70, 5.00, -0.3, 2.55, 0, .15, M.muro, { solid:true });
for (const [a,b] of [[0,.72],[3.72,3.90],[4.70,5.00]]) B(a-.02, b+.02, 2.55, 2.60, -.02, .17, M.concrete);
{ // portão basculante/de correr de lâminas verticais
  const z = .075, a = .72, b = 3.72, top = 2.50;
  B(a, b, .02, .08, z-.025, z+.025, M.iron); B(a, b, top-.06, top, z-.025, z+.025, M.iron); B(a, b, 1.20, 1.25, z-.02, z+.02, M.iron);
  B(a, a+.05, 0, top, z-.025, z+.025, M.iron); B(b-.05, b, 0, top, z-.025, z+.025, M.iron); B(2.20, 2.24, 0, top, z-.025, z+.025, M.iron);
  for (let x=a+.11; x<b-.06; x+=.085) B(x, x+.035, .08, top-.06, z-.012, z+.012, M.iron);
  solid(a, b, 0, .15);
}
// terreno externo, rua e calçada
B(-60, 65, -0.13, -0.03, 0, 26.5, M.grass, { cast:false });
B(-60, 65, -0.10, 0, -1.85, 0, M.sidewalk, { cast:false });
B(-60, 65, -0.30, 0, -2.00, -1.85, M.concrete, { cast:false });
B(-60, 65, -0.35, -0.15, -11, -2.00, M.asphalt, { cast:false });
for (let x=-58; x<64; x+=4) B(x, x+2, -0.15, -0.145, -6.55, -6.45, M.stripe, { cast:false });
B(-60, 65, -0.3, -0.05, -60, -11, M.grass, { cast:false });
{ // terreno dos fundos, em declive (−1,00 → −2,20)
  const quad = (x1,x2,z1,z2,mat,slopeFn) => {
    const g = new THREE.BufferGeometry();
    const P = [[x1,z1],[x2,z1],[x2,z2],[x1,z2]].map(([x,z]) => [x, slopeFn(z), z]);
    g.setAttribute('position', new THREE.Float32BufferAttribute([...P[0],...P[3],...P[2],...P[0],...P[2],...P[1]], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([x1,z1, x1,z2, x2,z2, x1,z1, x2,z2, x2,z1], 2));
    g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; world.add(m);
  };
  quad(.15, 4.85, 26.5, 39.85, M.grass, groundRear);
  const outer = z => groundRear(Math.min(z, 39.85)) - Math.max(0, z-39.85)*0.09 - 0.03;
  quad(-60, 0, 26.5, 90, M.grass, outer); quad(5, 65, 26.5, 90, M.grass, outer); quad(0, 5, 40, 90, M.grass, outer);
  B(-60, 0, -1.05, -0.03, 26.4, 26.5, M.concrete, { cast:false }); B(5, 65, -1.05, -0.03, 26.4, 26.5, M.concrete, { cast:false });
}
// vizinhança simplificada
function neighbor(x1,x2,z1,z2,h,color){
  const mat = texMat(T.ext, { color, roughness:.95, bs:2 });
  const m = B(x1,x2,-0.1,h,z1,z2, mat, { cast:false });
  B(x1-.3,x2+.3,h,h+.12,z1-.3,z2+.3, M.concrete, { cast:false });
}
neighbor(-7.5, -1.2, 4.0, 17.5, 3.0, '#d9c7a6'); neighbor(-7.0, -1.2, 19.0, 24.0, 2.7, '#d9c7a6');
neighbor(7.0, 12.5, 6.0, 19.0, 3.1, '#c9d3d0'); neighbor(5.6, 7.0, 0.5, 26.0, 2.0, '#cfc8bc');
neighbor(-1.2, -0.02, 0.1, 26.5, 2.0, '#cfc8bc');

/* ---------------- portas (folhas animadas) ---------------- */
const doors = [];
function addDoor(name, hx, hz, closedDir, openDir, w, h, mat, open=true, gate=false){
  const g = new THREE.Group(); g.position.set(hx, gate ? .02 : FLOOR_IN, hz); world.add(g);
  if (gate){
    L(g, 0, w, 0, .05, -.02, .02, M.iron); L(g, 0, w, h-.05, h, -.02, .02, M.iron);
    L(g, 0, .05, 0, h, -.02, .02, M.iron); L(g, w-.05, w, 0, h, -.02, .02, M.iron);
    for (let x=.11; x<w-.06; x+=.085) L(g, x, x+.03, .05, h-.05, -.01, .01, M.iron);
  } else {
    L(g, 0, w, 0, h-.01, -.018, .018, mat);
    if (mat === M.aluWhite){ L(g, .05, w-.05, .12, h-.12, -.0185, .0185, M.aluGroove);
      for (let y=.16; y<h-.14; y+=.10) L(g, .055, w-.055, y, y+.07, -.02, .02, mat); }
    for (const s of [-1,1]){ L(g, w-.10, w-.07, .98, 1.02, s*.018, s*.05, M.chrome); L(g, w-.20, w-.07, 1.0, 1.02, s*.05, s*.062, M.chrome); }
  }
  const ang = d => Math.atan2(-d[1], d[0]);
  const d = { name, g, hx, hz, w, closedA: ang(closedDir), openA: ang(openDir), isOpen: open };
  d.cur = open ? d.openA : d.closedA; g.rotation.y = d.cur; doors.push(d); return d;
}
addDoor('porta da sala', 3.725, 15.375, [0,1], [-1,0], .75, 2.08, M.doorWood);
addDoor('porta da cozinha', 3.725, 21.325, [0,1], [-1,0], .75, 2.08, M.aluWhite);
addDoor('porta do B.W.C.', 1.075, 14.875, [0,-1], [1,0], .65, 2.08, M.doorWhite);
addDoor('porta do dormitório 2', 1.075, 13.025, [0,-1], [1,0], .75, 2.08, M.doorWhite);
addDoor('porta do dormitório 1', .195, 9.075, [1,0], [0,-1], .75, 2.08, M.doorWhite);
addDoor('portão social', 3.925, .075, [1,0], [0,1], .75, 2.10, null, false, true);

/* ---------------- mobiliário ---------------- */
const F = FLOOR_IN;
function grp(x,y,z,ry=0){ const g = new THREE.Group(); g.position.set(x,y,z); g.rotation.y = ry; world.add(g); return g; }
function plant(x,z,y0=F,s=1){
  const g = grp(x,y0,z);
  Cyl(g, 0, 0, 0, .13*s, .32*s, M.pot, { rTop:.17*s });
  const R = rng((x*100+z*10)|0);
  for (let i=0;i<9;i++){ const m = new THREE.Mesh(new THREE.IcosahedronGeometry(.12*s+R()*.08*s, 0), R()<.5 ? M.leaf : M.leaf2);
    m.position.set((R()-.5)*.3*s, (.42+R()*.55)*s, (R()-.5)*.3*s); m.castShadow = true; g.add(m); }
  solid(x-.18*s, x+.18*s, z-.18*s, z+.18*s);
}
function chair(x,z,ry,mat=M.furn,seat=M.sofa){
  const g = grp(x,F,z,ry);
  L(g, -.21,.21, .43,.47, -.21,.21, seat);
  for (const [a,b] of [[-.2,-.2],[.17,-.2],[-.2,.17],[.17,.17]]) L(g, a,a+.03, 0,.43, b,b+.03, mat);
  L(g, -.2,.2, .47,.9, -.21,-.18, mat); L(g, -.2,.2, .62,.86, -.18,-.165, seat);
}
function lamp(x,z,y0){ const g = grp(x,y0,z); Cyl(g,0,0,0,.07,.04,M.furnDark); Cyl(g,0,.04,0,.012,.28,M.steel); Cyl(g,0,.24,0,.13,.46,M.shade,{rTop:.09,open:true}); }
function books(x1,z,y,n,ry=0){ const g = grp(x1,y,z,ry); let x=0; const R=rng(n*13+(z*7|0)); for (let i=0;i<n;i++){ const w=.025+R()*.03, h=.18+R()*.08; L(g, x,x+w, 0,h, -.1,.1, M.book[i%5]); x+=w+.004; } }

// ---- SALA (3,50 × 4,05)
{
  Plane(world, 2.2, 2.4, M.rug, [2.25, F+.006, 17.5], [-Math.PI/2,0,0]);
  // rack + TV na parede do BWC
  B(1.20, 2.75, F, F+.06, 15.17, 15.55, M.blackMatte);
  B(1.20, 2.75, F+.06, .52, 15.15, 15.57, M.furnDark, { solid:true });
  for (const x of [1.71, 2.23]) B(x, x+.012, F+.1, .48, 15.57, 15.575, M.blackMatte, { cast:false });
  B(1.32, 2.63, .80, 1.52, 15.17, 15.215, M.black);
  Plane(world, 1.27, .70, M.screen, [1.975, 1.16, 15.218], [0,0,0]);
  books(1.28, 15.36, .52, 9); plant(2.55, 15.36, .52, .55);
  // sofá 3 lugares encostado na mureta
  const sx1 = 1.30, sx2 = 3.20, sz1 = 18.25, sz2 = 19.12;
  B(sx1, sx2, F+.08, .45, sz1, sz2, M.sofa, { solid:true }); B(sx1+.04, sx2-.04, F, F+.08, sz1+.04, sz2-.04, M.blackMatte);
  B(sx1, sx2, .45, .92, sz2-.24, sz2, M.sofa); B(sx1, sx1+.17, .45, .68, sz1, sz2, M.sofa); B(sx2-.17, sx2, .45, .68, sz1, sz2, M.sofa);
  const mid = (sx1+sx2)/2;
  B(sx1+.18, mid-.01, .45, .58, sz1+.03, sz2-.25, M.sofa); B(mid+.01, sx2-.18, .45, .58, sz1+.03, sz2-.25, M.sofa);
  B(sx1+.18, mid-.01, .58, .88, sz2-.38, sz2-.24, M.sofa); B(mid+.01, sx2-.18, .58, .88, sz2-.38, sz2-.24, M.sofa);
  Bc(world, sx1+.36, .72, sz2-.45, .40, .36, .13, M.cushion, { rx:-.25, ry:.25 });
  Bc(world, sx2-.36, .72, sz2-.45, .40, .36, .13, M.cushion2, { rx:-.25, ry:-.2 });
  // mesa de centro
  B(1.75, 2.75, .36, .40, 16.95, 17.55, M.furn, { solid:true });
  for (const [x,z] of [[1.79,16.99],[2.68,16.99],[1.79,17.48],[2.68,17.48]]) B(x, x+.03, F, .36, z, z+.03, M.blackMatte);
  B(1.80, 2.70, .14, .16, 17.0, 17.5, M.furn);
  books(2.0, 17.25, .40, 3, .3); Cyl(world, 2.5, .40, 17.2, .09, .48, M.porcelainW, { rTop:.06 });
  // poltrona junto à janela
  { const g = grp(3.18, F, 17.55, -Math.PI/2+.35);
    L(g, -.38,.38, .08,.42, -.36,.36, M.sofa); L(g, -.38,.38, .42,.86, -.36,-.20, M.sofa);
    L(g, -.38,-.28, .42,.62, -.36,.36, M.sofa); L(g, .28,.38, .42,.62, -.36,.36, M.sofa);
    L(g, -.27,.27, .42,.52, -.2,.34, M.cushion);
    for (const [a,b] of [[-.34,-.32],[.3,-.32],[-.34,.3],[.3,.3]]) L(g, a,a+.04, 0,.08, b,b+.04, M.furnDark);
    solid(2.80, 3.56, 17.17, 17.93); }
  // mesa lateral + luminária de piso
  Cyl(world, 3.30, .52, 16.95, .22, .55, M.furnDark); Cyl(world, 3.30, F, 16.95, .025, .52, M.blackMatte); Cyl(world, 3.30, F, 16.95, .15, F+.02, M.blackMatte);
  { const g = grp(3.40, F, 18.10); solid(3.26, 3.54, 17.96, 18.24); Cyl(g,0,0,0,.14,.03,M.blackMatte); Cyl(g,0,.03,0,.013,1.45,M.blackMatte); Cyl(g,0,1.38,0,.2,1.66,M.shade,{rTop:.15,open:true}); }
  plant(3.43, 18.92, F, 1.1);
  // quadro na parede esquerda
  B(.15, .18, 1.20, 1.92, 16.75, 17.85, M.furnDark);
  Plane(world, 1.04, .66, M.art, [.182, 1.56, 17.30], [0, Math.PI/2, 0]);
}
// ---- COZINHA (3,50 × 3,55) — conforme a foto de referência: armários cinza-claro brilhantes,
//      pedra clara na bancada e no frontão, paredes cinza, rebaixo com LED, mesa branca e cadeiras estofadas
{
  const CAB = M.cabGray, TOP = M.stone;
  const hBar = (x1,x2,y,z1,z2) => B(x1,x2,y,y+.016,z1,z2,M.steel,{cast:false});
  // --- parede esquerda (divisa): bancada curta, torre de forno e geladeira inox
  B(.17, .69, F, F+.10, 20.02, 20.98, M.blackMatte);
  B(.15, .75, F+.10, .87, 20.00, 21.00, CAB, { solid:true });
  for (const y of [.36, .62]) B(.75, .753, y, y+.006, 20.0, 21.0, M.blackMatte, { cast:false });
  for (const y of [.30, .56, .80]) B(.753, .77, y, y+.016, 20.25, 20.75, M.steel, { cast:false });
  B(.15, .78, .87, .90, 20.00, 21.00, TOP);
  B(.15, .17, .90, 1.55, 20.00, 21.00, TOP, { cast:false });                    // frontão em pedra
  B(.15, .50, 1.55, 2.45, 20.00, 21.00, CAB);                                   // aéreo
  B(.50, .503, 1.58, 2.42, 20.497, 20.503, M.blackMatte, { cast:false });
  hBar(.503, .515, 1.58, 20.30, 20.47); hBar(.503, .515, 1.58, 20.53, 20.70);
  B(.15, .77, F, 2.45, 21.00, 21.62, CAB, { solid:true });                      // torre quente
  B(.77, .775, .86, 1.44, 21.05, 21.57, M.black, { cast:false });               // forno
  B(.775, .79, 1.36, 1.38, 21.12, 21.50, M.steel);
  B(.77, .775, 1.52, 1.86, 21.05, 21.57, M.black, { cast:false });              // micro-ondas
  B(.77, .773, F+.12, .80, 21.31, 21.315, M.blackMatte, { cast:false });
  B(.15, .86, F+.02, 1.86, 21.66, 22.28, M.steel, { solid:true });              // geladeira inox (freezer embaixo)
  B(.86, .862, F+.05, 1.83, 21.66, 22.28, M.steel);
  B(.862, .866, 1.13, 1.14, 21.66, 22.28, M.blackMatte, { cast:false });
  B(.866, .89, 1.25, 1.75, 21.70, 21.72, M.chrome); B(.866, .89, .95, .97, 21.80, 22.15, M.chrome);
  B(.15, .80, 1.95, 2.45, 21.62, 22.30, CAB);                                    // armário sobre a geladeira
  // --- parede dos fundos: bancada com cuba sob a janela e cooktop à direita
  B(.15, 3.65, F, F+.10, 22.36, 22.90, M.blackMatte);
  B(.15, 3.65, F+.10, .87, 22.30, 22.90, CAB, { solid:true });
  for (const x of [1.15, 1.75, 2.35, 2.95]) B(x-.003, x+.003, F+.12, .85, 22.296, 22.30, M.blackMatte, { cast:false });
  for (const [a,b] of [[.92,1.12],[1.18,1.38],[1.78,1.98],[2.12,2.32],[2.38,2.58],[2.72,2.92],[3.0,3.6]]) hBar(a, b, .78, 22.27, 22.296);
  B(2.95, 3.65, .58, .584, 22.296, 22.30, M.blackMatte, { cast:false }); hBar(3.0, 3.6, .48, 22.27, 22.296);
  B(.15, 3.65, .87, .90, 22.27, 22.90, TOP);
  B(1.60, 2.20, .897, .907, 22.40, 22.78, M.steel, { cast:false });             // cuba inox
  B(1.64, 2.16, .899, .909, 22.43, 22.75, M.blackMatte, { cast:false });
  { const g = grp(1.90, .90, 22.80); Cyl(g,0,0,0,.028,.03,M.chrome); Cyl(g,0,.03,0,.012,.42,M.chrome);
    L(g, -.011,.011, .40,.43, -.20,0, M.chrome); L(g, -.011,.011, .33,.43, -.21,-.19, M.chrome); }
  B(2.88, 3.48, .90, .906, 22.38, 22.84, M.black, { cast:false });              // cooktop
  for (const [x,z] of [[3.02,22.50],[3.32,22.50],[3.02,22.72],[3.32,22.72]]) Cyl(world, x, .906, z, .08, .908, M.blackMatte, { cast:false });
  Cyl(world, 3.02, .906, 22.50, .09, .97, M.blackMatte, { rTop:.11 });          // panela
  // frontão em pedra (até os aéreos / coifa) — abaixo do peitoril na janela
  B(.15, 1.15, .90, 1.55, 22.88, 22.90, TOP, { cast:false });
  B(1.15, 2.65, .90, 1.10, 22.88, 22.90, TOP, { cast:false });
  B(2.65, 3.65, .90, 1.72, 22.88, 22.90, TOP, { cast:false });
  // coifa de parede inox
  B(2.86, 3.50, 1.70, 1.76, 22.40, 22.88, M.steel);
  { const g = new THREE.CylinderGeometry(.16, .34, .18, 4, 1); g.rotateY(Math.PI/4); g.scale(1, 1, .7);
    const m = new THREE.Mesh(g, M.steel); m.position.set(3.18, 1.85, 22.70); m.castShadow = true; world.add(m); }
  B(3.06, 3.30, 1.94, H_CEIL, 22.64, 22.88, M.steel);
  // porta-temperos
  B(2.95, 3.40, 1.34, 1.36, 22.80, 22.88, M.iron);
  for (let i=0;i<6;i++) Cyl(world, 3.00+i*.075, 1.36, 22.84, .022, 1.45, i%2 ? M.cushion : M.book[2]);
  // aéreo + nicho aberto à esquerda da janela
  B(.15, .75, 1.55, 2.45, 22.55, 22.90, CAB);
  B(.75, 1.08, 1.55, 1.57, 22.55, 22.90, M.cabGray); B(.75, 1.08, 2.43, 2.45, 22.55, 22.90, M.cabGray);
  B(1.06, 1.08, 1.55, 2.45, 22.55, 22.90, M.cabGray); B(.75, 1.08, 1.98, 2.00, 22.55, 22.90, M.cabGray);
  for (const [x,y] of [[.82,1.57],[.95,1.57],[.86,2.00],[1.0,2.00]]) Cyl(world, x, y, 22.73, .045, y+.16, M.glass2);
  // persiana de madeira na janela
  B(1.05, 2.75, 2.17, 2.22, 22.82, 22.88, M.furnDark);
  for (let y = 1.12; y < 2.16; y += .045) B(1.07, 2.73, y, y+.004, 22.835, 22.875, M.blindWood, { cast:true });
  for (const x of [1.40, 2.40]) B(x, x+.004, 1.10, 2.17, 22.853, 22.857, M.white, { cast:false });
  // acessórios: cafeteira, tábuas, vasinhos, escorredor
  B(.25, .48, .90, 1.22, 20.20, 20.45, M.blackMatte); Cyl(world, .40, .90, 20.62, .05, 1.0, M.white);
  Bc(world, .32, 1.10, 22.80, .30, .40, .02, M.furn, { rx:-.18 });
  Bc(world, .55, 1.06, 22.78, .26, .32, .02, M.furnDark, { rx:-.20 });
  plant(1.45, 22.70, .90, .32); plant(1.32, 22.55, .90, .26);
  B(2.30, 2.62, .90, .95, 22.45, 22.75, M.steel);
  // mesa: tampo branco, base em madeira
  B(1.55, 2.75, .74, .78, 20.00, 20.80, M.lacquer, { solid:true });
  B(1.72, 1.78, F, .74, 20.10, 20.70, M.furn); B(2.52, 2.58, F, .74, 20.10, 20.70, M.furn);
  B(1.78, 2.52, .30, .36, 20.37, 20.43, M.furn);
  const chairU = (x, z, ry) => {
    const g = grp(x, F, z, ry);
    for (const [a,b] of [[-.2,-.2],[.17,-.2],[-.2,.17],[.17,.17]]) L(g, a,a+.035, 0,.44, b,b+.035, M.furnDark);
    L(g, -.22,.22, .44,.53, -.22,.22, M.chairFab);
    L(g, -.21,.21, .53,1.02, -.22,-.13, M.chairFab);
    for (let i=0;i<3;i++) for (let j=0;j<3;j++){ const s = new THREE.Mesh(new THREE.SphereGeometry(.012,8,6), M.blackMatte); s.position.set(-.12+i*.12, .68+j*.11, -.128); g.add(s); }
  };
  chairU(1.85, 19.66, 0); chairU(2.45, 19.66, 0); chairU(1.85, 21.14, Math.PI); chairU(2.45, 21.14, Math.PI);
  Plane(world, 1.90, 2.05, M.rugGray, [2.15, F+.006, 20.40], [-Math.PI/2,0,0]);
  Cyl(world, 2.0, .78, 20.40, .035, .87, M.porcelainW); Cyl(world, 2.35, .78, 20.35, .1, .80, M.furnLight);
  // pendente globo âmbar
  Cyl(world, 2.15, 1.86, 20.40, .005, H_CEIL, M.blackMatte, { cast:false });
  Cyl(world, 2.15, 1.80, 20.40, .045, 1.87, M.brass);
  { const s = new THREE.Mesh(new THREE.SphereGeometry(.17, 32, 20), M.amber); s.position.set(2.15, 1.66, 20.40); world.add(s);
    const b = new THREE.Mesh(new THREE.SphereGeometry(.035, 12, 8), M.lampOn); b.position.copy(s.position); world.add(b); }
  // relógio de parede com alça de couro (parede do corredor)
  B(3.640, 3.648, 1.95, 2.25, 20.37, 20.43, M.leather, { cast:false });
  { const c = new THREE.Mesh(new THREE.CylinderGeometry(.21, .21, .03, 40), M.clockFace); c.rotation.z = Math.PI/2; c.position.set(3.63, 1.75, 20.40); c.castShadow = true; world.add(c);
    const r = new THREE.Mesh(new THREE.TorusGeometry(.21, .012, 8, 40), M.blackMatte); r.rotation.y = Math.PI/2; r.position.set(3.625, 1.75, 20.40); world.add(r);
    B(3.612, 3.614, 1.75, 1.88, 20.395, 20.405, M.white, { cast:false }); B(3.612, 3.614, 1.745, 1.755, 20.40, 20.50, M.white, { cast:false }); }
  // ripado de madeira junto à entrada da cozinha
  for (let z = 19.38; z < 19.98; z += .055) B(3.61, 3.65, F, H_CEIL, z, z+.035, M.furn);
  // espada-de-são-jorge em vaso cimento
  { const g = grp(1.22, F, 19.58); Cyl(g, 0, 0, 0, .13, .42, M.potGray, { rTop:.14 });
    const R = rng(77); for (let i=0;i<9;i++){ const h = .5+R()*.35, m = new THREE.Mesh(new THREE.ConeGeometry(.03, h, 4), R()<.5 ? M.leaf : M.leaf2);
      m.scale.z = .3; m.position.set((R()-.5)*.14, .42+h/2, (R()-.5)*.14); m.rotation.set((R()-.5)*.25, R()*3, (R()-.5)*.25); m.castShadow = true; g.add(m); }
    solid(1.08, 1.36, 19.44, 19.72); }
}
// ---- B.W.C. (2,50 × 1,75)
{
  // box com vidro
  B(2.55, 2.565, F, 2.0, 13.25, 14.25, M.showerGlass, { solid:true, cast:false });
  B(2.565, 3.65, F, 2.0, 14.24, 14.255, M.showerGlass, { solid:true, cast:false });
  B(2.55, 3.65, 1.99, 2.02, 14.235, 14.26, M.chrome); B(2.54, 2.57, 1.99, 2.02, 13.25, 14.26, M.chrome);
  B(2.55, 3.65, F, F+.05, 14.23, 14.27, M.graniteL);
  { const g = grp(3.10, 0, 13.25); L(g, -.012,.012, 2.09,2.115, 0,.32, M.chrome); Cyl(g, 0, 2.07, .32, .1, 2.09, M.chrome); }
  Cyl(world, 3.1, F, 13.75, .05, F+.003, M.chrome, { cast:false });
  // bacia sanitária com caixa acoplada
  { const g = grp(1.80, F, 13.25);
    Cyl(g, 0, 0, .42, .15, .30, M.porcelainW, { sx:.9, sz:1.25, rTop:.19 });
    Cyl(g, 0, .30, .42, .2, .40, M.porcelainW, { sx:.9, sz:1.2 });
    Cyl(g, 0, .40, .42, .19, .43, M.white, { sx:.92, sz:1.22 });
    L(g, -.19,.19, .40,.80, .02,.20, M.porcelainW); L(g, -.03,.03, .80,.82, .08,.14, M.chrome);
    solid(1.58, 2.02, 13.25, 13.95); }
  // gabinete + cuba + espelho
  B(2.25, 3.05, F+.15, .80, 14.55, 15.00, M.furn, { solid:true });
  B(2.648, 2.652, F+.2, .76, 14.548, 14.55, M.blackMatte, { cast:false });
  B(2.22, 3.08, .80, .83, 14.52, 15.00, M.graniteL);
  Cyl(world, 2.65, .83, 14.76, .2, .95, M.porcelainW, { sx:1.2, sz:.85 });
  Cyl(world, 2.65, .945, 14.76, .17, .952, M.white, { sx:1.2, sz:.85, cast:false });
  { const g = grp(2.65, .83, 14.95); Cyl(g,0,0,0,.02,.3,M.chrome); L(g, -.01,.01, .27,.3, -.14,0, M.chrome); }
  B(2.25, 3.05, 1.15, 1.85, 14.985, 15.00, M.chrome, { cast:false });
  Plane(world, .76, .66, M.mirror, [2.65, 1.50, 14.983], [0, Math.PI, 0]);
  // porta-toalha + toalha
  B(1.25, 1.27, 1.10, 1.13, 13.6, 14.1, M.chrome);
  B(1.27, 1.32, .70, 1.12, 13.65, 14.05, M.cushion2);
  Plane(world, .9, .55, M.rug2, [2.0, F+.005, 14.0], [-Math.PI/2,0,0]);
}
// ---- DORMITÓRIOS
function bed(x, z, ry, W, Lb, duvet, thr){
  const g = grp(x, F, z, ry);
  L(g, -W/2, W/2, .06, .30, .04, Lb, M.furn); L(g, -W/2+.03, W/2-.03, 0, .06, .1, Lb-.06, M.blackMatte);
  L(g, -W/2+.02, W/2-.02, .30, .52, .08, Lb-.02, M.sheet);
  L(g, -W/2-.025, W/2+.025, .36, .56, .78, Lb+.025, duvet);
  L(g, -W/2-.03, W/2+.03, .555, .59, Lb-.55, Lb-.2, thr);
  const pw = W > 1.5 ? (W-.3)/2 : (W-.24)/2;
  Bc(g, -W/2+.11+pw/2, .60, .32, pw, .14, .38, M.sheet, { rx:-.25 }); Bc(g, W/2-.11-pw/2, .60, .32, pw, .14, .38, M.sheet, { rx:-.25 });
  L(g, -W/2-.06, W/2+.06, 0, 1.12, -.01, .09, M.head);
  return g;
}
function nightstand(x1,x2,z1,z2){ B(x1,x2,F+.08,.56,z1,z2,M.furnLight,{solid:true}); B(x1+.02,x2-.02,F,F+.08,z1+.02,z2-.02,M.blackMatte); lamp((x1+x2)/2,(z1+z2)/2,.56); }
function wardrobe(x1,x2,z1,z2,front,h=2.25){
  B(x1,x2,F,h,z1,z2,M.lacquer,{solid:true});
  const alongX = front==='z1'||front==='z2', n = Math.round((alongX ? x2-x1 : z2-z1)/.55);
  for (let i=1;i<n;i++){
    const u = (alongX ? x1 : z1) + i*((alongX ? x2-x1 : z2-z1)/n);
    if (front==='z1') { B(u-.003,u+.003,F+.05,h-.05,z1-.003,z1,M.blackMatte,{cast:false}); B(u-.03,u-.015,1.0,1.35,z1-.03,z1,M.chrome); }
    if (front==='x2') { B(x2,x2+.003,F+.05,h-.05,u-.003,u+.003,M.blackMatte,{cast:false}); B(x2,x2+.03,1.0,1.35,u-.03,u-.015,M.chrome); }
  }
}
function curtains(alongX, d, a, b){
  const mk = (u1,u2) => { const w = u2-u1, hgt = 2.35, seg = 36;
    const g = new THREE.PlaneGeometry(w, hgt, seg, 1); const p = g.attributes.position;
    for (let i=0;i<p.count;i++) p.setZ(i, Math.sin(p.getX(i)/w*Math.PI*7)*.035);
    g.computeVertexNormals(); const m = new THREE.Mesh(g, M.curtain); m.castShadow = true; m.receiveShadow = true;
    if (alongX) m.position.set((u1+u2)/2, .12+hgt/2, d); else { m.position.set(d, .12+hgt/2, (u1+u2)/2); m.rotation.y = Math.PI/2; }
    world.add(m); };
  mk(a-.36, a+.06); mk(b-.06, b+.36);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,(b-a)+.9,10), M.chrome);
  if (alongX){ rod.rotation.z = Math.PI/2; rod.position.set((a+b)/2, 2.5, d); } else { rod.rotation.x = Math.PI/2; rod.position.set(d, 2.5, (a+b)/2); }
  world.add(rod);
}
// Dormitório 1 (frente, 3,50 × 3,80)
{
  bed(3.65, 7.09, -Math.PI/2, 1.58, 1.98, M.duvet2, M.throw2); solid(1.62, 3.65, 6.27, 7.91);
  nightstand(3.20, 3.62, 5.80, 6.22); nightstand(3.20, 3.62, 7.96, 8.38);
  wardrobe(.15, .75, 5.25, 7.90, 'x2', 2.30);
  // escrivaninha sob a janela
  B(1.25, 2.45, .74, .77, 5.20, 5.75, M.furnLight, { solid:true });
  B(1.27, 1.31, F, .74, 5.22, 5.73, M.furnLight); B(2.39, 2.43, F, .74, 5.22, 5.73, M.furnLight);
  chair(1.85, 6.0, Math.PI, M.furnLight, M.cushion2);
  books(1.35, 5.40, .77, 7); lamp(2.25, 5.40, .77);
  Plane(world, 1.6, 1.0, M.rug2, [1.25, F+.005, 7.10], [-Math.PI/2,0,Math.PI/2]);
  curtains(true, 5.29, 1.15, 2.65);
}
// Dormitório 2 (meio, 2,50 × 3,95)
{
  bed(2.40, 9.15, 0, 1.38, 1.88, M.duvet1, M.throw1); solid(1.71, 3.09, 9.15, 11.07);
  nightstand(1.20, 1.62, 9.20, 9.62); nightstand(3.18, 3.60, 9.20, 9.62);
  wardrobe(2.00, 3.65, 12.55, 13.10, 'z1', 2.25);
  Plane(world, 1.4, .8, M.rug, [2.4, F+.005, 11.55], [-Math.PI/2,0,0]);
  curtains(false, 3.575, 10.20, 11.70);
  B(1.15, 1.18, 1.35, 1.95, 10.6, 11.6, M.furnDark); Plane(world, .94, .54, M.art2, [1.183, 1.65, 11.1], [0, Math.PI/2, 0]);
}
curtains(false, 3.575, 16.80, 18.30);   // sala

// ---- Circulação: quadro
B(.15, .17, 1.30, 1.80, 10.70, 11.40, M.furnDark); Plane(world, .66, .46, M.art, [.172, 1.55, 11.05], [0, Math.PI/2, 0]);

// ---- A/S: tanque, máquina, varal
{
  B(.17, .75, F, .82, 23.10, 23.70, M.porcelainW, { solid:true });
  B(.22, .70, .82, .90, 23.14, 23.66, M.porcelainW); B(.26, .66, .80, .901, 23.18, 23.50, M.white, { cast:false });
  { const g = grp(.20, .90, 23.40); Cyl(g,0,0,0,.015,.25,M.chrome); L(g,0,.12,.22,.25,-.012,.012,M.chrome); }
  B(.17, .77, F, .90, 23.85, 24.48, M.white, { solid:true });
  B(.17, .77, .90, .95, 23.85, 24.48, M.lacquer);
  { const m = Cyl(world, .775, .25, 24.165, .2, .26, M.carGlass, { cast:false }); m.rotation.z = Math.PI/2; m.position.set(.785, .52, 24.165); }
  for (const z of [24.9, 26.0]) B(.18, .20, 1.85, 1.88, z, z+.02, M.chrome);
  for (const x of [.45, .65, .85]) B(x, x+.006, 1.86, 1.87, 24.9, 26.02, M.white, { cast:false });
  B(.40, .44, 1.40, 1.86, 25.3, 25.7, M.duvet2); B(.60, .64, 1.45, 1.86, 25.1, 25.4, M.cushion);
}
// ---- Quintal e fundo: plantas e árvores
function tree(x, y0, z, s=1){
  const g = grp(x, y0, z); Cyl(g, 0, 0, 0, .09*s, 2.2*s, M.trunk, { rTop:.06*s });
  const R = rng((x*31+z*7)|0);
  for (let i=0;i<7;i++){ const m = new THREE.Mesh(new THREE.IcosahedronGeometry((.55+R()*.4)*s, 1), R()<.5 ? M.leaf : M.leaf2);
    m.position.set((R()-.5)*1.1*s, (2.1+R()*.9)*s, (R()-.5)*1.1*s); m.castShadow = true; m.receiveShadow = true; g.add(m); }
}
function bush(x,z,r){ const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r,1), M.leaf2); m.position.set(x, r*.75, z); m.scale.y = .8; m.castShadow = true; m.receiveShadow = true; world.add(m); solid(x-r*.8,x+r*.8,z-r*.8,z+r*.8); }
bush(4.45, 24.2, .35); bush(4.5, 25.6, .4); bush(1.6, 26.0, .3);
tree(2.5, groundRear(32), 32, 1.2); tree(1.2, groundRear(37.5), 37.5, 1.0); tree(4.0, groundRear(35.5), 35.5, .9);
tree(-3.0, -0.05, -1.0, 1.1); tree(9.0, -0.05, -1.0, 1.0);

// ---- Carro no abrigo
{
  const g = grp(1.95, 0, 2.70);
  const W = 1.76, Lc = 4.10;
  L(g, -W/2, W/2, .32, .78, -Lc/2, Lc/2, M.carPaint);
  L(g, -W/2+.02, W/2-.02, .78, .86, -Lc/2+.05, -Lc/2+1.05, M.carPaint);    // capô
  L(g, -W/2+.04, W/2-.04, .78, .92, Lc/2-.9, Lc/2-.03, M.carPaint);       // traseira
  L(g, -W/2+.09, W/2-.09, .86, 1.36, -.85, .95, M.carGlass);
  L(g, -W/2+.11, W/2-.11, 1.36, 1.42, -.60, .80, M.carPaint);
  for (const x of [-W/2+.09, W/2-.12]) L(g, x, x+.03, .86, 1.38, -.12, -.06, M.carPaint);
  for (const [x,z] of [[-W/2,-1.32],[W/2,-1.32],[-W/2,1.32],[W/2,1.32]]){
    const t = new THREE.Mesh(new THREE.CylinderGeometry(.31,.31,.21,26), M.tire); t.rotation.z = Math.PI/2; t.position.set(x - Math.sign(x)*.08, .31, z); t.castShadow = true; g.add(t);
    const r = new THREE.Mesh(new THREE.CylinderGeometry(.19,.19,.215,18), M.rim); r.rotation.z = Math.PI/2; r.position.copy(t.position); g.add(r);
  }
  L(g, -W/2+.08, -W/2+.38, .62, .72, -Lc/2-.01, -Lc/2, M.lampOn, { cast:false }); L(g, W/2-.38, W/2-.08, .62, .72, -Lc/2-.01, -Lc/2, M.lampOn, { cast:false });
  L(g, -W/2+.06, -W/2+.36, .70, .80, Lc/2, Lc/2+.01, M.red, { cast:false }); L(g, W/2-.36, W/2-.06, .70, .80, Lc/2, Lc/2+.01, M.red, { cast:false });
  L(g, -.25, .25, .45, .56, -Lc/2-.012, -Lc/2, M.white, { cast:false });
  L(g, -W/2+.05, W/2-.05, .25, .34, -Lc/2-.02, Lc/2+.02, M.blackMatte);
  solid(1.95-W/2-.05, 1.95+W/2+.05, 2.70-Lc/2-.03, 2.70+Lc/2+.03);
}

/* ---------------- luz do dia ---------------- */
const hemi = new THREE.HemisphereLight('#d6e6f5', '#a59a84', 0.75); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0d8', 3.1);
const sunTarget = new THREE.Object3D(); sunTarget.position.set(-2.5, 0, 15); scene.add(sunTarget);
sun.target = sunTarget; sun.position.copy(sunTarget.position).add(new THREE.Vector3(-.62, .72, .32).normalize().multiplyScalar(45));
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left:-22, right:22, top:22, bottom:-22, near:5, far:100 });
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.025; sun.shadow.radius = 3;
scene.add(sun);
// luz difusa entrando pelas janelas (área)
for (const w of windows){
  const wd = w.b-w.a, hh = w.y1-w.y0, u = (w.a+w.b)/2, yc = (w.y0+w.y1)/2;
  const inside = w.outHi ? w.c1 - .02 : w.c2 + .02, dir = w.outHi ? -1 : 1;
  const sunny = !w.alongX || w.outHi; // janelas a leste (lateral) e norte (fundos) recebem sol
  const L1 = new THREE.RectAreaLight('#fff3e2', sunny ? 5.5 : 3.5, wd, hh);
  if (w.alongX){ L1.position.set(-u, yc, inside); L1.lookAt(-u, yc-.35, inside + dir); }
  else         { L1.position.set(-inside, yc, u); L1.lookAt(-(inside + dir), yc-.35, u); }
  scene.add(L1);
}
for (const zc of [15.75, 21.70]){ const L2 = new THREE.RectAreaLight('#fff3e2', 2.5, .75, 2.05); L2.position.set(-3.63, 1.08, zc); L2.lookAt(-2.6, 1.0, zc); scene.add(L2); }

/* ---------------- rótulos (vista de cima) ---------------- */
function label(text, sub, x, z, scale=1){
  const c = document.createElement('canvas'); c.width = 512; c.height = 160; const g = c.getContext('2d');
  g.fillStyle = 'rgba(25,27,30,.78)'; const r = 22; g.beginPath(); g.roundRect(6,6,500,148,r); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '600 52px system-ui, sans-serif'; g.fillText(text, 256, 72);
  g.fillStyle = '#e0a458'; g.font = '500 36px system-ui, sans-serif'; g.fillText(sub, 256, 124);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map:t, depthTest:false, transparent:true }));
  s.scale.set(1.6*scale, .5*scale, 1); s.position.set(x, 3.4, z); s.renderOrder = 10; labelG.add(s);
}
for (const r of rooms){
  if (r.id === 'corr') { label(r.name, r.dim, 4.32, 17.5, .8); continue; }
  if (r.id === 'cob')  { label(r.name, r.dim, 4.32, 7.1, .8); continue; }
  if (r.id === 'hall') { label(r.name, r.dim, .57, 11.6, .8); continue; }
  if (r.id === 'as')   { label('A/S', r.dim, .65, 24.7, .8); continue; }
  if (r.id === 'fundo'){ label(r.name, r.dim, 2.5, 30, 1.1); continue; }
  label(r.name, r.dim, (r.x1+r.x2)/2, (r.z1+r.z2)/2 + (r.id==='sala' ? .6 : 0), 1);
}
label('Rua', 'alinhamento · portões 3,00 e 0,80', 2.5, -3.2, 1.2);
labelG.visible = false;

/* ---------------- marcador do jogador (vista de cima) ---------------- */
{
  const mat = new THREE.MeshBasicMaterial({ color:'#e0a458', depthTest:false });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(.22, .6, 3), mat); cone.rotation.x = -Math.PI/2; cone.position.z = -.1; cone.renderOrder = 11;
  const dot = new THREE.Mesh(new THREE.CircleGeometry(.16, 24), mat); dot.rotation.x = -Math.PI/2; dot.renderOrder = 11;
  markerG.add(cone, dot); markerG.visible = false;
}

/* ---------------- câmeras e controles ---------------- */
const cam = new THREE.PerspectiveCamera(70, innerWidth/innerHeight, .05, 400);
cam.rotation.order = 'YXZ';
function updateCamFov(){
  const a = innerWidth / innerHeight;
  cam.fov = a < 1 ? Math.min(94, 70 / Math.pow(a, 0.36)) : 70;
  cam.aspect = a;
  cam.updateProjectionMatrix();
}
updateCamFov();
const ortho = new THREE.OrthographicCamera(-1,1,1,-1,.1,200); ortho.up.set(0,0,1);
const player = { x:4.25, z:2.0, yaw:Math.PI, pitch:-.06, eye:1.62 };
let topView = false, started = false, dragging = false;
let joyF = 0, joyS = 0;
const tv = { cx:2.5, cz:13.5, h:24 };
const keys = {};
const $ = id => document.getElementById(id);

function updateOrtho(a = innerWidth/innerHeight){
  const h = tv.h, w = h*a;
  Object.assign(ortho, { left:-w/2, right:w/2, top:h/2, bottom:-h/2 }); ortho.updateProjectionMatrix();
  ortho.position.set(-tv.cx, 60, tv.cz); ortho.lookAt(-tv.cx, 0, tv.cz);
}
function floorAt(x,z){ return (x > .15 && x < 3.65 && z > 5.2 && z < 22.9) ? FLOOR_IN : 0; }

function doorBoxes(){
  const out = [];
  for (const d of doors){ const ex = d.hx + Math.cos(d.cur)*d.w, ez = d.hz - Math.sin(d.cur)*d.w, p = .03;
    out.push({ x1:Math.min(d.hx,ex)-p, x2:Math.max(d.hx,ex)+p, z1:Math.min(d.hz,ez)-p, z2:Math.max(d.hz,ez)+p }); }
  return out;
}
function blocked(x, z, extra){
  const r = .2;
  if (x < -12 || x > 17 || z < -9.5 || z > 26.3) return true;
  for (const c of colliders) if (x+r > c.x1 && x-r < c.x2 && z+r > c.z1 && z-r < c.z2) return true;
  for (const c of extra) if (x+r > c.x1 && x-r < c.x2 && z+r > c.z1 && z-r < c.z2) return true;
  return false;
}

const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window || navigator.maxTouchPoints > 0;
let walkQueue = [];

/* ---------------- seta e pontos no chão estilo Google Street View ---------------- */
const svArrow = new THREE.Group();
{
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,0.28)';
  g.beginPath(); g.arc(128, 128, 112, 0, Math.PI*2); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 8; g.stroke();
  g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 16; g.shadowOffsetY = 4;
  g.strokeStyle = '#ffffff'; g.lineWidth = 30; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(58, 156); g.lineTo(128, 82); g.lineTo(198, 156); g.stroke();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
  const mat = new THREE.MeshBasicMaterial({ map:tex, transparent:true, opacity:.96, depthWrite:false, side:THREE.DoubleSide });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(.82, .82), mat);
  m.rotation.x = -Math.PI/2; m.renderOrder = 8;
  svArrow.add(m);
  svArrow.visible = false;
  world.add(svArrow);
}

const SV_NODES = [
  { x:4.25, z:2.00, n:[1] },          // 0 garagem
  { x:4.30, z:4.70, n:[0,2] },        // 1 entrada área coberta
  { x:4.32, z:8.00, n:[1,3] },        // 2 área coberta
  { x:4.32, z:12.00, n:[2,4] },       // 3 corredor
  { x:4.32, z:15.75, n:[3,5,8] },     // 4 porta da sala (fora)
  { x:4.32, z:18.80, n:[4,6] },       // 5 corredor meio
  { x:4.32, z:21.70, n:[5,7,12] },    // 6 porta da cozinha (fora)
  { x:4.32, z:24.00, n:[6,20] },      // 7 entrada quintal
  { x:3.00, z:16.20, n:[4,9] },       // 8 sala (entrada)
  { x:1.05, z:16.40, n:[8,10,14] },   // 9 sala (acesso circulação)
  { x:0.75, z:18.40, n:[9,11] },      // 10 sala → cozinha
  { x:0.65, z:19.65, n:[10,13] },     // 11 cozinha (passagem)
  { x:3.15, z:21.70, n:[6,13] },      // 12 cozinha (mureta/porta)
  { x:1.25, z:21.70, n:[11,12] },     // 13 cozinha (centro)
  { x:0.58, z:14.55, n:[9,15,17] },   // 14 circulação (BWC)
  { x:0.58, z:12.65, n:[14,16,18] },  // 15 circulação (dorm 2)
  { x:0.58, z:9.60, n:[15,19] },      // 16 circulação (dorm 1)
  { x:1.75, z:14.55, n:[14] },        // 17 BWC
  { x:1.65, z:12.00, n:[15] },        // 18 dorm 2
  { x:1.15, z:8.45, n:[16] },         // 19 dorm 1
  { x:2.60, z:24.50, n:[7] },         // 20 quintal
];
const svNodeGroup = new THREE.Group();
const svNodeMeshes = [];
{
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,0.28)';
  g.beginPath(); g.arc(64, 64, 52, 0, Math.PI*2); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 10; g.stroke();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map:tex, transparent:true, opacity:.78, depthWrite:false, side:THREE.DoubleSide });
  const geo = new THREE.PlaneGeometry(.46, .46);
  SV_NODES.forEach((nd, i) => {
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI/2;
    m.position.set(nd.x, floorAt(nd.x, nd.z) + .022, nd.z);
    m.renderOrder = 6; m.userData.nodeIdx = i;
    svNodeGroup.add(m); svNodeMeshes.push(m);
  });
  svNodeGroup.visible = false;
  world.add(svNodeGroup);
}

const tapRing = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.strokeStyle = '#ffffff'; g.lineWidth = 10; g.shadowColor = 'rgba(0,0,0,0.4)'; g.shadowBlur = 8;
  g.beginPath(); g.arc(64, 64, 46, 0, Math.PI*2); g.stroke();
  g.fillStyle = 'rgba(224,164,88,0.4)'; g.fill();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(.58, .58), new THREE.MeshBasicMaterial({ map:tex, transparent:true, opacity:0, depthWrite:false, side:THREE.DoubleSide }));
  m.rotation.x = -Math.PI/2; m.renderOrder = 9; m.visible = false;
  world.add(m);
  return m;
})();

function nearestNodeIdx(x, z){
  let best = 0, bd = 1e9;
  for (let i = 0; i < SV_NODES.length; i++){
    const d = Math.hypot(SV_NODES[i].x - x, SV_NODES[i].z - z);
    if (d < bd){ bd = d; best = i; }
  }
  return best;
}
function nodePath(fromIdx, toIdx){
  if (fromIdx === toIdx) return [SV_NODES[toIdx]];
  const q = [[fromIdx]], vis = new Set([fromIdx]);
  while (q.length){
    const path = q.shift(), cur = path[path.length - 1];
    for (const nxt of SV_NODES[cur].n){
      if (vis.has(nxt)) continue;
      const np = [...path, nxt];
      if (nxt === toIdx) return np.map(i => ({ x:SV_NODES[i].x, z:SV_NODES[i].z }));
      vis.add(nxt); q.push(np);
    }
  }
  return [{ x:SV_NODES[toIdx].x, z:SV_NODES[toIdx].z }];
}
function findStepAhead(maxDist, extra){
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  let best = null;
  for (let d = .5; d <= maxDist; d += .15){
    const nx = player.x + fx*d, nz = player.z + fz*d;
    if (blocked(nx, nz, extra)) break;
    best = { x:nx, z:nz, d };
  }
  return best;
}
function findReachablePoint(tx, tz, extra){
  const dx = tx - player.x, dz = tz - player.z, total = Math.hypot(dx, dz);
  if (total < .2) return null;
  const capped = Math.min(total, 10);
  let best = null;
  const steps = Math.max(1, Math.ceil(capped / .15));
  for (let i = 1; i <= steps; i++){
    const f = (i / steps) * (capped / total);
    const nx = player.x + dx*f, nz = player.z + dz*f;
    if (blocked(nx, nz, extra)) break;
    best = { x:nx, z:nz };
  }
  return best;
}
function walkToClient(clientX, clientY){
  const rc = new THREE.Raycaster(), ndc = new THREE.Vector2(clientX/innerWidth*2-1, -(clientY/innerHeight)*2+1);
  rc.setFromCamera(ndc, cam);
  const extra = doorBoxes();
  // 1) Se tocou na seta principal do chão, avança na direção do olhar
  if (svArrow.visible && rc.intersectObject(svArrow, true).length){
    const step = findStepAhead(2.8, extra);
    if (step){ walkQueue = [{ x:step.x, z:step.z }]; showTapRing(step.x, step.z); return; }
  }
  // 2) Se tocou em algum ponto/bolinha do chão, segue o caminho pelos cômodos até lá
  const visNodes = svNodeMeshes.filter(m => m.visible);
  const nodeHits = rc.intersectObjects(visNodes, false);
  if (nodeHits.length){
    const idx = nodeHits[0].object.userData.nodeIdx;
    const nd = SV_NODES[idx];
    const direct = findReachablePoint(nd.x, nd.z, extra);
    if (direct && Math.hypot(direct.x - nd.x, direct.z - nd.z) < .35){
      walkQueue = [{ x:nd.x, z:nd.z }];
    } else {
      walkQueue = nodePath(nearestNodeIdx(player.x, player.z), idx);
    }
    showTapRing(nd.x, nd.z);
    return;
  }
  // 3) Se tocou no chão em qualquer ponto visível, desliza até lá
  const fy = floorAt(player.x, player.z);
  const p = new THREE.Vector3();
  if (rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0), -fy), p)){
    const tx = -p.x, tz = p.z;
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const dx = tx - player.x, dz = tz - player.z, dist = Math.hypot(dx, dz);
    if (dist > .3 && dist < 18 && (dx*fx + dz*fz) > 0){
      const reach = findReachablePoint(tx, tz, extra);
      if (reach){ walkQueue = [reach]; showTapRing(reach.x, reach.z); return; }
    }
  }
  // 4) Fallback: se tocou na metade inferior da tela e há caminho à frente, avança
  if (clientY > innerHeight * .45){
    const step = findStepAhead(2.4, extra);
    if (step){ walkQueue = [{ x:step.x, z:step.z }]; showTapRing(step.x, step.z); }
  }
}
let tapRingT = 0;
function showTapRing(x, z){
  tapRing.position.set(x, floorAt(x, z) + .026, z);
  tapRing.scale.setScalar(.7);
  tapRing.material.opacity = .95;
  tapRing.visible = true;
  tapRingT = 1;
}

function updateJoyUI(){
  const showJoy = started && !topView;
  $('joyZone').classList.toggle('hidden', !showJoy);
  if (!showJoy){ joyF = 0; joyS = 0; $('joyStick').style.transform = ''; $('joyZone').classList.remove('active'); }
}
if (isTouch || innerWidth < 768) $('finish').classList.add('collapsed');

function setView(isTop){
  topView = isTop;
  walkQueue = [];
  roofG.visible = ceilG.visible = coverG.visible = !isTop;
  labelG.visible = markerG.visible = isTop;
  $('viewBtn').textContent = isTop ? 'Primeira pessoa' : 'Vista de cima';
  if (isTop){
    $('overlay').classList.add('hidden');
    tv.cx = 2.5; tv.cz = Math.min(Math.max(player.z, 11), 16); updateOrtho();
  } else if (!started) $('overlay').classList.remove('hidden');
  renderHelp();
  updateJoyUI();
}
function renderHelp(){
  $('help').innerHTML = topView
    ? '<b>arrastar</b> mover planta · <b>zoom</b> pinça/roda · <b>2 toques/cliques</b> ir até o ponto'
    : '<b>seta/círculos no chão</b> andar · <b>arrastar</b> girar 360° · <b>joystick</b> ajuste fino';
}
function enterTour(){
  started = true;
  $('overlay').classList.add('hidden');
  renderHelp();
  updateJoyUI();
}
$('viewBtn').addEventListener('click', e => { e.stopPropagation(); setView(!topView); });
$('startBtn').addEventListener('click', e => { e.stopPropagation(); enterTour(); });
$('overlay').addEventListener('click', () => enterTour());

/* ---------------- joystick transparente (celular e desktop) ---------------- */
{
  const joyZone = $('joyZone'), joyStick = $('joyStick'), maxR = 28;
  let joyPtrId = null, joyCx = 0, joyCy = 0;
  function updateJoy(x, y){
    let dx = x - joyCx, dy = y - joyCy;
    const d = Math.hypot(dx, dy);
    if (d > maxR){ dx = dx/d*maxR; dy = dy/d*maxR; }
    joyStick.style.transform = `translate(${dx}px, ${dy}px)`;
    joyS = dx / maxR;
    joyF = -dy / maxR;
  }
  function resetJoy(){
    joyPtrId = null; joyF = 0; joyS = 0;
    joyStick.style.transform = '';
    joyZone.classList.remove('active');
  }
  joyZone.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    if (joyPtrId !== null) return;
    joyPtrId = e.pointerId;
    try { joyZone.setPointerCapture(e.pointerId); } catch {}
    const rect = joyZone.getBoundingClientRect();
    joyCx = rect.left + rect.width/2; joyCy = rect.top + rect.height/2;
    joyZone.classList.add('active');
    updateJoy(e.clientX, e.clientY);
  });
  joyZone.addEventListener('pointermove', e => {
    if (e.pointerId !== joyPtrId) return;
    e.preventDefault(); e.stopPropagation();
    updateJoy(e.clientX, e.clientY);
  });
  const endJoy = e => { if (e.pointerId === joyPtrId) resetJoy(); };
  joyZone.addEventListener('pointerup', endJoy);
  joyZone.addEventListener('pointercancel', endJoy);
  joyZone.addEventListener('touchstart', e => e.stopPropagation(), { passive:true });
  joyZone.addEventListener('mousedown', e => e.stopPropagation());
}

let downX = 0, downY = 0, downTime = 0;
renderer.domElement.addEventListener('mousedown', e => {
  if (!started && !topView) return;
  dragging = true; downX = e.clientX; downY = e.clientY; downTime = performance.now();
});
addEventListener('mouseup', e => {
  if (dragging && !topView && started){
    if (performance.now() - downTime < 300 && Math.hypot(e.clientX - downX, e.clientY - downY) < 6){
      walkToClient(e.clientX, e.clientY);
    }
  }
  dragging = false;
});
addEventListener('mousemove', e => {
  if (!dragging) return;
  if (topView){
    const s = tv.h/innerHeight; tv.cx -= e.movementX*s; tv.cz += e.movementY*s; updateOrtho();
    return;
  }
  if (started){
    player.yaw -= e.movementX*.004;
    player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch + e.movementY*.004));
  }
});
renderer.domElement.addEventListener('wheel', e => {
  if (!topView) return; e.preventDefault();
  tv.h = Math.max(3, Math.min(60, tv.h * Math.pow(1.0015, e.deltaY))); updateOrtho();
}, { passive:false });
function teleportAtClient(clientX, clientY){
  const rc = new THREE.Raycaster(), ndc = new THREE.Vector2(clientX/innerWidth*2-1, -(clientY/innerHeight)*2+1);
  rc.setFromCamera(ndc, ortho);
  const p = new THREE.Vector3(); rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0), 0), p);
  if (p && !blocked(-p.x, p.z, doorBoxes())){ player.x = -p.x; player.z = p.z; started = true; setView(false); }
}
renderer.domElement.addEventListener('dblclick', e => {
  if (!topView) return;
  teleportAtClient(e.clientX, e.clientY);
});

/* ---------------- controles por toque (estilo Google Street View) ---------------- */
{
  let lookId = null, startX = 0, startY = 0, lastX = 0, lastY = 0, startTime = 0;
  let pinchDist = 0, lastTapTime = 0, lastTapX = 0, lastTapY = 0, touchMoved = false;
  const dist2 = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  renderer.domElement.addEventListener('touchstart', e => {
    if (!$('overlay').classList.contains('hidden')) return;
    e.preventDefault();
    if (topView && e.touches.length === 2){
      lookId = null;
      pinchDist = dist2(e.touches[0], e.touches[1]);
      return;
    }
    if (lookId === null && e.changedTouches.length){
      const t = e.changedTouches[0];
      lookId = t.identifier;
      startX = lastX = t.clientX; startY = lastY = t.clientY;
      startTime = performance.now(); touchMoved = false;
    }
  }, { passive:false });
  renderer.domElement.addEventListener('touchmove', e => {
    if (!$('overlay').classList.contains('hidden')) return;
    e.preventDefault();
    if (topView && e.touches.length === 2){
      const d = dist2(e.touches[0], e.touches[1]);
      if (pinchDist > 0){ tv.h = Math.max(3, Math.min(60, tv.h * (pinchDist / d))); updateOrtho(); }
      pinchDist = d; touchMoved = true;
      return;
    }
    for (const t of e.changedTouches){
      if (t.identifier !== lookId) continue;
      const dx = t.clientX - lastX, dy = t.clientY - lastY;
      if (Math.hypot(t.clientX - startX, t.clientY - startY) > 10) touchMoved = true;
      lastX = t.clientX; lastY = t.clientY;
      if (topView){
        const s = tv.h / innerHeight;
        tv.cx -= dx * s; tv.cz += dy * s; updateOrtho();
      } else {
        const k = .0055;
        player.yaw -= dx * k;
        player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch + dy * k));
      }
    }
  }, { passive:false });
  const endLook = e => {
    for (const t of e.changedTouches){
      if (t.identifier === lookId){
        const isTap = !touchMoved && (performance.now() - startTime < 350);
        if (isTap){
          if (topView){
            const now = performance.now();
            if (now - lastTapTime < 320 && Math.hypot(t.clientX - lastTapX, t.clientY - lastTapY) < 32){
              teleportAtClient(t.clientX, t.clientY);
              lastTapTime = 0;
            } else { lastTapTime = now; lastTapX = t.clientX; lastTapY = t.clientY; }
          } else {
            walkToClient(t.clientX, t.clientY);
          }
        }
        lookId = null;
      }
    }
    if (e.touches.length < 2) pinchDist = 0;
  };
  renderer.domElement.addEventListener('touchend', endLook);
  renderer.domElement.addEventListener('touchcancel', endLook);
}

$('hint').addEventListener('click', e => {
  e.stopPropagation();
  if (!topView){ const d = nearestDoor(); if (d) d.isOpen = !d.isOpen; }
});
$('hint').addEventListener('touchstart', e => e.stopPropagation());

addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'KeyT') setView(!topView);
  if (e.code === 'KeyE' && !topView){ const d = nearestDoor(); if (d) d.isOpen = !d.isOpen; }
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => { for (const k in keys) keys[k] = false; joyF = 0; joyS = 0; walkQueue = []; });
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight); updateCamFov(); updateOrtho();
});

function nearestDoor(){
  let best = null, bd = 1.7;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  for (const d of doors){
    const mx = d.hx + Math.cos(d.closedA)*d.w/2, mz = d.hz - Math.sin(d.closedA)*d.w/2;
    const dx = mx-player.x, dz = mz-player.z, dist = Math.hypot(dx,dz);
    if (dist < bd && (dist < .7 || (dx*fx + dz*fz)/dist > .2)){ bd = dist; best = d; }
  }
  return best;
}

/* ---------------- laço principal ---------------- */
const clock = new THREE.Clock();
let lastRoom = null;
function tick(){
  const dt = Math.min(clock.getDelta(), .05);
  // portas
  for (const d of doors){
    const target = d.isOpen ? d.openA : d.closedA;
    let diff = Math.atan2(Math.sin(target-d.cur), Math.cos(target-d.cur));
    const step = 2.6*dt; d.cur += Math.abs(diff) < step ? diff : Math.sign(diff)*step; d.g.rotation.y = d.cur;
  }
  const extra = doorBoxes();
  // movimento (setas do teclado, joystick transparente ou clique/toque estilo Street View)
  const kf = (keys.ArrowUp?1:0) - (keys.ArrowDown?1:0);
  const ks = (keys.ArrowRight?1:0) - (keys.ArrowLeft?1:0);
  const f = kf || joyF, s = ks || joyS;
  const manualMove = Math.hypot(f, s) > .08;
  let moving = false;
  if (topView){
    if (manualMove){ const sp = tv.h*.6*dt; tv.cz += f*sp; tv.cx += s*sp; updateOrtho(); }
  } else if (manualMove){
    walkQueue = []; moving = true;
    const mag = Math.min(1, Math.hypot(f, s));
    const sp = 1.75 * mag * dt;
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw), rx = -Math.cos(player.yaw), rz = Math.sin(player.yaw);
    let mx = (fx*f + rx*s), mz = (fz*f + rz*s); const n = Math.hypot(mx,mz); mx = mx/n*sp; mz = mz/n*sp;
    const stuck = blocked(player.x, player.z, extra);
    if (stuck || !blocked(player.x+mx, player.z, extra)) player.x += mx;
    if (stuck || !blocked(player.x, player.z+mz, extra)) player.z += mz;
  } else if (walkQueue.length){
    for (const d of doors){
      if (d.isOpen) continue;
      const mx = d.hx + Math.cos(d.closedA)*d.w/2, mz = d.hz - Math.sin(d.closedA)*d.w/2;
      if (Math.hypot(mx - player.x, mz - player.z) < 1.2) d.isOpen = true;
    }
    const tgt = walkQueue[0];
    const dx = tgt.x - player.x, dz = tgt.z - player.z, dist = Math.hypot(dx, dz);
    if (dist < .12){
      walkQueue.shift();
    } else {
      moving = true;
      const sp = Math.min(dist, Math.max(1.6, Math.min(3.2, dist * 3.5)) * dt);
      const mx = dx / dist * sp, mz = dz / dist * sp;
      const ox = player.x, oz = player.z;
      const stuck = blocked(player.x, player.z, extra);
      if (stuck || !blocked(player.x + mx, player.z, extra)) player.x += mx;
      if (stuck || !blocked(player.x, player.z + mz, extra)) player.z += mz;
      if (Math.hypot(player.x - ox, player.z - oz) < 1e-4) walkQueue = [];
    }
  }
  const targetEye = floorAt(player.x, player.z) + 1.62;
  player.eye += (targetEye - player.eye)*Math.min(1, dt*10);
  const bob = (!topView && moving) ? Math.sin(performance.now()*.011)*.012 : 0;
  cam.position.set(-player.x, player.eye + bob, player.z);
  cam.rotation.set(player.pitch, -player.yaw, 0);
  markerG.position.set(player.x, 3.3, player.z); markerG.rotation.y = player.yaw;
  // seta e marcadores estilo Street View no chão (mesma experiência no celular e desktop)
  const showSV = !topView && started;
  svNodeGroup.visible = showSV;
  if (showSV){
    for (let i = 0; i < SV_NODES.length; i++){
      const d = Math.hypot(SV_NODES[i].x - player.x, SV_NODES[i].z - player.z);
      svNodeMeshes[i].visible = d > 1.3 && d < 14;
    }
    const ahead = findStepAhead(2.45, extra);
    if (ahead && ahead.d >= .8){
      svArrow.visible = true;
      svArrow.position.set(ahead.x, floorAt(ahead.x, ahead.z) + .03, ahead.z);
      svArrow.rotation.y = player.yaw;
      const pulse = 1 + Math.sin(performance.now() * .0045) * .06;
      svArrow.scale.setScalar(pulse);
    } else svArrow.visible = false;
  } else svArrow.visible = false;
  if (tapRingT > 0){
    tapRingT = Math.max(0, tapRingT - dt * 1.8);
    tapRing.scale.setScalar(.7 + (1 - tapRingT) * .65);
    tapRing.material.opacity = tapRingT * .9;
    if (tapRingT <= 0) tapRing.visible = false;
  }
  // HUD
  const r = roomAt(player.x, player.z);
  const key = r ? r.id : 'fora';
  if (key !== lastRoom){ lastRoom = key; $('roomName').textContent = r ? r.name : (player.z < 0 ? 'Calçada' : 'Lote'); $('roomDim').textContent = r ? r.dim : ''; }
  const nd = (!topView && started) ? nearestDoor() : null;
  const hint = $('hint');
  if (nd){
    hint.style.display = 'block';
    hint.textContent = `${nd.isOpen ? 'Fechar' : 'Abrir'} ${nd.name}`;
  } else hint.style.display = 'none';
  renderViews();
  requestAnimationFrame(tick);
}

/* ---------------- painel: acabamento da mureta (troca direta) ---------------- */
function renderViews(){ renderer.render(scene, topView ? ortho : cam); }
function setFinish(f){ activeFinish = f; lastOf[f.group] = f; applyFinish(f); buildFinishPanel(); }
function buildFinishPanel(){
  for (const b of document.querySelectorAll('#finish .tabs button')) b.classList.toggle('on', b.dataset.g === activeFinish.group);
  const list = $('finList'); list.innerHTML = '';
  for (const f of FINISHES.filter(f => f.group === activeFinish.group)){
    const row = document.createElement('div'); row.className = 'frow' + (f === activeFinish ? ' on' : '');
    const sw = document.createElement('span'); sw.className = 'sw';
    const tc = document.createElement('canvas'); tc.width = 56; tc.height = 56; tc.getContext('2d').drawImage(f.t.canvas, 0, 0, f.t.canvas.width*.45, f.t.canvas.height*.45, 0, 0, 56, 56); sw.appendChild(tc);
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = f.name;
    row.append(sw, nm); row.addEventListener('click', e => { e.stopPropagation(); setFinish(f); });
    list.appendChild(row);
  }
}
for (const b of document.querySelectorAll('#finish .tabs button')) b.addEventListener('click', e => { e.stopPropagation(); setFinish(lastOf[b.dataset.g]); });
$('goMureta').addEventListener('click', e => { e.stopPropagation();
  walkQueue = []; started = true; $('overlay').classList.add('hidden');
  Object.assign(player, { x:3.15, z:21.85, yaw:.33, pitch:-.30 }); if (topView) setView(false); else updateJoyUI(); });
$('finToggle').addEventListener('click', e => { e.stopPropagation(); $('finish').classList.toggle('collapsed'); });
$('finish').addEventListener('mousedown', e => e.stopPropagation());
$('finish').addEventListener('touchstart', e => e.stopPropagation());
buildFinishPanel();
updateOrtho(); renderHelp(); updateJoyUI();
$('loading').remove();
tick();
