// Interface widgets, in the style of a 90s point-and-click adventure: speech
// floats over the scene as outlined, bubbly lettering, and the answers are
// dialogue choices in the slim black panel under the painting.
//
// All sizes are in logical pixels (the 480x270 grid); the canvas renders at
// x4, so a size-11 line is 44 real pixels tall at 1080p.
var SQ = SQ || {};
SQ.UI = {};

(function () {
    var C = SQ.COLORS, P = SQ.PANEL;
    var rect = SQ.Art._rect;

    SQ.FONT_BODY = "'Chewy', 'Trebuchet MS', sans-serif";
    SQ.FONT_LOGO = SQ.FONT_BODY;

    // Ask for the web fonts up front: a canvas doesn't trigger the download
    // by itself. The game loop redraws every frame, so text simply switches
    // to the real face once it arrives.
    if (document.fonts && document.fonts.load) {
        
        document.fonts.load("10px 'Chewy'");
    }

    var measureCtx = document.createElement('canvas').getContext('2d');

    function font(size, family) { return size + 'px ' + (family || SQ.FONT_BODY); }

    SQ.UI.measure = function (text, size, family) {
        measureCtx.font = font(size, family);
        return measureCtx.measureText(text).width;
    };

    // Word-wraps to lines no wider than maxW.
    SQ.UI.wrap = function (text, size, maxW, family) {
        var words = String(text).split(' '), lines = [], cur = '';
        for (var i = 0; i < words.length; i++) {
            var test = cur ? cur + ' ' + words[i] : words[i];
            if (cur && SQ.UI.measure(test, size, family) > maxW) { lines.push(cur); cur = words[i]; }
            else cur = test;
        }
        if (cur) lines.push(cur);
        return lines;
    };

    // One line of text with its top edge at y.
    //   o.align   'left' | 'center' | 'right'   (default left)
    //   o.outline black outline width in logical px (0 = none)
    //   o.family  font stack (default the dialogue font)
    SQ.UI.text = function (ctx, text, x, y, size, color, o) {
        o = o || {};
        ctx.save();
        ctx.font = font(size, o.family);
        ctx.textAlign = o.align || 'left';
        ctx.textBaseline = 'top';
        if (o.outline) {
            ctx.lineJoin = 'round';
            ctx.lineWidth = o.outline * 2;
            ctx.strokeStyle = o.outlineColor || '#000';
            ctx.strokeText(text, x, y);
        }
        ctx.fillStyle = color;
        ctx.fillText(text, x, y);
        ctx.restore();
    };

    // Darkens a band of artwork so overlaid text stays readable.
    SQ.UI.drawScrim = function (ctx, x, y, w, h, alpha) {
        ctx.save();
        ctx.globalAlpha = alpha === undefined ? 0.72 : alpha;
        rect(ctx, x, y, w, h, C.black);
        ctx.restore();
    };

    // A band that fades from clear at the top to dark at the bottom, so a
    // caption can sit on a painting without a hard-edged box.
    SQ.UI.drawFade = function (ctx, y, h, alpha) {
        var g = ctx.createLinearGradient(0, y, 0, y + h);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.45, 'rgba(0,0,0,' + (alpha * 0.8) + ')');
        g.addColorStop(1, 'rgba(0,0,0,' + alpha + ')');
        ctx.fillStyle = g;
        ctx.fillRect(0, y, SQ.WIDTH, h);
    };

    // Big cartoon logo lettering: thick outline plus a drop shadow.
    SQ.UI.drawLogo = function (ctx, text, cx, y, size, color) {
        var ow = size * 0.09;
        SQ.UI.text(ctx, text, cx + size * 0.07, y + size * 0.09, size, '#2a0a3a',
            { align: 'center', family: SQ.FONT_LOGO, outline: ow, outlineColor: '#2a0a3a' });
        SQ.UI.text(ctx, text, cx, y, size, color, { align: 'center', family: SQ.FONT_LOGO, outline: ow });
    };

    // Speech: word-wrapped, centred, outlined lines starting at y. Returns
    // the height used.
    SQ.UI.drawSpeech = function (ctx, text, cx, y, color, maxW, size) {
        size = size || 11;
        var lineH = Math.round(size * 1.1);
        maxW = maxW || SQ.WIDTH - 40;
        var lines = SQ.UI.wrap(text, size, maxW);
        // Balance the lines: narrow the wrap width as far as it goes without
        // adding a line, so there's no lonely word left on the last one.
        if (lines.length > 1) {
            var lo = maxW / lines.length, hi = maxW;
            while (hi - lo > 2) {
                var mid = (lo + hi) / 2;
                if (SQ.UI.wrap(text, size, mid).length > lines.length) lo = mid; else hi = mid;
            }
            lines = SQ.UI.wrap(text, size, hi);
        }
        for (var i = 0; i < lines.length; i++) {
            SQ.UI.text(ctx, lines[i], cx, y + i * lineH, size, color, { align: 'center', outline: 1.1 });
        }
        return lines.length * lineH;
    };

    // The black interface panel under the scene.
    SQ.UI.drawPanelBg = function (ctx, top) {
        top = top === undefined ? SQ.SCENE_H : top;
        rect(ctx, 0, top, SQ.WIDTH, SQ.HEIGHT - top, P.bg);
        rect(ctx, 0, top, SQ.WIDTH, 0.5, P.rule);
    };

    // Status row along the top of the panel: question count and lanterns on
    // the left, the nine reindeer heads on the right, a header in between.
    //   awake:   array of booleans, one per reindeer
    //   strikes: lanterns blown out so far
    //   outAt:   performance.now() when the latest lantern went out
    SQ.UI.drawStatus = function (ctx, t, qNum, total, awake, strikes, outAt) {
        var y = SQ.SCENE_H + 2;
        if (qNum) SQ.UI.text(ctx, 'Q' + qNum + '/' + total, 5, y, 8, C.gold);
        for (var i = 0; i < SQ.MAX_STRIKES; i++) {
            var lit = i >= strikes;
            var outFor = (!lit && i === strikes - 1 && outAt) ? (t - outAt) : undefined;
            SQ.Art.drawLantern(ctx, 30 + i * 10, y + 1, lit, t, outFor);
        }
        var gap = 10, startX = SQ.WIDTH - awake.length * gap + 2;
        for (i = 0; i < awake.length; i++) {
            SQ.Art.drawHudHead(ctx, startX + i * gap, y + 6, awake[i], i === awake.length - 1);
        }
    };

    var HEADER_CX = (62 + SQ.WIDTH - 94) / 2;

    // Header line in the status row, centred between lanterns and heads.
    SQ.UI.drawHeader = function (ctx, text, color) {
        SQ.UI.text(ctx, text, HEADER_CX, SQ.SCENE_H + 2, 8, color || C.gold, { align: 'center' });
    };

    // Dialogue choices as a 2x2 grid of boxes, quiz-show style:
    //   A  B
    //   C  D
    // On reveal the right answer's box goes green and a wrong pick goes red;
    // the rest dim.
    // Shared by the renderer and the click hit-test so they can't drift apart.
    var BOX_W = 226, BOX_H = 22, GAP_X = 8, GAP_Y = 3;
    SQ.UI.choiceRect = function (i) {
        var left = (SQ.WIDTH - (BOX_W * 2 + GAP_X)) / 2;
        return {
            x: left + (i % 2) * (BOX_W + GAP_X),
            y: SQ.SCENE_H + 15 + Math.floor(i / 2) * (BOX_H + GAP_Y),
            w: BOX_W, h: BOX_H
        };
    };

    // A lozenge: a rectangle with pointed ends, like a quiz-show answer bar.
    function lozenge(ctx, r) {
        var tip = r.h / 2;
        ctx.beginPath();
        ctx.moveTo(r.x, r.y + r.h / 2);
        ctx.lineTo(r.x + tip, r.y);
        ctx.lineTo(r.x + r.w - tip, r.y);
        ctx.lineTo(r.x + r.w, r.y + r.h / 2);
        ctx.lineTo(r.x + r.w - tip, r.y + r.h);
        ctx.lineTo(r.x + tip, r.y + r.h);
        ctx.closePath();
    }

    SQ.UI.drawChoices = function (ctx, options, correctIndex, revealed, pickedIndex, hoverIndex) {
        var letters = ['A', 'B', 'C', 'D'];
        for (var i = 0; i < options.length; i++) {
            var r = SQ.UI.choiceRect(i);
            var fill = '#160f2a', edge = '#5a44a0', color = '#f4f0ff', letterColor = P.choiceHover;
            if (revealed) {
                if (i === correctIndex) { fill = '#1d7a3e'; edge = P.right; color = '#fff'; letterColor = '#fff'; }
                else if (i === pickedIndex) { fill = '#8a1f2a'; edge = P.wrong; color = '#fff'; letterColor = '#fff'; }
                else { fill = '#0d0918'; edge = '#2a2048'; color = '#4a3a70'; letterColor = '#3a2d58'; }
            } else if (i === hoverIndex) {
                fill = '#c98a12'; edge = P.choiceHover; color = '#1a0f00'; letterColor = '#1a0f00';
            }
            lozenge(ctx, r);
            ctx.fillStyle = fill;
            ctx.fill();
            ctx.lineWidth = 0.75;
            ctx.strokeStyle = edge;
            ctx.stroke();

            // Shrink long answers to fit the box rather than overflow it.
            var size = 12, maxW = r.w - 34;
            while (size > 8 && SQ.UI.measure(options[i], size) > maxW) size -= 0.5;
            var ty = r.y + (r.h - size) / 2 + 0.5;
            SQ.UI.text(ctx, letters[i] + ':', r.x + 13, r.y + (r.h - 12) / 2 + 0.5, 12, letterColor);
            SQ.UI.text(ctx, options[i], r.x + 25, ty, size, color);
        }
    };

    SQ.UI.drawBlinkPrompt = function (ctx, text, x, y, t, size, color, align) {
        if (Math.floor(t / 500) % 2 === 0) {
            SQ.UI.text(ctx, text, x, y, size, color || C.white, { align: align || 'center' });
        }
    };

    SQ.UI.drawCentered = function (ctx, text, cx, y, size, color, o) {
        o = o || {};
        o.align = 'center';
        SQ.UI.text(ctx, text, cx, y, size, color, o);
    };
})();
