// Interface widgets, in the style of a 90s point-and-click adventure: speech
// floats over the scene as outlined coloured text, and the room's answers
// are dialogue choices in the black panel under the scene.
var SQ = SQ || {};
SQ.UI = {};

(function () {
    var C = SQ.COLORS, P = SQ.PANEL;
    var rect = SQ.Art._rect;

    // Darkens a band of artwork so overlaid text stays readable.
    SQ.UI.drawScrim = function (ctx, x, y, w, h, alpha) {
        ctx.save();
        ctx.globalAlpha = alpha === undefined ? 0.72 : alpha;
        rect(ctx, x, y, w, h, C.black);
        ctx.restore();
    };

    // Text with a solid black outline -- the adventure-game speech look.
    // `thick` doubles the outline for big logo lettering.
    function outlined(ctx, text, x, y, scale, color, thick) {
        var o = thick ? 2 : Math.max(1, scale || 1);
        for (var dx = -o; dx <= o; dx++) {
            for (var dy = -o; dy <= o; dy++) {
                if (dx || dy) SQ.drawText(ctx, text, x + dx, y + dy, scale, C.black);
            }
        }
        SQ.drawText(ctx, text, x, y, scale, color);
    }

    SQ.UI.drawOutlined = function (ctx, text, cx, y, scale, color, thick) {
        var w = SQ.textWidth(text, scale);
        outlined(ctx, text, Math.round(cx - w / 2), y, scale, color, thick);
        return w;
    };

    // Logo lettering: thick outline plus a drop shadow.
    SQ.UI.drawLogo = function (ctx, text, cx, y, scale, color) {
        var w = SQ.textWidth(text, scale), x = Math.round(cx - w / 2);
        SQ.drawText(ctx, text, x + 3, y + 3, scale, '#2a0a3a');
        outlined(ctx, text, x, y, scale, color, true);
    };

    // Speech: word-wrapped, centred lines of outlined text starting at y.
    // Double size by default -- it has to read from the back of a room.
    SQ.UI.drawSpeech = function (ctx, text, cx, y, color, maxW, scale) {
        scale = scale || 2;
        var lineH = SQ.FONT_H * scale + 2 + scale;
        var lines = SQ.wrapText(text, scale, maxW || SQ.WIDTH - 24);
        for (var i = 0; i < lines.length; i++) {
            SQ.UI.drawOutlined(ctx, lines[i], cx, y + i * lineH, scale, color);
        }
        return lines.length * lineH;
    };

    // The black interface panel under the scene.
    SQ.UI.drawPanelBg = function (ctx, top) {
        top = top === undefined ? SQ.SCENE_H : top;
        rect(ctx, 0, top, SQ.WIDTH, SQ.HEIGHT - top, P.bg);
        rect(ctx, 0, top, SQ.WIDTH, 1, P.rule);
    };

    // Status row along the top of the panel: question count and lanterns on
    // the left, the nine reindeer heads on the right, a header in between.
    //   awake:   array of booleans, one per reindeer
    //   strikes: lanterns blown out so far
    //   outAt:   performance.now() when the latest lantern went out
    SQ.UI.drawStatus = function (ctx, t, qNum, total, awake, strikes, outAt) {
        var y = SQ.SCENE_H + 4;
        if (qNum) SQ.drawText(ctx, 'Q' + qNum + '/' + total, 4, y + 3, 1, C.gold);
        for (var i = 0; i < SQ.MAX_STRIKES; i++) {
            var lit = i >= strikes;
            var outFor = (!lit && i === strikes - 1 && outAt) ? (t - outAt) : undefined;
            SQ.Art.drawLantern(ctx, 34 + i * 10, y + 1, lit, t, outFor);
        }
        var gap = 10, startX = SQ.WIDTH - awake.length * gap + 2;
        for (i = 0; i < awake.length; i++) {
            SQ.Art.drawHudHead(ctx, startX + i * gap, y + 6, awake[i], i === awake.length - 1);
        }
    };

    // Header line in the panel, centred between lanterns and heads.
    SQ.UI.drawHeader = function (ctx, text, color) {
        SQ.UI.drawCentered(ctx, text, (66 + SQ.WIDTH - 94) / 2, SQ.SCENE_H + 7, 1, color || C.gold);
    };

    // Dialogue choices, one per line at double size. On reveal the right answer goes
    // green and a wrong pick goes red; the rest dim.
    // Shared by the renderer and the click hit-test so they can't drift apart.
    SQ.UI.choiceRect = function (i) {
        return { x: 8, y: SQ.SCENE_H + 16 + i * 17, w: SQ.WIDTH - 16, h: 17 };
    };

    SQ.UI.drawChoices = function (ctx, options, correctIndex, revealed, pickedIndex, hoverIndex) {
        var letters = ['A', 'B', 'C', 'D'];
        for (var i = 0; i < options.length; i++) {
            var r = SQ.UI.choiceRect(i), x = r.x + 2, y = r.y + 2;
            var color = P.choice, letterColor = P.letter;
            if (revealed) {
                if (i === correctIndex) { color = P.right; letterColor = P.right; }
                else if (i === pickedIndex) { color = P.wrong; letterColor = P.wrong; }
                else { color = '#4a3a70'; letterColor = '#3a2d58'; }
            } else if (i === hoverIndex) {
                color = P.choiceHover; letterColor = P.choiceHover;
            }
            SQ.drawText(ctx, letters[i], x, y, 2, letterColor);
            SQ.drawText(ctx, options[i], x + 24, y, 2, color);
            if (revealed && i === correctIndex) SQ.drawText(ctx, '<', x + 34 + SQ.textWidth(options[i], 2), y, 2, P.right);
        }
    };

    SQ.UI.drawBlinkPrompt = function (ctx, text, cx, y, t, scale, color) {
        if (Math.floor(t / 500) % 2 === 0) {
            var w = SQ.textWidth(text, scale);
            SQ.drawText(ctx, text, cx - w / 2, y, scale, color || C.white);
        }
    };

    SQ.UI.drawCentered = function (ctx, text, cx, y, scale, color) {
        var w = SQ.textWidth(text, scale);
        SQ.drawText(ctx, text, Math.round(cx - w / 2), y, scale, color);
        return w;
    };
})();
