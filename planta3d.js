// Maquete 3D da cozinha (WebGL com three.js).
// Toda a parte fixa da cena vira uma única malha com cores por vértice: a placa de vídeo
// desenha tudo de uma vez. Rótulos são HTML posicionados por projeção.
// Se o WebGL não estiver disponível, a planta em SVG continua no lugar.

const caixa = document.querySelector('.serv-planta .p3d');
const reduz = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if (caixa) iniciar();

function perto(){
  return new Promise(function(res){
    var sec = document.getElementById('servicos');
    if (!sec || !('IntersectionObserver' in window)) return res();
    var io = new IntersectionObserver(function(es){
      if (es.some(function(e){ return e.isIntersecting; })){ io.disconnect(); res(); }
    }, {rootMargin:'800px 0px'});
    io.observe(sec);
  });
}

async function iniciar(){
  await perto();
  let THREE, renderer;
  try {
    THREE = await import('./vendor/three.module.min.js');
    renderer = new THREE.WebGLRenderer({antialias:true, alpha:true, powerPreference:'high-performance'});
  } catch (e){ return; }
  montar(THREE, renderer);
}

function montar(THREE, renderer){
  const D2R = Math.PI / 180;
  let sujo = true, visivel = false, rodando = false, quadro = 0;

  // ---------- Paleta ----------
  const M = {
    branco:['#FFFFFF','#E9E6F5','#DAD6EC'], inox:['#F1F1F7','#D8D7E6','#C5C3D9'], lav:['#D3CFE9','#BBB6DB','#A7A1CF'],
    violeta:['#6B57B0','#4B2E8F','#3A1E78'], noite:['#3B2C6E','#2A1C57','#1E0F45'], manteiga:['#F8DE86','#F2CF5B','#DDB940'],
    verde:['#A8D08D','#86B96A','#6EA052'], laranja:['#F7B56E','#E8964A','#D2803A'], vermelho:['#EE8A84','#D9645D','#C04F49'],
    creme:['#FFF4D6','#F1E2B8','#E2D09F'], papelao:['#E6CB9F','#D0AF7B','#BD9B66'], feijao:['#9A6A4A','#83583B','#6E4930'],
    parede:['#3A1E78','#8C7DC4','#6A58A8'], base:['#E3E0F0','#4B2E8F','#3A1E78'], caixote:[null,'#8C7DC4','#6A58A8'],
    vidro:['#DCEBFA','#BFD8F2','#A9C8EA'], carne:['#E8A39A','#C86F66','#B05F57']
  };
  const cache = {};
  function pal(m){
    if (typeof m === 'string' && M[m]) m = M[m];
    if (typeof m === 'string') m = [m, m, m];
    const k = m.join();
    if (!cache[k]) cache[k] = m.map(function(h){ return new THREE.Color(h); });
    return cache[k];
  }

  // ---------- Construtor de malha única ----------
  function Lote(){ return {pos:[], col:[]}; }
  const FIXO = Lote(), VIDRO = Lote();
  let alvo = FIXO, matriz = null;
  const tmp = new THREE.Color(), nv = new THREE.Vector3();
  // cor por normal: tampo = cor 0, frente (eixo y da planta) = cor 1, lateral = cor 2, com transição suave em superfícies curvas
  function corNormal(P, nx, ny, nz){
    if (ny > .5) return P[0];
    if (ny < -.5) return P[2];
    const w = nz * nz / (nx * nx + nz * nz + 1e-6);
    return tmp.copy(P[2]).lerp(P[1], w);
  }
  function add(geo, P, corFn){
    if (matriz) geo.applyMatrix4(matriz);
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3){
      alvo.pos.push(p[i], p[i+1], p[i+2]);
      const c = corFn ? corFn(n[i], n[i+1], n[i+2], p[i], p[i+1], p[i+2]) : corNormal(P, n[i], n[i+1], n[i+2]);
      alvo.col.push(c.r, c.g, c.b);
    }
    geo.dispose(); if (g !== geo) g.dispose();
  }
  function malha(L, mat){
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(L.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(L.col, 3));
    return new THREE.Mesh(g, mat);
  }

  // Coordenadas: x da planta = x; y da planta = z; altura = y
  function bx(x, y, w, d, z, h, m){
    const g = new THREE.BoxGeometry(w, Math.max(h, .01), d);
    g.translate(x + w/2, z + h/2, y + d/2);
    add(g, pal(m));
  }
  function topo(x, y, w, d, z, cor){
    const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI/2); g.translate(x + w/2, z, y + d/2);
    add(g, pal(cor));
  }
  // plano vertical virado para +y da planta (frente), apoiado numa parede ou objeto em y
  function frente(x, y, w, z, h, cor, off){
    const g = new THREE.PlaneGeometry(w, h); g.translate(x + w/2, z + h/2, y + (off == null ? .4 : off));
    add(g, pal(cor), function(){ return pal(cor)[0]; });
  }
  // plano vertical virado para -x (lateral esquerda)
  function parede(x, y, d, z, h, cor, off){
    const g = new THREE.PlaneGeometry(d, h); g.rotateY(-Math.PI/2); g.translate(x - (off == null ? .4 : off), z + h/2, y + d/2);
    add(g, pal(cor), function(){ return pal(cor)[0]; });
  }
  function disco(cx, cy, r, z, cor){
    const g = new THREE.CircleGeometry(r, 20); g.rotateX(-Math.PI/2); g.translate(cx, z, cy);
    add(g, pal(cor), function(){ return pal(cor)[0]; });
  }
  function discoF(cx, y, r, cz, cor){
    const g = new THREE.CircleGeometry(r, 16); g.translate(cx, cz, y + .4);
    add(g, pal(cor), function(){ return pal(cor)[0]; });
  }
  function cil(cx, cy, r, z, h, m, recheio){
    const g = new THREE.CylinderGeometry(r, r, h, 18); g.translate(cx, z + h/2, cy);
    add(g, pal(m));
    if (recheio) disco(cx, cy, r * .78, z + h + .25, M[recheio] ? M[recheio][1] : recheio);
  }
  function bola(cx, cy, r, z, cor){
    const g = new THREE.SphereGeometry(r, 10, 7); g.translate(cx, z, cy);
    add(g, pal(cor));
  }
  function mesa(x, y, w, d, h, m, perna, prateleira){
    bx(x, y, w, d, h - 3, 3, m);
    [[x+1,y+1],[x+w-3.5,y+1],[x+1,y+d-3.5],[x+w-3.5,y+d-3.5]].forEach(function(p){ bx(p[0], p[1], 2.5, 2.5, 0, h - 3, perna || 'lav'); });
    if (prateleira) bx(x + 2, y + 2, w - 4, d - 4, 6, 1.2, m);
  }
  let semente = 11;
  function rnd(){ semente = semente * 16807 % 2147483647; return semente / 2147483647; }
  function estante(x, y, w, d, h, n, cores){
    const deitada = w >= d, vao = (h - 3) / (n - 1);
    [[x,y],[x+w-2,y],[x,y+d-2],[x+w-2,y+d-2]].forEach(function(p){ bx(p[0], p[1], 2, 2, 0, h, 'inox'); });
    for (let i = 0; i < n; i++){
      const z = 1.5 + i * vao, alt = i < n - 1 ? vao * .62 : 7, L = deitada ? w : d;
      let pos = 3;
      bx(x, y, w, d, z, 1.2, 'inox');
      while (pos < L - 8){
        const tam = 9 + Math.floor(rnd() * 9);
        if (pos + tam > L - 2) break;
        if (rnd() > .18){
          const c = cores[Math.floor(rnd() * cores.length)], ih = alt * (.7 + rnd() * .3);
          if (deitada) bx(x + pos, y + 2, tam - 1.5, d - 4, z + 1.2, ih, c);
          else bx(x + 2, y + pos, w - 4, tam - 1.5, z + 1.2, ih, c);
        }
        pos += tam;
      }
    }
  }
  function caixote(x, y, w, d, z, cor){
    bx(x, y, w, d, z, 9, [M[cor][0], '#8C7DC4', '#6A58A8']);
    for (let i = 0; i < 6; i++) bola(x + 6 + rnd() * (w - 12), y + 6 + rnd() * (d - 12), 3 + rnd() * 1.8, z + 9, M[cor][1]);
  }
  function cuba(x, y, w, d, z, cor){
    topo(x - 1, y - 1, w + 2, d + 2, z, '#C5C3D9');
    topo(x, y, w, d, z + .15, M[cor] ? M[cor][1] : cor);
  }
  function torneira(x, y, z){ bx(x, y, 3, 3, z, 12, 'inox'); bx(x, y, 3, 11, z + 9, 2.5, 'inox'); }
  function linhasF(x, y, w, z, h, n, cor, off){ for (let i = 0; i < n; i++) frente(x, y, w, z + h * (i + 1) / (n + 1), .8, cor, off); }
  function cartaz(x, y, w, z, h, cab){
    frente(x - .8, y, w + 1.6, z - .8, h + 1.6, '#A7A1CF', .3);
    frente(x, y, w, z, h, '#FFFFFF', .4);
    frente(x, y, w, z + h * .78, h * .22, cab, .5);
    linhasF(x + 3, y, w - 6, z + 1, h * .7, 3, '#D3CFE9', .5);
  }
  function painelVidro(funcao, a, b, c, d2, e){ // moldura branca + vidro azulado
    funcao(a, b, c, d2, e, '#FFFFFF', .3);
    funcao(a + 2, b, c - 4, d2 + 2, e - 4, '#DCE8F7', .4);
  }

  // ---------- Base e cômodos ----------
  bx(32, 32, 1136, 576, -18, 17.5, 'base');
  const salas = [
    ['camara','Câmara fria',40,40,200,150,'fria'],['estoque','Estoque',40,190,200,210,'cozinha'],['recebimento','Recebimento',40,400,200,200,'cozinha'],
    ['preparo','Pré-preparo',240,40,280,360,'cozinha'],['coccao','Cocção',520,40,280,360,'cozinha'],['distribuicao','Distribuição',800,40,140,560,'cozinha'],
    ['refeitorio','Refeitório',940,40,220,560,'salao'],['vestiario','Vestiário',240,400,140,200,''],['escritorio','Escritório',380,400,140,200,''],
    ['higienizacao','Higienização',520,400,280,200,'cozinha']
  ];

  // Paredes (as externas da frente ficam baixas, como corte de maquete)
  const T = 8, H = 48;
  [
    ['h',40,40,1160,[]],['h',600,40,1160,[]],['h',190,40,240,[[110,170]]],['h',400,40,800,[[110,170],[290,340],[430,480]]],
    ['v',40,40,600,[[470,530]]],['v',1160,40,600,[]],['v',240,40,600,[[260,320]]],['v',520,40,600,[[250,320]]],
    ['v',800,40,600,[[190,270],[530,590]]],['v',940,40,600,[[180,280],[530,590]]],['v',380,400,600,[]]
  ].forEach(function(w){
    const c = w[1], a = w[2], fim = w[3], trechos = [];
    let pos = a;
    w[4].forEach(function(g){ trechos.push([pos, g[0]]); pos = g[1]; });
    trechos.push([pos, fim]);
    trechos.forEach(function(s){
      const i = s[0] === a ? s[0] - T/2 : s[0], f = s[1] === fim ? s[1] + T/2 : s[1];
      const alt = (w[0] === 'h' && c === 600) || (w[0] === 'v' && c === 40) ? 14 : H;
      if (w[0] === 'h') bx(i, c - T/2, f - i, T, 0, alt, 'parede');
      else bx(c - T/2, i, T, f - i, 0, alt, 'parede');
    });
  });

  // ---------- Câmara fria ----------
  estante(62, 62, 156, 18, 40, 3, ['verde','laranja','vermelho','creme','branco']);
  estante(62, 152, 156, 18, 40, 3, ['verde','laranja','vermelho','creme','branco']);
  bx(105, 44, 70, 9, 32, 10, 'inox');
  for (let i = 0; i < 14; i++) frente(110 + i * 4.5, 53, 1.2, 33, 8, '#A7A1CF');
  // display de temperatura e planilha (do lado do estoque)
  frente(174, 194, 16, 28, 9, '#2A1C57'); frente(176, 194, 6, 33, 2, '#86B96A', .5);
  cartaz(196, 194, 10, 21, 14, '#86B96A');

  // ---------- Estoque ----------
  estante(62, 212, 22, 166, 42, 3, ['papelao','creme','manteiga','lav']);
  estante(196, 212, 22, 166, 42, 3, ['papelao','creme','manteiga','lav']);
  bx(112, 236, 56, 40, 0, 4, 'papelao');
  [[114,238],[141,238],[114,257],[141,257]].forEach(function(p){ bx(p[0], p[1], 25, 17, 4, 8, 'creme'); });
  bx(118, 242, 44, 30, 12, 8, 'creme');

  // ---------- Recebimento ----------
  bx(150, 530, 66, 46, 0, 4, 'inox');
  bx(206, 532, 5, 5, 4, 30, 'inox');
  bx(196, 531, 22, 6, 34, 11, 'violeta');
  frente(199, 537, 16, 37, 5, '#F8DE86', .3);
  caixote(156, 538, 40, 30, 4, 'verde');
  bx(60, 418, 46, 30, 3, 2, 'lav'); bx(60, 418, 2, 30, 5, 26, 'lav'); bx(60, 418, 2, 30, 30, 2, 'lav');
  caixote(64, 421, 38, 24, 5, 'laranja');
  caixote(56, 556, 40, 30, 0, 'vermelho'); caixote(56, 556, 40, 30, 9, 'laranja'); caixote(100, 562, 40, 28, 0, 'verde');
  topo(45, 474, 22, 52, .3, '#4B2E8F');
  for (let i = 0; i < 5; i++) topo(48 + i * 4, 476, 1.6, 48, .45, '#6B57B0');
  cartaz(184, 404, 24, 26, 16, '#F2CF5B');
  function extintor(x, y){ cil(x, y, 4, 0, 15, 'vermelho'); disco(x, y, 2.4, 15.2, '#1E0F45'); bx(x - .8, y - 1, 1.6, 6, 16, 1.6, 'noite'); }
  extintor(228, 413);

  // ---------- Pré-preparo ----------
  mesa(268, 66, 224, 44, 26, 'inox', 'inox', true);
  bx(282, 74, 38, 26, 26, 1.6, 'verde'); [292,302,312].forEach(function(cx){ bola(cx, 87, 3.2, 28.2, M.laranja[1]); });
  bx(334, 74, 38, 26, 26, 1.6, 'vermelho'); bx(342, 80, 20, 12, 27.6, 3, 'carne');
  cil(400, 88, 10, 26, 6, 'inox', 'verde');
  caixote(430, 72, 50, 32, 26, 'verde');
  mesa(330, 160, 100, 70, 26, 'inox', 'inox', true);
  bx(340, 168, 36, 26, 26, 1.6, 'verde'); bola(352, 181, 4.5, 28.6, M.verde[0]); bola(364, 184, 3.6, 28.6, M.laranja[1]);
  bx(384, 196, 36, 26, 26, 1.6, 'branco'); cil(402, 209, 7, 27.6, 4, 'inox', 'creme');
  cil(352, 214, 8, 26, 5, 'inox', 'vermelho');
  mesa(268, 330, 130, 44, 26, 'inox', 'inox', true);
  bx(280, 338, 34, 26, 26, 1.6, 'manteiga'); caixote(326, 336, 46, 30, 26, 'laranja');
  bx(412, 330, 80, 44, 0, 26, 'inox');
  cuba(420, 338, 42, 30, 26.1, 'lav'); torneira(439, 331, 26);
  frente(451.5, 374, 1, 4, 18, '#C5C3D9');
  cil(503, 382, 7, 0, 16, 'lav');
  cartaz(300, 44, 34, 30, 15, '#4B2E8F');
  frente(419.2, 44, 23.6, 29.2, 16.6, '#A7A1CF', .3); frente(420, 44, 22, 30, 15, '#FFFFFF', .4); frente(420, 44, 22, 41.7, 3.3, '#F2CF5B', .5); discoF(431, 44.1, 4, 35, '#86B96A');
  // pia exclusiva para mãos, com sabonete e papel toalha
  bx(246, 334, 16, 20, 0, 24, 'inox'); cuba(249, 337, 10, 14, 24.1, 'lav');
  bx(245, 336, 3, 10, 30, 10, 'branco'); bx(245, 349, 3, 4, 31, 6, 'verde');
  [[455,250],[740,250],[640,470],[150,300]].forEach(function(r){
    topo(r[0], r[1], 10, 10, .25, '#C5C3D9');
    for (let i = 0; i < 3; i++) topo(r[0] + 2 + i * 3, r[1] + 1.5, 1, 7, .35, '#8C7DC4');
  });

  // ---------- Cocção ----------
  bx(562, 66, 196, 80, 0, 22, 'inox');
  [582,612,642,672,702,732].forEach(function(x){ discoF(x + 3, 146, 3, 17, '#4B2E8F'); });
  [[600,106],[650,106],[700,106]].forEach(function(b){ disco(b[0], b[1], 16, 22.2, '#4B4370'); disco(b[0], b[1], 9, 22.35, '#2A1C57'); });
  cil(600, 106, 14, 22.4, 16, 'inox', 'manteiga');
  cil(700, 106, 13, 22.4, 12, 'inox', 'laranja');
  bx(726, 84, 26, 44, 22, 1, 'noite');
  bx(556, 46, 208, 26, 38, 8, 'inox');
  cil(592, 200, 18, 0, 26, 'inox', 'creme');
  mesa(548, 330, 120, 44, 26, 'inox', 'inox', true);
  cuba(558, 338, 30, 22, 26.1, 'laranja'); cuba(596, 338, 30, 22, 26.1, 'creme'); cuba(634, 338, 26, 22, 26.1, 'verde');
  mesa(698, 308, 76, 64, 10, 'lav', 'lav');
  bx(696, 306, 80, 68, 10, 32, 'inox');
  frente(701, 374, 56, 13, 26, '#4B2E8F', .3); frente(703, 374, 52, 15, 22, '#2A1C57', .4);
  frente(760, 374, 12, 16, 20, '#3A1E78'); frente(762, 374, 8, 31, 3, '#F2CF5B', .5);
  extintor(786, 58);
  frente(779, 44, 14, 25, 14, '#A7A1CF', .3); frente(780, 44, 12, 26, 12, '#FFFFFF', .4); frente(780, 44, 12, 29, 9, '#D9645D', .5);

  // ---------- Distribuição ----------
  bx(826, 80, 40, 440, 0, 24, 'inox');
  for (let i = 0; i < 5; i++) frente(832 + i * 6, 520, 1, 4, 16, '#C5C3D9');
  [[100,'creme'],[160,'feijao'],[280,'verde'],[340,'laranja'],[400,'vermelho']].forEach(function(c){ cuba(833, c[0], 26, 40, 24.1, c[1]); });
  [92, 300, 508].forEach(function(y){ bx(845, y, 2, 2, 24, 17, 'inox'); });
  for (let b = 0; b < 4; b++) bx(831, 456, 30, 40, 24 + b * 1.6, 1.4, 'manteiga');
  // quadro do cardápio do dia
  frente(810, 44, 120, 23, 23, '#8C7DC4', .3); frente(812, 44, 116, 25, 19, '#2A1C57', .4);
  frente(816, 44, 108, 39, 2.4, '#F2CF5B', .5);
  linhasF(818, 44, 104, 25, 13, 3, '#9C93C9', .5);

  // ---------- Refeitório ----------
  [[976,80],[1074,80],[976,170],[1074,170],[976,290],[1074,290],[976,380],[1074,380]].forEach(function(m){
    const x = m[0], y = m[1];
    [x + 10, x + 38].forEach(function(cx){
      bx(cx, y - 13, 12, 10, 0, 9, 'lav'); bx(cx, y - 13, 12, 2, 9, 10, 'violeta');
      bx(cx, y + 41, 12, 10, 0, 9, 'lav'); bx(cx, y + 49, 12, 2, 9, 10, 'violeta');
    });
    mesa(x, y, 60, 38, 15, 'branco', 'lav');
    [[x + 7, y + 4],[x + 33, y + 21]].forEach(function(p){
      bx(p[0], p[1], 20, 13, 15, .8, 'manteiga');
      disco(p[0] + 7, p[1] + 6.5, 4.5, 16, '#FFFFFF');
      disco(p[0] + 7, p[1] + 6.5, 2.5, 16.15, M.verde[1]);
      cil(p[0] + 16, p[1] + 4, 2, 15.8, 4, 'lav');
    });
  });
  painelVidro(frente, 954, 44, 86, 22, 20);
  painelVidro(frente, 1060, 44, 86, 22, 20);
  painelVidro(parede, 1156, 110, 110, 22, 20);
  painelVidro(parede, 1156, 360, 110, 22, 20);
  { // relógio
    const g = new THREE.CircleGeometry(7, 24); g.rotateY(-Math.PI/2); g.translate(1155.6, 35, 297); add(g, pal('#4B2E8F'), function(){ return pal('#4B2E8F')[0]; });
    const g2 = new THREE.CircleGeometry(5.8, 24); g2.rotateY(-Math.PI/2); g2.translate(1155.5, 35, 297); add(g2, pal('#FFFFFF'), function(){ return pal('#FFFFFF')[0]; });
    parede(1155.4, 296.5, 1, 35, 4.5, '#2A1C57', .1); parede(1155.4, 297, 4, 34.5, 1, '#2A1C57', .1);
  }
  bx(1134, 470, 16, 14, 0, 22, 'branco');
  cil(1142, 477, 5, 22, 10, 'vidro');
  [['#86B96A','#6EA052'],['#F2CF5B','#DDB940'],['#7FA7D9','#6690C4'],['#D9645D','#C04F49']].forEach(function(c, i){
    bx(1078 + i * 17, 578, 15, 14, 0, 18, [c[0], c[0], c[1]]);
    topo(1081 + i * 17, 583, 9, 3, 18.2, '#1E0F45');
  });
  function vaso(x, y){ cil(x, y, 6, 0, 10, 'violeta'); bola(x, y, 9, 15, M.verde[1]); bola(x + 2, y - 2, 6.5, 20, M.verde[0]); }
  vaso(956, 58); vaso(1144, 584);

  // ---------- Higienização ----------
  bx(548, 540, 200, 40, 0, 26, 'inox');
  cuba(574, 547, 32, 26, 26.1, 'lav'); cuba(634, 547, 32, 26, 26.1, 'lav');
  torneira(588, 541, 26); torneira(648, 541, 26);
  cil(720, 560, 9, 26, 8, 'branco');
  bx(690, 440, 84, 64, 0, 34, 'inox');
  frente(696, 504, 72, 6, 22, '#C9C6DC', .3); frente(712, 504, 40, 25, 2, '#8C7DC4', .5); frente(700, 504, 8, 30, 2, '#86B96A', .5);
  estante(560, 428, 90, 24, 34, 3, ['branco','lav','branco']);
  cartaz(560, 404, 28, 30, 14, '#7FA7D9');
  { // placa de piso molhado
    const a = new THREE.PlaneGeometry(12, 18); a.translate(6, 9, 0); a.rotateX(18 * D2R); a.translate(594, 0, 496); add(a, pal('manteiga'), function(){ return pal('manteiga')[1]; });
    const b = new THREE.PlaneGeometry(12, 18); b.translate(6, 9, 0); b.rotateX(-18 * D2R); b.translate(594, 0, 507); add(b, pal('manteiga'), function(){ return pal('manteiga')[1]; });
  }

  // ---------- Vestiário ----------
  for (let a = 0; a < 4; a++){
    const ax = 256 + a * 27;
    bx(ax, 540, 26.5, 40, 0, 42, 'lav');
    frente(ax + .5, 580, 25.5, 1, 40, '#C4BFE2', .2);
    linhasF(ax + 5, 580, 16.5, 29, 8, 4, '#8C7DC4', .4);
    frente(ax + 19, 580, 2.5, 16, 7, '#F2CF5B', .4);
  }
  mesa(270, 470, 80, 14, 10, 'lav', 'violeta');
  [250, 262, 274].forEach(function(x, i){ frente(x, 404, 10, 18, 20, i === 1 ? '#F2CF5B' : '#4B2E8F'); });

  // ---------- Escritório ----------
  mesa(398, 510, 104, 48, 20, 'branco', 'lav');
  bx(448, 516, 4, 4, 20, 5, 'noite'); bx(434, 516, 32, 2, 24, 19, 'noite');
  frente(436, 518, 28, 26, 15, '#C9C5E6', .3);
  bx(440, 532, 22, 7, 20, .8, 'lav'); bx(406, 522, 16, 20, 20, .6, 'branco');
  bx(480, 518, 6, 16, 20, 14, 'manteiga'); bx(487, 518, 6, 16, 20, 14, 'violeta');
  bx(442, 568, 16, 14, 0, 10, 'violeta'); bx(442, 580, 16, 2, 10, 12, 'violeta');
  bx(394, 414, 30, 22, 0, 30, 'lav'); frente(398, 436, 22, 10, 1, '#8C7DC4'); frente(398, 436, 22, 20, 1, '#8C7DC4');
  cil(500, 420, 6, 0, 9, 'papelao'); bola(500, 420, 8, 14, M.verde[1]); bola(502, 418, 5.5, 18, M.verde[0]);
  frente(439, 404, 52, 21, 20, '#A7A1CF', .3); frente(440, 404, 50, 22, 18, '#FFFFFF', .4);
  frente(445, 404, 30, 33, 1, '#B9B4DA', .5); frente(445, 404, 22, 29, 1, '#F2CF5B', .5);
  frente(399, 404, 18, 32, 13, '#4B2E8F', .3); frente(400.5, 404, 15, 33.5, 10, '#F8DE86', .4);
  frente(495, 404, 16, 27, 16, '#A7A1CF', .3); frente(496, 404, 14, 28, 14, '#FFFFFF', .4); frente(496, 404, 14, 38.5, 3.5, '#D9645D', .5);

  // ---------- Portas entreabertas ----------
  [[290,400],[430,400]].forEach(function(p){
    const g = new THREE.PlaneGeometry(50, 44); g.translate(25, 22, 0); g.rotateY(-70 * D2R); g.translate(p[0], 0, p[1]);
    add(g, pal('#8C7DC4'), function(){ return pal('#8C7DC4')[0]; });
    bola(p[0] + 44 * Math.cos(70 * D2R), p[1] + 44 * Math.sin(70 * D2R), 1.4, 20, '#F2CF5B');
  });

  // ---------- Vidros (malha transparente) ----------
  alvo = VIDRO;
  topo(830, 90, 32, 420, 41, '#D8E2F6');
  for (let i = 0; i < 10; i++) frente(110 + i * 6, 189, 5, 0, 44, '#C7D5F0', 0);
  alvo = FIXO;

  // ---------- Pessoas ----------
  const PELE = ['#F1C7A5','#D9A07A','#B27650','#8A5538'], CABELO = ['#3B2A20','#1E1A1A','#7A4E2D','#C99A5B'];
  const ESC_P = 1.25;
  function pessoa(gx, gy, o, lote){
    const antes = alvo; alvo = lote || FIXO;
    matriz = new THREE.Matrix4().makeTranslation(gx, 0, gy).multiply(new THREE.Matrix4().makeScale(ESC_P, ESC_P, ESC_P));
    const x = 0, y = 0, assento = 9.5 / ESC_P;
    const dir = o.dir || 's', vert = dir === 'n' || dir === 's';
    const tw = vert ? 9 : 5, td = vert ? 5 : 9, zt = o.sentada ? assento + .5 : 14;
    const roupa = o.roupa || 'branco', calca = o.calca || 'lav';
    const pele = PELE[o.pele || 0], cabelo = CABELO[o.cabelo || 0];
    const fr = {n:[0,-1], s:[0,1], e:[1,0], w:[-1,0]}[dir];
    if (o.sentada){
      const px = x + fr[0] * 7, py = y + fr[1] * 7;
      if (vert){ bx(x - 4, Math.min(y, py) - 1, 8, 8, assento - 2.5, 3, calca); bx(x - 4, py - 1.5, 8, 3, 0, assento - 2.5, calca); }
      else { bx(Math.min(x, px) - 1, y - 4, 8, 8, assento - 2.5, 3, calca); bx(px - 1.5, y - 4, 3, 8, 0, assento - 2.5, calca); }
    } else if (vert){
      bx(x - 3.8, y - 1.7, 3.2, 3.4, 0, 14, calca); bx(x + .6, y - 1.7, 3.2, 3.4, 0, 14, calca);
    } else {
      bx(x - 1.7, y - 3.8, 3.4, 3.2, 0, 14, calca); bx(x - 1.7, y + .6, 3.4, 3.2, 0, 14, calca);
    }
    bx(x - tw/2, y - td/2, tw, td, zt, 13, roupa);
    if (vert){ bx(x - tw/2 - 2.4, y - 1.5, 2.4, 3, zt + 1, 11.5, roupa); bx(x + tw/2, y - 1.5, 2.4, 3, zt + 1, 11.5, roupa); }
    else { bx(x - 1.5, y - td/2 - 2.4, 3, 2.4, zt + 1, 11.5, roupa); bx(x - 1.5, y + td/2, 3, 2.4, zt + 1, 11.5, roupa); }
    if (o.avental){
      const g = new THREE.BoxGeometry(vert ? 7 : .4, 15, vert ? .4 : 7);
      g.translate(x + fr[0] * (vert ? 0 : tw/2 + .2), zt - 4 + 7.5, y + fr[1] * (vert ? td/2 + .2 : 0));
      add(g, pal(o.avental));
    }
    // cabeça: esfera com cabelo (ou touca) no alto e atrás
    const cz = zt + 13 + 4.6, cabCor = pal(o.touca ? '#FFFFFF' : cabelo), peleCor = pal(pele);
    const g = new THREE.SphereGeometry(4.5, 14, 10); g.translate(x, cz, y);
    const inv = new THREE.Matrix4().copy(matriz).invert(), lp = new THREE.Vector3();
    add(g, null, function(nx, ny, nz, px, py, pz){
      lp.set(px, py, pz).applyMatrix4(inv);
      const ly = lp.y - cz, atras = nx * fr[0] + nz * fr[1] < -.35;
      const c = (ly > 1.2 || (atras && ly > -2.5)) ? cabCor : peleCor;
      return corNormal(c, nx, ny, nz);
    });
    if (o.chef){ cil(x, y, 3.6, cz + 3, 6, 'branco'); cil(x, y, 4.8, cz + 8.5, 2.5, 'branco'); }
    if (o.prancheta) bx(x + fr[0] * 5 - (vert ? 3 : .5), y + fr[1] * 5 - (vert ? .5 : 3), vert ? 6 : 1, vert ? 1 : 6, zt + 3, 8, 'manteiga');
    if (o.bandeja){ bx(x + fr[0] * 7 - 5, y + fr[1] * 7 - 4, 10, 8, zt + 5, .8, 'manteiga'); disco(x + fr[0] * 7, y + fr[1] * 7, 2.6, zt + 5.9, '#FFFFFF'); }
    matriz = null; alvo = antes;
  }
  const EQUIPE = {roupa:'branco', calca:'lav', touca:true, avental:'#4B2E8F'};
  function eq(o){ return Object.assign({}, EQUIPE, o); }
  pessoa(183, 588, eq({dir:'n', prancheta:true, pele:1}));
  pessoa(108, 340, eq({dir:'w', pele:0}));
  pessoa(330, 120, eq({dir:'n', pele:2}));
  pessoa(400, 242, eq({dir:'n', pele:0}));
  pessoa(300, 320, eq({dir:'s', pele:3}));
  pessoa(640, 156, eq({dir:'n', chef:true, touca:false, pele:1}));
  pessoa(610, 318, eq({dir:'s', pele:0}));
  pessoa(813, 300, eq({dir:'e', pele:2}));
  pessoa(600, 590, eq({dir:'n', pele:3}));
  pessoa(886, 360, {dir:'w', roupa:'verde', calca:'noite', pele:0, cabelo:2, bandeja:true});
  pessoa(886, 392, {dir:'w', roupa:'laranja', calca:'violeta', pele:2, cabelo:1});
  pessoa(450, 575, {dir:'n', sentada:true, roupa:'branco', calca:'noite', pele:0, cabelo:3});
  pessoa(300, 515, {dir:'s', roupa:'vermelho', calca:'noite', pele:1, cabelo:0});
  [[992,72,'s','manteiga',0,1],[1050,126,'n','verde',2,0],[1086,216,'n','laranja',1,3],[1114,216,'n','lav',3,1],
   [992,282,'s','vermelho',0,2],[1020,282,'s','violeta',2,1],[1086,426,'n','verde',0,0]].forEach(function(c){
    pessoa(c[0], c[1], {dir:c[2], sentada:true, roupa:c[3], calca:'noite', pele:c[4], cabelo:c[5]});
  });
  // funcionário que leva o caixote do recebimento ao estoque
  const ANDA = Lote();
  pessoa(0, 0, eq({dir:'e', pele:1}), ANDA);
  alvo = ANDA; matriz = new THREE.Matrix4().makeScale(ESC_P, ESC_P, ESC_P);
  bx(5.5, -7.5, 11, 15, 21, 10, [M.verde[0], '#8C7DC4', '#6A58A8']);
  bola(10, -2.5, 3, 31, M.verde[2]); bola(12.5, 3, 2.8, 31, M.vermelho[1]);
  matriz = null; alvo = FIXO;

  // ---------- Montagem da cena ----------
  const cena = new THREE.Scene();
  const raiz = new THREE.Group(); cena.add(raiz);
  const matCor = new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.DoubleSide});
  raiz.add(malha(FIXO, matCor));
  const andante = malha(ANDA, matCor); raiz.add(andante);
  const vidro = malha(VIDRO, new THREE.MeshBasicMaterial({vertexColors:true, transparent:true, opacity:.45, depthWrite:false, side:THREE.DoubleSide}));
  vidro.renderOrder = 2; raiz.add(vidro);

  function texturaCanvas(w, h, pinta, repete){
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    pinta(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    if (repete){ t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    t.anisotropy = 4;
    return t;
  }
  // sombra suave sob a maquete
  {
    const t = texturaCanvas(128, 128, function(x){
      const g = x.createRadialGradient(64, 64, 10, 64, 64, 64);
      g.addColorStop(0, 'rgba(58,30,120,.30)'); g.addColorStop(1, 'rgba(58,30,120,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1500, 900), new THREE.MeshBasicMaterial({map:t, transparent:true, depthWrite:false}));
    s.rotation.x = -Math.PI/2; s.position.set(600, -19, 360); s.renderOrder = -1; raiz.add(s);
  }
  // pisos com azulejo, um por cômodo (para acender o cômodo ativo)
  const azulejo = texturaCanvas(64, 64, function(x){
    x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 64);
    x.fillStyle = 'rgba(58,30,120,.07)'; x.fillRect(0, 0, 64, 2); x.fillRect(0, 0, 2, 64);
  }, true);
  const branco = texturaCanvas(4, 4, function(x){ x.fillStyle = '#fff'; x.fillRect(0, 0, 4, 4); });
  const COR_PISO = {fria:'#EEF1FA', cozinha:'#F6F5FB', salao:'#F6F5FB', '':'#F6F5FB'}, COR_ATIVO = new THREE.Color('#FBF0C4');
  const pisos = {};
  salas.forEach(function(r){
    let t = branco;
    if (r[6]){ t = azulejo.clone(); const tam = r[6] === 'salao' ? 40 : 16; t.repeat.set(r[4] / tam, r[5] / tam); t.needsUpdate = true; }
    const m = new THREE.MeshBasicMaterial({map:t, color:COR_PISO[r[6]]});
    const p = new THREE.Mesh(new THREE.PlaneGeometry(r[4], r[5]), m);
    p.rotation.x = -Math.PI/2; p.position.set(r[2] + r[4]/2, .02, r[3] + r[5]/2);
    p.userData.base = new THREE.Color(COR_PISO[r[6]]);
    raiz.add(p); pisos[r[0]] = p;
  });
  // caminho do alimento: faixas amarelas com traços brancos que andam
  const tracos = texturaCanvas(56, 16, function(x){ x.fillStyle = '#F2CF5B'; x.fillRect(0, 0, 56, 16); x.fillStyle = 'rgba(255,255,255,.95)'; x.fillRect(0, 0, 8, 16); }, true);
  const faixas = [];
  [[0,500,140,'h'],[140,500,290,'v'],[140,290,660,'h'],[660,290,230,'v'],[660,230,1050,'h']].forEach(function(f){
    const L = 11, comp = Math.abs(f[2] - (f[3] === 'h' ? f[0] : f[1])) + L;
    const t = tracos.clone(); t.repeat.set(comp / 28, 1); t.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(comp, L), new THREE.MeshBasicMaterial({map:t}));
    m.rotation.x = -Math.PI/2;
    let sentido;
    if (f[3] === 'h'){ m.position.set((f[0] + f[2]) / 2, .5, f[1]); sentido = f[2] > f[0] ? 1 : -1; }
    else { m.rotation.z = Math.PI/2; m.position.set(f[0], .5, (f[1] + f[2]) / 2); sentido = f[2] < f[1] ? 1 : -1; }
    raiz.add(m); faixas.push({t:t, s:sentido});
  });
  { // retorno dos utensílios: pontilhado
    const P = Lote(); alvo = P;
    for (let y = 470; y <= 560; y += 12) disco(1050, y, 1.8, .45, '#8C7DC4');
    for (let x = 1040; x >= 640; x -= 12) disco(x, 560, 1.8, .45, '#8C7DC4');
    alvo = FIXO; raiz.add(malha(P, matCor));
  }
  // paradas do caminho
  const paradas = {};
  [['recebimento',140,500,.7],['estoque',140,290,.7],['preparo',380,290,.7],['coccao',660,230,.7],['distribuicao',846,230,24.3],['refeitorio',1050,230,.7]].forEach(function(p){
    const g = new THREE.Group();
    const anel = new THREE.Mesh(new THREE.CircleGeometry(11, 28), new THREE.MeshBasicMaterial({color:'#F2CF5B'}));
    const miolo = new THREE.Mesh(new THREE.CircleGeometry(7, 28), new THREE.MeshBasicMaterial({color:'#FAF9FD'}));
    miolo.position.z = .1; g.add(anel); g.add(miolo);
    g.rotation.x = -Math.PI/2; g.position.set(p[1], p[3], p[2]);
    raiz.add(g); paradas[p[0]] = {g:g, miolo:miolo};
  });
  // vapor das panelas
  const nuvem = texturaCanvas(64, 64, function(x){
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.9)'); g.addColorStop(.65, 'rgba(200,195,228,.55)'); g.addColorStop(1, 'rgba(200,195,228,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  });
  const vapores = [];
  [[600,106,39],[700,106,35],[592,200,26]].forEach(function(v){
    for (let i = 0; i < 3; i++){
      const s = new THREE.Sprite(new THREE.SpriteMaterial({map:nuvem, transparent:true, depthWrite:false, opacity:0}));
      const tam = 12 * (1 + i * .35);
      s.scale.set(tam, tam, 1); s.position.set(v[0] + (i - 1) * 2, v[2] + 4 + i * 9, v[1]); s.renderOrder = 3;
      raiz.add(s); vapores.push({s:s, atraso:i * .8});
    }
  });

  // ---------- Rótulos (HTML) ----------
  const rotulos = salas.map(function(r){
    const l = document.createElement('div');
    l.className = 'rot'; l.textContent = r[1]; l.setAttribute('data-room', r[0]);
    caixa.appendChild(l);
    return {e:l, p:new THREE.Vector3(r[2] + r[4]/2, 62, r[3] + r[5]/2)};
  });

  // ---------- Câmera ----------
  const camera = new THREE.PerspectiveCamera(10, 1, 1, 10000);
  const pivo = new THREE.Group(), braco = new THREE.Group();
  cena.add(pivo); pivo.add(braco); braco.add(camera);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  caixa.appendChild(renderer.domElement);
  document.querySelector('.serv-planta').classList.add('tem-3d');

  const salaPorId = {}; salas.forEach(function(r){ salaPorId[r[0]] = r; });
  const sec = document.getElementById('servicos');
  const itens = Array.prototype.slice.call(document.querySelectorAll('.serv-item'));
  const GERAL = {fx:600, fy:320, z:1};
  const alvos = itens.map(function(it){
    let x1 = 1e9, y1 = 1e9, x2 = -1e9, y2 = -1e9;
    it.getAttribute('data-alvo').split(' ').forEach(function(id){
      const r = salaPorId[id]; if (!r) return;
      x1 = Math.min(x1, r[2]); y1 = Math.min(y1, r[3]); x2 = Math.max(x2, r[2] + r[4]); y2 = Math.max(y2, r[3] + r[5]);
    });
    return {fx:(x1 + x2) / 2 * .8 + 120, fy:(y1 + y2) / 2 * .75 + 80, z:Math.max(1.25, Math.min(2.1, 1290 * .6 / (x2 - x1), 1190 * .58 / (y2 - y1)))};
  });
  function mix(a, b, f){ return {fx:a.fx + (b.fx - a.fx) * f, fy:a.fy + (b.fy - a.fy) * f, z:a.z + (b.z - a.z) * f}; }
  function alvoRolagem(){
    if (reduz || !alvos.length) return GERAL;
    const h = window.innerHeight, vc = h / 2, n = itens.length;
    const c = itens.map(function(i){ const r = i.getBoundingClientRect(); return r.top + r.height / 2; });
    if (vc <= c[0]) return mix(alvos[0], GERAL, Math.min(1, (c[0] - vc) / (h * .45)));
    if (vc >= c[n-1]) return mix(alvos[n-1], GERAL, Math.min(1, (vc - c[n-1]) / (h * .6)));
    for (let i = 0; i < n - 1; i++){
      if (vc < c[i+1]){
        const f = (vc - c[i]) / (c[i+1] - c[i]);
        const m = mix(alvos[i], alvos[i+1], f * f * f * (f * (f * 6 - 15) + 10));
        m.z = Math.max(1, m.z - Math.sin(Math.PI * f) * .35);
        return m;
      }
    }
    return GERAL;
  }
  function giro(){
    if (reduz) return -16;
    const r = sec.getBoundingClientRect(), h = window.innerHeight;
    const p = Math.min(1, Math.max(0, (h - r.top) / (r.height + h)));
    return -24 + p * 16;
  }

  let W = 1, Hh = 1, esc = 1, t = reduz ? 1 : 0, TILT = 50;
  let cur = alvoRolagem();
  function ajustar(){
    W = caixa.clientWidth || 1; Hh = caixa.clientHeight || 1;
    esc = Math.min(W / 1290, Hh / 760) * (W < 600 ? .93 : 1);
    renderer.setSize(W, Hh, false);
    camera.aspect = W / Hh;
    // mesma perspectiva suave da versão anterior: distância = 4,5 larguras
    camera.fov = 2 * Math.atan((Hh / 2) / (W * 4.5)) / D2R;
    sujo = true;
  }
  const v = new THREE.Vector3();
  function posicionar(){
    const k = t < 1 ? 1 - Math.pow(1 - t, 3) : 1;
    const zoom = 1 + (cur.z - 1) * k, fx = 600 + (cur.fx - 600) * k, fy = 320 + (cur.fy - 320) * k;
    const yaw = giro() * k, tilt = (TILT + (zoom - 1) * 6) * k, s = esc * zoom;
    raiz.scale.y = Math.max(k, .01);
    pivo.position.set(fx, 0, fy);
    pivo.rotation.y = yaw * D2R;
    braco.rotation.x = -(90 - tilt) * D2R;
    const dist = (W * 4.5) / s;
    camera.position.set(0, 0, dist);
    camera.near = Math.max(1, dist - 1500); camera.far = dist + 1500;
    camera.updateProjectionMatrix();
    cena.updateMatrixWorld();
    // rótulos
    for (let i = 0; i < rotulos.length; i++){
      const r = rotulos[i];
      v.copy(r.p); v.y *= raiz.scale.y; v.project(camera);
      r.e.style.transform = 'translate3d(' + ((v.x + 1) / 2 * W).toFixed(1) + 'px,' + ((1 - v.y) / 2 * Hh).toFixed(1) + 'px,0) translate(-50%,-100%)';
    }
  }

  // ---------- Destaque do cômodo ativo ----------
  function ativar(lista){
    salas.forEach(function(r){
      const on = lista.indexOf(r[0]) > -1;
      pisos[r[0]].material.color.copy(on ? COR_ATIVO : pisos[r[0]].userData.base);
      if (paradas[r[0]]){
        paradas[r[0]].miolo.material.color.set(on ? '#F2CF5B' : '#FAF9FD');
        paradas[r[0]].g.scale.setScalar(on ? 1.4 : 1);
      }
    });
    sujo = true;
  }
  window.planta3dAtivar = ativar;
  const ativo = document.querySelector('.serv-item.ativo');
  if (ativo) ativar(ativo.getAttribute('data-alvo').split(' '));

  // ---------- Animações ----------
  const KF = [[0,20,500,0],[.28,140,500,0],[.32,140,500,-90],[.58,140,325,-90],[.62,140,325,90],[.86,140,500,90],[.9,140,500,180],[.98,20,500,180],[1,20,500,360]];
  function animar(seg){
    // funcionário andando (16 s por volta)
    const f = (seg / 16) % 1;
    let i = 0; while (i < KF.length - 2 && f > KF[i+1][0]) i++;
    const a = KF[i], b = KF[i+1], u = (f - a[0]) / (b[0] - a[0]);
    andante.position.set(a[1] + (b[1] - a[1]) * u, 0, a[2] + (b[2] - a[2]) * u);
    andante.rotation.y = -(a[3] + (b[3] - a[3]) * u) * D2R;
    // traços do caminho
    for (let j = 0; j < faixas.length; j++) faixas[j].t.offset.x = -faixas[j].s * ((seg / 1.4) % 1);
    // vapor: acende e apaga em sequência
    for (let j = 0; j < vapores.length; j++){
      const q = ((seg + 2.4 - vapores[j].atraso) % 2.4) / 2.4;
      vapores[j].s.material.opacity = q < .4 ? q / .4 : 1 - (q - .4) / .6;
    }
  }

  // ---------- Laço de desenho: só roda com a maquete visível ----------
  ajustar();
  if (window.ResizeObserver) new ResizeObserver(ajustar).observe(caixa);
  else window.addEventListener('resize', ajustar);
  window.addEventListener('scroll', function(){ sujo = true; if (visivel) ligar(); }, {passive:true});
  if (reduz) animar(0);

  function passo(ts){
    if (!visivel){ rodando = false; return; }
    requestAnimationFrame(passo);
    quadro++;
    let mexe = false;
    const alvo2 = alvoRolagem();
    ['fx','fy','z'].forEach(function(p){
      const dl = alvo2[p] - cur[p];
      if (Math.abs(dl) > (p === 'z' ? .002 : .3)){ cur[p] += dl * .12; mexe = true; } else cur[p] = alvo2[p];
    });
    if (t < 1) mexe = true;
    // parada e sem rolagem: animações a 30 quadros por segundo para poupar bateria
    const anima = !reduz && (mexe || sujo || quadro % 2 === 0);
    if (!mexe && !sujo && !anima) return;
    if (!reduz) animar(ts / 1000);
    posicionar();
    renderer.render(cena, camera);
    sujo = false;
  }
  function ligar(){ if (!rodando){ rodando = true; requestAnimationFrame(passo); } }
  new IntersectionObserver(function(es){
    visivel = es[0].isIntersecting;
    if (visivel){ sujo = true; ligar(); }
  }).observe(caixa);

  // entrada: a planta baixa "levanta" e vira maquete
  function levantar(){
    let t0 = null;
    function sobe(ts){
      if (t0 === null) t0 = ts;
      t = Math.min(1, (ts - t0) / 1600);
      sujo = true;
      if (t < 1) requestAnimationFrame(sobe); else caixa.classList.add('pronta');
    }
    requestAnimationFrame(sobe);
  }
  if (reduz){ t = 1; caixa.classList.add('pronta'); }
  else {
    const io3 = new IntersectionObserver(function(es){
      if (es[0].isIntersecting){ io3.disconnect(); setTimeout(levantar, 250); }
    }, {threshold:.35});
    io3.observe(caixa);
  }
  posicionar();
  renderer.render(cena, camera);
}
