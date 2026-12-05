/* Luna vs Bolt · robôs e efeitos de combate (Canvas 2D, leve).
   API usada pelo index.html (mesma interface do motor antigo):
   Chars.init(canvas, hooks) -> Promise · ready · setPos(p) · snapPos(p) · pushing(t)
   Chars.beam(t)  = raio repulsor da palma (comentário)
   Chars.punch(t) = mísseis (presente normal)
   Chars.kick(t)  = chuva de mísseis (presente super)
   Chars.win(t) · Chars.reset()
   Time "G" = Luna (esquerda), "B" = Bolt (direita). */
(function () {
  "use strict";
  var W = 1080, H = 1920;
  var FEET = 1192, DRAW_H = 400, IMG_W = 512, IMG_H = 590, K = DRAW_H / IMG_H, DW = IMG_W * K;
  var BAR_MIN = 360, BAR_MAX = 720, BAR_TOP = 760, BAR_BOT = 1196;
  var ATTACK = 3.0; // segundos de cada ataque na tela
  var MAX_MISSILES = 46, MAX_PARTS = 260, MAX_RINGS = 24;

  var DEF = {
    G: { x0: 2, dir: 1, foot: 579, palm: [482, 137], pod: [150, 100], ph: 0,
         col: { core: "255,244,252", mid: "255,140,214", glow: "255,52,170", hot: "#ff5cc0" },
         img: { idle: "luna_idle.webp", beam: "luna_beam.webp", missile: "luna_missile.webp" } },
    B: { x0: W - 2 - DW, dir: -1, foot: 571, palm: [34, 151], pod: [425, 85], ph: 1.7,
         col: { core: "240,251,255", mid: "140,225,255", glow: "40,160,255", hot: "#38b8ff" },
         img: { idle: "bolt_idle.webp", beam: "bolt_beam.webp", missile: "bolt_missile.webp" } }
  };

  var cv, cx, hooks = {}, ready = false, IM = { G: {}, B: {} };
  var t0 = performance.now(), lastT = 0;
  var view = { pos: 50, target: 50 };
  var bar = { hit: 0, wob: 0, wobV: 0, hitCol: "255,220,150" };
  var R = {}; // estado de cada robô
  var missiles = [], parts = [], rings = [], flares = [];
  var winner = null, winT = 0;

  function now() { return (performance.now() - t0) / 1000; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function cl(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function mkBot(tm) { return { tm: tm, beamT: -99, beamQ: 0, salvoT: -99, salvoLeft: 0, nextShot: 0, rainT: -99, rainEnd: -99, nextRain: 0, push: -99, kick: 0 }; }
  function sfx(name, tm, a) { if (hooks.sfx) try { hooks.sfx(name, tm, a); } catch (e) {} }

  function barX() { return BAR_MIN + (view.pos / 100) * (BAR_MAX - BAR_MIN) + bar.wob; }
  function faceX(tm) { return barX() + (tm === "G" ? -40 : 40); }

  // pose atual e transformação (bob, respiração, servo)
  function botTf(tm, t) {
    var d = DEF[tm], b = R[tm], ph = d.ph;
    var bob = Math.sin(t * 2.3 + ph) * 6 + Math.sin(t * 5.1 + ph) * 1.2;
    var breath = 1 + Math.sin(t * 2.3 + ph + 0.6) * 0.012;
    var sway = Math.sin(t * 1.3 + ph) * 0.9 + Math.sin(t * 9 + ph) * 0.12; // graus
    // quanto a barreira está perto do robô: inclina para trás
    var near = tm === "G" ? cl((50 - view.pos) / 50) : cl((view.pos - 50) / 50);
    var lean = -near * 5 * d.dir;
    var kick = Math.max(0, b.kick - t) * 3; // recuo do disparo
    var dx = -d.dir * (kick * 6);
    if (winner) {
      if (winner === tm) { bob -= Math.abs(Math.sin((t - winT) * 6)) * 26; }
      else { lean -= d.dir * 6; bob += 6; }
    }
    var pose = "idle";
    if (t - b.beamT < ATTACK) pose = "beam";
    else if (b.salvoLeft > 0 || t - b.salvoT < 0.9 || t < b.rainEnd) pose = "missile";
    var top = FEET - d.foot * K + bob;
    return { x0: d.x0 + dx, top: top, rot: (sway + lean) * Math.PI / 180 * d.dir, sy: breath, pose: pose,
             pivotX: d.x0 + dx + DW / 2, pivotY: FEET };
  }
  // ponto da imagem (coords originais 512x590) -> palco
  function pt(tm, tf, px, py) {
    var x = tf.x0 + px * K, y = tf.top + py * K;
    var ddx = x - tf.pivotX, ddy = (y - tf.pivotY) * tf.sy, c = Math.cos(tf.rot), s = Math.sin(tf.rot);
    return [tf.pivotX + ddx * c - ddy * s, tf.pivotY + ddx * s + ddy * c];
  }

  // ---------- efeitos ----------
  function spark(x, y, n, col, spd, life) {
    for (var i = 0; i < n && parts.length < MAX_PARTS; i++) {
      var a = rand(0, Math.PI * 2), v = rand(spd * 0.3, spd);
      parts.push({ k: "s", x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - spd * 0.25, t: now(), life: rand(life * 0.5, life), col: col, w: rand(2, 4.5) });
    }
  }
  function smoke(x, y, n, sz) {
    for (var i = 0; i < n && parts.length < MAX_PARTS; i++)
      parts.push({ k: "m", x: x + rand(-8, 8), y: y + rand(-8, 8), vx: rand(-20, 20), vy: rand(-50, -15), t: now(), life: rand(0.6, 1.2), r: rand(sz * 0.5, sz) });
  }
  function ring(x, y, col, r1, life, w) { if (rings.length >= MAX_RINGS) rings.shift(); rings.push({ x: x, y: y, col: col, r1: r1, t: now(), life: life, w: w || 6 }); }
  function flare(x, y, col, r, life) { if (flares.length > 20) flares.shift(); flares.push({ x: x, y: y, col: col, r: r, t: now(), life: life }); }
  function hitBarrier(tm, power) {
    var d = DEF[tm];
    bar.hit = Math.min(1.4, bar.hit + 0.35 * power);
    bar.wobV += d.dir * 260 * power;
    bar.hitCol = d.col.mid;
  }
  function explode(tm, x, y, big) {
    var d = DEF[tm];
    flare(x, y, "255,150,40", big ? 170 : 115, big ? 0.55 : 0.4);
    flare(x, y, "255,230,160", big ? 90 : 60, big ? 0.3 : 0.22);
    ring(x, y, "255,236,190", big ? 130 : 80, big ? 0.5 : 0.35, big ? 8 : 5);
    spark(x, y, big ? 16 : 10, "255,200,90", big ? 520 : 380, 0.7);
    spark(x, y, big ? 6 : 4, d.col.mid, 300, 0.5);
    smoke(x, y, big ? 4 : 2, big ? 34 : 24);
    hitBarrier(tm, big ? 0.8 : 0.45);
    sfx("explode", tm, big ? 1 : 0);
    sfx("thud", tm);
    if (hooks.impact) hooks.impact(tm, big ? "kick" : "punch");
  }

  function launchMissile(tm, rain) {
    if (missiles.length >= MAX_MISSILES) return;
    var t = now(), d = DEF[tm], tf = botTf(tm, t), m;
    if (!rain) {
      var p = pt(tm, tf, d.pod[0], d.pod[1]);
      var ty = rand(BAR_TOP + 40, BAR_BOT - 40);
      m = { tm: tm, rain: false, t: t, dur: rand(0.6, 0.85), x0: p[0], y0: p[1], cx: p[0] + d.dir * rand(60, 170), cy: p[1] - rand(160, 300), ty: ty, x: p[0], y: p[1], ang: 0, trail: 0 };
      flare(p[0], p[1], "255,240,200", 40, 0.12);
      spark(p[0], p[1], 4, "255,220,140", 200, 0.25);
      smoke(p[0], p[1], 1, 20);
      sfx("launch", tm);
    } else {
      var bx = barX();
      var sx = bx + rand(-200, 200) - d.dir * 120, sy = rand(300, 460);
      var ex = bx + rand(-70, 70), ey = rand(BAR_TOP + 30, BAR_BOT - 20);
      m = { tm: tm, rain: true, t: t, dur: rand(0.55, 0.8), x0: sx, y0: sy, ex: ex, ey: ey, x: sx, y: sy, ang: 0, trail: 0 };
      if (Math.random() < 0.35) sfx("whistle", tm);
    }
    missiles.push(m);
  }

  function stepMissiles(t, dt) {
    for (var i = missiles.length - 1; i >= 0; i--) {
      var m = missiles[i], u = (t - m.t) / m.dur, px = m.x, py = m.y;
      if (u >= 1) {
        missiles.splice(i, 1);
        explode(m.tm, m.rain ? m.ex : faceX(m.tm), m.rain ? m.ey : m.ty, m.rain);
        continue;
      }
      if (!m.rain) {
        var tx = faceX(m.tm), e = u * u * (3 - 2 * u) * 0.35 + u * 0.65, a = 1 - e;
        m.x = a * a * m.x0 + 2 * a * e * m.cx + e * e * tx;
        m.y = a * a * m.y0 + 2 * a * e * m.cy + e * e * m.ty;
      } else {
        var ee = u * u;
        m.x = m.x0 + (m.ex - m.x0) * ee; m.y = m.y0 + (m.ey - m.y0) * ee;
      }
      m.ang = Math.atan2(m.y - py, m.x - px);
      m.trail += dt;
      if (m.trail > 0.035 && parts.length < MAX_PARTS - 20) { m.trail = 0; parts.push({ k: "m", x: m.x, y: m.y, vx: rand(-10, 10), vy: rand(-20, 0), t: t, life: 0.6, r: rand(9, 15) }); }
    }
  }

  // ---------- desenho ----------
  function drawBg(t) {
    var bx = barX();
    // território de cada time no chão
    var g = cx.createLinearGradient(0, 0, bx, 0);
    g.addColorStop(0, "rgba(255,40,170,0.0)"); g.addColorStop(1, "rgba(255,40,170,0.22)");
    cx.fillStyle = g; cx.fillRect(0, 1080, bx, 140);
    g = cx.createLinearGradient(bx, 0, W, 0);
    g.addColorStop(0, "rgba(30,160,255,0.22)"); g.addColorStop(1, "rgba(30,160,255,0.0)");
    cx.fillStyle = g; cx.fillRect(bx, 1080, W - bx, 140);
    var v = cx.createLinearGradient(0, 1080, 0, 1220);
    v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(0.75, "rgba(0,0,0,1)"); v.addColorStop(1, "rgba(0,0,0,0)");
    cx.globalCompositeOperation = "destination-in"; cx.fillStyle = v; cx.fillRect(0, 1080, W, 140);
    cx.globalCompositeOperation = "source-over";
  }

  function drawBarrier(t) {
    var bx = barX(), top = BAR_TOP, bot = BAR_BOT, h = bot - top, hit = bar.hit;
    cx.save();
    // brilho no chão
    var fg = cx.createRadialGradient(bx, bot - 6, 4, bx, bot - 6, 150);
    fg.addColorStop(0, "rgba(255,180,70," + (0.55 + hit * 0.3) + ")"); fg.addColorStop(1, "rgba(255,120,30,0)");
    cx.fillStyle = fg; cx.fillRect(bx - 160, bot - 60, 320, 80);
    // campo de energia
    cx.globalCompositeOperation = "lighter";
    var fl = 0.75 + Math.sin(t * 31) * 0.08 + Math.sin(t * 13) * 0.07;
    var eg = cx.createLinearGradient(bx - 34, 0, bx + 34, 0);
    var hc = bar.hitCol;
    eg.addColorStop(0, "rgba(255,120,20,0)");
    eg.addColorStop(0.3, "rgba(255,150,40," + (0.35 * fl + hit * 0.2) + ")");
    eg.addColorStop(0.5, "rgba(255,236,190," + (0.75 * fl + hit * 0.25) + ")");
    eg.addColorStop(0.7, "rgba(255,150,40," + (0.35 * fl + hit * 0.2) + ")");
    eg.addColorStop(1, "rgba(255,120,20,0)");
    cx.fillStyle = eg; cx.fillRect(bx - 34, top + 18, 68, h - 36);
    if (hit > 0.05) {
      var hg = cx.createLinearGradient(bx - 60, 0, bx + 60, 0);
      hg.addColorStop(0, "rgba(" + hc + ",0)"); hg.addColorStop(0.5, "rgba(" + hc + "," + Math.min(0.7, hit * 0.5) + ")"); hg.addColorStop(1, "rgba(" + hc + ",0)");
      cx.fillStyle = hg; cx.fillRect(bx - 60, top + 18, 120, h - 36);
    }
    // linhas de varredura
    cx.fillStyle = "rgba(255,240,210,0.35)";
    for (var i = 0; i < 9; i++) { var yy = top + 20 + ((t * 120 + i * h / 9) % (h - 40)); cx.fillRect(bx - 26, yy, 52, 2); }
    cx.globalCompositeOperation = "source-over";
    // pilares de aço
    function post(x) {
      var pg = cx.createLinearGradient(x - 9, 0, x + 9, 0);
      pg.addColorStop(0, "#2a2c33"); pg.addColorStop(0.45, "#9aa0ab"); pg.addColorStop(0.55, "#c9ced6"); pg.addColorStop(1, "#33363e");
      cx.fillStyle = pg; cx.fillRect(x - 9, top, 18, h);
      cx.fillStyle = "rgba(0,0,0,0.45)";
      for (var r = top + 30; r < bot - 20; r += 60) { cx.beginPath(); cx.arc(x, r, 2.6, 0, 6.283); cx.fill(); }
    }
    post(bx - 40); post(bx + 40);
    // travessas com faixas de alerta
    function beam(y) {
      cx.save(); cx.beginPath(); cx.rect(bx - 54, y, 108, 20); cx.clip();
      cx.fillStyle = "#ffb400"; cx.fillRect(bx - 54, y, 108, 20);
      cx.fillStyle = "#1b1b1f";
      for (var s = -60; s < 120; s += 22) { cx.beginPath(); cx.moveTo(bx - 54 + s, y + 20); cx.lineTo(bx - 54 + s + 11, y + 20); cx.lineTo(bx - 54 + s + 31, y); cx.lineTo(bx - 54 + s + 20, y); cx.closePath(); cx.fill(); }
      cx.restore();
      cx.strokeStyle = "rgba(0,0,0,0.6)"; cx.lineWidth = 2; cx.strokeRect(bx - 54, y, 108, 20);
    }
    beam(top - 4); beam(bot - 26);
    // lâmpadas
    var on = (Math.sin(t * 6) > 0) ? 1 : 0.35;
    cx.globalCompositeOperation = "lighter";
    [bx - 40, bx + 40].forEach(function (x) {
      var lg = cx.createRadialGradient(x, top - 14, 1, x, top - 14, 22);
      lg.addColorStop(0, "rgba(255,90,40," + on + ")"); lg.addColorStop(1, "rgba(255,60,20,0)");
      cx.fillStyle = lg; cx.fillRect(x - 22, top - 36, 44, 44);
    });
    cx.restore();
  }

  function drawBot(tm, t) {
    var d = DEF[tm], tf = botTf(tm, t), im = IM[tm][tf.pose] || IM[tm].idle;
    cx.save();
    cx.translate(tf.pivotX, tf.pivotY); cx.rotate(tf.rot); cx.scale(1, tf.sy); cx.translate(-tf.pivotX, -tf.pivotY);
    if (winner && winner !== tm) cx.globalAlpha = 0.85;
    cx.drawImage(im, tf.x0, tf.top, DW, DRAW_H);
    cx.restore();
    // brilho do visor (olhos) piscando de leve
    return tf;
  }

  function drawBeam(tm, t, tf) {
    var b = R[tm], d = DEF[tm], c = d.col, u = t - b.beamT;
    if (u < 0 || u > ATTACK) return;
    var p = pt(tm, tf, d.palm[0], d.palm[1]), px = p[0] + d.dir * 6, py = p[1];
    var CH = 0.55, END = ATTACK - 0.3;
    cx.save(); cx.globalCompositeOperation = "lighter";
    // carga na palma
    var cr = u < CH ? 6 + 26 * (u / CH) : 30 + Math.sin(t * 40) * 3;
    var fade = u > END ? 1 - (u - END) / 0.3 : 1;
    var g = cx.createRadialGradient(px, py, 0, px, py, cr * 2.2);
    g.addColorStop(0, "rgba(255,255,255," + fade + ")");
    g.addColorStop(0.25, "rgba(" + c.core + "," + 0.95 * fade + ")");
    g.addColorStop(0.5, "rgba(" + c.glow + "," + 0.55 * fade + ")");
    g.addColorStop(1, "rgba(" + c.glow + ",0)");
    cx.fillStyle = g; cx.beginPath(); cx.arc(px, py, cr * 2.2, 0, 6.283); cx.fill();
    cx.strokeStyle = "rgba(" + c.mid + "," + 0.85 * fade + ")"; cx.lineWidth = 3;
    cx.beginPath(); cx.arc(px, py, cr * 0.9, 0, 6.283); cx.stroke();
    if (u >= CH) {
      var ex = faceX(tm) + d.dir * 6, w = (u < CH + 0.12 ? (u - CH) / 0.12 : 1) * fade;
      var len = ex - px;
      // feixe em camadas: brilho externo, meio, núcleo branco
      var pul = 1 + Math.sin(t * 50) * 0.06;
      [[52, c.glow, 0.28], [32, c.glow, 0.5], [20, c.mid, 0.8], [9, "255,255,255", 1]].forEach(function (L) {
        cx.strokeStyle = "rgba(" + L[1] + "," + L[2] * w + ")";
        cx.lineWidth = L[0] * pul * (0.6 + 0.4 * w); cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(px, py); cx.lineTo(ex, py); cx.stroke();
      });
      // pulsos correndo pelo feixe
      for (var k = 0; k < 4; k++) {
        var f = ((t * 2.4 + k / 4) % 1), qx = px + len * f;
        var pg = cx.createRadialGradient(qx, py, 0, qx, py, 22);
        pg.addColorStop(0, "rgba(255,255,255," + 0.8 * w + ")"); pg.addColorStop(1, "rgba(" + c.glow + ",0)");
        cx.fillStyle = pg; cx.fillRect(qx - 22, py - 22, 44, 44);
      }
      // clarão de impacto na barreira
      var fr = 70 + Math.sin(t * 37) * 10;
      var ig = cx.createRadialGradient(ex, py, 0, ex, py, fr);
      ig.addColorStop(0, "rgba(255,255,255," + w + ")"); ig.addColorStop(0.3, "rgba(" + c.core + "," + 0.8 * w + ")");
      ig.addColorStop(0.6, "rgba(" + c.glow + "," + 0.4 * w + ")"); ig.addColorStop(1, "rgba(" + c.glow + ",0)");
      cx.fillStyle = ig; cx.beginPath(); cx.arc(ex, py, fr, 0, 6.283); cx.fill();
      if (!b.firedRing) { b.firedRing = true; ring(px, py, c.mid, 70, 0.4, 7); ring(ex, py, c.core, 110, 0.5, 6); sfx("blast", tm); b.kick = t + 0.25; }
      if (Math.random() < 0.6 && u < END) spark(ex, py + rand(-14, 14), 2, Math.random() < 0.5 ? c.mid : "255,240,220", 360, 0.45);
      if (u < END && (!b.lastHit || t - b.lastHit > 0.35)) { b.lastHit = t; hitBarrier(tm, 0.25); }
    }
    cx.restore();
  }

  function drawMissiles(t) {
    for (var i = 0; i < missiles.length; i++) {
      var m = missiles[i], c = DEF[m.tm].col;
      cx.save(); cx.translate(m.x, m.y); cx.rotate(m.ang);
      var s = m.rain ? 2.1 : 1.7;
      cx.scale(s, s);
      // chama
      cx.globalCompositeOperation = "lighter";
      var fl = 18 + Math.random() * 10;
      var fg = cx.createLinearGradient(-14 - fl, 0, -12, 0);
      fg.addColorStop(0, "rgba(255,90,20,0)"); fg.addColorStop(0.6, "rgba(255,170,60,0.85)"); fg.addColorStop(1, "rgba(255,250,220,1)");
      cx.fillStyle = fg; cx.beginPath(); cx.moveTo(-12, -5); cx.lineTo(-14 - fl, 0); cx.lineTo(-12, 5); cx.closePath(); cx.fill();
      cx.globalCompositeOperation = "source-over";
      // corpo
      cx.fillStyle = "#e9edf2"; cx.beginPath(); cx.moveTo(-13, -5); cx.lineTo(8, -5); cx.lineTo(16, 0); cx.lineTo(8, 5); cx.lineTo(-13, 5); cx.closePath(); cx.fill();
      cx.fillStyle = c.hot; cx.beginPath(); cx.moveTo(6, -5); cx.lineTo(16, 0); cx.lineTo(6, 5); cx.closePath(); cx.fill();
      cx.fillStyle = "#59606b"; cx.beginPath(); cx.moveTo(-13, -5); cx.lineTo(-17, -10); cx.lineTo(-8, -5); cx.closePath(); cx.fill();
      cx.beginPath(); cx.moveTo(-13, 5); cx.lineTo(-17, 10); cx.lineTo(-8, 5); cx.closePath(); cx.fill();
      cx.restore();
    }
  }

  function drawParts(t, dt) {
    cx.save();
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i], u = (t - p.t) / p.life;
      if (u >= 1) { parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.k === "s") {
        p.vy += 900 * dt; p.vx *= 0.985;
        cx.globalCompositeOperation = "lighter";
        cx.strokeStyle = "rgba(" + p.col + "," + (1 - u) + ")"; cx.lineWidth = p.w * (1 - u * 0.5);
        cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); cx.stroke();
      } else {
        cx.globalCompositeOperation = "source-over";
        cx.fillStyle = "rgba(70,62,58," + 0.42 * (1 - u) + ")";
        cx.beginPath(); cx.arc(p.x, p.y, p.r * (1 + u * 1.6), 0, 6.283); cx.fill();
      }
    }
    cx.globalCompositeOperation = "lighter";
    for (i = flares.length - 1; i >= 0; i--) {
      var f = flares[i], v = (t - f.t) / f.life;
      if (v >= 1) { flares.splice(i, 1); continue; }
      var r = f.r * (0.6 + v * 0.6), g = cx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
      g.addColorStop(0, "rgba(255,255,255," + (1 - v) + ")"); g.addColorStop(0.35, "rgba(" + f.col + "," + 0.8 * (1 - v) + ")"); g.addColorStop(1, "rgba(" + f.col + ",0)");
      cx.fillStyle = g; cx.beginPath(); cx.arc(f.x, f.y, r, 0, 6.283); cx.fill();
    }
    for (i = rings.length - 1; i >= 0; i--) {
      var q = rings[i], w = (t - q.t) / q.life;
      if (w >= 1) { rings.splice(i, 1); continue; }
      cx.strokeStyle = "rgba(" + q.col + "," + (1 - w) + ")"; cx.lineWidth = q.w * (1 - w) + 1;
      cx.beginPath(); cx.arc(q.x, q.y, 8 + q.r1 * (1 - Math.pow(1 - w, 3)), 0, 6.283); cx.stroke();
    }
    cx.restore();
  }

  function logic(t, dt) {
    view.pos += (view.target - view.pos) * Math.min(1, dt * 7);
    // mola da barreira
    bar.wobV += (-bar.wob * 220 - bar.wobV * 14) * dt; bar.wob += bar.wobV * dt;
    if (bar.wob > 18) bar.wob = 18; if (bar.wob < -18) bar.wob = -18;
    bar.hit = Math.max(0, bar.hit - dt * 2.2);
    ["G", "B"].forEach(function (tm) {
      var b = R[tm];
      if (t - b.beamT >= ATTACK && b.beamQ > 0 && !winner) { b.beamQ--; startBeam(tm, t); }
      if (b.salvoLeft > 0 && t >= b.nextShot && !winner) { b.salvoLeft--; b.salvoT = t; b.nextShot = t + 0.24; launchMissile(tm, false); if (missiles.length < MAX_MISSILES - 10) setTimeout(function () { if (!winner) launchMissile(tm, false); }, 90); }
      if (t < b.rainEnd && t >= b.nextRain && !winner) { b.nextRain = t + rand(0.09, 0.16); launchMissile(tm, true); }
    });
  }
  function startBeam(tm, t) { var b = R[tm]; b.beamT = t; b.firedRing = false; b.lastHit = 0; sfx("charge", tm); }

  function frame() {
    requestAnimationFrame(frame);
    var t = now(), gap = t - lastT, dt = Math.min(0.05, gap); lastT = t;
    if (gap > 1) { parts.length = 0; flares.length = 0; rings.length = 0; }
    logic(t, dt);
    stepMissiles(t, dt);
    cx.clearRect(0, 0, W, H);
    drawBg(t);
    drawBarrier(t);
    var tfG = drawBot("G", t), tfB = drawBot("B", t);
    drawBeam("G", t, tfG); drawBeam("B", t, tfB);
    drawMissiles(t);
    drawParts(t, dt);
  }

  function loadImg(src) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { no(new Error("img " + src)); }; i.src = src; }); }

  window.Chars = {
    ready: false,
    init: function (canvas, h) {
      hooks = h || {};
      cv = canvas; cx = cv.getContext("2d");
      if (!cx) return Promise.reject(new Error("sem canvas 2D"));
      var jobs = [];
      ["G", "B"].forEach(function (tm) {
        Object.keys(DEF[tm].img).forEach(function (k) { jobs.push(loadImg(DEF[tm].img[k]).then(function (im) { IM[tm][k] = im; })); });
      });
      return Promise.all(jobs).then(function () {
        R.G = mkBot("G"); R.B = mkBot("B"); ready = true; window.Chars.ready = true; lastT = now(); requestAnimationFrame(frame);
      });
    },
    setPos: function (p) { view.target = p; },
    snapPos: function (p) { view.target = p; view.pos = p; },
    pushing: function (tm) { if (ready) R[tm].push = now(); },
    // comentário: raio repulsor (1 ativo + até 1 na fila por robô)
    beam: function (tm) {
      if (!ready || winner) return; var b = R[tm], t = now();
      if (t - b.beamT >= ATTACK) startBeam(tm, t); else if (b.beamQ < 1) b.beamQ++;
    },
    // presente normal: salva de mini mísseis (~3 s)
    punch: function (tm) {
      if (!ready || winner) return; var b = R[tm], t = now();
      if (b.salvoLeft <= 0) b.nextShot = t + 0.15;
      b.salvoLeft = Math.min(16, b.salvoLeft + (b.salvoLeft > 0 ? 3 : 10));
    },
    // presente super: chuva de mísseis sobre a barreira (~3 s, estende até 4,5 s)
    kick: function (tm) {
      if (!ready || winner) return; var b = R[tm], t = now();
      if (t >= b.rainEnd) { b.rainT = t; b.rainEnd = t + ATTACK; b.nextRain = t + 0.2; sfx("siren", tm); }
      else b.rainEnd = Math.min(b.rainT + 4.5, b.rainEnd + 1.2);
      if (b.salvoLeft <= 0) { b.salvoLeft = 4; b.nextShot = t + 0.1; }
    },
    win: function (tm) { if (!ready) return; winner = tm; winT = now(); ["G", "B"].forEach(function (k) { var b = R[k]; b.beamQ = 0; b.salvoLeft = 0; b.rainEnd = -99; b.beamT = -99; }); },
    reset: function () { winner = null; view.pos = view.target = 50; missiles.length = 0; if (R.G) ["G", "B"].forEach(function (k) { var b = R[k]; b.beamQ = 0; b.salvoLeft = 0; b.rainEnd = -99; b.beamT = -99; }); }
  };
})();
