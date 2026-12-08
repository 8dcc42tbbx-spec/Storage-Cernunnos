// Shared HUD / dialogue-box widgets built on top of art.js + pixelfont.js
var SQ = SQ || {};
SQ.UI = {};

(function () {
    var C = SQ.COLORS;
    var rect = SQ.Art._rect;

    // Cream card with a gold-and-wood bevel, used for dialogue + question boxes.
    SQ.UI.drawPanel = function (ctx, x, y, w, h) {
        rect(ctx, x, y, w, h, C.paper);
        rect(ctx, x, y, w, 3, C.gold);
        rect(ctx, x, y, 3, h, C.gold);
        rect(ctx, x, y + h - 3, w, 3, C.redDark);
        rect(ctx, x + w - 3, y, 3, h, C.redDark);
        rect(ctx, x + 3, y + 3, w - 6, h - 6, C.paper);
    };

    // Frame around a portrait so the space either side of a shrunk image
    // reads as deliberate rather than leftover gap.
    SQ.UI.drawFrame = function (ctx, r) {
        if (!r) return;
        rect(ctx, r.x - 2, r.y - 2, r.w + 4, 2, C.gold);
        rect(ctx, r.x - 2, r.y - 2, 2, r.h + 4, C.gold);
        rect(ctx, r.x - 2, r.y + r.h, r.w + 4, 2, C.redDark);
        rect(ctx, r.x + r.w, r.y - 2, 2, r.h + 4, C.redDark);
    };

    // Darkens a band of artwork so overlaid text stays readable.
    SQ.UI.drawScrim = function (ctx, x, y, w, h, alpha) {
        ctx.save();
        ctx.globalAlpha = alpha === undefined ? 0.72 : alpha;
        rect(ctx, x, y, w, h, C.black);
        ctx.restore();
    };

    // Top bar: question count + lanterns on the left, the NO ANSWER chip in
    // the middle, and the nine reindeer heads on the right.
    //   awake:   array of booleans, one per reindeer
    //   strikes: lanterns blown out so far
    //   outAt:   performance.now() when the latest lantern went out
    SQ.UI.drawHUD = function (ctx, t, qNum, total, awake, strikes, outAt, hint, hintIsButton) {
        rect(ctx, 0, 0, SQ.WIDTH, 14, C.black);
        SQ.drawText(ctx, 'Q' + qNum + '/' + total, 4, 4, 1, C.gold);
        for (var i = 0; i < SQ.MAX_STRIKES; i++) {
            var lit = i >= strikes;
            var outFor = (!lit && i === strikes - 1 && outAt) ? (t - outAt) : undefined;
            SQ.Art.drawLantern(ctx, 34 + i * 10, 2, lit, t, outFor);
        }
        var gap = 10, startX = SQ.WIDTH - awake.length * gap + 2;
        for (i = 0; i < awake.length; i++) {
            SQ.Art.drawHudHead(ctx, startX + i * gap, 7, awake[i], i === awake.length - 1);
        }
        if (hint) {
            var w = SQ.textWidth(hint, 1), hx = 130 - w / 2;
            if (hintIsButton) {
                rect(ctx, hx - 5, 2, w + 10, 11, C.redDark);
                rect(ctx, hx - 5, 2, w + 10, 1, C.red);
            }
            SQ.drawText(ctx, hint, hx, 4, 1, hintIsButton ? C.paper : C.paperDark);
        }
    };
    // Hit-box for the NO ANSWER chip, shared with game.js.
    SQ.UI.NO_ANSWER_BOX = { x: 96, y: 0, w: 68, h: 14 };

    SQ.UI.drawTimerBar = function (ctx, x, y, w, h, frac) {
        frac = Math.max(0, Math.min(1, frac));
        rect(ctx, x, y, w, h, C.woodDark);
        var color = frac > 0.5 ? C.green : (frac > 0.2 ? C.gold : C.red);
        rect(ctx, x, y, w * frac, h, color);
        rect(ctx, x, y, w, 1, C.black);
        rect(ctx, x, y + h - 1, w, 1, C.black);
    };

    SQ.UI.drawDialogue = function (ctx, x, y, w, h, text, scale) {
        SQ.UI.drawPanel(ctx, x, y, w, h);
        SQ.drawTextBlock(ctx, text, x + 8, y + 8, scale || 1, C.ink, w - 16, 4);
    };

    // options: array of 4 strings. On reveal the correct row turns green; if
    // the room's pick was wrong, that row turns red.
    SQ.UI.drawOptions = function (ctx, x, y, w, options, correctIndex, revealed, pickedIndex, hoverIndex) {
        var letters = ['A', 'B', 'C', 'D'];
        var rowH = SQ.UI.OPTION_ROW_H;
        for (var i = 0; i < options.length; i++) {
            var ry = y + i * rowH;
            var isCorrect = revealed && i === correctIndex;
            var isWrongPick = revealed && pickedIndex === i && i !== correctIndex;
            var isHover = !revealed && i === hoverIndex;
            var bg = isCorrect ? C.green : (isWrongPick ? C.red : (isHover ? '#fff8e4' : C.paper));
            var tab = isCorrect ? C.greenDark : (isWrongPick ? C.redDark : (isHover ? C.gold : C.red));
            var fg = (isCorrect || isWrongPick) ? C.white : C.ink;
            rect(ctx, x, ry, w, rowH - 2, bg);
            rect(ctx, x, ry, 14, rowH - 2, tab);
            SQ.drawText(ctx, letters[i], x + 4, ry + 3, 1, isHover ? C.ink : C.white);
            SQ.drawText(ctx, options[i], x + 18, ry + 3, 1, fg);
            if (isCorrect) SQ.drawText(ctx, '*', x + w - 10, ry + 3, 1, C.white);
            else if (isWrongPick) SQ.drawText(ctx, 'X', x + w - 10, ry + 3, 1, C.white);
        }
    };
    // Shared by the renderer and the click hit-test so they can't drift apart.
    SQ.UI.OPTION_ROW_H = 13;
    SQ.UI.OPTION_X = 12;
    SQ.UI.OPTION_Y = 183;
    SQ.UI.OPTION_W = SQ.WIDTH - 24;

    SQ.UI.drawBlinkPrompt = function (ctx, text, cx, y, t, scale, color) {
        if (Math.floor(t / 500) % 2 === 0) {
            var w = SQ.textWidth(text, scale);
            SQ.drawText(ctx, text, cx - w / 2, y, scale, color || C.white);
        }
    };

    SQ.UI.drawCentered = function (ctx, text, cx, y, scale, color) {
        var w = SQ.textWidth(text, scale);
        SQ.drawText(ctx, text, cx - w / 2, y, scale, color);
        return w;
    };

    // Text with a 1px dark outline, for headlines laid over busy artwork.
    SQ.UI.drawOutlined = function (ctx, text, cx, y, scale, color) {
        var w = SQ.textWidth(text, scale), x = cx - w / 2;
        [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]].forEach(function (d) {
            SQ.drawText(ctx, text, x + d[0], y + d[1], scale, C.black);
        });
        SQ.drawText(ctx, text, x, y, scale, color);
    };
})();
