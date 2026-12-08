// Procedural pixel art -- the built-in look. Everything is grid-aligned
// filled rectangles / blocky discs, never smooth canvas paths, so it stays
// crisp when the canvas is scaled up. Any piece can be overridden by a
// painted PNG in assets/ (see prompts/gemini-art-prompts.md).
var SQ = SQ || {};
SQ.Art = {};

(function () {
    var C = SQ.COLORS;
    var W = SQ.WIDTH, H = SQ.HEIGHT;

    function rect(ctx, x, y, w, h, color) {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    }

    // Blocky disc made of `cell`-sized squares.
    function blob(ctx, cx, cy, r, cell, color) {
        var steps = Math.ceil(r / cell);
        for (var gx = -steps; gx <= steps; gx++) {
            for (var gy = -steps; gy <= steps; gy++) {
                var dx = gx * cell, dy = gy * cell;
                if (dx * dx + dy * dy <= r * r) rect(ctx, cx + dx, cy + dy, cell, cell, color);
            }
        }
    }

    // Blocky ellipse.
    function oval(ctx, cx, cy, rx, ry, cell, color) {
        for (var gy = -Math.ceil(ry / cell); gy <= Math.ceil(ry / cell); gy++) {
            var y = gy * cell;
            var half = rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry)));
            half = Math.floor(half / cell) * cell;
            if (half > 0) rect(ctx, cx - half, cy + y, half * 2, cell, color);
        }
    }

    SQ.Art._rect = rect;
    SQ.Art._blob = blob;

    // Cheap deterministic pseudo-random for scenery that must not jitter.
    function seeded(seed) {
        var s = seed || 1;
        return function () { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    }

    function starfield(ctx, x, y, w, h, count, t, seed) {
        var next = seeded(seed);
        for (var i = 0; i < count; i++) {
            var sx = Math.floor(x + next() * w), sy = Math.floor(y + next() * h);
            var twinkle = (Math.floor(t / 400) + i) % 5 === 0;
            rect(ctx, sx, sy, 1, 1, twinkle ? C.gold : C.stars);
        }
    }

    function moon(ctx, cx, cy, r, full) {
        blob(ctx, cx, cy, r, 2, C.moon);
        if (!full) blob(ctx, cx + r * 0.55, cy - r * 0.25, r * 0.85, 2, C.nightSky);
    }

    // Falling snow clipped to a rectangle. `heavy` is the storm version.
    function snowfall(ctx, x, y, w, h, t, count, heavy) {
        var next = seeded(heavy ? 77 : 41);
        for (var i = 0; i < count; i++) {
            var px = next() * w, speed = 0.012 + next() * 0.02, phase = next() * h;
            var drift = heavy ? t * 0.03 : Math.sin(t / 900 + i) * 4;
            var sy = (phase + t * speed) % h;
            var sx = ((px + drift) % w + w) % w;
            rect(ctx, x + sx, y + sy, heavy && i % 3 === 0 ? 2 : 1, heavy && i % 3 === 0 ? 2 : 1, C.snow);
        }
    }
    SQ.Art.snowfall = snowfall;

    function snowyHills(ctx, top) {
        rect(ctx, 0, top, W, H - top, C.snowShade);
        for (var x = 0; x < W; x += 4) {
            var h = Math.round(6 + 5 * Math.sin(x / 37) + 3 * Math.sin(x / 13));
            rect(ctx, x, top - h, 4, h, C.snow);
        }
        rect(ctx, 0, top, W, H - top, C.snow);
    }

    function pineTree(ctx, x, base, size, color) {
        for (var i = 0; i < size; i++) {
            var w = 2 + i * 2;
            rect(ctx, x - w / 2, base - size * 2 + i * 2, w, 2, color);
        }
        rect(ctx, x - 1, base, 2, 3, C.furDark);
    }

    // ---- Stable interior: the backdrop behind most screens -----------
    SQ.Art.drawStableBackdrop = function (ctx, t, h) {
        h = h || H;
        // plank wall
        for (var x = 0; x < W; x += 16) {
            rect(ctx, x, 0, 16, h, (x / 16) % 2 ? C.woodMid : '#56331f');
            rect(ctx, x, 0, 1, H, C.woodDark);
        }
        // window, upper-right, with snow falling outside
        var wx = W - 92, wy = 20, ww = 70, wh = 54;
        rect(ctx, wx - 4, wy - 4, ww + 8, wh + 8, C.woodDark);
        rect(ctx, wx, wy, ww, wh, C.nightSky);
        starfield(ctx, wx, wy, ww, wh - 14, 14, t, 5);
        moon(ctx, wx + 52, wy + 14, 7);
        rect(ctx, wx, wy + wh - 10, ww, 10, C.snow);
        snowfall(ctx, wx, wy, ww, wh, t, 26, false);
        rect(ctx, wx + ww / 2 - 1, wy, 2, wh, C.woodDark);
        rect(ctx, wx, wy + wh / 2 - 1, ww, 2, C.woodDark);
        // roof beam with a garland and baubles
        rect(ctx, 0, 6, W, 8, C.woodDark);
        rect(ctx, 0, 6, W, 1, C.woodLight);
        for (x = 0; x < W; x += 6) {
            var sag = Math.round(3 * Math.sin((x % 80) / 80 * Math.PI));
            rect(ctx, x, 14 + sag, 6, 4, C.pine);
            if (x % 24 === 0) blob(ctx, x + 3, 21 + sag, 2, 1, x % 48 ? C.gold : C.red);
        }
        // straw floor
        rect(ctx, 0, h - 30, W, 30, '#b48a3c');
        var next = seeded(9);
        for (var i = 0; i < 90; i++) {
            rect(ctx, next() * W, h - 30 + next() * 30, 3 + next() * 5, 1, i % 2 ? '#d8b45a' : '#8a6626');
        }
        // hay bale, left
        rect(ctx, 10, h - 50, 46, 22, '#c9a24a');
        rect(ctx, 10, h - 50, 46, 2, '#e2c26a');
        rect(ctx, 22, h - 50, 2, 22, '#8a6626');
        rect(ctx, 42, h - 50, 2, 22, '#8a6626');
    };

    // ---- Title: snowy night outside the stable ------------------------
    SQ.Art.drawTitle = function (ctx, t) {
        rect(ctx, 0, 0, W, H, C.nightSky);
        rect(ctx, 0, 60, W, 60, C.nightSky2);
        starfield(ctx, 0, 0, W, 110, 70, t, 3);
        moon(ctx, W - 60, 100, 12, true);
        snowyHills(ctx, 180);
        pineTree(ctx, 26, 184, 18, C.pine);
        pineTree(ctx, W - 30, 182, 20, C.pine);
        pineTree(ctx, W - 64, 186, 12, C.greenDark);
        // the rest of the scene was laid out on a 320x240 grid; centre it
        ctx.save();
        ctx.translate(80, 30);
        pineTree(ctx, 24, 152, 16, C.pine);
        pineTree(ctx, 52, 156, 11, C.greenDark);
        // stable with glowing window and a snowy roof
        var sx = 150, sy = 96;
        rect(ctx, sx, sy, 92, 58, C.woodMid);
        for (var x = sx; x < sx + 92; x += 8) rect(ctx, x, sy, 1, 58, C.woodDark);
        for (var r = 0; r < 14; r++) rect(ctx, sx - 8 + r * 2, sy - r * 2, 108 - r * 4, 2, r < 3 ? C.snow : C.woodDark);
        rect(ctx, sx + 14, sy + 16, 20, 16, C.candle);
        rect(ctx, sx + 23, sy + 16, 2, 16, C.woodDark);
        rect(ctx, sx + 54, sy + 24, 26, 34, C.woodDark);
        // Zzz drifting out of the stable
        var z = Math.floor(t / 600) % 3;
        SQ.drawText(ctx, 'Z', sx + 84, sy - 6 - z * 5, 1, C.snow);
        if (z > 0) SQ.drawText(ctx, 'Z', sx + 92, sy - 16 - z * 4, 1, C.snowShade);
        // the parked sleigh
        var kx = 64, ky = 138;
        rect(ctx, kx, ky, 54, 14, C.red);
        rect(ctx, kx + 40, ky - 10, 14, 10, C.red);
        rect(ctx, kx, ky, 54, 2, C.gold);
        rect(ctx, kx - 4, ky + 16, 64, 2, C.gold);
        rect(ctx, kx + 60, ky + 10, 2, 8, C.gold);
        rect(ctx, kx + 8, ky - 8, 24, 8, C.redDark); // sack of presents
        blob(ctx, kx + 20, ky - 10, 7, 2, '#8a5a32');
        ctx.restore();
        snowfall(ctx, 0, 0, W, H, t, 80, false);
    };

    // ---- Santa portrait ---------------------------------------------
    // moods: jolly, laugh, worried, despair, cheer. Drawn on a 4px grid,
    // about 160px tall at scale 1, top-centred on (cx, y).
    SQ.Art.drawSanta = function (ctx, cx, y, scale, mood, t) {
        var u = 4 * (scale || 1);
        var bob = (mood === 'despair') ? 0 : Math.round(Math.sin(t / 300) * 1.5);
        if (mood === 'laugh' || mood === 'cheer') bob = Math.floor(t / 140) % 2 ? -2 : 0;
        ctx.save();
        ctx.translate(Math.round(cx), Math.round(y + bob));
        function R(gx, gy, gw, gh, col) { rect(ctx, gx * u, gy * u, gw * u, gh * u, col); }

        // coat shoulders
        R(-18, 30, 36, 10, C.red);
        R(-18, 30, 36, 1, '#e04048');
        R(-2, 31, 4, 9, C.white);
        // beard (under the face so the cheeks overlap it)
        var beard = [20, 22, 22, 22, 20, 18, 16, 14, 12, 8];
        for (var i = 0; i < beard.length; i++) R(-beard[i] / 2, 21 + i, beard[i], 1, i % 3 === 2 ? C.beardShade : C.beard);
        // face
        R(-9, 11, 18, 11, C.skin);
        R(-9, 11, 2, 10, C.skinShade);
        // hat: droops sideways in despair
        var droop = mood === 'despair' ? 2 : 0;
        var hat = [[2, 4], [4, 6], [5, 9], [4, 12], [3, 14], [2, 16], [1, 18], [0, 20]];
        for (i = 0; i < hat.length; i++) R(-10 + hat[i][0] + (i < 3 ? droop * (3 - i) : 0), 2 + i, hat[i][1], 1, C.red);
        R(-12 + droop * 3, 0, 4, 3, C.white);      // pompom
        R(-12, 9, 24, 3, C.white);                 // fur trim
        R(-12, 11, 24, 1, C.beardShade);
        // brows
        if (mood === 'worried' || mood === 'despair') {
            R(-7, 12, 3, 1, C.beard); R(-5, 11, 1, 1, C.beard);
            R(4, 12, 3, 1, C.beard); R(4, 11, 1, 1, C.beard);
        } else {
            R(-7, 12, 4, 1, C.beard); R(3, 12, 4, 1, C.beard);
        }
        // eyes
        if (mood === 'laugh' || mood === 'cheer') {
            R(-7, 15, 1, 1, C.ink); R(-6, 14, 2, 1, C.ink); R(-4, 15, 1, 1, C.ink);
            R(3, 15, 1, 1, C.ink); R(4, 14, 2, 1, C.ink); R(6, 15, 1, 1, C.ink);
        } else if (mood === 'despair') {
            R(-6, 15, 3, 1, C.ink); R(3, 15, 3, 1, C.ink);
            R(-5, 16 + (Math.floor(t / 500) % 3), 1, 1, '#7fc8f8'); // a tear rolling
        } else {
            var blink = Math.floor(t / 3000) % 4 === 0 && (t % 3000) < 140;
            R(-6, blink ? 15 : 14, 2, blink ? 1 : 2, C.ink);
            R(4, blink ? 15 : 14, 2, blink ? 1 : 2, C.ink);
            if (!blink) { R(-6, 14, 1, 1, C.white); R(4, 14, 1, 1, C.white); }
        }
        // rosy cheeks + nose
        R(-8, 17, 3, 2, '#e8828a');
        R(5, 17, 3, 2, '#e8828a');
        R(-1, 16, 3, 3, '#e8968a');
        // moustache
        R(-7, 19, 6, 2, C.beard); R(1, 19, 6, 2, C.beard);
        R(-8, 20, 1, 1, C.beard); R(7, 20, 1, 1, C.beard);
        // mouth
        if (mood === 'laugh' || mood === 'cheer') {
            R(-3, 21, 6, 3, '#5a1a1a'); R(-2, 23, 4, 1, '#d8505a');
        } else if (mood === 'jolly') {
            R(-3, 21, 6, 1, '#5a1a1a'); R(-2, 22, 4, 1, '#5a1a1a');
        } else if (mood === 'worried') {
            R(-1, 21, 2, 2, '#5a1a1a');
        } else {
            R(-2, 22, 4, 1, '#5a1a1a'); R(-3, 23, 1, 1, '#5a1a1a'); R(2, 23, 1, 1, '#5a1a1a');
        }
        // sweat drop when worried
        if (mood === 'worried') R(9, 13 + (Math.floor(t / 400) % 2), 1, 2, '#7fc8f8');
        ctx.restore();
        // sparkles when cheering
        if (mood === 'cheer') {
            for (var s = 0; s < 6; s++) {
                var on = (Math.floor(t / 200) + s) % 3 === 0;
                if (on) rect(ctx, cx + Math.cos(s) * 90, y + 30 + (s * 23) % 90, 2, 2, C.gold);
            }
        }
    };

    // Santa standing in the stable: the scene for his lines. He sits low and
    // centred so his speech has the top third of the scene to itself.
    SQ.Art.drawSantaScene = function (ctx, t, mood) {
        SQ.Art.drawStableBackdrop(ctx, t, SQ.SCENE_H);
        SQ.Art.drawSanta(ctx, W / 2, SQ.SCENE_H - 92, 0.58, mood, t);
    };

    // ---- Reindeer --------------------------------------------------
    function antlers(ctx, hx, hy, dir) {
        var a = C.antler;
        rect(ctx, hx - 4, hy - 16, 2, 12, a); rect(ctx, hx - 10, hy - 16, 6, 2, a); rect(ctx, hx - 10, hy - 22, 2, 6, a);
        rect(ctx, hx + 4, hy - 16, 2, 12, a); rect(ctx, hx + 6, hy - 16, 6, 2, a); rect(ctx, hx + 10, hy - 22, 2, 6, a);
        rect(ctx, hx - 4, hy - 22, 2, 6, a); rect(ctx, hx + 4, hy - 22, 2, 6, a);
    }

    function reindeerHead(ctx, hx, hy, awake, id, t, dir) {
        var isRudolph = id === 'rudolph';
        antlers(ctx, hx, hy, dir);
        blob(ctx, hx, hy, 10, 2, C.fur);
        rect(ctx, hx + dir * 4, hy, dir * 14, 10, C.fur);          // snout
        rect(ctx, hx + dir * 4, hy + 6, dir * 14, 4, C.furLight);
        rect(ctx, hx - dir * 12, hy - 8, dir * 6, 4, C.furDark);     // ear
        var noseX = hx + dir * 18 - (dir > 0 ? 0 : 6);
        if (isRudolph) {
            var glow = awake && Math.floor(t / 300) % 2 === 0;
            if (glow) blob(ctx, noseX + 3, hy + 3, 7, 1, 'rgba(255,60,60,0.35)');
            blob(ctx, noseX + 3, hy + 3, 4, 1, awake ? '#ff3030' : '#a82020');
        } else {
            rect(ctx, noseX, hy, 6, 5, C.furDark);
        }
        if (awake) {
            rect(ctx, hx + dir * 2 - 2, hy - 4, 4, 4, C.ink);
            rect(ctx, hx + dir * 2 - 1, hy - 4, 1, 1, C.white);
        } else {
            rect(ctx, hx + dir * 2 - 3, hy - 2, 5, 1, C.ink);
        }
    }

    // The question banner: one reindeer in its stall, asleep or awake.
    SQ.Art.drawReindeerBanner = function (ctx, x, y, w, h, id, awake, t) {
        var info = SQ.REINDEER[id] || { accent: C.gold };
        ctx.save();
        ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
        // stall
        for (var px = x; px < x + w; px += 14) {
            rect(ctx, px, y, 14, h, ((px - x) / 14) % 2 ? C.woodMid : '#56331f');
            rect(ctx, px, y, 1, h, C.woodDark);
        }
        rect(ctx, x, y + h - 18, w, 18, '#b48a3c');
        var next = seeded(id.length * 13);
        for (var i = 0; i < 40; i++) rect(ctx, x + next() * w, y + h - 18 + next() * 18, 4, 1, '#d8b45a');
        rect(ctx, x, y + h - 40, 50, 3, C.woodDark);          // stall gate rails
        rect(ctx, x + w - 50, y + h - 40, 50, 3, C.woodDark);
        rect(ctx, x, y + h - 28, 50, 3, C.woodDark);
        rect(ctx, x + w - 50, y + h - 28, 50, 3, C.woodDark);

        var cx = x + w / 2, floor = y + h - 14;
        if (awake) {
            // standing tall, head up, bell on the collar
            var hop = Math.floor(t / 180) % 2 ? -2 : 0;
            for (var l = 0; l < 4; l++) rect(ctx, cx - 26 + l * 16 + (l > 1 ? 4 : 0), floor - 26 + hop, 5, 26 - hop, C.furDark);
            oval(ctx, cx, floor - 34 + hop, 34, 14, 2, C.fur);
            oval(ctx, cx, floor - 28 + hop, 26, 6, 2, C.furLight);
            rect(ctx, cx + 20, floor - 62 + hop, 12, 30, C.fur);    // neck
            rect(ctx, cx + 18, floor - 46 + hop, 16, 4, info.accent); // collar
            blob(ctx, cx + 26, floor - 40 + hop, 3, 1, C.gold);       // bell
            rect(ctx, cx - 36, floor - 40 + hop, 4, 6, C.furLight);   // tail
            reindeerHead(ctx, cx + 30, floor - 70 + hop, true, id, t, 1);
            // sparkle to sell the wake-up
            for (var s = 0; s < 5; s++) {
                if ((Math.floor(t / 160) + s) % 2) rect(ctx, cx - 70 + s * 36, y + 14 + (s * 17) % 30, 2, 2, C.gold);
            }
        } else {
            // curled up on the straw, head resting, breathing slowly
            var breathe = Math.round(Math.sin(t / 700) * 1.5);
            oval(ctx, cx - 6, floor - 14, 38, 16 + breathe, 2, C.fur);
            oval(ctx, cx - 6, floor - 6, 30, 6, 2, C.furLight);
            rect(ctx, cx - 30, floor - 4, 24, 4, C.furDark);           // tucked legs
            rect(ctx, cx + 18, floor - 20, 16, 4, info.accent);        // collar
            reindeerHead(ctx, cx + 38, floor - 10, false, id, t, 1);
            // drifting Zzz
            var zt = (t / 900) % 3;
            for (var z = 0; z < 3; z++) {
                var age = (zt + z) % 3;
                SQ.drawText(ctx, 'Z', cx + 56 + age * 10, floor - 30 - age * 14, 1 + (age > 1.5 ? 1 : 0), C.snow);
            }
        }
        ctx.restore();
    };

    // Tiny HUD head: bright with eyes open once awake, dim and Zzz'd before.
    SQ.Art.drawHudHead = function (ctx, x, y, awake, isRudolph) {
        var fur = awake ? C.fur : '#4a3a30';
        var ant = awake ? C.antler : '#6a6050';
        rect(ctx, x - 3, y - 5, 1, 3, ant); rect(ctx, x + 2, y - 5, 1, 3, ant);
        rect(ctx, x - 4, y - 5, 1, 1, ant); rect(ctx, x + 3, y - 5, 1, 1, ant);
        rect(ctx, x - 2, y - 2, 5, 5, fur);
        rect(ctx, x - 1, y + 3, 3, 2, fur);
        if (awake) { rect(ctx, x - 1, y, 1, 1, C.ink); rect(ctx, x + 1, y, 1, 1, C.ink); }
        if (isRudolph) rect(ctx, x, y + 4, 1, 1, awake ? '#ff3030' : '#802020');
    };

    // Stable lantern. `outFor` = ms since it went out, for the smoke wisp.
    SQ.Art.drawLantern = function (ctx, x, y, lit, t, outFor) {
        rect(ctx, x + 2, y - 2, 3, 1, C.antler);      // hook
        rect(ctx, x, y, 7, 2, C.woodHi);
        rect(ctx, x, y + 2, 7, 7, lit ? C.candle : '#3a3530');
        rect(ctx, x, y + 2, 1, 7, C.woodHi);
        rect(ctx, x + 6, y + 2, 1, 7, C.woodHi);
        rect(ctx, x, y + 9, 7, 2, C.woodHi);
        if (lit) {
            var f = Math.floor(t / 130) % 3;
            rect(ctx, x + 3, y + 4 + (f === 1 ? 1 : 0), 1, 3, C.white);
        } else if (outFor !== undefined && outFor < 2200) {
            var k = outFor / 2200;
            ctx.save();
            ctx.globalAlpha = 1 - k;
            rect(ctx, x + 3 + Math.round(Math.sin(outFor / 120) * 2), y - 3 - k * 10, 2, 2, '#c0c0c0');
            rect(ctx, x + 2 - Math.round(Math.sin(outFor / 150) * 2), y - 6 - k * 14, 2, 2, '#a0a0a0');
            ctx.restore();
        }
    };

    // ---- Sleigh flying across the sky, for the win endings -----------
    function flyingSleigh(ctx, x, y, count, t) {
        // reindeer team in pairs ahead of the sleigh, Rudolph leading
        for (var i = 0; i < count; i++) {
            var rx = x + 30 + Math.floor(i / 2) * 18 + (i % 2) * 4;
            var ry = y - 4 - (i % 2) * 6 - Math.floor(i / 2) * 3 + (Math.floor(t / 150 + i) % 2);
            rect(ctx, rx, ry, 10, 4, C.black);
            rect(ctx, rx + 9, ry - 4, 3, 4, C.black);
            rect(ctx, rx + 9, ry - 7, 1, 3, C.black); rect(ctx, rx + 11, ry - 7, 1, 3, C.black);
            rect(ctx, rx + 1, ry + 4, 1, 3, C.black); rect(ctx, rx + 8, ry + 4, 1, 3, C.black);
        }
        var lead = x + 30 + Math.floor((count - 1) / 2) * 18 + 16;
        if (count === 9) blob(ctx, lead, y - 16, 2, 1, Math.floor(t / 250) % 2 ? '#ff3030' : '#ff7070');
        rect(ctx, x, y, 24, 8, C.black);
        rect(ctx, x + 18, y - 6, 6, 6, C.black);
        rect(ctx, x - 2, y + 9, 28, 1, C.black);
        blob(ctx, x + 8, y - 3, 5, 1, C.black); // Santa + sack
        rect(ctx, x + 24, y + 2, lead - x - 24, 1, C.black); // reins
    }

    // Ending layout (all three): scene in y0-188, the game overlays a
    // headline, the reindeer count and the restart prompt below that.
    SQ.Art.drawEndingPerfect = function (ctx, t) {
        rect(ctx, 0, 0, W, H, C.nightSky);
        starfield(ctx, 0, 0, W, 190, 110, t, 11);
        moon(ctx, W / 2, 96, 54, true);
        snowyHills(ctx, 206);
        pineTree(ctx, 40, 208, 16, C.pine);
        pineTree(ctx, W - 40, 208, 18, C.pine);
        var p = (t / 7000) % 1;
        flyingSleigh(ctx, -140 + p * (W + 200), 116 - Math.sin(p * Math.PI) * 34, 9, t);
    };

    SQ.Art.drawEndingWin = function (ctx, t, count) {
        rect(ctx, 0, 0, W, H, C.nightSky2);
        moon(ctx, W - 80, 44, 14, false);
        snowyHills(ctx, 210);
        pineTree(ctx, 50, 212, 14, C.pine);
        pineTree(ctx, W - 50, 212, 15, C.pine);
        var p = (t / 10000) % 1;
        flyingSleigh(ctx, -140 + p * (W + 200), 130 - Math.sin(p * Math.PI) * 24, count || 7, t);
        snowfall(ctx, 0, 0, W, H, t, 140, true);
    };

    SQ.Art.drawEndingCancelled = function (ctx, t) {
        SQ.Art.drawStableBackdrop(ctx, t);
        SQ.UI.drawScrim(ctx, 0, 0, W, H, 0.45);
        SQ.Art.drawSanta(ctx, W / 2, 24, 1, 'despair', t);
        // two snoring reindeer either side
        var zt = Math.floor(t / 700) % 3;
        [[80, 196], [W - 80, 196]].forEach(function (p, i) {
            oval(ctx, p[0], p[1], 26, 12, 2, C.fur);
            blob(ctx, p[0] + (i ? -26 : 26), p[1] + 2, 7, 2, C.fur);
            SQ.drawText(ctx, 'Z', p[0] + (i ? -30 : 30), p[1] - 20 - zt * 6, 1, C.snow);
        });
    };
})();
