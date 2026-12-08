// Optional PNG overrides. If a matching file exists in assets/ (see
// prompts/gemini-art-prompts.md) it is drawn instead of the procedural art;
// otherwise the game silently keeps using the built-in pixel-art fallback.
var SQ = SQ || {};
SQ.Images = (function () {
    var manifest = [
        'title', 'stable_backdrop',
        'santa_jolly', 'santa_laugh', 'santa_worried', 'santa_despair', 'santa_cheer',
        'ending_perfect', 'ending_win', 'ending_cancelled'
    ];
    // Each reindeer has an asleep banner (shown while its question is up) and
    // an awake banner (shown when the room gets it right).
    ['dasher', 'dancer', 'prancer', 'vixen', 'comet', 'cupid', 'donner', 'blitzen', 'rudolph']
        .forEach(function (r) { manifest.push('reindeer_' + r + '_asleep', 'reindeer_' + r + '_awake'); });
    var store = {};

    manifest.forEach(function (key) {
        var img = new Image();
        var entry = { img: img, ready: false, failed: false };
        img.onload = function () { entry.ready = true; };
        img.onerror = function () { entry.failed = true; };
        // SQ.ASSET_DATA is only defined in the single-file build, where the
        // artwork is inlined as data URIs because the page can't fetch
        // sibling files. Normally this just loads from assets/.
        img.src = (window.SQ && SQ.ASSET_DATA && SQ.ASSET_DATA[key]) || ('assets/' + key + '.png');
        store[key] = entry;
    });

    return {
        has: function (key) {
            var e = store[key];
            return !!(e && e.ready);
        },

        // Draws the override image into x,y,w,h if it loaded; returns true if drawn.
        // Stretches to fit, so only use where the art matches the rect's aspect.
        draw: function (ctx, key, x, y, w, h) {
            var entry = store[key];
            if (entry && entry.ready) {
                ctx.drawImage(entry.img, x, y, w, h);
                return true;
            }
            return false;
        },

        // Fits the whole image inside the rect, centred, cropping nothing --
        // the image is shrunk until it fits. Returns the rect it actually
        // occupied (so the caller can frame it), or null if not loaded.
        drawContain: function (ctx, key, dx, dy, dw, dh) {
            var e = store[key];
            if (!e || !e.ready) return null;
            var iw = e.img.naturalWidth, ih = e.img.naturalHeight;
            if (!iw || !ih) return null;
            var scale = Math.min(dw / iw, dh / ih);
            var w = Math.round(iw * scale), h = Math.round(ih * scale);
            var x = Math.round(dx + (dw - w) / 2), y = Math.round(dy + (dh - h) / 2);
            ctx.drawImage(e.img, x, y, w, h);
            return { x: x, y: y, w: w, h: h };
        },

        // Fills the rect while preserving the image's aspect, centre-cropping
        // the overflow. focalY (0 = top, 0.5 = middle, 1 = bottom) biases a
        // vertical crop -- portraits want it high so the face survives.
        drawCover: function (ctx, key, dx, dy, dw, dh, focalY) {
            var e = store[key];
            if (!e || !e.ready) return false;
            var iw = e.img.naturalWidth, ih = e.img.naturalHeight;
            if (!iw || !ih) return false;
            var srcA = iw / ih, dstA = dw / dh;
            var sx, sy, sw, sh;
            if (srcA > dstA) {          // source too wide: trim the sides
                sh = ih; sw = ih * dstA; sy = 0; sx = (iw - sw) / 2;
            } else {                    // source too tall: trim top/bottom
                sw = iw; sh = iw / dstA; sx = 0;
                sy = (ih - sh) * (focalY === undefined ? 0.5 : focalY);
            }
            ctx.drawImage(e.img, sx, sy, sw, sh, dx, dy, dw, dh);
            return true;
        }
    };
})();
