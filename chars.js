/* Meninas vs Meninos — personagens animados (WebGL, malha com ossos) */
(function () {
  "use strict";
  var W_ = 1080, H_ = 600, FEET = 544;
  function segDist(px, py, a, b) { var dx = b[0] - a[0], dy = b[1] - a[1]; var t = ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy); t = Math.max(0, Math.min(1, t)); return Math.hypot(a[0] + t * dx - px, a[1] + t * dy - py); }
  function mul(m, n) { return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]; }
  function rotAbout(px, py, deg, tx, ty, sx, sy) { var r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); var m = [1, 0, 0, 1, -px, -py]; m = mul([sx, 0, 0, sy, 0, 0], m); m = mul([c, s, -s, c, 0, 0], m); return mul([1, 0, 0, 1, px + tx, py + ty], m); }
  function ap(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
  function ease(t) { return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function back(t) { var c1 = 2.2, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
  function cl(t) { return Math.max(0, Math.min(1, t)); }
  function clone(p) { return JSON.parse(JSON.stringify(p)); }
  function mixP(a, b, t) { var o = clone(a); for (var k in b) { if (typeof b[k] === "object") { o[k] = o[k] || {}; for (var q in b[k]) { var av = (a[k] && a[k][q] !== undefined) ? a[k][q] : (q[0] === "s" ? 1 : 0); o[k][q] = av + (b[k][q] - av) * t; } } else o[k] = (a[k] || 0) + (b[k] - (a[k] || 0)) * t; } return o; }

  // ---------- GL ----------
  var gl, pr, U = {}, al, ul;
  var VS = "attribute vec2 a;attribute vec2 u;varying vec2 v;uniform vec2 R;void main(){v=u;vec2 c=a/R*2.0-1.0;gl_Position=vec4(c.x,-c.y,0,1);}";
  var FS = "precision mediump float;varying vec2 v;uniform sampler2D N,H,A;uniform float h,an,O;uniform vec2 F,FR;void main(){vec4 n=texture2D(N,v),hh=texture2D(H,v),aa=texture2D(A,v);float m=1.0-smoothstep(0.55,1.0,length((v-F)/FR));vec4 c=mix(n,hh,h*m);c=mix(c,aa,an*m);gl_FragColor=c*O;}";
  function glInit(cv) {
    gl = cv.getContext("webgl", { premultipliedAlpha: true, antialias: true, alpha: true });
    if (!gl) return false;
    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }
    pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    gl.useProgram(pr);
    ["R", "N", "H", "A", "h", "an", "O", "F", "FR"].forEach(function (n) { U[n] = gl.getUniformLocation(pr, n); });
    gl.uniform2f(U.R, W_, H_); gl.uniform1i(U.N, 0); gl.uniform1i(U.H, 1); gl.uniform1i(U.A, 2);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    al = gl.getAttribLocation(pr, "a"); ul = gl.getAttribLocation(pr, "u");
    return true;
  }
  function mkTex(img) {
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function makeRig(o) {
    var GX = 50, GY = 54, verts = [], uvs = [], wts = [], names = Object.keys(o.bones).filter(function (n) { return o.bones[n].seg; });
    for (var j = 0; j <= GY; j++) for (var i = 0; i <= GX; i++) {
      var x = i / GX * o.W, y = j / GY * o.H; verts.push([x, y]); uvs.push(i / GX, j / GY);
      var w = {}, s = 0;
      names.forEach(function (n) {
        var b = o.bones[n], d = segDist(x, y, b.seg[0], b.seg[1]);
        (b.extra || []).forEach(function (e) { d = Math.min(d, segDist(x, y, e[0], e[1])); });
        if (o.penal) d = o.penal(n, x, y, d);
        var v = 1 / Math.pow(d + 6, 5); w[n] = v; s += v;
      });
      var ww = [];
      for (var n in w) { var q = w[n] / s; if (q > 1e-3) ww.push(n, q); }
      wts.push(ww);
    }
    var idx = []; for (j = 0; j < GY; j++) for (i = 0; i < GX; i++) { var a = j * (GX + 1) + i, b2 = a + 1, c = a + GX + 1, d2 = c + 1; idx.push(a, b2, c, b2, d2, c); }
    var pb = gl.createBuffer(), ub = gl.createBuffer(), ib = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, ub); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uvs), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    var out = new Float32Array(verts.length * 2);
    function world(p) {
      var W = {};
      o.order.forEach(function (n) {
        var b = o.bones[n], q = p[n] || 0, local;
        if (typeof q === "object") local = rotAbout(b.p[0], b.p[1], q.r || 0, q.x || 0, q.y || 0, q.sx || 1, q.sy || 1);
        else local = rotAbout(b.p[0], b.p[1], q, 0, 0, 1, 1);
        W[n] = b.parent ? mul(W[b.parent], local) : local;
      });
      return W;
    }
    return {
      o: o,
      draw: function (p, pl, alpha) {
        var W = world(p);
        if (alpha <= 0.004) return W;
        for (var k = 0; k < verts.length; k++) {
          var x = verts[k][0], y = verts[k][1], w = wts[k], X = 0, Y = 0;
          for (var i = 0; i < w.length; i += 2) { var m = W[w[i]], q = w[i + 1]; X += q * (m[0] * x + m[2] * y + m[4]); Y += q * (m[1] * x + m[3] * y + m[5]); }
          out[2 * k] = pl.ox + X * pl.s; out[2 * k + 1] = pl.oy + Y * pl.s;
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, out, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, ub); gl.enableVertexAttribArray(ul); gl.vertexAttribPointer(ul, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, o.tex.N);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, o.tex.H || o.tex.N);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, o.tex.A || o.tex.N);
        gl.uniform1f(U.h, o.tex.H ? (p.happy || 0) : 0); gl.uniform1f(U.an, o.tex.A ? (p.angry || 0) : 0); gl.uniform1f(U.O, alpha);
        var f = o.face || [0, 0]; gl.uniform2f(U.F, f[0] / o.W, f[1] / o.H); gl.uniform2f(U.FR, 0.13, 0.12);
        gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
        return W;
      }
    };
  }

  // ---------- definições dos personagens ----------
  var DEF = {
    G: {
      dir: 1, s: 360 / 642,
      push: { img: "girl_push.png", happy: "girl_happy.webp", angry: "girl_angry.webp", W: 611, H: 642, face: [440, 140],
        order: ["root", "torso", "head", "uArm", "fArm", "thighF", "shinF", "thighB", "shinB"],
        bones: { root: { p: [320, 392] }, torso: { p: [320, 392], parent: "root", seg: [[320, 392], [398, 195]] },
          head: { p: [398, 192], parent: "torso", seg: [[398, 192], [395, 70]], extra: [[[330, 90], [470, 150]], [[420, 175], [465, 190]]] },
          uArm: { p: [372, 214], parent: "torso", seg: [[385, 214], [478, 222]] }, fArm: { p: [478, 222], parent: "uArm", seg: [[478, 222], [605, 205]] },
          thighF: { p: [352, 402], parent: "root", seg: [[352, 402], [478, 432]] }, shinF: { p: [478, 432], parent: "thighF", seg: [[478, 432], [470, 630]] },
          thighB: { p: [292, 402], parent: "root", seg: [[292, 402], [190, 482]] }, shinB: { p: [190, 482], parent: "thighB", seg: [[190, 482], [30, 620]] } },
        penal: function (n, x, y, d) { if ((n === "uArm" || n === "fArm") && y < 200 && x < 500) d *= 3; if (n === "head" && x > 520) d *= 4; if (n === "uArm" && y > 248) d *= 2.2; return d; } },
      kick: { img: "girl_kick.webp", W: 569, H: 600, tip: [560, 250],
        order: ["root", "torso", "head", "guard", "thighK", "shinK", "thighS", "shinS"],
        bones: { root: { p: [215, 345] }, torso: { p: [215, 345], parent: "root", seg: [[215, 345], [175, 185]], extra: [[[120, 260], [210, 300]]] },
          head: { p: [172, 180], parent: "torso", seg: [[172, 180], [140, 60]], extra: [[[40, 90], [225, 80]]] },
          guard: { p: [200, 195], parent: "torso", seg: [[215, 200], [255, 150]], extra: [[[110, 240], [190, 210]]] },
          thighK: { p: [262, 330], parent: "root", seg: [[270, 325], [395, 282]] }, shinK: { p: [395, 282], parent: "thighK", seg: [[395, 282], [570, 250]] },
          thighS: { p: [200, 372], parent: "root", seg: [[200, 372], [195, 460]] }, shinS: { p: [195, 460], parent: "thighS", seg: [[195, 460], [195, 600]] } },
        penal: function (n, x, y, d) { if (n === "guard" && y < 140) d *= 2; if (n === "thighK" && x < 235) d *= 2.5; return d; } },
      punch: { img: "girl_punch.webp", W: 572, H: 600, tip: [568, 212],
        order: ["root", "torso", "head", "arm", "guard", "legs"],
        bones: { root: { p: [300, 370] }, torso: { p: [300, 370], parent: "root", seg: [[300, 370], [330, 200]] },
          head: { p: [350, 185], parent: "torso", seg: [[350, 185], [380, 50]], extra: [[[270, 60], [470, 90]]] },
          arm: { p: [315, 205], parent: "torso", seg: [[330, 207], [420, 212]], extra: [[[420, 212], [572, 212]]] },
          guard: { p: [335, 255], parent: "torso", seg: [[345, 260], [375, 305]] },
          legs: { p: [300, 380], parent: "root", seg: [[330, 390], [440, 560]], extra: [[[270, 390], [60, 540]]] } },
        penal: function (n, x, y, d) { if (n === "arm" && y < 185) d *= 3; return d; } }
    },
    B: {
      dir: -1, s: 360 / 677,
      push: { img: "boy_push.png", happy: "boy_happy.webp", angry: "boy_angry.webp", W: 642, H: 677, face: [160, 150],
        order: ["root", "torso", "head", "uArm", "fArm", "thighF", "shinF", "thighB", "shinB"],
        bones: { root: { p: [300, 420] }, torso: { p: [300, 420], parent: "root", seg: [[300, 420], [240, 225]] },
          head: { p: [225, 210], parent: "torso", seg: [[225, 210], [200, 60]], extra: [[[110, 70], [300, 60]], [[170, 200], [135, 190]]] },
          uArm: { p: [255, 238], parent: "torso", seg: [[250, 240], [150, 255]] }, fArm: { p: [150, 255], parent: "uArm", seg: [[150, 255], [15, 235]] },
          thighF: { p: [265, 430], parent: "root", seg: [[265, 430], [170, 470]] }, shinF: { p: [170, 470], parent: "thighF", seg: [[170, 470], [190, 640]] },
          thighB: { p: [340, 430], parent: "root", seg: [[340, 430], [430, 520]] }, shinB: { p: [430, 520], parent: "thighB", seg: [[430, 520], [600, 640]] } },
        penal: function (n, x, y, d) { if ((n === "uArm" || n === "fArm") && y < 222 && x > 60) d *= 3; if (n === "head" && y > 228) d *= 3; if (n === "uArm" && y > 285) d *= 2.2; return d; } },
      kick: { img: "boy_kick.webp", W: 452, H: 600, tip: [8, 230],
        order: ["root", "torso", "head", "guard", "thighK", "shinK", "thighS", "shinS"],
        bones: { root: { p: [310, 320] }, torso: { p: [310, 320], parent: "root", seg: [[310, 320], [360, 180]], extra: [[[400, 260], [340, 300]]] },
          head: { p: [365, 165], parent: "torso", seg: [[365, 165], [390, 30]], extra: [[[300, 40], [450, 40]]] },
          guard: { p: [340, 185], parent: "torso", seg: [[330, 180], [270, 140]], extra: [[[390, 205], [360, 240]]] },
          thighK: { p: [292, 302], parent: "root", seg: [[290, 300], [150, 265]] }, shinK: { p: [150, 265], parent: "thighK", seg: [[150, 265], [5, 230]] },
          thighS: { p: [320, 335], parent: "root", seg: [[320, 335], [310, 440]] }, shinS: { p: [310, 440], parent: "thighS", seg: [[310, 440], [330, 590]] } },
        penal: function (n, x, y, d) { if (n === "guard" && y < 120) d *= 2; if (n === "thighK" && x > 285) d *= 2.5; return d; } },
      punch: { img: "boy_punch.webp", W: 569, H: 600, tip: [4, 215],
        order: ["root", "torso", "head", "arm", "guard", "legs"],
        bones: { root: { p: [240, 375] }, torso: { p: [240, 375], parent: "root", seg: [[240, 375], [205, 200]] },
          head: { p: [190, 185], parent: "torso", seg: [[190, 185], [150, 40]], extra: [[[90, 40], [250, 40]]] },
          arm: { p: [232, 215], parent: "torso", seg: [[225, 215], [130, 215]], extra: [[[130, 215], [0, 215]]] },
          guard: { p: [205, 280], parent: "torso", seg: [[205, 280], [180, 305]] },
          legs: { p: [240, 385], parent: "root", seg: [[200, 390], [120, 560]], extra: [[[280, 390], [510, 560]]] } },
        penal: function (n, x, y, d) { if (n === "arm" && y < 185) d *= 3; return d; } }
    }
  };

  // posicionamento de cada imagem em função de X (linha central)
  function place(team, kind, X) {
    var D = DEF[team], s = D.s;
    if (team === "G") {
      var pox = X - 611 * s;
      if (kind === "push") return { s: s, ox: pox, oy: FEET - 642 * s };
      if (kind === "kick") return { s: s, ox: pox + 105 * s, oy: FEET - 598 * s };
      return { s: s, ox: X - 578 * s, oy: FEET - 598 * s };
    } else {
      if (kind === "push") return { s: s, ox: X, oy: FEET - 677 * s };
      if (kind === "kick") return { s: s, ox: X - 10 * s, oy: FEET - 596 * s };
      return { s: s, ox: X + 4 * s, oy: FEET - 598 * s };
    }
  }

  // ---------- poses (escritas para a menina; o menino é espelhado) ----------
  function flip(p, dir) {
    if (dir === 1) return p;
    var o = {};
    for (var k in p) {
      var v = p[k];
      if (k === "happy" || k === "angry") o[k] = v;
      else if (typeof v === "object") { o[k] = {}; for (var q in v) o[k][q] = (q === "r" || q === "x") ? -v[q] : v[q]; }
      else o[k] = -v;
    }
    return o;
  }
  function idle(t, ph) {
    var s = Math.sin((t + ph) * 2 * Math.PI / 1.6);
    return { root: { y: s * 4, sy: 1 + s * .008 }, torso: s * 1.2, head: -s * 1.5, uArm: { r: s * 1.5 }, fArm: -s * 1.5, thighF: -s, shinF: s, thighB: s * .8, shinB: -s * .8 };
  }
  function pushing(t, ph) {
    var p = idle(t, ph), c = ((t + ph) % 0.9) / 0.9, k;
    if (c < .35) k = -ease(c / .35); else if (c < .55) k = -1 + 2.2 * ease((c - .35) / .2); else k = 1.2 * (1 - ease((c - .55) / .45));
    p.uArm = { r: p.uArm.r - k * 4, x: k * 30 }; p.fArm += k < 0 ? k * 22 : -k * 6; p.torso += k * 6; p.root.x = k * 12; p.head += -k * 3; p.thighF += -k * 3; p.thighB += k * 3;
    return p;
  }
  function winPose(t) {
    var p = idle(t, 0), s = Math.abs(Math.sin(t * Math.PI / 0.5));
    p.root.y = -s * 40; p.root.sy = 1 - (1 - s) * .03; p.root.sx = 1 + (1 - s) * .02;
    p.uArm = { r: -38 - 8 * Math.sin(t * 9), x: -10 }; p.fArm += -34 + 10 * Math.sin(t * 9);
    p.torso += -8; p.head += -8 + 5 * Math.sin(t * 4.5); p.thighF += -8 * s; p.shinF += 12 * s;
    return p;
  }
  function losePose(t) {
    var p = idle(t, 0), sh = Math.sin(t * 38) * (.6 + .4 * Math.sin(t * 3));
    p.root.x = -30 + sh * 5; p.root.r = -3; p.torso += -10; p.head += 8 + sh * 2; p.uArm = { r: 6, x: -22 }; p.fArm += 22;
    p.thighF += 10; p.shinF += -6; p.thighB += -6;
    return p;
  }
  function kickPose(t, ext) {
    var s = Math.sin(t * 2 * Math.PI / 0.9), ch = 1 - ext;
    return { root: { y: s * 3 + ch * 10, r: ch * 3 }, torso: ch * 8 - (1 - ch) * 3 + s, head: -ch * 4 + s, guard: { r: s * 2 - ch * 6 }, thighK: ch * 38, shinK: ch * 92, thighS: -ch * 4, shinS: ch * 6 };
  }
  function punchPose(t, ext) {
    var ch = 1 - ext, s = Math.sin(t * 7);
    return { root: { x: -12 * ch, y: s * 2 }, torso: 5 * ch - 2 * ext, head: -2 * ch, arm: { x: -85 * ch, r: 4 * ch }, guard: { r: s * 2 }, legs: 0 };
  }

  // ---------- estado ----------
  var C = {}, rigs = {}, fxc, fxx, ready = false, clockT0 = performance.now();
  var view = { pos: 50, target: 50 }, winner = null, winT = 0, hooks = {};
  function now() { return (performance.now() - clockT0) / 1000; }
  function mkChar(team) { return { team: team, dir: DEF[team].dir, push: 0, lastPush: -9, act: null, q: [], recoil: -9, h: 1, a: 0, ph: team === "G" ? 0 : 0.45, hit: false }; }

  var FX = [];
  function addFx(o) { o.t = now(); FX.push(o); if (FX.length > 40) FX.shift(); }

  function impact(c, kind, x, y) {
    var other = C[c.team === "G" ? "B" : "G"];
    other.recoil = now(); other.recoilK = kind === "kick" ? 1 : .6;
    var words = kind === "kick" ? ["POW!", "BOOM!", "KAPOW!"] : ["POW!", "BAM!", "PAH!", "TUM!"];
    addFx({ type: "boom", x: x, y: y, big: kind === "kick", word: words[Math.floor(Math.random() * words.length)], dir: c.dir });
    if (hooks.impact) { try { hooks.impact(c.team, kind); } catch (e) {} }
  }

  function frameChar(c, t, X, alphaMul, drawList) {
    var D = DEF[c.team], R = rigs[c.team], dir = c.dir;
    var tgtPush = (t - c.lastPush < 1.0) ? 1 : 0;
    c.push += (tgtPush - c.push) * 0.12;
    var base;
    if (winner) {
      base = winner === c.team ? winPose(t - winT) : losePose(t - winT);
    } else {
      base = mixP(idle(t, c.ph), pushing(t, c.ph), c.push);
      var rk = t - c.recoil;
      if (rk >= 0 && rk < .4) { var e = Math.sin(cl(rk / .4) * Math.PI) * (c.recoilK || 1); base.root.x = (base.root.x || 0) - 26 * e; base.torso -= 8 * e; base.head += 6 * e; }
    }
    base.happy = c.h; base.angry = c.a;
    var pPush = place(c.team, "push", X);

    // ação em andamento
    if (!c.act && c.q.length && !winner) { c.act = { type: c.q.shift(), t0: t, hit: false }; if (hooks.whoosh) { try { hooks.whoosh(c.team, c.act.type === "kick"); } catch (e) {} } }
    var A = c.act;
    if (A && winner) { c.act = null; A = null; }
    if (!A) { drawList.push(function () { R.push.draw(flip(base, dir), pPush, alphaMul); }); return; }
    var lt = t - A.t0;
    if (A.type === "punch") {
      var ext = lt < .08 ? 0 : lt < .18 ? back(cl((lt - .08) / .1)) : lt < .32 ? 1 : 1 - ease(cl((lt - .32) / .1));
      var aIn = cl(lt / .07), aOut = 1 - cl((lt - .42) / .08), a = Math.min(aIn, aOut);
      var pp = punchPose(t, ext); pp.happy = 0; pp.angry = 0;
      var pl = place(c.team, "punch", X);
      drawList.push(function () {
        if (a < 1) R.push.draw(flip(base, dir), pPush, alphaMul * (1 - a));
        var W = R.punch.draw(flip(pp, dir), pl, alphaMul * a);
        if (!A.hit && lt >= .16) { A.hit = true; var f = ap(W.arm, D.punch.tip[0], D.punch.tip[1]); impact(c, "punch", pl.ox + f[0] * pl.s, pl.oy + f[1] * pl.s); }
      });
      if (lt > .5) c.act = null;
    } else {
      // chute: solta (0-.25) | entra pose chute (.3-.38) | dobra joelho | estica (.4-.52) | segura | recolhe | volta
      var rel = ease(cl(lt / .25)), bIn = ease(cl((lt - .3) / .08)), bOut = ease(cl((lt - 1.2) / .08));
      var pb = clone(base);
      pb.uArm = { r: (base.uArm.r || 0) + 18 * rel, x: -30 * rel }; pb.fArm = (base.fArm || 0) - 40 * rel; pb.torso -= 9 * rel; pb.root.y = (pb.root.y || 0) + 14 * rel; pb.root.x = (pb.root.x || 0) - 16 * rel; pb.head += 4 * rel; pb.angry = Math.max(c.a, rel);
      if (lt > 1.28) { var r2 = ease(cl((lt - 1.28) / .35)); pb = mixP(pb, base, r2); }
      var ex = lt < .4 ? 0 : lt < .52 ? back(cl((lt - .4) / .12)) : lt < .95 ? 1 : 1 - ease(cl((lt - .95) / .25));
      var kp = kickPose(t, ex);
      if (lt > .52 && lt < .95) kp.shinK += Math.sin(lt * 60) * 1.5 * (1 - (lt - .52) / .43);
      var ka = lt < 1.2 ? bIn : 1 - bOut, kl = place(c.team, "kick", X);
      if (!A.dust1 && lt > .3) { A.dust1 = true; addFx({ type: "dust", x: kl.ox + (c.team === "G" ? 200 : 320) * kl.s, y: FEET }); }
      if (!A.dust2 && lt > 1.2) { A.dust2 = true; addFx({ type: "dust", x: kl.ox + (c.team === "G" ? 200 : 320) * kl.s, y: FEET }); }
      drawList.push(function () {
        if (ka < 1) R.push.draw(flip(pb, dir), pPush, alphaMul * (1 - ka));
        var W = R.kick.draw(flip(kp, dir), kl, alphaMul * ka);
        var f = ap(W.shinK, D.kick.tip[0], D.kick.tip[1]), fx = kl.ox + f[0] * kl.s, fy = kl.oy + f[1] * kl.s;
        if (lt > .38 && lt < .6) addStreak(fx, fy, c.dir, 1 - cl((lt - .38) / .22));
        if (!A.hit && lt >= .5) { A.hit = true; impact(c, "kick", fx, fy); }
      });
      if (lt > 1.65) c.act = null;
    }
  }
  var streaks = [];
  function addStreak(x, y, dir, a) { streaks.push([x, y, dir, a]); }

  function drawFx(t) {
    fxx.clearRect(0, 0, W_, H_);
    streaks.forEach(function (s) {
      fxx.save(); fxx.globalAlpha = s[3]; fxx.lineCap = "round";
      for (var i = 0; i < 5; i++) { fxx.strokeStyle = i % 2 ? "#fff" : "#ffe27a"; fxx.lineWidth = 7 - i; fxx.beginPath(); fxx.moveTo(s[0] - s[2] * (25 + i * 18), s[1] - 18 + i * 9); fxx.lineTo(s[0] - s[2] * (160 + i * 18), s[1] + 40 + i * 9); fxx.stroke(); }
      fxx.restore();
    });
    streaks = [];
    FX = FX.filter(function (e) { return t - e.t < 1; });
    FX.forEach(function (e) {
      var a = t - e.t;
      if (e.type === "dust") {
        if (a > .45) return; var k = a / .45; fxx.save(); fxx.globalAlpha = .7 * (1 - k); fxx.fillStyle = "#fff";
        for (var i = 0; i < 7; i++) { fxx.beginPath(); fxx.arc(e.x + (i - 3) * 34 * (1 + k * 1.5), e.y - Math.abs(i - 3) * 4 - k * 18, (16 + i % 3 * 5) * (.6 + k), 0, 7); fxx.fill(); }
        fxx.restore(); return;
      }
      var D = e.big ? .75 : .5; if (a > D) return; var k2 = a / D, R1 = e.big ? 170 : 90, R2 = e.big ? 110 : 60;
      fxx.save();
      fxx.globalAlpha = 1 - k2; fxx.strokeStyle = "#ffe27a"; fxx.lineWidth = (e.big ? 12 : 8) * (1 - k2) + 2; fxx.beginPath(); fxx.arc(e.x, e.y, 12 + k2 * R1, 0, 7); fxx.stroke();
      fxx.strokeStyle = "#fff"; fxx.lineWidth = 5 * (1 - k2) + 1; fxx.beginPath(); fxx.arc(e.x, e.y, 6 + k2 * R2, 0, 7); fxx.stroke();
      var n = e.big ? 12 : 8;
      for (var j = 0; j < n; j++) { var an = j / n * 6.283; fxx.lineWidth = e.big ? 5 : 4; fxx.beginPath(); fxx.moveTo(e.x + Math.cos(an) * (25 + k2 * R2 * .7), e.y + Math.sin(an) * (25 + k2 * R2 * .7)); fxx.lineTo(e.x + Math.cos(an) * (50 + k2 * R1 * .8), e.y + Math.sin(an) * (50 + k2 * R1 * .8)); fxx.stroke(); }
      var sc = a < .1 ? a / .1 * 1.3 : 1.3 - .3 * cl((a - .1) / .2);
      fxx.globalAlpha = a < D * .7 ? 1 : 1 - (a - D * .7) / (D * .3);
      fxx.translate(e.x + e.dir * 30, e.y - (e.big ? 90 : 60)); fxx.rotate(-.12 * e.dir); fxx.scale(sc, sc);
      fxx.font = "900 " + (e.big ? 80 : 54) + "px 'Arial Black', Arial, sans-serif"; fxx.textAlign = "center"; fxx.textBaseline = "middle"; fxx.lineJoin = "round";
      fxx.lineWidth = e.big ? 12 : 9; fxx.strokeStyle = "#2a0f3d"; fxx.strokeText(e.word, 0, 0); fxx.fillStyle = "#ffe27a"; fxx.fillText(e.word, 0, 0);
      fxx.restore();
      if (e.big && a < .15) { fxx.save(); fxx.globalAlpha = .5 * (1 - a / .15); fxx.fillStyle = "#fff"; fxx.fillRect(0, 0, W_, H_); fxx.restore(); }
    });
  }

  var lost = false;
  function frame() {
    if (lost) return;
    try { frameBody(); } catch (e) { console.warn("chars frame", e); }
    requestAnimationFrame(frame);
  }
  function frameBody() {
    var t = now();
    // expressões
    var d = view.target - 50;
    ["G", "B"].forEach(function (tm) {
      var c = C[tm], th, ta;
      if (winner) { th = winner === tm ? 1 : 0; ta = winner === tm ? 0 : 1; }
      else if (Math.abs(d) < 2.5) { th = 1; ta = 0; }
      else { var lead = d > 0 ? "G" : "B"; th = lead === tm ? 1 : 0; ta = lead === tm ? 0 : 1; }
      c.h += (th - c.h) * .1; c.a += (ta - c.a) * .1;
    });
    view.pos += (view.target - view.pos) * 0.18;
    gl.viewport(0, 0, W_, H_); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    var list = [];
    if (winner) {
      var k = ease(cl((t - winT) / .6));
      var gx = 540 + 171, bx = 540 - 171, line = view.pos * 10.8;
      var X = winner === "G" ? line + (gx - line) * k : line + (bx - line) * k;
      var loserA = 1 - k;
      var L = winner === "G" ? "B" : "G";
      frameChar(C[L], t, view.pos * 10.8, loserA, list);
      frameChar(C[winner], t, X, 1, list);
    } else {
      var X2 = view.pos * 10.8;
      var first = C.B.act ? "G" : "B", second = first === "G" ? "B" : "G";
      frameChar(C[first], t, X2, 1, list);
      frameChar(C[second], t, X2, 1, list);
    }
    list.forEach(function (f) { f(); });
    drawFx(t);
  }

  function loadImg(src) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = src; }); }

  window.Chars = {
    ready: false,
    init: function (glCanvas, fxCanvas, h) {
      hooks = h || {};
      if (!glInit(glCanvas)) return Promise.reject(new Error("sem WebGL"));
      glCanvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); lost = true; ready = false; window.Chars.ready = false; if (hooks.lost) hooks.lost(); });
      fxc = fxCanvas; fxx = fxc.getContext("2d");
      var jobs = [];
      ["G", "B"].forEach(function (tm) {
        var D = DEF[tm];
        ["push", "kick", "punch"].forEach(function (kind) {
          var o = D[kind], srcs = [o.img]; if (o.happy) srcs.push(o.happy, o.angry);
          jobs.push(Promise.all(srcs.map(loadImg)).then(function (ims) {
            o.tex = { N: mkTex(ims[0]) }; if (ims[1]) { o.tex.H = mkTex(ims[1]); o.tex.A = mkTex(ims[2]); }
            rigs[tm] = rigs[tm] || {}; rigs[tm][kind] = makeRig(o);
          }));
        });
      });
      return Promise.all(jobs).then(function () {
        C.G = mkChar("G"); C.B = mkChar("B"); ready = true; window.Chars.ready = true; requestAnimationFrame(frame);
      });
    },
    setPos: function (p) { view.target = p; },
    snapPos: function (p) { view.target = p; view.pos = p; },
    pushing: function (tm) { if (ready) C[tm].lastPush = now(); },
    punch: function (tm) { if (!ready || winner) return; var c = C[tm]; if (c.q.length < 2) c.q.push("punch"); },
    kick: function (tm) { if (!ready || winner) return; var c = C[tm]; c.q = c.q.filter(function (x) { return x === "kick"; }); if (c.q.length < 2) c.q.push("kick"); },
    win: function (tm) { if (!ready) return; winner = tm; winT = now(); C.G.q = []; C.B.q = []; C.G.act = C.B.act = null; },
    reset: function () { winner = null; view.pos = view.target = 50; if (C.G) { C.G.q = []; C.B.q = []; C.G.act = C.B.act = null; } }
  };
})();
