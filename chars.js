/* Luna vs Bolt · robôs e efeitos de combate (Canvas 2D, leve).
   API usada pelo index.html (mesma interface do motor antigo):
   Chars.init(canvas, hooks) -> Promise · ready · setPos(p) · snapPos(p) · pushing(t)
   Chars.beam(t)  = raio repulsor da palma (comentário)
   Chars.punch(t) = mísseis (presente normal)
   Chars.kick(t)  = chuva de mísseis (presente super)
   Chars.point(t) = robô t foi empurrado 100% para fora (voa de volta) · Chars.reset() · Chars.state()
   hooks.out(t) é chamado quando o robô t sai inteiro da tela (o index conta o ponto).
   Time "G" = Luna (esquerda), "B" = Bolt (direita). */
(function () {
  "use strict";
  var W = 1080, H = 1920;
  var FEET = 1140, DRAW_H = 400, IMG_W = 512, IMG_H = 590, K = DRAW_H / IMG_H, DW = IMG_W * K;
  var BAR_TOP = 620, BAR_BOT = 1220, ARENA_T = 620, ARENA_H = 600;
  // a barreira percorre a tela inteira (pos 0..100 = x 0..1080). O robô sai 100% da tela
  // quando a barreira chega a OUTX px da borda dele.
  var OUTX = 60, OUTP = OUTX / W * 100, MINGAP = 66, MAXRISE = 100;
  var ATTACK = 5.0; // segundos de cada raio (comentário) na tela
  var GIFT = 5.0;   // segundos de cada ataque de presente na tela
  var MAX_MISSILES = 46, MAX_PARTS = 260, MAX_RINGS = 24;

  var DEF = {
    G: { dir: 1, foot: 579, palm: [482, 137], hand: [232, 228], fist: 34, holster: [190, 322], hOpen: [50, 18], grip: [53, 94], gBar: [78, 36], muzzle: [258, 33], pod: [150, 100], ph: 0, jets: [[40, 576], [411, 557]],
         col: { core: "255,244,252", mid: "255,140,214", glow: "255,52,170", hot: "#ff5cc0" },
         img: { idle: "luna_idle.webp", beam: "luna_beam.webp", missile: "luna_missile.webp", gun: "gun_luna.webp", holster: "holster_luna.webp" } },
    B: { dir: -1, foot: 571, palm: [34, 151], hand: [342, 250], fist: 38, holster: [352, 330], hOpen: [58, 42], grip: [52, 88], gBar: [78, 33], muzzle: [258, 29], pod: [425, 85], ph: 1.7, jets: [[413, 569], [192, 547]],
         col: { core: "240,251,255", mid: "140,225,255", glow: "40,160,255", hot: "#38b8ff" },
         img: { idle: "bolt_idle.webp", beam: "bolt_beam.webp", missile: "bolt_missile.webp", gun: "gun_bolt.webp", holster: "holster_bolt.webp" } }
  };

  var cv, cx, hooks = {}, ready = false, IM = { G: {}, B: {} };
  var t0 = performance.now(), lastT = 0;
  var view = { pos: 50, target: 50, vel: 0 };
  var outF = { G: false, B: false }, jetT = 0;
  var bar = { hit: 0, wob: 0, wobV: 0, hitCol: "255,220,150" };
  var R = {}; // estado de cada robô
  var missiles = [], parts = [], rings = [], flares = [], lasers = [], petals = [], hearts = [], bolts = [];
  var CB = { G: { lvl: 0, until: -99, nextP: 0, nextL: 0, lt: 0 }, B: { lvl: 0, until: -99, nextP: 0, nextL: 0, lt: 0 } }, ULT = { G: -99, B: -99 }, DUO = { G: -99, B: -99 };
  // combo SUPREMO (x20+ de Perfume/Pimenta ou presentes caros): só visual. Feixe nas duas mãos, 1x mais grosso e o triplo de mísseis
  var SUP = { G: -99, B: -99 };
  function supOn(tm) { return now() < SUP[tm]; }
  function misCap() { return MAX_MISSILES * (supOn("G") || supOn("B") ? 2 : 1); }
  var HEAD = { G: [262, 108], B: [196, 112] };
  // pistolas laser (curtidas): energia em segundos por time; enquanto houver energia, a mão livre segura a pistola e atira
  function mkGun() { return { e: 0, st: "in", a: 0, idle: 0, next: 0, recoil: 0 }; }
  var GUN = { G: mkGun(), B: mkGun() }, GUN_MAX = 8, MAX_LASERS = 30, GS = 0.40, HS = 0.42, T_DRAW = 0.55, T_HOL = 0.8;

  var vt = 0, lastR = 0, slowUntil = -1, slowK = 1;   // relógio do jogo (permite câmera lenta)
  function realNow() { return (performance.now() - t0) / 1000; }
  function now() { return vt; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function cl(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function sstep(a, b, x) { var u = cl((x - a) / (b - a)); return u * u * (3 - 2 * u); }
  function mkBot(tm) {
    return { tm: tm, beamT: -99, beamQ: 0, salvoT: -99, salvoLeft: 0, nextShot: 0, rainT: -99, rainEnd: -99, nextRain: 0, push: -99, kick: 0,
             ax: 0, av: 0, tx: 0, ay: 20, yv: 0, ty: 20, nextMove: 0.8 + (tm === "B" ? 0.9 : 0), boost: -99, climb: 0,
             pose: "idle", prevPose: "idle", mix: 1, sparkAcc: 0,
             tf: { x0: 0, top: 0, rot: 0, sy: 1, pose: "idle", pivotX: 0, pivotY: FEET, front: 0, base: 0, intensity: 1 } };
  }
  function sfx(name, tm, a) { if (hooks.sfx) try { hooks.sfx(name, tm, a); } catch (e) {} }

  function barX() { return (view.pos / 100) * W + bar.wob; }
  // distância da borda da tela até a frente do robô, em função da distância s da barreira até essa borda.
  // Centro (s=540): robô colado na borda (frente em 349). Em s=324 (30%): frente em 250. Em s=60: frente em 0 (fora).
  function edgeFor(s) {
    var l1 = 349 + 0.458 * (s - 540), l2 = 250 + 0.947 * (s - 324), w = sstep(384, 264, s);
    return l1 * (1 - w) + l2 * w;
  }
  function faceX(tm) { return barX() + (tm === "G" ? -40 : 40); }

  // movimento contínuo de cada robô (tudo por delta-time, molas suaves; o objeto tf é reutilizado)
  function updBot(tm, t, dt) {
    var d = DEF[tm], b = R[tm], ph = d.ph, tf = b.tf, bx = barX();
    var s = tm === "G" ? bx : W - bx;
    var E = edgeFor(s);                       // posição-base: segue o empurrão
    if (t >= b.nextMove) {                    // novo destino: avança, recua, sobe, desce
      b.nextMove = t + rand(1.3, 3.0);
      b.tx = rand(-75, 100);
      b.ty = Math.random() < 0.55 ? rand(45, MAXRISE) : rand(0, 30);
    }
    var w = 3.0; b.av += (w * w * (b.tx - b.ax) - 2 * 0.8 * w * b.av) * dt; b.ax += b.av * dt;
    var wy = 2.2; b.yv += (wy * wy * (b.ty - b.ay) - 2 * 0.9 * wy * b.yv) * dt; b.ay += b.yv * dt;
    var free = sstep(0, 170, E);               // quase saindo: só o empurrão manda
    var drift = (b.ax + Math.sin(t * 0.9 + ph) * 12) * free;
    // nunca encosta na barreira: limite suave que acompanha a barreira
    var room = s - MINGAP - E, k = 30;
    var fwd = drift > room - k ? room - k * Math.exp(-(drift - room + k) / k) : drift;
    var front = E + fwd;
    var rise = Math.max(0, Math.min(MAXRISE, b.ay)) * (0.35 + 0.65 * free);
    var bob = Math.sin(t * 2.3 + ph) * 4 + Math.sin(t * 5.1 + ph) * 1;
    var breath = 1 + Math.sin(t * 2.3 + ph + 0.6) * 0.012;
    var sway = Math.sin(t * 1.3 + ph) * 0.8 + Math.sin(t * 9 + ph) * 0.1;
    var near = 1 - sstep(MINGAP + 10, MINGAP + 120, s - front);   // muito perto da barreira: inclina para trás
    var leanF = Math.max(-7, Math.min(7, b.av * 0.035 * free));      // inclina na direção do voo
    var leanY = Math.max(-4, Math.min(4, -b.yv * 0.025));
    var kick = Math.max(0, b.kick - t) * 3;
    b.climb = Math.max(-1, Math.min(1, b.yv / 110));
    var pose = "idle";
    if (t - b.beamT < bdur(b)) pose = "beam";
    else if (b.salvoLeft > 0 || t - b.salvoT < 0.9 || t < b.rainEnd) pose = "missile";
    if (pose !== b.pose) { if (b.mix > 0.5) b.prevPose = b.pose; b.pose = pose; b.mix = 0; }
    b.mix = Math.min(1, b.mix + dt * 6);
    var x0 = (tm === "G" ? front - DW : W - front) - d.dir * kick * 5;
    tf.x0 = x0; tf.top = FEET - d.foot * K - rise + bob; tf.sy = breath; tf.pose = pose;
    tf.rot = (sway + leanF + leanY - near * 5 + (t < b.boost ? Math.sin((b.boost - t) * 9) * 4 : 0)) * Math.PI / 180 * d.dir;
    tf.pivotX = x0 + DW / 2; tf.pivotY = FEET - rise + bob; tf.front = front; tf.base = E;
    tf.intensity = 1 + Math.max(0, b.climb) * 1.1 + (t < b.boost ? 1.2 : 0) + Math.abs(b.av) * 0.003 * free;
    return tf;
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
    if (missiles.length >= misCap()) return;
    var t = now(), d = DEF[tm], tf = R[tm].tf, m;
    if (!rain) {
      var p = pt(tm, tf, d.pod[0], d.pod[1]);
      var ty = rand(BAR_TOP + 40, BAR_BOT - 40);
      m = { tm: tm, rain: false, t: t, dur: rand(0.6, 0.85), x0: p[0], y0: p[1], cx: p[0] + d.dir * rand(60, 170), cy: p[1] - rand(160, 300), ty: ty, x: p[0], y: p[1], ang: 0, trail: 0 };
      flare(p[0], p[1], "255,240,200", 40, 0.12);
      spark(p[0], p[1], 4, "255,220,140", 200, 0.25);
      smoke(p[0], p[1], 1, 20);
      sfx("launch", tm); R[tm].av -= 45;
    } else {
      var bx = barX();
      var sx = bx + rand(-200, 200) - d.dir * 120, sy = rand(300, 460);
      var ex = bx + rand(-70, 70), ey = rand(BAR_TOP + 30, BAR_BOT - 20);
      m = { tm: tm, rain: true, t: t, dur: rand(0.55, 0.8), x0: sx, y0: sy, ex: ex, ey: ey, x: sx, y: sy, ang: 0, trail: 0 };
      if (Math.random() < 0.35) sfx("whistle", tm);
    }
    missiles.push(m);
  }

  // torpedo: presente grande. Sai do lançador, sobe num arco lento e explode forte na barreira (tamanho pelo valor)
  function launchTorpedo(tm, size) {
    if (missiles.length >= misCap()) return;
    var t = now(), d = DEF[tm], tf = R[tm].tf, p = pt(tm, tf, d.pod[0], d.pod[1]);
    missiles.push({ tm: tm, rain: false, torp: size, t: t, dur: rand(1.0, 1.2), x0: p[0], y0: p[1], cx: p[0] + d.dir * rand(120, 220), cy: p[1] - rand(260, 360), ty: rand(BAR_TOP + 120, BAR_BOT - 120), x: p[0], y: p[1], ang: 0, trail: 0 });
    flare(p[0], p[1], d.col.glow, 90, 0.25); spark(p[0], p[1], 8, "255,220,140", 260, 0.35); smoke(p[0], p[1], 3, 34);
    sfx("launch", tm); R[tm].av -= 80;
  }
  function stepMissiles(t, dt) {
    for (var i = missiles.length - 1; i >= 0; i--) {
      var m = missiles[i], u = (t - m.t) / m.dur, px = m.x, py = m.y;
      if (u >= 1) {
        missiles.splice(i, 1);
        if (m.torp) {
          var ex2 = faceX(m.tm), c2 = DEF[m.tm].col;
          explode(m.tm, ex2, m.ty, true);
          ring(ex2, m.ty, c2.core, 150 + 70 * m.torp, 0.6, 10); flare(ex2, m.ty, c2.glow, 130 + 60 * m.torp, 0.45);
          spark(ex2, m.ty, 10, c2.mid, 600, 0.6); hitBarrier(m.tm, 0.6 * m.torp);
          if (hooks.shake) try { hooks.shake(true); } catch (e) {}
        } else explode(m.tm, m.rain ? m.ex : faceX(m.tm), m.rain ? m.ey : m.ty, m.rain);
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
      if (m.trail > (m.torp ? 0.025 : 0.035) && parts.length < MAX_PARTS - 20) { m.trail = 0; parts.push({ k: "m", x: m.x, y: m.y, vx: rand(-10, 10), vy: rand(-20, 0), t: t, life: m.torp ? 0.9 : 0.6, r: m.torp ? rand(16, 26) : rand(9, 15) }); }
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
    beam(top); beam(bot - 20);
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
    var b = R[tm], tf = b.tf, im = IM[tm][b.pose] || IM[tm].idle;
    drawJets(tm, t, tf);
    cx.save();
    cx.translate(tf.pivotX, tf.pivotY); cx.rotate(tf.rot); cx.scale(1, tf.sy); cx.translate(-tf.pivotX, -tf.pivotY);
    if (b.mix < 1 && b.prevPose !== b.pose) {   // troca de pose com crossfade
      var e = b.mix * b.mix * (3 - 2 * b.mix);
      cx.drawImage(IM[tm][b.prevPose] || IM[tm].idle, tf.x0, tf.top, DW, DRAW_H);
      cx.globalAlpha = e;
    }
    cx.drawImage(im, tf.x0, tf.top, DW, DRAW_H);
    cx.restore();
    return tf;
  }

  // propulsores a jato embaixo de cada pé (chama tremulando, brilho, distorção de calor, faíscas)
  function drawJets(tm, t, tf) {
    var d = DEF[tm], b = R[tm], c = d.col, I = tf.intensity;
    cx.save();
    for (var i = 0; i < d.jets.length; i++) {
      var p = pt(tm, tf, d.jets[i][0], d.jets[i][1]), x = p[0], y = p[1] - 2;
      var fl = 0.82 + Math.sin(t * 47 + i * 2.1 + d.ph) * 0.1 + Math.sin(t * 83 + i) * 0.06 + Math.random() * 0.1;
      var L = (62 + 20 * (i === 0 ? 1 : 0.85)) * fl * (0.72 + 0.4 * I), wd = 17 * (0.85 + 0.15 * I);
      // distorção de calor (linhas onduladas bem fracas)
      cx.globalCompositeOperation = "source-over";
      cx.strokeStyle = "rgba(255,240,230,0.07)"; cx.lineWidth = 3;
      for (var j = -1; j <= 1; j++) {
        cx.beginPath();
        for (var q = 0; q <= 5; q++) { var yy = y + L * 0.7 + q * 12, xx = x + j * wd * 0.7 + Math.sin(t * 18 + q * 1.3 + j * 2 + i) * 3.5; if (q) cx.lineTo(xx, yy); else cx.moveTo(xx, yy); }
        cx.stroke();
      }
      cx.globalCompositeOperation = "lighter";
      // brilho
      var gr = cx.createRadialGradient(x, y + L * 0.3, 2, x, y + L * 0.3, L * 0.95);
      gr.addColorStop(0, "rgba(" + c.glow + "," + Math.min(0.75, 0.5 * fl * (0.8 + 0.2 * I)) + ")"); gr.addColorStop(0.45, "rgba(" + c.glow + "," + (0.18 * fl) + ")"); gr.addColorStop(1, "rgba(" + c.glow + ",0)");
      cx.fillStyle = gr; cx.fillRect(x - L, y - L * 0.65, L * 2, L * 1.9);
      // chama externa
      var fg = cx.createLinearGradient(0, y, 0, y + L);
      fg.addColorStop(0, "rgba(" + c.core + ",0.95)"); fg.addColorStop(0.3, "rgba(" + c.mid + ",0.85)"); fg.addColorStop(1, "rgba(" + c.glow + ",0)");
      cx.fillStyle = fg;
      cx.beginPath(); cx.moveTo(x - wd, y);
      cx.quadraticCurveTo(x - wd * 0.85, y + L * 0.5, x + Math.sin(t * 30 + i) * 2, y + L);
      cx.quadraticCurveTo(x + wd * 0.85, y + L * 0.5, x + wd, y); cx.closePath(); cx.fill();
      // núcleo branco
      var L2 = L * 0.5, w2 = wd * 0.45;
      fg = cx.createLinearGradient(0, y, 0, y + L2);
      fg.addColorStop(0, "rgba(255,255,255,1)"); fg.addColorStop(1, "rgba(" + c.core + ",0)");
      cx.fillStyle = fg;
      cx.beginPath(); cx.moveTo(x - w2, y); cx.quadraticCurveTo(x - w2 * 0.8, y + L2 * 0.5, x, y + L2); cx.quadraticCurveTo(x + w2 * 0.8, y + L2 * 0.5, x + w2, y); cx.closePath(); cx.fill();
      // bocal
      var ng = cx.createRadialGradient(x, y, 0, x, y, wd * 1.6);
      ng.addColorStop(0, "rgba(255,255,255,0.9)"); ng.addColorStop(0.4, "rgba(" + c.mid + ",0.6)"); ng.addColorStop(1, "rgba(" + c.glow + ",0)");
      cx.fillStyle = ng; cx.fillRect(x - wd * 1.6, y - wd * 1.6, wd * 3.2, wd * 3.2);
      // faíscas
      if (parts.length < MAX_PARTS - 40 && Math.random() < 0.12 * I)
        parts.push({ k: "s", x: x + rand(-4, 4), y: y + L * 0.6, vx: rand(-70, 70), vy: rand(160, 340), t: t, life: rand(0.18, 0.38), col: Math.random() < 0.5 ? c.mid : "255,240,220", w: rand(1.4, 2.6) });
    }
    cx.restore();
  }

  // ---------- pistola laser (curtidas): sai do coldre no quadril, vai para a mão livre, atira; guarda com um giro ----------
  function easeOutBack(x) { var c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
  function easeInOut(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function lerp(a, b, u) { return a + (b - a) * u; }
  // pose da pistola em coordenadas da imagem do robô (512x590): ponto, ângulo (graus, + = cano para baixo), âncora no sprite
  function gunPose(tm) {
    var d = DEF[tm], g = GUN[tm], fw = d.dir; // fw: "para frente" na imagem (Luna +x, Bolt -x)
    var hx = d.holster[0], hy = d.holster[1] - 16, lift = 58;
    var P = { x: hx, y: hy, ang: 90, ax: d.gBar[0], ay: d.gBar[1], inHol: true, k: 0 };
    function anc(u) { P.ax = lerp(d.gBar[0], d.grip[0], u); P.ay = lerp(d.gBar[1], d.grip[1], u); }
    if (g.st === "out") { P.x = d.hand[0]; P.y = d.hand[1]; P.ang = -g.recoil * 7; anc(1); P.inHol = false; P.k = 1; }
    else if (g.st === "draw") {
      var a = g.a;
      if (a < 0.3) { var u = 1 - Math.pow(1 - a / 0.3, 3); P.y = hy - lift * u; }          // puxa para cima, cano ainda para baixo
      else {
        var v = (a - 0.3) / 0.7, e = easeOutBack(v), m = Math.min(1, v);
        P.x = lerp(hx, d.hand[0], e) + fw * 34 * Math.sin(Math.PI * m);                    // arco para frente
        P.y = lerp(hy - lift, d.hand[1], e) - 18 * Math.sin(Math.PI * m);
        P.ang = 90 * (1 - e); anc(sstep(0, 0.7, v)); P.inHol = false; P.k = sstep(0.75, 1, v);
      }
    } else if (g.st === "hol") {
      var b = g.a;
      if (b < 0.68) {
        var w = easeInOut(b / 0.68);
        P.x = lerp(d.hand[0], hx, w) + fw * 46 * Math.sin(Math.PI * w);
        P.y = lerp(d.hand[1], hy - lift, w) - 30 * Math.sin(Math.PI * w);
        P.ang = 450 * w;                                                                    // giro de pistoleiro antes de guardar
        anc(1 - sstep(0.2, 0.9, w)); P.inHol = false; P.k = 1 - sstep(0, 0.15, w);
      } else {
        var q = (b - 0.68) / 0.32, z = q * q * q;                                             // desce no coldre com um encaixe seco
        P.y = hy - lift * (1 - z) + (q > 0.9 ? Math.sin((q - 0.9) * 31) * 2.5 : 0);
      }
    }
    return P;
  }
  function gunMuzzle(tm, tf) {
    var d = DEF[tm], P = gunPose(tm), s = GS / K, r = P.ang * Math.PI / 180;
    var lx = (d.muzzle[0] - P.ax) * s, ly = (d.muzzle[1] - P.ay) * s;
    var rx = lx * Math.cos(r) - ly * Math.sin(r), ry = lx * Math.sin(r) + ly * Math.cos(r);
    return pt(tm, tf, P.x + d.dir * rx, P.y + ry);
  }
  function stepGuns(t, dt) {
    ["G", "B"].forEach(function (tm) {
      var g = GUN[tm], d = DEF[tm];
      g.e = Math.max(0, g.e - dt);
      g.recoil = Math.max(0, g.recoil - dt * 7);
      if (g.st === "in" && g.e > 0) { g.st = "draw"; g.a = 0; sfx("gundraw", tm); }
      else if (g.st === "draw") { g.a += dt / T_DRAW; if (g.a >= 1) { g.st = "out"; g.a = 1; g.idle = 0; g.next = t + 0.05; } }
      else if (g.st === "out") {
        if (g.e > 0) g.idle = 0; else if ((g.idle += dt) > 0.6) { g.st = "hol"; g.a = 0; sfx("gunspin", tm); }
      } else if (g.st === "hol") {
        g.a += dt / T_HOL;
        if (g.a >= 0.68 && !g.clk) { g.clk = true; }
        if (g.a >= 1) { g.st = g.e > 0 ? "draw" : "in"; g.a = 0; g.clk = false; sfx("holster", tm); if (g.st === "draw") sfx("gundraw", tm); }
      }
      if (g.st === "out" && g.e > 0 && t >= g.next && lasers.length < MAX_LASERS) {
        g.next = t + (g.e > 4 ? 0.13 : 0.2); g.recoil = 1;
        var m = gunMuzzle(tm, R[tm].tf), ex = faceX(tm) + d.dir * 4;
        var ey = Math.max(BAR_TOP + 40, Math.min(BAR_BOT - 40, m[1] + rand(-30, 30)));
        lasers.push({ tm: tm, x0: m[0], y0: m[1], ex: ex, ey: ey, t: t, dur: Math.max(0.08, Math.abs(ex - m[0]) / 2600) });
        flare(m[0], m[1], d.col.mid, 30, 0.09);
        sfx("laser", tm);
      }
    });
    for (var i = lasers.length - 1; i >= 0; i--) {
      var L = lasers[i];
      if ((t - L.t) / L.dur >= 1) {
        lasers.splice(i, 1);
        var c = DEF[L.tm].col;
        spark(L.ex, L.ey, 3, Math.random() < 0.5 ? c.mid : "255,255,255", 260, 0.3);
        flare(L.ex, L.ey, c.glow, 34, 0.12);
        hitBarrier(L.tm, 0.1);
      }
    }
  }
  // desenha coldre + pistola no espaço do robô (mesma transformação do drawBot, então acompanham o voo e a inclinação)
  function drawGun(tm, t, tf) {
    var d = DEF[tm], gi = IM[tm].gun, hi = IM[tm].holster; if (!gi || !hi) return;
    var b = R[tm], P = gunPose(tm), sx = function (px) { return tf.x0 + px * K; }, sy = function (py) { return tf.top + py * K; };
    cx.save();
    cx.translate(tf.pivotX, tf.pivotY); cx.rotate(tf.rot); cx.scale(1, tf.sy); cx.translate(-tf.pivotX, -tf.pivotY);
    function holster() {
      cx.save(); cx.translate(sx(d.holster[0]), sy(d.holster[1])); cx.scale(d.dir, 1);
      cx.drawImage(hi, -d.hOpen[0] * HS, -d.hOpen[1] * HS, hi.width * HS, hi.height * HS); cx.restore();
    }
    function gun() {
      cx.save(); cx.translate(sx(P.x), sy(P.y)); cx.scale(d.dir, 1); cx.rotate(P.ang * Math.PI / 180);
      cx.drawImage(gi, -P.ax * GS, -P.ay * GS, gi.width * GS, gi.height * GS);
      if (GUN[tm].st === "out" && GUN[tm].e > 0) {   // bobina acesa enquanto as curtidas carregam
        cx.globalCompositeOperation = "lighter";
        var pr = 26 + GUN[tm].recoil * 18, mx = (d.muzzle[0] - P.ax) * GS, my = (d.muzzle[1] - P.ay) * GS;
        var mg = cx.createRadialGradient(mx, my, 0, mx, my, pr);
        mg.addColorStop(0, "rgba(255,255,255," + (0.35 + GUN[tm].recoil * 0.6) + ")"); mg.addColorStop(1, "rgba(" + d.col.glow + ",0)");
        cx.fillStyle = mg; cx.fillRect(mx - pr, my - pr, pr * 2, pr * 2);
      }
      cx.restore();
    }
    if (P.inHol) { gun(); holster(); } else { holster(); gun(); }
    // a mão por cima da empunhadura: redesenha só o punho do robô, assim ele "segura" a pistola
    if (P.k > 0.01) {
      var im = IM[tm][b.pose] || IM[tm].idle;
      cx.save(); cx.globalAlpha = P.k;
      cx.beginPath(); cx.arc(sx(d.hand[0]), sy(d.hand[1]), d.fist * K, 0, 6.283); cx.clip();
      cx.drawImage(im, tf.x0, tf.top, DW, DRAW_H);
      cx.restore();
    }
    cx.restore();
  }
  function drawLasers(t) {
    if (!lasers.length) return;
    cx.save(); cx.globalCompositeOperation = "lighter"; cx.lineCap = "round";
    for (var i = 0; i < lasers.length; i++) {
      var L = lasers[i], u = Math.min(1, (t - L.t) / L.dur), c = DEF[L.tm].col;
      var hx = L.x0 + (L.ex - L.x0) * u, hy = L.y0 + (L.ey - L.y0) * u;
      var tu = Math.max(0, u - 0.35), tx = L.x0 + (L.ex - L.x0) * tu, ty = L.y0 + (L.ey - L.y0) * tu;
      cx.strokeStyle = "rgba(" + c.glow + ",0.55)"; cx.lineWidth = 12;
      cx.beginPath(); cx.moveTo(tx, ty); cx.lineTo(hx, hy); cx.stroke();
      cx.strokeStyle = "rgba(" + c.core + ",1)"; cx.lineWidth = 4;
      cx.beginPath(); cx.moveTo(tx, ty); cx.lineTo(hx, hy); cx.stroke();
    }
    cx.restore();
  }

  // espessura do feixe pelo fluxo de comentários: 1x (poucos) até 3x (enxurrada), sempre com transição suave
  function beamFlow(tm, dt) {
    var b = R[tm], t = now(), n = 0, hs = b.flowHits || [];
    for (var i = 0; i < hs.length; i++) if (t - hs[i] < 3) n++;
    var tgt = 1 + Math.min(2, Math.max(0, n - 1) / 7);   // 1 comando = 1x, ~15 em 3 s = 3x
    b.flow = (b.flow || 1) + (tgt - (b.flow || 1)) * Math.min(1, dt * (tgt > (b.flow || 1) ? 3 : 1.2));
    return b.flow;
  }
  function drawBeam(tm, t, tf) {
    drawBeamFrom(tm, t, tf, false);
    if (supOn(tm)) drawBeamFrom(tm, t, tf, true);   // combo supremo: segundo feixe saindo da outra mão
  }
  function drawBeamFrom(tm, t, tf, second) {
    var b = R[tm], d = DEF[tm], c = d.col, u = t - b.beamT, fm = Math.max(b.flow || 1, b.bw || 1), DUR = bdur(b);
    if (u < 0 || u > DUR) return;
    var src = second ? d.hand : d.palm, p = pt(tm, tf, src[0], src[1]), px = p[0] + d.dir * 6, py = p[1];
    var CH = 0.55, END = DUR - 0.3;
    cx.save(); cx.globalCompositeOperation = "lighter";
    // carga na palma
    var cr = (u < CH ? 6 + 26 * (u / CH) : 30 + Math.sin(t * 40) * 3) * (0.7 + 0.3 * fm);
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
      var ey = Math.max(BAR_TOP + 40, Math.min(BAR_BOT - 40, py)); // mira na barreira mesmo voando alto
      var len = ex - px, leny = ey - py;
      // feixe em camadas: brilho externo, meio, núcleo branco
      var pul = 1 + Math.sin(t * 50) * 0.06;
      [[52, c.glow, 0.28], [32, c.glow, 0.5], [20, c.mid, 0.8], [9, "255,255,255", 1]].forEach(function (L) {
        cx.strokeStyle = "rgba(" + L[1] + "," + L[2] * w + ")";
        cx.lineWidth = L[0] * fm * pul * (0.6 + 0.4 * w); cx.lineCap = "round";
        cx.beginPath(); cx.moveTo(px, py); cx.lineTo(ex, ey); cx.stroke();
      });
      // pulsos correndo pelo feixe
      for (var k = 0; k < 4; k++) {
        var f = ((t * 2.4 + k / 4) % 1), qx = px + len * f, qy = py + leny * f;
        var pr = 22 * fm, pg = cx.createRadialGradient(qx, qy, 0, qx, qy, pr);
        pg.addColorStop(0, "rgba(255,255,255," + 0.8 * w + ")"); pg.addColorStop(1, "rgba(" + c.glow + ",0)");
        cx.fillStyle = pg; cx.fillRect(qx - pr, qy - pr, pr * 2, pr * 2);
      }
      // clarão de impacto na barreira
      var fr = (70 + Math.sin(t * 37) * 10) * (0.6 + 0.4 * fm);
      var ig = cx.createRadialGradient(ex, ey, 0, ex, ey, fr);
      ig.addColorStop(0, "rgba(255,255,255," + w + ")"); ig.addColorStop(0.3, "rgba(" + c.core + "," + 0.8 * w + ")");
      ig.addColorStop(0.6, "rgba(" + c.glow + "," + 0.4 * w + ")"); ig.addColorStop(1, "rgba(" + c.glow + ",0)");
      cx.fillStyle = ig; cx.beginPath(); cx.arc(ex, ey, fr, 0, 6.283); cx.fill();
      if (!second && !b.firedRing) { b.firedRing = true; ring(px, py, c.mid, 70, 0.4, 7); ring(ex, ey, c.core, 110, 0.5, 6); sfx("blast", tm); b.kick = t + 0.25; b.av -= 120; }
      if (Math.random() < 0.6 && u < END) spark(ex, ey + rand(-14, 14), 2, Math.random() < 0.5 ? c.mid : "255,240,220", 360, 0.45);
      if (!second && u < END && (!b.lastHit || t - b.lastHit > 0.35)) { b.lastHit = t; hitBarrier(tm, 0.25); }
    }
    cx.restore();
  }

  function drawMissiles(t) {
    for (var i = 0; i < missiles.length; i++) {
      var m = missiles[i], c = DEF[m.tm].col;
      cx.save(); cx.translate(m.x, m.y); cx.rotate(m.ang);
      var s = m.torp ? 2.2 * m.torp : m.rain ? 2.1 : 1.7;
      if (m.torp) {                                              // brilho do time em volta do torpedo
        cx.globalCompositeOperation = "lighter";
        var gr = 18 * s, gg = cx.createRadialGradient(0, 0, 0, 0, 0, gr);
        gg.addColorStop(0, "rgba(" + c.mid + ",0.55)"); gg.addColorStop(1, "rgba(" + c.glow + ",0)");
        cx.fillStyle = gg; cx.fillRect(-gr, -gr, gr * 2, gr * 2);
        cx.globalCompositeOperation = "source-over";
      }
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
    // barreira: mola criticamente amortecida (sem saltos, sem overshoot)
    var wv = 6.2; view.vel += (wv * wv * (view.target - view.pos) - 2 * wv * view.vel) * dt; view.pos += view.vel * dt;
    // mola do tranco da barreira
    bar.wobV += (-bar.wob * 220 - bar.wobV * 14) * dt; bar.wob += bar.wobV * dt;
    if (bar.wob > 18) bar.wob = 18; if (bar.wob < -18) bar.wob = -18;
    bar.hit = Math.max(0, bar.hit - dt * 2.2);
    // robô 100% fora da tela -> ponto (uma vez por saída)
    if (view.pos <= OUTP) { if (!outF.G) { outF.G = true; if (hooks.out) try { hooks.out("G"); } catch (e) {} } } else if (view.pos > OUTP + 3) outF.G = false;
    if (view.pos >= 100 - OUTP) { if (!outF.B) { outF.B = true; if (hooks.out) try { hooks.out("B"); } catch (e) {} } } else if (view.pos < 100 - OUTP - 3) outF.B = false;
    var jl = 0;
    ["G", "B"].forEach(function (tm) {
      var b = R[tm];
      if (t - b.beamT >= bdur(b) && b.beamQ > 0) { b.beamQ--; startBeam(tm, t); }
      if (b.salvoLeft > 0 && t >= b.nextShot) { b.salvoLeft--; b.salvoT = t; b.nextShot = t + 0.24; launchMissile(tm, false); if (supOn(tm)) { setTimeout(function () { launchMissile(tm, false); }, 45); setTimeout(function () { launchMissile(tm, false); }, 135); setTimeout(function () { launchMissile(tm, false); }, 180); setTimeout(function () { launchMissile(tm, false); }, 60); } if (missiles.length < MAX_MISSILES - 10) setTimeout(function () { launchMissile(tm, false); }, 90); }
      if (t < b.rainEnd && t >= b.nextRain) { b.nextRain = t + rand(0.09, 0.16) / (b.rainBoost || 1); launchMissile(tm, true); if (supOn(tm)) { launchMissile(tm, true); launchMissile(tm, true); } } else if (t >= b.rainEnd) b.rainBoost = 1;
      updBot(tm, t, dt);
      jl = Math.max(jl, b.tf.intensity);
    });
    if (hooks.jet && t - jetT > 0.15) { jetT = t; try { hooks.jet(jl); } catch (e) {} }
  }
  function startBeam(tm, t, w, dur) { var b = R[tm]; b.beamT = t; b.bw = w || 1; b.bdur = dur || ATTACK; b.firedRing = false; b.lastHit = 0; sfx("charge", tm); }
  // duração do feixe atual: comentário/curtida = 5 s; presente e combo podem esticar (b.bdur)
  function bdur(b) { return b.bdur || ATTACK; }

  function frame() {
    requestAnimationFrame(frame);
    var r = realNow(), gap = r - lastR; lastR = r;
    var ts = r < slowUntil ? 1 - (1 - slowK) * sstep(slowUntil - 0.7, slowUntil - 0.55, r) * (1 - sstep(slowUntil - 0.3, slowUntil, r)) : 1;   // entra e sai suave (sem tranco)
    vt += gap > 1 ? gap : gap * ts;
    var t = vt, dt = Math.min(0.05, gap * ts); lastT = t;
    if (gap > 1) { parts.length = 0; flares.length = 0; rings.length = 0; lasers.length = 0; }
    logic(t, dt);
    stepMissiles(t, dt);
    stepGuns(t, dt);
    beamFlow("G", dt); beamFlow("B", dt);
    // o canvas cobre só a faixa da arena (1080x600, em y 620): desloca a origem para manter as coordenadas do palco
    cx.setTransform(1, 0, 0, 1, 0, -ARENA_T);
    cx.clearRect(0, ARENA_T, W, ARENA_H);
    cx.save();
    drawBg(t);
    drawBarrier(t);
    stepCombo(t, dt);
    drawAura("G", t, R.G.tf); drawAura("B", t, R.B.tf);
    var tfG = drawBot("G", t), tfB = drawBot("B", t);
    drawGun("G", t, tfG); drawGun("B", t, tfB);
    drawBeam("G", t, tfG); drawBeam("B", t, tfB);
    drawLasers(t);
    drawMissiles(t);
    drawParts(t, dt);
    drawComboFx(t, dt);
    drawFinish("G", t, tfG); drawFinish("B", t, tfB);
    cx.restore();
  }

  // ---------- combo de presentes (só visual: o placar continua sendo contado pelo index) ----------
  function lvlOf(n) { return n >= 20 ? 4 : n >= 15 ? 3 : n >= 10 ? 2 : n >= 5 ? 1 : 0; }   // x20 já é o máximo; acima disso só prolonga
  function stepCombo(t, dt) {
    ["G", "B"].forEach(function (tm) {
      var c = CB[tm], live = t < c.until, d = DEF[tm];
      c.lt += ((live ? 1 : 0) - c.lt) * Math.min(1, dt * (live ? 4 : 1.5));     // intensidade suave (entra e sai sem corte)
      if (!live) return;
      var half0 = tm === "G" ? 0 : W / 2;
      if (c.lvl >= 1 && t >= c.nextP && petals.length < 70) {                    // nível 1: chuva de pétalas do lado do time
        c.nextP = t + (c.lvl >= 3 ? 0.04 : c.lvl >= 2 ? 0.07 : 0.11);
        petals.push({ tm: tm, x: half0 + rand(20, W / 2 - 20), y: ARENA_T - 20, vx: rand(-30, 30), vy: rand(120, 220), a: rand(0, 6.28), va: rand(-4, 4), s: rand(7, 13), sw: rand(0, 6.28), t: t, life: rand(2.6, 3.6) });
      }
      if (c.lvl >= 3 && t >= c.nextL) {                                          // nível 3: raios na borda do lado do time
        c.nextL = t + rand(0.18, 0.4);
        var ex = tm === "G" ? rand(8, 90) : W - rand(8, 90), pts = [], y = ARENA_T;
        while (y < ARENA_T + ARENA_H) { pts.push([ex + rand(-34, 34), y]); y += rand(30, 70); }
        pts.push([ex + rand(-20, 20), ARENA_T + ARENA_H]);
        bolts.push({ tm: tm, p: pts, t: t, life: 0.16 }); if (bolts.length > 8) bolts.shift();
      }
    });
  }
  // nível 2+: aura de energia atrás do robô e olhos acesos
  function drawAura(tm, t, tf) {
    var c = CB[tm], k = c.lt * (c.lvl >= 2 ? 1 : 0); if (k < 0.02) return;
    var d = DEF[tm], col = d.col, cxp = tf.pivotX, cyp = tf.top + DRAW_H * 0.52, pul = 1 + Math.sin(t * 6) * 0.06;
    var R0 = DRAW_H * (c.lvl >= 4 ? 0.72 : c.lvl >= 3 ? 0.64 : 0.56) * pul;
    cx.save(); cx.globalCompositeOperation = "lighter";
    var g = cx.createRadialGradient(cxp, cyp, R0 * 0.15, cxp, cyp, R0);
    g.addColorStop(0, "rgba(" + col.glow + "," + 0.0 + ")"); g.addColorStop(0.55, "rgba(" + col.glow + "," + 0.28 * k + ")");
    g.addColorStop(0.8, "rgba(" + col.mid + "," + 0.16 * k + ")"); g.addColorStop(1, "rgba(" + col.glow + ",0)");
    cx.fillStyle = g; cx.beginPath(); cx.ellipse(cxp, cyp, R0 * 0.8, R0, 0, 0, 6.283); cx.fill();
    // chamas de energia subindo em volta (linhas onduladas)
    cx.lineCap = "round";
    for (var i = 0; i < 7; i++) {
      var f = (t * 0.9 + i / 7) % 1, ang = i / 7 * 6.283 + t * 0.7, rx = Math.cos(ang) * R0 * 0.62, by = cyp + R0 * 0.75 - f * R0 * 1.6;
      cx.strokeStyle = "rgba(" + col.mid + "," + 0.5 * k * Math.sin(f * Math.PI) + ")"; cx.lineWidth = 5;
      cx.beginPath(); cx.moveTo(cxp + rx, by + 34); cx.quadraticCurveTo(cxp + rx + Math.sin(t * 8 + i) * 10, by + 17, cxp + rx, by); cx.stroke();
    }
    var e = pt(tm, tf, HEAD[tm][0], HEAD[tm][1]), er = 34 + Math.sin(t * 11) * 4;
    var eg = cx.createRadialGradient(e[0], e[1], 0, e[0], e[1], er);
    eg.addColorStop(0, "rgba(255,255,255," + 0.75 * k + ")"); eg.addColorStop(0.4, "rgba(" + col.mid + "," + 0.5 * k + ")"); eg.addColorStop(1, "rgba(" + col.glow + ",0)");
    cx.fillStyle = eg; cx.fillRect(e[0] - er, e[1] - er, er * 2, er * 2);
    cx.restore();
  }
  function heartPath(x, y, s) {
    cx.beginPath(); cx.moveTo(x, y + s * 0.35);
    cx.bezierCurveTo(x - s * 1.1, y - s * 0.4, x - s * 0.45, y - s * 1.05, x, y - s * 0.45);
    cx.bezierCurveTo(x + s * 0.45, y - s * 1.05, x + s * 1.1, y - s * 0.4, x, y + s * 0.35); cx.closePath();
  }
  function drawComboFx(t, dt) {
    cx.save();
    for (var i = petals.length - 1; i >= 0; i--) {               // pétalas
      var p = petals[i], u = (t - p.t) / p.life;
      if (u >= 1 || p.y > ARENA_T + ARENA_H + 20) { petals.splice(i, 1); continue; }
      p.sw += dt * 2.2; p.x += (p.vx + Math.sin(p.sw) * 40) * dt; p.y += p.vy * dt; p.a += p.va * dt;
      var c = DEF[p.tm].col, al = Math.min(1, u * 6) * (1 - sstep(0.75, 1, u));
      cx.save(); cx.translate(p.x, p.y); cx.rotate(p.a); cx.scale(1, 0.55 + 0.45 * Math.abs(Math.sin(p.sw * 1.7)));
      cx.fillStyle = "rgba(" + c.glow + "," + 0.85 * al + ")"; cx.beginPath(); cx.ellipse(0, 0, p.s, p.s * 0.6, 0, 0, 6.283); cx.fill();
      cx.fillStyle = "rgba(255,255,255," + 0.45 * al + ")"; cx.beginPath(); cx.ellipse(-p.s * 0.25, -p.s * 0.15, p.s * 0.4, p.s * 0.22, 0, 0, 6.283); cx.fill();
      cx.restore();
    }
    cx.globalCompositeOperation = "lighter";
    for (i = hearts.length - 1; i >= 0; i--) {                   // curtidas: corações discretos
      var h = hearts[i], v = (t - h.t) / h.life;
      if (v >= 1) { hearts.splice(i, 1); continue; }
      h.y -= h.vy * dt; h.sw += dt * 3;
      var hc = DEF[h.tm].col, ha = (v < 0.15 ? v / 0.15 : 1 - sstep(0.5, 1, v)) * 0.75;
      cx.fillStyle = "rgba(" + hc.mid + "," + ha + ")"; heartPath(h.x + Math.sin(h.sw) * 9, h.y, h.s * (0.8 + 0.2 * Math.min(1, v * 5))); cx.fill();
    }
    for (i = bolts.length - 1; i >= 0; i--) {                    // raios
      var b = bolts[i], w = (t - b.t) / b.life;
      if (w >= 1) { bolts.splice(i, 1); continue; }
      var bc = DEF[b.tm].col;
      [[12, bc.glow, 0.35], [5, bc.mid, 0.8], [2, "255,255,255", 1]].forEach(function (L) {
        cx.strokeStyle = "rgba(" + L[1] + "," + L[2] * (1 - w) + ")"; cx.lineWidth = L[0]; cx.lineJoin = "round";
        cx.beginPath(); cx.moveTo(b.p[0][0], b.p[0][1]); for (var j = 1; j < b.p.length; j++) cx.lineTo(b.p[j][0], b.p[j][1]); cx.stroke();
      });
    }
    cx.restore();
  }
  // golpe final do combo: x10+ tiro duplo, x50+ feixe gigante que atravessa a tela
  function drawFinish(tm, t, tf) {
    var d = DEF[tm], c = d.col, p = pt(tm, tf, d.palm[0], d.palm[1]), px = p[0], py = p[1];
    var u = t - DUO[tm];
    if (u >= 0 && u < 0.9) {
      cx.save(); cx.globalCompositeOperation = "lighter";
      [0, 0.28].forEach(function (off, k) {
        var v = (u - off) / 0.32; if (v < 0 || v > 1.6) return;
        var ex = faceX(tm), x1 = px + (ex - px) * Math.min(1, v), x0 = px + (ex - px) * Math.max(0, v - 0.45), yy = py + (k ? 18 : -18) * (1 - Math.min(1, v));
        var al = v > 1 ? 1 - (v - 1) / 0.6 : 1;
        [[40, c.glow, 0.4], [20, c.mid, 0.85], [8, "255,255,255", 1]].forEach(function (L) {
          cx.strokeStyle = "rgba(" + L[1] + "," + L[2] * al + ")"; cx.lineWidth = L[0]; cx.lineCap = "round";
          cx.beginPath(); cx.moveTo(x0, yy); cx.lineTo(x1, py); cx.stroke();
        });
        if (v >= 1 && !DUO[tm + k]) { DUO[tm + k] = 1; ring(ex, py, c.core, 150, 0.5, 9); flare(ex, py, c.glow, 120, 0.3); spark(ex, py, 14, c.mid, 520, 0.5); hitBarrier(tm, 0.5); sfx("blast", tm); }
      });
      cx.restore();
    }
    var q = t - ULT[tm], DUR = 1.8;
    if (q >= 0 && q < DUR) {
      var ch = 0.45, end = d.dir > 0 ? W + 40 : -40;
      cx.save(); cx.globalCompositeOperation = "lighter";
      var cr = (q < ch ? 20 + 70 * (q / ch) : 90 + Math.sin(t * 40) * 8), fade = q > DUR - 0.35 ? (DUR - q) / 0.35 : 1;
      var g = cx.createRadialGradient(px, py, 0, px, py, cr * 2);
      g.addColorStop(0, "rgba(255,255,255," + fade + ")"); g.addColorStop(0.35, "rgba(" + c.core + "," + 0.9 * fade + ")"); g.addColorStop(1, "rgba(" + c.glow + ",0)");
      cx.fillStyle = g; cx.beginPath(); cx.arc(px, py, cr * 2, 0, 6.283); cx.fill();
      if (q >= ch) {
        var w = Math.min(1, (q - ch) / 0.08) * fade, pul = 1 + Math.sin(t * 60) * 0.08;
        [[190, c.glow, 0.3], [120, c.glow, 0.45], [70, c.mid, 0.8], [32, "255,255,255", 1]].forEach(function (L) {
          cx.strokeStyle = "rgba(" + L[1] + "," + L[2] * w + ")"; cx.lineWidth = L[0] * pul * (0.5 + 0.5 * w); cx.lineCap = "round";
          cx.beginPath(); cx.moveTo(px, py); cx.lineTo(end, py); cx.stroke();
        });
        for (var k = 0; k < 6; k++) {
          var f = (t * 3 + k / 6) % 1, qx = px + (end - px) * f, pr = 60, pg = cx.createRadialGradient(qx, py, 0, qx, py, pr);
          pg.addColorStop(0, "rgba(255,255,255," + 0.7 * w + ")"); pg.addColorStop(1, "rgba(" + c.glow + ",0)");
          cx.fillStyle = pg; cx.fillRect(qx - pr, py - pr, pr * 2, pr * 2);
        }
        if (!ULT[tm + "f"]) { ULT[tm + "f"] = 1; ring(px, py, c.core, 220, 0.6, 12); ring(faceX(tm), py, "255,255,255", 260, 0.7, 10); sfx("ultblast", tm); if (hooks.shake) try { hooks.shake(true); } catch (e) {} }
        if (Math.random() < 0.7) spark(faceX(tm), py + rand(-60, 60), 3, Math.random() < 0.5 ? c.mid : "255,255,255", 600, 0.5);
        if (!ULT[tm + "h"] || t - ULT[tm + "h"] > 0.3) { ULT[tm + "h"] = t; hitBarrier(tm, 0.4); }
      }
      cx.restore();
    }
  }

  function loadImg(src) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { no(new Error("img " + src)); }; i.src = src; }); }

  window.Chars = {
    ready: false,
    init: function (canvas, h) {
      lastR = realNow(); vt = 0;
      hooks = h || {};
      cv = canvas; cx = cv.getContext("2d");
      if (!cx) return Promise.reject(new Error("sem canvas 2D"));
      var jobs = [];
      ["G", "B"].forEach(function (tm) {
        Object.keys(DEF[tm].img).forEach(function (k) { jobs.push(loadImg(DEF[tm].img[k]).then(function (im) { IM[tm][k] = im; })); });
      });
      return Promise.all(jobs).then(function () {
        R.G = mkBot("G"); R.B = mkBot("B"); updBot("G", now(), 0); updBot("B", now(), 0); ready = true; window.Chars.ready = true; lastT = now(); requestAnimationFrame(frame);
      });
    },
    setPos: function (p) { view.target = p; },
    snapPos: function (p) { view.target = p; view.pos = p; },
    pushing: function (tm) { if (ready) R[tm].push = now(); },
    // comentário: raio repulsor (1 ativo + até 1 na fila por robô)
    // opt (presentes): { w: espessura base (2x Rosa/GG, 4x combo), dur: segundos } — estica o feixe ativo em vez de enfileirar
    beam: function (tm, opt) {
      if (!ready) return; var b = R[tm], t = now();
      if (opt) {
        var w = opt.w || 1, dur = opt.dur || ATTACK, on = t - b.beamT < bdur(b);
        if (!on) startBeam(tm, t, w, dur);
        else { b.bw = Math.max(b.bw || 1, w); b.bdur = Math.max(bdur(b), t - b.beamT + dur); }
        return;
      }
      b.flowHits = (b.flowHits || []).filter(function (x) { return t - x < 3; }); b.flowHits.push(t);
      if (t - b.beamT >= bdur(b)) startBeam(tm, t); else if (b.beamQ < 1) b.beamQ++;
    },
    // presente normal: salva de mini mísseis (~3 s)
    punch: function (tm) {
      if (!ready) return; var b = R[tm], t = now();
      if (b.salvoLeft <= 0) b.nextShot = t + 0.15;
      b.salvoLeft = Math.min(34, b.salvoLeft + (b.salvoLeft > 0 ? 6 : Math.round(GIFT / 0.24)));
    },
    // presente super: chuva de mísseis sobre a barreira (~3 s, estende até 4,5 s)
    // combo (mult > 1): a mesma chuva fica mais longa e mais densa, com teto (não empilha efeitos sem limite)
    kick: function (tm, mult) {
      if (!ready) return; var b = R[tm], t = now(), m = Math.max(1, Math.floor(mult || 1));
      var cap = Math.min(11, GIFT + 1.5 + (m - 1) * 0.9), extra = Math.min(6, (m - 1) * 0.8);
      if (t >= b.rainEnd) { b.rainT = t; b.rainEnd = t + GIFT + extra; b.nextRain = t + 0.2; b.rainBoost = 1; sfx("siren", tm); }
      else b.rainEnd = Math.min(b.rainT + cap, b.rainEnd + 1.2 + extra);
      b.rainBoost = Math.max(b.rainBoost || 1, Math.min(1.8, 1 + (m - 1) * 0.15));
      if (b.salvoLeft <= 0) { b.salvoLeft = Math.min(28, Math.round(GIFT / 0.24) + (m - 1)); b.nextShot = t + 0.1; }
    },
    // curtidas: carregam a pistola laser do time (n curtidas = mais tempo atirando, com teto)
    like: function (tm, n) {
      if (!ready) return; var g = GUN[tm]; n = Math.max(1, n || 1);
      g.e = Math.min(GUN_MAX, g.e + 0.8 + Math.min(n, 15) * 0.25);
      // corações discretos subindo do robô (com limite para não poluir)
      var t = now(), tf = R[tm].tf;
      if (hearts.length < 14 && t - (g.lastHeart || 0) > 0.18) {
        g.lastHeart = t; var hp = pt(tm, tf, DEF[tm].hand[0], DEF[tm].hand[1]);
        hearts.push({ tm: tm, x: hp[0] + rand(-30, 30), y: hp[1] - 10, vy: rand(70, 110), s: rand(9, 14), sw: rand(0, 6.28), t: t, life: rand(1.3, 1.8) });
      }
    },
    // presente grande: torpedos (1 a 4, maiores conforme o valor em moedas)
    torpedo: function (tm, coins) {
      if (!ready) return; var c = Math.max(0, coins || 0);
      var n = c >= 1000 ? 4 : c >= 500 ? 3 : c >= 100 ? 2 : 1, size = c >= 1000 ? 2.6 : c >= 500 ? 2.2 : c >= 100 ? 1.8 : 1.4;
      for (var i = 0; i < n; i++) setTimeout(function () { launchTorpedo(tm, size); }, i * 320);
    },
    // combo x20+: todas as armas no máximo (feixe 3x, salva cheia, chuva máxima, torpedos), menos a pistola
    arsenal: function (tm, sup) {
      if (!ready) return; var b = R[tm], t = now();
      if (sup) SUP[tm] = t + 9.5;
      b.flowHits = []; for (var i = 0; i < 16; i++) b.flowHits.push(t + 2);   // feixe na espessura máxima
      startBeam(tm, t, sup ? 5 : 4, 9); b.beamQ = 0;
      b.salvoLeft = 34; b.nextShot = t + 0.1;
      b.rainT = t; b.rainEnd = t + GIFT + 2; b.nextRain = t + 0.1; b.rainBoost = 1.8; sfx("siren", tm);
      DUO[tm] = t + 0.3; DUO[tm + "0"] = 0; DUO[tm + "1"] = 0;
      for (var k = 0; k < (sup ? 9 : 3); k++) (function (k) { setTimeout(function () { launchTorpedo(tm, 2.4); }, 400 + k * (sup ? 220 : 450)); })(k);
    },
    // qualidade automática: celular engasgando = menos partículas/mísseis (visual continua, só mais leve)
    quality: function (low) { MAX_PARTS = low ? 110 : 260; MAX_MISSILES = low ? 26 : 46; MAX_RINGS = low ? 12 : 24; if (low && parts.length > MAX_PARTS) parts.length = MAX_PARTS; },
    // câmera lenta curta (Super): k = velocidade (0.5 = metade), d = segundos
    slowmo: function (k, d) { if (!ready) return; var r = realNow(); if (r < slowUntil) return; slowK = k || 0.55; slowUntil = r + (d || 0.8); },
    // combo ao vivo: n = contagem atual; end = combo terminou (dispara o golpe final)
    combo: function (tm, n, end, sup) {
      if (!ready) return; var c = CB[tm], t = now(), L = lvlOf(n), r = realNow();
      if (L >= 4 && c.lvl < 4) { slowK = 0.65; slowUntil = r + 0.7; }          // nível 4: câmera lenta leve e suave
      if (L > c.lvl) sfx("tier", tm, L);
      c.lvl = Math.max(L, t < c.until ? c.lvl : 0); c.until = t + (end ? 1.6 : 6);
      if (end) {
        if (n >= 20) { ULT[tm] = t + 0.15; ULT[tm + "f"] = 0; ULT[tm + "h"] = 0; window.Chars.arsenal(tm, !!sup); }
        else if (n >= 10) { DUO[tm] = t + 0.1; DUO[tm + "0"] = 0; DUO[tm + "1"] = 0; }
        else if (n >= 5) { var p = pt(tm, R[tm].tf, DEF[tm].palm[0], DEF[tm].palm[1]); ring(p[0], p[1], DEF[tm].col.mid, 120, 0.5, 8); flare(p[0], p[1], DEF[tm].col.glow, 90, 0.3); }
      }
    },
    OUT: OUTP,
    // robô tm foi empurrado para fora: ele volta voando (a barreira anima até 30% pelo setPos do index)
    point: function (tm) {
      if (!ready) return; var b = R[tm], t = now();
      b.boost = t + 1.2; b.ty = 75; b.tx = 30; b.nextMove = t + 1.6;
      b.beamQ = 0; b.beamT = -99; b.salvoLeft = 0; b.rainEnd = -99; GUN[tm].e = 0; SUP[tm] = -99;
      sfx("jetboost", tm);
    },
    // sem teleporte: só limpa ataques; a barreira volta ao centro pela mola
    reset: function () { missiles.length = 0; SUP.G = SUP.B = -99; outF.G = outF.B = false; if (R.G) ["G", "B"].forEach(function (k) { var b = R[k]; b.beamQ = 0; b.salvoLeft = 0; b.rainEnd = -99; b.beamT = -99; }); },
    state: function () { return { pos: view.pos, target: view.target, out: OUTP, barX: barX(), G: { front: R.G.tf.front, base: R.G.tf.base, x0: R.G.tf.x0, top: R.G.tf.top, pose: R.G.pose }, B: { front: R.B.tf.front, base: R.B.tf.base, x0: R.B.tf.x0, top: R.B.tf.top, pose: R.B.pose } }; }
  };
})();
