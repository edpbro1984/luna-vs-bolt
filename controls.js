/* Luna vs Bolt — controles de fliperama (painéis, mãozinhas e cabos) na tarja preta abaixo da arena.
   Camada fixa (não treme). API: Ctrls.press(time "G"|"B", botão 0..3, vezes). */
(function () {
  var NS = "http://www.w3.org/2000/svg";
  var W = 510, H = 720; // cada painel ocupa 510x720 no palco, a partir de y 1200
  function el(tag, at, parent) {
    var e = document.createElementNS(NS, tag);
    if (at) for (var k in at) e.setAttribute(k, at[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  var OUT = "#2b2140";
  var PAL = {
    G: { light: "#ffb8de", main: "#ff3fa4", dark: "#c50c78", deep: "#6e0843", name: "LUNA" },
    B: { light: "#b2efff", main: "#22b8ff", dark: "#0b6fb8", deep: "#063f73", name: "BOLT" }
  };
  // posições (coordenadas locais do painel). Luna: alavanca à esquerda; Bolt: espelhado (alavanca à direita).
  var BASE = {
    joy: [140, 288],
    btn: [[286, 214], [390, 214], [280, 322], [398, 322]],
    rest: [336, 456],
    shJ: [-90, 700], shP: [440, 800]
  };
  var LABELS = { G: ["L", "Rosa", "Perfume", "Presente"], B: ["B", "GG", "Pimenta", "Presente"] };
  var ICONS = { G: [null, "gift_rosa.webp", "gift_perfume.webp", "box"], B: [null, "gift_gg.webp", "gift_pimenta.webp", "box"] };

  function mir(side, x) { return side === "B" ? W - x : x; }

  function defs(svg, s, p) {
    var d = el("defs", null, svg);
    function lin(id, x2, y2, stops) {
      var g = el("linearGradient", { id: id + s, x1: 0, y1: 0, x2: x2, y2: y2 }, d);
      stops.forEach(function (st) { el("stop", { offset: st[0], "stop-color": st[1], "stop-opacity": st[2] == null ? 1 : st[2] }, g); });
    }
    function rad(id, cx, cy, r, stops) {
      var g = el("radialGradient", { id: id + s, cx: cx, cy: cy, r: r, fx: cx, fy: cy }, d);
      stops.forEach(function (st) { el("stop", { offset: st[0], "stop-color": st[1], "stop-opacity": st[2] == null ? 1 : st[2] }, g); });
    }
    lin("top", 0, 1, [[0, "#ffffff"], [0.55, "#eef1f6"], [1, "#cdd4df"]]);
    lin("sheen", 1, 1, [[0, "#fff", 0], [0.45, "#fff", 0.75], [0.6, "#fff", 0], [1, "#fff", 0]]);
    lin("lip", 0, 1, [[0, p.light], [0.35, p.main], [1, p.dark]]);
    lin("face", 0, 1, [[0, "#e9ecf2"], [0.5, "#c6ccd7"], [1, "#9aa2b0"]]);
    rad("cap", "38%", "30%", "75%", [[0, "#ffffff"], [0.18, p.light], [0.6, p.main], [1, p.dark]]);
    lin("side", 1, 0, [[0, p.deep], [0.35, p.dark], [0.6, p.main], [1, p.deep]]);
    rad("glow", "50%", "50%", "50%", [[0, p.light, 0.95], [0.45, p.main, 0.6], [1, p.main, 0]]);
    lin("bezel", 0, 1, [[0, "#fdfdff"], [1, "#9aa3b2"]]);
    rad("ball", "36%", "30%", "70%", [[0, "#7c7f8c"], [0.25, "#30323c"], [0.7, "#0e0f15"], [1, "#000"]]);
    lin("shaft", 1, 0, [[0, "#3a3d48"], [0.4, "#c9ced8"], [0.6, "#8d93a0"], [1, "#2b2d36"]]);
    lin("glove", 0, 1, [[0, "#ffffff"], [0.6, "#eef1f7"], [1, "#c5ccd9"]]);
    lin("cuff", 0, 1, [[0, p.light], [0.45, p.main], [1, p.dark]]);
    rad("base", "50%", "40%", "60%", [[0, "#4a4f5e"], [0.7, "#22252f"], [1, "#14161d"]]);
    rad("shadow", "50%", "50%", "50%", [[0, "#000", 0.55], [1, "#000", 0]]);
  }

  function consoleBody(g, s, p, side) {
    el("ellipse", { cx: 255, cy: 522, rx: 250, ry: 22, fill: "url(#shadow" + s + ")" }, g);
    // tampo inclinado
    el("path", { d: "M80 150 L430 150 Q450 150 453 168 L488 382 Q491 400 472 400 L38 400 Q19 400 22 382 L57 168 Q60 150 80 150 Z", fill: "url(#top" + s + ")", stroke: OUT, "stroke-width": 4, "stroke-linejoin": "round" }, g);
    el("path", { d: "M70 162 L200 162 L120 392 L34 392 Z", fill: "url(#sheen" + s + ")", opacity: 0.55 }, g);
    el("path", { d: "M84 156 L426 156", stroke: "#fff", "stroke-width": 3, "stroke-linecap": "round", opacity: 0.9 }, g);
    // faixa colorida na borda (como a faixa azul da foto)
    el("path", { d: "M17 398 L493 398 L495 411 Q495 428 478 428 L32 428 Q15 428 15 411 Z", fill: "url(#lip" + s + ")", stroke: OUT, "stroke-width": 4, "stroke-linejoin": "round" }, g);
    el("path", { d: "M26 404 L484 404", stroke: "#fff", "stroke-width": 3, "stroke-linecap": "round", opacity: 0.6 }, g);
    // frente
    el("path", { d: "M24 428 L486 428 L480 500 Q478 514 463 514 L47 514 Q32 514 30 500 Z", fill: "url(#face" + s + ")", stroke: OUT, "stroke-width": 4, "stroke-linejoin": "round" }, g);
    el("path", { d: "M34 446 L476 446", stroke: "#8a92a1", "stroke-width": 2, opacity: 0.8 }, g);
    el("path", { d: "M36 432 L474 432", stroke: "#fff", "stroke-width": 2, opacity: 0.7 }, g);
    var t = el("text", { x: 255, y: 488, "text-anchor": "middle", "font-family": "'Baloo 2', sans-serif", "font-weight": 800, "font-size": 30, "letter-spacing": 6, fill: p.dark, opacity: 0.9 }, g);
    t.textContent = p.name;
    // tomadas dos cabos na borda de trás
    [190, 270].forEach(function (x) {
      x = mir(side, x);
      el("ellipse", { cx: x, cy: 156, rx: 16, ry: 7, fill: "#1a1c24", stroke: OUT, "stroke-width": 3 }, g);
    });
  }

  function giftBox(g) {
    // ícone 🎁 desenhado (caixa com laço)
    el("path", { d: "M-6 -20 Q-18 -34 -12 -36 Q-4 -38 0 -24 Q4 -38 12 -36 Q18 -34 6 -20 Z", fill: "#ffd23f", stroke: OUT, "stroke-width": 2.5, "stroke-linejoin": "round" }, g);
    el("rect", { x: -17, y: -22, width: 34, height: 10, rx: 3, fill: "#ff4d5e", stroke: OUT, "stroke-width": 2.5 }, g);
    el("rect", { x: -14, y: -12, width: 28, height: 20, rx: 3, fill: "#e8283d", stroke: OUT, "stroke-width": 2.5 }, g);
    el("rect", { x: -4, y: -22, width: 8, height: 30, fill: "#ffd23f", stroke: OUT, "stroke-width": 2 }, g);
  }

  function button(g, s, p, side, i, cx, cy, sc) {
    var b = { x: cx, y: cy, sc: sc, depth: 0, glowT: -1e9 };
    var root = el("g", { transform: "translate(" + cx + " " + cy + ") scale(" + sc + ")" }, g);
    b.glow = el("ellipse", { cx: 0, cy: -6, rx: 78, ry: 48, fill: "url(#glow" + s + ")", opacity: 0 }, root);
    el("ellipse", { cx: 0, cy: 3, rx: 49, ry: 28, fill: "url(#bezel" + s + ")", stroke: OUT, "stroke-width": 3.5 }, root);
    el("ellipse", { cx: 0, cy: 2, rx: 41, ry: 22, fill: "#15161d" }, root);
    var pl = el("g", null, root);
    b.plunger = pl;
    // lateral do botão (cilindro) — altura muda ao apertar
    b.sideP = el("path", { fill: "url(#side" + s + ")", stroke: OUT, "stroke-width": 3 }, pl);
    b.cap = el("g", null, pl);
    el("ellipse", { cx: 0, cy: 0, rx: 38, ry: 21, fill: "url(#cap" + s + ")", stroke: OUT, "stroke-width": 3 }, b.cap);
    el("ellipse", { cx: -13, cy: -8, rx: 14, ry: 5.5, fill: "#fff", opacity: 0.75 }, b.cap);
    b.flash = el("ellipse", { cx: 0, cy: 0, rx: 37, ry: 20, fill: "#fff", opacity: 0 }, b.cap);
    var ic = ICONS[side][i];
    if (ic === null) {
      var tx = el("text", { x: 0, y: 9, "text-anchor": "middle", "font-family": "'Baloo 2', sans-serif", "font-weight": 800, "font-size": 34, fill: "#fff", stroke: OUT, "stroke-width": 6, "paint-order": "stroke fill" }, b.cap);
      tx.textContent = LABELS[side][0];
    } else if (ic === "box") {
      var bx = el("g", { transform: "translate(0 8) scale(.95 .85)" }, b.cap); giftBox(bx);
    } else {
      el("image", { href: ic, x: -21, y: -26, width: 42, height: 42, preserveAspectRatio: "xMidYMid meet", transform: "scale(1 .9)" }, b.cap);
    }
    // etiqueta pequena (no tampo, não se mexe)
    var lb = el("text", { x: cx, y: cy + 52 * sc, "text-anchor": "middle", "font-family": "'Baloo 2', sans-serif", "font-weight": 800, "font-size": 21, fill: "#3a2d52" }, g);
    lb.textContent = LABELS[side][i];
    b.setDepth = function (d) { // d: 0 solto, 1 apertado
      var h = 14 - 10 * d; // altura visível do cilindro
      b.sideP.setAttribute("d", "M-38 " + (-h) + " L-38 0 A38 21 0 0 0 38 0 L38 " + (-h) + " Z");
      b.cap.setAttribute("transform", "translate(0 " + (-h) + ")");
    };
    b.setDepth(0);
    return b;
  }

  function joystick(g, s, p, side) {
    var J = { x: mir(side, BASE.joy[0]), y: BASE.joy[1] };
    var r = el("g", { transform: "translate(" + J.x + " " + J.y + ")" }, g);
    el("ellipse", { cx: 0, cy: 4, rx: 62, ry: 32, fill: "url(#base" + s + ")", stroke: OUT, "stroke-width": 3.5 }, r);
    el("ellipse", { cx: 0, cy: 0, rx: 54, ry: 26, fill: "none", stroke: "#5d6373", "stroke-width": 2 }, r);
    [[-44, -6], [44, -6], [-36, 16], [36, 16]].forEach(function (q) { el("circle", { cx: q[0], cy: q[1], r: 3.5, fill: "#9aa2b0", stroke: "#111", "stroke-width": 1 }, r); });
    el("ellipse", { cx: 0, cy: 0, rx: 26, ry: 13, fill: p.main, stroke: OUT, "stroke-width": 3 }, r);
    el("ellipse", { cx: -6, cy: -4, rx: 12, ry: 4, fill: "#fff", opacity: 0.5 }, r);
    J.shaft = el("g", null, g);
    el("rect", { x: -8, y: -104, width: 16, height: 104, rx: 7, fill: "url(#shaft" + s + ")", stroke: OUT, "stroke-width": 3 }, J.shaft);
    return J;
  }
  function joyBall(g, s, p) {
    var b = el("g", null, g);
    el("circle", { cx: 0, cy: 0, r: 33, fill: "url(#ball" + s + ")", stroke: OUT, "stroke-width": 3.5 }, b);
    el("path", { d: "M-26 12 A30 30 0 0 0 24 14", stroke: p.main, "stroke-width": 4, fill: "none", opacity: 0.85, "stroke-linecap": "round" }, b);
    el("ellipse", { cx: -10, cy: -14, rx: 11, ry: 7, fill: "#fff", opacity: 0.85, transform: "rotate(-30 -10 -14)" }, b);
    el("circle", { cx: 12, cy: -18, r: 2.5, fill: "#fff", opacity: 0.6 }, b);
    return b;
  }

  function arm(g, s, p) {
    var a = {};
    a.o = el("path", { fill: "none", stroke: OUT, "stroke-width": 38, "stroke-linecap": "round" }, g);
    a.m = el("path", { fill: "none", stroke: p.dark, "stroke-width": 31, "stroke-linecap": "round" }, g);
    a.h = el("path", { fill: "none", stroke: p.main, "stroke-width": 17, "stroke-linecap": "round" }, g);
    a.l = el("path", { fill: "none", stroke: "#fff", "stroke-width": 5, "stroke-linecap": "round", opacity: 0.55 }, g);
    a.set = function (x0, y0, x1, y1, bend) {
      var mx = (x0 + x1) / 2 + bend, my = (y0 + y1) / 2;
      var d = "M" + x0.toFixed(1) + " " + y0.toFixed(1) + " Q" + mx.toFixed(1) + " " + my.toFixed(1) + " " + x1.toFixed(1) + " " + y1.toFixed(1);
      a.o.setAttribute("d", d); a.m.setAttribute("d", d);
      var dh = "M" + (x0 - 5).toFixed(1) + " " + y0.toFixed(1) + " Q" + (mx - 5).toFixed(1) + " " + my.toFixed(1) + " " + (x1 - 5).toFixed(1) + " " + y1.toFixed(1);
      a.h.setAttribute("d", dh);
      var dl = "M" + (x0 - 8).toFixed(1) + " " + (y0 + 6).toFixed(1) + " Q" + (mx - 8).toFixed(1) + " " + my.toFixed(1) + " " + (x1 - 8).toFixed(1) + " " + y1.toFixed(1);
      a.l.setAttribute("d", dl);
    };
    return a;
  }

  function cuff(g, s, y) {
    el("rect", { x: -27, y: y, width: 54, height: 20, rx: 9, fill: "url(#cuff" + s + ")", stroke: OUT, "stroke-width": 3.5 }, g);
    el("path", { d: "M-20 " + (y + 5) + " L20 " + (y + 5), stroke: "#fff", "stroke-width": 3, "stroke-linecap": "round", opacity: 0.7 }, g);
  }
  // punho fechado segurando a haste (centro = ponto de pegada)
  function fist(g, s, p, mx) {
    var f = el("g", null, g);
    var inner = el("g", { transform: "scale(" + mx + " 1)" }, f);
    cuff(inner, s, 30);
    el("path", { d: "M-30 -14 Q-34 30 -14 36 L18 36 Q34 30 32 -6 Z", fill: "url(#glove" + s + ")", stroke: OUT, "stroke-width": 3.5, "stroke-linejoin": "round" }, inner);
    var fy = [-24, -9, 6, 20], fw = [64, 66, 62, 54];
    fy.forEach(function (y, k) {
      var w = fw[k];
      el("rect", { x: -w / 2 + 4, y: y - 7, width: w, height: 16, rx: 8, fill: "url(#glove" + s + ")", stroke: OUT, "stroke-width": 3 }, inner);
      el("path", { d: "M" + (-w / 2 + 12) + " " + (y - 3) + " L" + (w / 2 - 6) + " " + (y - 3), stroke: "#fff", "stroke-width": 2.5, "stroke-linecap": "round", opacity: 0.9 }, inner);
    });
    // polegar por cima
    el("path", { d: "M-34 -18 Q-30 -36 -6 -34 Q8 -33 10 -26 Q8 -20 -8 -22 L-26 -16 Z", fill: "url(#glove" + s + ")", stroke: OUT, "stroke-width": 3, "stroke-linejoin": "round" }, inner);
    el("circle", { cx: -18, cy: 4, r: 3, fill: p.main, opacity: 0.9 }, inner);
    return f;
  }
  // mão apontando (ponta do indicador em 0,0; mão para baixo). Costas da mão direita: polegar à esquerda,
  // indicador junto do polegar e os outros três dedos fechados à direita (punho), para não parecer outro gesto.
  function pointer(g, s, p, mx) {
    var h = el("g", null, g);
    var inner = el("g", { transform: "scale(" + mx + " 1)" }, h);
    cuff(inner, s, 106);
    // costas da mão
    el("path", { d: "M-30 70 Q-34 106 -12 110 L20 110 Q38 104 38 76 Q36 60 14 60 L-18 58 Q-30 58 -30 70 Z", fill: "url(#glove" + s + ")", stroke: OUT, "stroke-width": 3.5, "stroke-linejoin": "round" }, inner);
    // três dedos dobrados: bloco de nós dos dedos à direita do indicador
    el("path", { d: "M-6 82 L-6 66 Q-6 57 3 57 Q10 57 12 62 Q15 55 22 56 Q29 57 30 63 Q34 59 39 61 Q44 64 43 73 L41 84 Q39 92 30 92 L5 92 Q-6 90 -6 82 Z", fill: "url(#glove" + s + ")", stroke: OUT, "stroke-width": 3.5, "stroke-linejoin": "round" }, inner);
    el("path", { d: "M12 62 L12 70 M30 63 L30 71", stroke: OUT, "stroke-width": 2.5, "stroke-linecap": "round", opacity: 0.75 }, inner);
    el("path", { d: "M0 63 Q4 60 8 61 M17 61 Q21 59 25 61 M33 66 Q36 64 39 66", stroke: "#fff", "stroke-width": 2.5, "stroke-linecap": "round", fill: "none" }, inner);
    // indicador esticado, à esquerda (lado do polegar)
    el("path", { d: "M-27 66 L-27 12 Q-27 -1 -16 -1 Q-4 -1 -4 12 L-4 66 Z", fill: "url(#glove" + s + ")", stroke: OUT, "stroke-width": 3.5, "stroke-linejoin": "round" }, inner);
    el("path", { d: "M-21 10 L-21 40", stroke: "#fff", "stroke-width": 3, "stroke-linecap": "round", opacity: 0.9 }, inner);
    el("path", { d: "M-25 30 L-7 30", stroke: "#b9c1ce", "stroke-width": 2, opacity: 0.9 }, inner);
    // polegar dobrado por baixo do indicador
    el("path", { d: "M-30 96 Q-46 88 -42 72 Q-40 62 -32 64 Q-24 70 -18 84 Q-20 96 -30 96 Z", fill: "url(#glove" + s + ")", stroke: OUT, "stroke-width": 3, "stroke-linejoin": "round" }, inner);
    el("circle", { cx: 8, cy: 98, r: 3, fill: p.main, opacity: 0.9 }, inner);
    return h;
  }

  var sides = {};
  function build() {
    var stage = document.getElementById("stage"); if (!stage) return false;
    var layer = document.createElement("div");
    layer.className = "x-ctrls"; layer.setAttribute("aria-hidden", "true");
    stage.appendChild(layer);
    // cabos (atrás dos painéis)
    var wsvg = el("svg", { class: "x-wires", viewBox: "0 1200 1080 230", width: 1080, height: 230 }, null);
    layer.appendChild(wsvg);
    var wdefs = el("defs", null, wsvg);
    ["G", "B"].forEach(function (side) {
      var s = side, p = PAL[s];
      var svg = el("svg", { class: "x-pad x-pad--" + (s === "G" ? "g" : "b"), viewBox: "0 0 " + W + " " + H, width: W, height: H }, null);
      layer.appendChild(svg);
      defs(svg, s, p);
      var mx = s === "B" ? -1 : 1;
      var S = sides[s] = { side: s, p: p, mx: mx, btns: [], queue: [] };
      var body = el("g", null, svg);
      consoleBody(body, s, p, s);
      // posições dos botões: Luna usa BASE; Bolt espelha as colunas mas mantém a ordem de leitura (esq→dir)
      var pos = s === "G" ? BASE.btn : [[W - BASE.btn[1][0], BASE.btn[1][1]], [W - BASE.btn[0][0], BASE.btn[0][1]], [W - BASE.btn[3][0], BASE.btn[3][1]], [W - BASE.btn[2][0], BASE.btn[2][1]]];
      pos.forEach(function (q, i) { S.btns[i] = button(body, s, p, s, i, q[0], q[1], i < 2 ? 0.92 : 1); });
      S.J = joystick(body, s, p, s);
      S.armJ = arm(svg, s, p);
      S.fist = fist(svg, s, p, mx);
      S.ball = joyBall(svg, s, p);
      S.armP = arm(svg, s, p);
      S.hand = pointer(svg, s, p, mx);
      S.shJ = [mir(s, BASE.shJ[0]), BASE.shJ[1]];
      S.shP = [mir(s, BASE.shP[0]), BASE.shP[1]];
      S.rest = [mir(s, BASE.rest[0]), BASE.rest[1]];
      S.hx = S.rest[0]; S.hy = S.rest[1];
      S.phase = "idle"; S.pt = 0; S.dip = 0; S.cur = -1; S.jolt = 0;
      S.seed = s === "G" ? 0 : 1.7;
      // cabos desta lateral (coordenadas do palco)
      var ox = s === "G" ? 20 : 550;
      var g = el("linearGradient", { id: "wireg" + s, x1: 0, y1: 0, x2: 1, y2: 0 }, wdefs);
      el("stop", { offset: 0, "stop-color": p.deep }, g); el("stop", { offset: 0.5, "stop-color": p.main }, g); el("stop", { offset: 1, "stop-color": p.dark }, g);
      var wires = s === "G"
        ? [["M210 1354 C176 1306 296 1296 262 1244", p.main], ["M290 1354 C334 1316 386 1290 372 1244", "#3b3f4d"]]
        : [["M870 1354 C904 1306 784 1296 818 1244", p.main], ["M790 1354 C746 1316 694 1290 708 1244", "#3b3f4d"]];
      S.wires = [];
      wires.forEach(function (w) {
        el("path", { d: w[0], fill: "none", stroke: OUT, "stroke-width": 15, "stroke-linecap": "round" }, wsvg);
        el("path", { d: w[0], fill: "none", stroke: w[1], "stroke-width": 9, "stroke-linecap": "round" }, wsvg);
        el("path", { d: w[0], fill: "none", stroke: "#fff", "stroke-width": 2.5, "stroke-linecap": "round", opacity: 0.45, transform: "translate(-2 -1)" }, wsvg);
        var pulse = el("path", { d: w[0], fill: "none", stroke: p.light, "stroke-width": 9, "stroke-linecap": "round", opacity: 0 }, wsvg);
        var L = pulse.getTotalLength ? pulse.getTotalLength() : 200;
        pulse.setAttribute("stroke-dasharray", "34 " + (L + 200));
        S.wires.push({ p: pulse, L: L, t: -1e9 });
      });
      // plugues na borda inferior da tela
      S.leds = [];
      wires.forEach(function (w) {
        var m = w[0].match(/(\d+) 1244$/); var x = +m[1];
        el("rect", { x: x - 18, y: 1220, width: 36, height: 26, rx: 6, fill: "#2a2d38", stroke: OUT, "stroke-width": 3 }, wsvg);
        el("rect", { x: x - 12, y: 1222, width: 24, height: 5, rx: 2, fill: "#8d93a0" }, wsvg);
        S.leds.push(el("circle", { cx: x, cy: 1236, r: 4.5, fill: p.main, opacity: 0.45 }, wsvg));
      });
    });
    return true;
  }

  function now() { return performance.now(); }
  function press(team, idx, times) {
    var S = sides[team]; if (!S || idx < 0 || idx > 3) return;
    times = Math.max(1, Math.min(5, times | 0 || 1));
    for (var i = 0; i < times; i++) S.queue.push(idx);
    if (S.queue.length > 10) S.queue.splice(0, S.queue.length - 10);
    S.jolt = 1;
  }
  function pulse(S) {
    var t = now();
    S.wires.forEach(function (w, k) { w.t = t + k * 70; });
  }

  var last = 0;
  function tick(t) {
    requestAnimationFrame(tick);
    var dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
    var ts = t / 1000;
    for (var k in sides) frame(sides[k], ts, dt, t);
  }
  function smooth(cur, tgt, rate, dt) { return cur + (tgt - cur) * (1 - Math.exp(-rate * dt)); }

  function frame(S, ts, dt, tms) {
    var q = ts + S.seed;
    // ---- alavanca: mexe o tempo todo (balanço suave + toques rápidos) ----
    S.jolt = Math.max(0, S.jolt - dt * 2.2);
    var ang = 15 * Math.sin(q * 2.3) + 7 * Math.sin(q * 5.7 + 1.1) + 4 * Math.sin(q * 11.3 + 0.4) + S.jolt * 12 * Math.sin(q * 26);
    var len = 1 - 0.1 * Math.sin(q * 1.9 + 0.6) - 0.05 * Math.sin(q * 7.1);
    var J = S.J, rad = ang * Math.PI / 180;
    J.shaft.setAttribute("transform", "translate(" + J.x + " " + J.y + ") rotate(" + ang.toFixed(2) + ") scale(1 " + len.toFixed(3) + ")");
    var tipX = J.x + Math.sin(rad) * 104 * len, tipY = J.y - Math.cos(rad) * 104 * len;
    S.ball.setAttribute("transform", "translate(" + tipX.toFixed(1) + " " + tipY.toFixed(1) + ")");
    var gx = J.x + Math.sin(rad) * 52 * len, gy = J.y - Math.cos(rad) * 52 * len;
    var pj = -Math.atan2(S.shJ[0] - gx, S.shJ[1] - gy) * 180 / Math.PI;
    var fa = pj * 0.55 + ang * 0.35;
    S.fist.setAttribute("transform", "translate(" + gx.toFixed(1) + " " + gy.toFixed(1) + ") rotate(" + fa.toFixed(2) + ")");
    var fr = fa * Math.PI / 180, cx = gx - Math.sin(fr) * 46, cy = gy + Math.cos(fr) * 46;
    S.armJ.set(cx, cy, S.shJ[0], S.shJ[1], 34 * S.mx);

    // ---- mão que aperta os botões ----
    var fast = S.queue.length > 4;
    var DOWN = fast ? 60 : 85, UP = fast ? 70 : 105;
    S.pt += dt * 1000;
    if (S.phase === "idle" || S.phase === "hold") {
      if (S.queue.length) { S.cur = S.queue.shift(); S.phase = "move"; S.pt = 0; }
      else if (S.phase === "hold" && S.pt > 320) { S.phase = "idle"; S.cur = -1; }
    }
    var tx, ty;
    if (S.cur >= 0 && S.phase !== "idle") {
      var b = S.btns[S.cur];
      tx = b.x; ty = b.y - 14 * b.sc - 2;
    } else {
      tx = S.rest[0] + 6 * Math.sin(q * 1.3); ty = S.rest[1] + 5 * Math.sin(q * 2.1 + 0.5);
    }
    var rate = S.phase === "move" ? (fast ? 26 : 17) : 9;
    S.hx = smooth(S.hx, tx, rate, dt); S.hy = smooth(S.hy, ty, rate, dt);
    if (S.phase === "move" && Math.abs(S.hx - tx) < 3 && Math.abs(S.hy - ty) < 3) { S.phase = "down"; S.pt = 0; }
    if (S.phase === "down") {
      S.dip = Math.min(1, S.pt / DOWN);
      if (S.pt >= DOWN) {
        S.phase = "up"; S.pt = 0;
        var bb = S.btns[S.cur]; bb.glowT = tms; pulse(S);
        if (window.Chars && Chars.ready) { /* nada extra: o golpe já foi disparado pelo evento */ }
      }
    } else if (S.phase === "up") {
      S.dip = Math.max(0, 1 - S.pt / UP);
      if (S.pt >= UP) {
        S.dip = 0; S.pt = 0;
        if (S.queue.length) {
          var nx = S.queue.shift();
          S.phase = nx === S.cur ? "gap" : "move"; S.cur = nx;
        } else S.phase = "hold";
      }
    } else if (S.phase === "gap") {
      S.dip = 0; if (S.pt > (fast ? 30 : 60)) { S.phase = "down"; S.pt = 0; }
    } else S.dip = smooth(S.dip, 0, 20, dt);
    var dip = S.dip;
    var tipOff = 16 * S.mx * 1.2; // ponta do indicador fica 16 px à esquerda do centro da mão
    var hy = S.hy + dip * 10 * (S.cur >= 0 ? S.btns[S.cur].sc : 1);
    var dx = S.shP[0] - S.hx, dy = S.shP[1] - hy;
    var phi = Math.atan2(dx, dy), a = -phi * 0.55;
    var HS = 1.2, sq = HS * (1 - 0.07 * dip);
    S.hand.setAttribute("transform", "translate(" + (S.hx + tipOff).toFixed(1) + " " + hy.toFixed(1) + ") rotate(" + (a * 180 / Math.PI).toFixed(2) + ") scale(" + (HS * (1 + 0.03 * dip)).toFixed(3) + " " + sq.toFixed(3) + ")");
    var wx = S.hx + tipOff - Math.sin(a) * 118 * sq, wy = hy + Math.cos(a) * 118 * sq;
    S.armP.set(wx, wy, S.shP[0], S.shP[1], 30 * S.mx);

    // ---- botões: profundidade + brilho ----
    S.btns.forEach(function (b, i) {
      var tgt = (i === S.cur && (S.phase === "down" || S.phase === "up")) ? dip : 0;
      b.depth = tgt > b.depth ? tgt : smooth(b.depth, tgt, 18, dt);
      b.setDepth(b.depth);
      var ge = (tms - b.glowT) / 1000, gl = ge < 0 ? 0 : Math.max(0, 1 - ge / 0.5);
      b.glow.setAttribute("opacity", (gl * gl * 0.95 + gl * 0.05).toFixed(3));
      b.flash.setAttribute("opacity", (Math.max(0, 1 - ge / 0.22) * 0.75).toFixed(3));
    });
    // ---- pulso nos cabos ----
    var anyLed = 0;
    S.wires.forEach(function (w) {
      var e = (tms - w.t) / 420;
      if (e < 0 || e > 1) { w.p.setAttribute("opacity", 0); return; }
      w.p.setAttribute("opacity", (e < 0.85 ? 1 : (1 - e) / 0.15).toFixed(2));
      w.p.setAttribute("stroke-dashoffset", (34 - e * (w.L + 34)).toFixed(1));
      if (e > 0.75) anyLed = 1;
    });
    S.leds.forEach(function (l, k) {
      var e = (tms - S.wires[k].t) / 420;
      var on = e > 0.8 && e < 1.6 ? 1 - (e - 0.8) / 0.8 : 0;
      l.setAttribute("opacity", (0.45 + 0.55 * on).toFixed(2));
    });
  }

  function init() {
    if (!build()) return;
    requestAnimationFrame(tick);
  }
  window.Ctrls = { press: press };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
