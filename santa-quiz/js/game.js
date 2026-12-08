// State machine + main loop. Host-paced, like the Odyssey quiz: one person
// runs the screen while the room shouts out answers, and every transition
// waits for a click or keypress. There is no timer -- the room takes as long
// as it likes, and the host clicks their answer when they've agreed on one.
//
// Rules: one question per reindeer, nine in all. A right answer wakes that
// reindeer. A wrong answer leaves it snoring and blows out one of the
// stable's three lanterns. The third lantern out cancels Christmas on the
// spot. Survive all nine and Santa flies.
//
// Screen layout is a 90s point-and-click adventure: a painted scene in the
// top SQ.SCENE_H pixels with speech floating over it, and the black
// interface panel underneath holding the status row and dialogue choices.
var SQ = SQ || {};
SQ.Game = (function () {
    var canvas, ctx;
    var state = 'TITLE';
    var pageIndex = 0;
    var qIndex = 0;          // 0-based into SQ.QUESTIONS
    var awake = [];          // one boolean per reindeer
    var strikes = 0;         // lanterns out
    var outAt = 0;           // performance.now() when the last lantern went out
    var picked = null;       // the room's locked-in answer for this question
    var lastResult = null;   // 'correct' | 'wrong'
    var line = '';           // Santa's line, chosen once per round
    var hoverChoice = -1;

    var CRAWL = [
        'Christmas Eve at the North Pole. The sacks are packed. The sleigh is polished.',
        'But last night the elves threw their Christmas party... and the reindeer danced until dawn.',
        'Now all nine are fast asleep in the stable, snoring like foghorns.',
        'And every elf knows there is only one way to wake a sleeping reindeer...'
    ];
    var SANTA_INTRO = [
        'Ho ho ho! Thank goodness you\'re here. I\'m in a bit of a pickle.',
        'A reindeer will only wake for a true Christmas fact, whispered right into its ear.',
        'One question for each of my nine. Get it right and up they jump!',
        'But every wrong answer blows out a lantern. Lose all three and Christmas is cancelled. No pressure! Ho ho ho!'
    ];

    function q() { return SQ.QUESTIONS[qIndex]; }
    function info(i) { return SQ.REINDEER[SQ.QUESTIONS[i].reindeer]; }
    function awakeCount() { return awake.filter(Boolean).length; }

    function endingTier() {
        if (strikes >= SQ.MAX_STRIKES) return 'cancelled';
        return strikes === 0 ? 'perfect' : 'win';
    }

    function goto(next) { state = next; pageIndex = 0; }

    // Lock in the room's answer (0-3). The game marks it -- the host never scores.
    function pick(index) {
        picked = index;
        state = 'REVEAL';
        SQ.Audio.stopMusic();
        if (index === q().correct) {
            lastResult = 'correct';
            awake[qIndex] = true;
            SQ.Audio.correct();
            SQ.Audio.reindeerWake(q().reindeer === 'rudolph');
        } else {
            lastResult = 'wrong';
            strikes++;
            outAt = performance.now();
            SQ.Audio.wrong();
            SQ.Audio.lanternOut();
        }
    }

    // Santa's mood, from the room's fortunes so far.
    function santaMood() {
        if (lastResult === 'correct') return qIndex % 2 ? 'cheer' : 'laugh';
        if (!lastResult) return 'jolly';
        return strikes >= 2 ? 'despair' : 'worried';
    }

    // Single entry point into the between-question beat, so the line is
    // chosen exactly once per round rather than re-rolled every frame.
    function enterRoundIntro() {
        var pool = lastResult || 'opening';
        if (q().reindeer === 'rudolph') pool = 'rudolph';
        else if (strikes === SQ.MAX_STRIKES - 1 && lastResult !== 'correct') pool = 'lastChance';
        line = SQ.pickLine(pool);
        goto('ROUND_INTRO');
    }

    function startEnding() {
        goto('ENDING');
        var tier = endingTier();
        if (tier === 'cancelled') { SQ.Audio.santaSigh(); SQ.Audio.playMusic('endCancelled'); }
        else { SQ.Audio.sleighBells(); SQ.Audio.hoHoHo(); SQ.Audio.playMusic(tier === 'perfect' ? 'endPerfect' : 'endWin'); }
    }

    function nextQuestion() {
        picked = null;
        if (strikes >= SQ.MAX_STRIKES) { startEnding(); return; }
        qIndex++;
        if (qIndex >= SQ.QUESTIONS.length) startEnding();
        else enterRoundIntro();
    }

    function restart() {
        qIndex = 0;
        strikes = 0;
        outAt = 0;
        awake = SQ.QUESTIONS.map(function () { return false; });
        picked = null;
        lastResult = null;
        goto('TITLE');
        SQ.Audio.playMusic('title');
    }

    // action is 'ADVANCE' | 'A' | 'B' | 'C' | 'D' -- shared by keyboard and
    // pointer so both drive identical logic.
    function dispatch(action) {
        SQ.Audio.unlock();
        var advance = action === 'ADVANCE';
        var letterIndex = ['A', 'B', 'C', 'D'].indexOf(action);

        switch (state) {
            case 'TITLE':
                if (advance) { SQ.Audio.select(); goto('CRAWL'); }
                break;
            case 'CRAWL':
                if (advance) {
                    SQ.Audio.select();
                    if (pageIndex < CRAWL.length - 1) pageIndex++;
                    else { SQ.Audio.hoHoHo(); goto('SANTA_INTRO'); }
                }
                break;
            case 'SANTA_INTRO':
                if (advance) {
                    SQ.Audio.select();
                    if (pageIndex < SANTA_INTRO.length - 1) pageIndex++;
                    else { SQ.Audio.stopMusic(); SQ.Audio.reindeerSnore(); enterRoundIntro(); }
                }
                break;
            case 'ROUND_INTRO':
                if (advance) {
                    SQ.Audio.select();
                    state = 'QUESTION';
                    SQ.Audio.playMusic('question');
                }
                break;
            case 'QUESTION':
                if (letterIndex >= 0) pick(letterIndex);
                break;
            case 'REVEAL':
                if (advance) nextQuestion();
                break;
            case 'ENDING':
                if (advance) restart();
                break;
        }
    }

    // ---- pointer input -------------------------------------------------
    function choiceAt(x, y) {
        for (var i = 0; i < 4; i++) {
            var r = SQ.UI.choiceRect(i);
            if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return i;
        }
        return -1;
    }

    function hitTest(x, y) {
        if (state === 'QUESTION') return choiceAt(x, y) >= 0 ? 'PICK' : null;
        if (state === 'TITLE' && y >= SQ.HEIGHT - 11) return 'FULLSCREEN';
        return 'ADVANCE';
    }

    function handleKey(e) {
        var k = e.key;
        if (k === 'm' || k === 'M') { e.preventDefault(); SQ.Audio.toggleMute(); return; }
        var action = null;
        if (k === ' ' || k === 'Enter') action = 'ADVANCE';
        else if (/^[abcdABCD]$/.test(k)) action = k.toUpperCase();
        else if (/^[1-4]$/.test(k)) action = ['A', 'B', 'C', 'D'][parseInt(k, 10) - 1];
        if (!action) return;
        e.preventDefault();
        dispatch(action);
    }

    // ---------------------------------------------------------------- draw
    // The paintings are 21:9, so at full width they fill exactly the top
    // SCENE_H pixels: nothing is cropped, and the panel sits underneath.
    var SH = SQ.SCENE_H;

    function drawStoryScene(t) {
        if (!SQ.Images.draw(ctx, 'scene_story', 0, 0, SQ.WIDTH, SQ.ART_H)) {
            SQ.Art.drawStableBackdrop(ctx, t, SH);
            // a row of sleeping reindeer on the straw
            ['dasher', 'cupid', 'rudolph'].forEach(function (id, i) {
                ctx.save();
                var cw = SQ.WIDTH / 3;
                ctx.beginPath(); ctx.rect(i * cw, 60, cw, SH - 60); ctx.clip();
                SQ.Art.drawReindeerBanner(ctx, i * cw + cw / 2 - 86 - 70, 30, 312, SH - 30, id, false, t + i * 900);
                ctx.restore();
            });
        }
    }

    function drawSantaScene(t, mood) {
        if (!SQ.Images.draw(ctx, 'santa_' + mood, 0, 0, SQ.WIDTH, SQ.ART_H)) {
            SQ.Art.drawSantaScene(ctx, t, mood);
        }
    }

    function drawReindeerScene(t, i, isAwake) {
        var id = SQ.QUESTIONS[i].reindeer;
        var key = 'reindeer_' + id + (isAwake ? '_awake' : '_asleep');
        if (!SQ.Images.draw(ctx, key, 0, 0, SQ.WIDTH, SQ.ART_H)) {
            SQ.Art.drawReindeerBanner(ctx, 0, 0, SQ.WIDTH, SH, id, isAwake, t);
        }
    }

    // Santa speaking from wherever he is (on- or off-screen), adventure style.
    // size defaults to the regular speech size; questions are read out to a
    // room, so they go bigger.
    function santaSays(text, size) {
        SQ.UI.drawSpeech(ctx, text, SQ.WIDTH / 2, 4, SQ.SPEECH.santa, SQ.WIDTH - 24, size);
    }

    // A little wooden name sign, bottom-left of the painting.
    function nameplate(name) {
        var C = SQ.COLORS, nw = SQ.UI.measure(name, 8) + 10;
        SQ.Art._rect(ctx, 6, SH - 15, nw, 11, C.woodDark);
        SQ.Art._rect(ctx, 6, SH - 15, nw, 0.75, C.gold);
        SQ.UI.text(ctx, name, 11, SH - 13.5, 8, C.gold);
    }

    function draw(t) {
        var C = SQ.COLORS;

        if (state === 'TITLE') {
            if (!SQ.Images.draw(ctx, 'title', 0, 0, SQ.WIDTH, SQ.HEIGHT)) SQ.Art.drawTitle(ctx, t);
            SQ.UI.drawLogo(ctx, "Santa's", SQ.WIDTH / 2, 10, 24, C.white);
            SQ.UI.drawLogo(ctx, 'Wake-Up Call', SQ.WIDTH / 2, 32, 40, '#ff5a4a');
            var by = SQ.HEIGHT - 52;
            SQ.UI.drawFade(ctx, by - 14, SQ.HEIGHT - by + 14, 0.75);
            SQ.UI.drawCentered(ctx, 'Nine sleeping reindeer. Nine questions.', SQ.WIDTH / 2, by, 12, C.white, { outline: 1 });
            SQ.UI.drawCentered(ctx, 'Three wrong and Christmas is cancelled.', SQ.WIDTH / 2, by + 14, 12, '#c8b8f0', { outline: 1 });
            SQ.UI.drawBlinkPrompt(ctx, 'Click to begin', SQ.WIDTH / 2, by + 30, t, 9, C.gold);
            SQ.UI.drawCentered(ctx, 'Fullscreen (F)   -   M mutes', SQ.WIDTH / 2, SQ.HEIGHT - 9, 7, '#9a8ac0');
            return;
        }

        if (state === 'CRAWL') {
            drawStoryScene(t);
            SQ.UI.drawSpeech(ctx, CRAWL[pageIndex], SQ.WIDTH / 2, 4, SQ.SPEECH.narrator);
            SQ.UI.drawPanelBg(ctx);
            SQ.UI.drawCentered(ctx, (pageIndex + 1) + ' / ' + CRAWL.length, SQ.WIDTH / 2, SH + 14, 9, SQ.PANEL.letter);
            SQ.UI.drawBlinkPrompt(ctx, 'Click to continue', SQ.WIDTH / 2, SH + 32, t, 11, SQ.PANEL.choice);
            return;
        }

        if (state === 'SANTA_INTRO') {
            var last = pageIndex === SANTA_INTRO.length - 1;
            drawSantaScene(t, pageIndex === 0 ? 'laugh' : (last ? 'worried' : 'jolly'));
            santaSays(SANTA_INTRO[pageIndex]);
            SQ.UI.drawPanelBg(ctx);
            SQ.UI.drawStatus(ctx, t, 0, SQ.QUESTIONS.length, awake, strikes, outAt);
            SQ.UI.drawBlinkPrompt(ctx, 'Click to continue', SQ.WIDTH / 2, SH + 28, t, 11, SQ.PANEL.choice);
            return;
        }

        if (state === 'ROUND_INTRO') {
            drawSantaScene(t, santaMood());
            santaSays(line);
            SQ.UI.drawPanelBg(ctx);
            SQ.UI.drawStatus(ctx, t, qIndex + 1, SQ.QUESTIONS.length, awake, strikes, outAt);
            SQ.UI.drawCentered(ctx, 'Reindeer ' + (qIndex + 1) + ' of ' + SQ.QUESTIONS.length + ': ' + info(qIndex).name,
                SQ.WIDTH / 2, SH + 13, 17, C.gold, { family: SQ.FONT_LOGO });
            SQ.UI.drawCentered(ctx, 'Category: ' + q().category, SQ.WIDTH / 2, SH + 33, 10, SQ.PANEL.choice);
            SQ.UI.drawBlinkPrompt(ctx, 'Click to wake ' + info(qIndex).name, SQ.WIDTH / 2, SH + 48, t, 10, C.white);
            return;
        }

        if (state === 'QUESTION' || state === 'REVEAL') {
            var cur = q();
            var isRevealed = state === 'REVEAL';
            var gotIt = isRevealed && picked === cur.correct;

            if (isRevealed && !gotIt) drawSantaScene(t, strikes >= 2 ? 'despair' : 'worried');
            else drawReindeerScene(t, qIndex, gotIt);
            if (!isRevealed || gotIt) nameplate(info(qIndex).name);

            santaSays(isRevealed ? cur.fact : cur.question, 16);

            SQ.UI.drawPanelBg(ctx);
            SQ.UI.drawStatus(ctx, t, qIndex + 1, SQ.QUESTIONS.length, awake, strikes, outAt);
            SQ.UI.drawChoices(ctx, cur.options, cur.correct, isRevealed, picked, hoverChoice);
            if (isRevealed) {
                // Verdict on the right of the panel, clear of the answers.
                var verdict, vColor = gotIt ? SQ.PANEL.right : SQ.PANEL.wrong;
                if (gotIt) verdict = 'Correct! ' + info(qIndex).name + ' is awake!';
                else if (strikes >= SQ.MAX_STRIKES) verdict = 'The last lantern goes out!';
                else verdict = 'Wrong! A lantern goes out.';
                SQ.UI.text(ctx, verdict, SQ.WIDTH - 10, SH + 19, 14, vColor, { align: 'right', family: SQ.FONT_LOGO });
                SQ.UI.drawBlinkPrompt(ctx, 'Click to continue', SQ.WIDTH - 10, SH + 40, t, 9, C.white, 'right');
            } else {
                SQ.UI.drawHeader(ctx, info(qIndex).name + '  -  ' + cur.category, C.gold);
            }
            return;
        }

        if (state === 'ENDING') {
            var tier = endingTier();
            var fallback = { perfect: SQ.Art.drawEndingPerfect, win: SQ.Art.drawEndingWin, cancelled: SQ.Art.drawEndingCancelled }[tier];
            if (!SQ.Images.draw(ctx, 'ending_' + tier, 0, 0, SQ.WIDTH, SQ.HEIGHT)) fallback(ctx, t, awakeCount());
            var ey = SQ.HEIGHT - 44;
            SQ.UI.drawFade(ctx, ey - 16, SQ.HEIGHT - ey + 16, 0.75);
            var headline = {
                perfect: "All nine awake! Santa's on his way!",
                win: "A reindeer short, but Santa's off!",
                cancelled: 'Three lanterns out. Christmas is cancelled!'
            }[tier];
            if (tier === 'win' && strikes === 2) headline = "Two reindeer short, but Santa's off!";
            SQ.UI.drawCentered(ctx, headline, SQ.WIDTH / 2, ey, 18,
                tier === 'cancelled' ? SQ.PANEL.wrong : C.gold, { family: SQ.FONT_LOGO, outline: 1.3 });
            SQ.UI.drawCentered(ctx, 'Reindeer awake: ' + awakeCount() + ' / ' + SQ.QUESTIONS.length,
                SQ.WIDTH / 2, ey + 22, 11, C.white, { outline: 1 });
            SQ.UI.drawBlinkPrompt(ctx, 'Click to play again', SQ.WIDTH / 2, ey + 35, t, 8, SQ.PANEL.choice);
            return;
        }
    }

    function loop(t) {
        var rs = SQ.RENDER_SCALE;
        ctx.setTransform(rs, 0, 0, rs, 0, 0);
        // Smooth scaling for the paintings; the pixel font and procedural
        // art are fillRects on whole logical pixels, so they stay crisp.
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        draw(t);
        requestAnimationFrame(loop);
    }

    return {
        action: function (a) { dispatch(a); },
        toggleMute: function () { return SQ.Audio.toggleMute(); },
        // exposed for automated checks only
        _state: function () { return { state: state, qIndex: qIndex, strikes: strikes, awake: awakeCount() }; },

        pointerMove: function (x, y) {
            hoverChoice = state === 'QUESTION' ? choiceAt(x, y) : -1;
            return hitTest(x, y) !== null;
        },
        // Returns 'FULLSCREEN' when the caller should request fullscreen --
        // that has to happen inside the original gesture.
        pointerClick: function (x, y) {
            var hit = hitTest(x, y);
            if (hit === 'PICK') { dispatch(['A', 'B', 'C', 'D'][choiceAt(x, y)]); return null; }
            if (hit === 'ADVANCE') { dispatch('ADVANCE'); return null; }
            if (hit === 'FULLSCREEN') { SQ.Audio.unlock(); return 'FULLSCREEN'; }
            return null;
        },
        init: function (canvasEl) {
            canvas = canvasEl;
            canvas.width = SQ.WIDTH * SQ.RENDER_SCALE;
            canvas.height = SQ.HEIGHT * SQ.RENDER_SCALE;
            ctx = canvas.getContext('2d');
            awake = SQ.QUESTIONS.map(function () { return false; });
            window.addEventListener('keydown', handleKey);

            SQ.Audio.playMusic('title');
            var unlockAudio = function () {
                SQ.Audio.unlock();
                window.removeEventListener('pointerdown', unlockAudio);
            };
            window.addEventListener('pointerdown', unlockAudio);

            requestAnimationFrame(loop);
        }
    };
})();
