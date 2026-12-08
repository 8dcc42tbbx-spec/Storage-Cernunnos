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
        'CHRISTMAS EVE AT THE NORTH POLE. THE SACKS ARE PACKED. THE SLEIGH IS POLISHED.',
        'BUT LAST NIGHT THE ELVES THREW THEIR CHRISTMAS PARTY... AND THE REINDEER DANCED UNTIL DAWN.',
        'NOW ALL NINE ARE FAST ASLEEP IN THE STABLE, SNORING LIKE FOGHORNS.',
        'AND EVERY ELF KNOWS THERE IS ONLY ONE WAY TO WAKE A SLEEPING REINDEER...'
    ];
    var SANTA_INTRO = [
        'HO HO HO! THANK GOODNESS YOU\'RE HERE. I\'M IN A BIT OF A PICKLE.',
        'A REINDEER WILL ONLY WAKE FOR A TRUE CHRISTMAS FACT, WHISPERED RIGHT INTO ITS EAR.',
        'ONE QUESTION FOR EACH OF MY NINE. GET IT RIGHT AND UP THEY JUMP!',
        'BUT EVERY WRONG ANSWER BLOWS OUT A LANTERN. LOSE ALL THREE AND CHRISTMAS IS CANCELLED. NO PRESSURE! HO HO HO!'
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
        if (state === 'TITLE' && y >= SQ.HEIGHT - 14) return 'FULLSCREEN';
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
    function santaSays(text) {
        SQ.UI.drawSpeech(ctx, text, SQ.WIDTH / 2, 6, SQ.SPEECH.santa);
    }

    function draw(t) {
        var C = SQ.COLORS;

        if (state === 'TITLE') {
            if (!SQ.Images.draw(ctx, 'title', 0, 0, SQ.WIDTH, SQ.HEIGHT)) SQ.Art.drawTitle(ctx, t);
            SQ.UI.drawLogo(ctx, "SANTA'S", SQ.WIDTH / 2, 14, 3, C.white);
            SQ.UI.drawLogo(ctx, 'WAKE-UP CALL', SQ.WIDTH / 2, 42, 4, '#ff5a4a');
            var by = SQ.HEIGHT - 72;
            SQ.UI.drawScrim(ctx, 0, by, SQ.WIDTH, 58, 0.6);
            SQ.UI.drawCentered(ctx, 'NINE SLEEPING REINDEER. NINE QUESTIONS.', SQ.WIDTH / 2, by + 4, 2, C.white);
            SQ.UI.drawCentered(ctx, 'THREE WRONG AND CHRISTMAS IS CANCELLED.', SQ.WIDTH / 2, by + 22, 2, '#c8b8f0');
            SQ.UI.drawBlinkPrompt(ctx, 'CLICK TO BEGIN', SQ.WIDTH / 2, by + 42, t, 1, C.gold);
            SQ.UI.drawScrim(ctx, 0, SQ.HEIGHT - 14, SQ.WIDTH, 14, 0.8);
            SQ.UI.drawCentered(ctx, 'FULLSCREEN  (F)   -   M MUTES', SQ.WIDTH / 2, SQ.HEIGHT - 11, 1, '#9a8ac0');
            return;
        }

        if (state === 'CRAWL') {
            drawStoryScene(t);
            SQ.UI.drawSpeech(ctx, CRAWL[pageIndex], SQ.WIDTH / 2, 8, SQ.SPEECH.narrator);
            var py = SQ.Images.has('scene_story') ? SQ.ART_H : SH;
            SQ.UI.drawPanelBg(ctx, py);
            SQ.UI.drawCentered(ctx, (pageIndex + 1) + ' / ' + CRAWL.length, SQ.WIDTH / 2, py + (SQ.HEIGHT - py) / 2 - 18, 2, SQ.PANEL.letter);
            SQ.UI.drawBlinkPrompt(ctx, 'CLICK TO CONTINUE', SQ.WIDTH / 2, py + (SQ.HEIGHT - py) / 2 + 6, t, 2, SQ.PANEL.choice);
            return;
        }

        if (state === 'SANTA_INTRO') {
            var last = pageIndex === SANTA_INTRO.length - 1;
            drawSantaScene(t, pageIndex === 0 ? 'laugh' : (last ? 'worried' : 'jolly'));
            santaSays(SANTA_INTRO[pageIndex]);
            SQ.UI.drawPanelBg(ctx);
            SQ.UI.drawStatus(ctx, t, 0, SQ.QUESTIONS.length, awake, strikes, outAt);
            SQ.UI.drawBlinkPrompt(ctx, 'CLICK TO CONTINUE', SQ.WIDTH / 2, SH + 50, t, 2, SQ.PANEL.choice);
            return;
        }

        if (state === 'ROUND_INTRO') {
            drawSantaScene(t, santaMood());
            santaSays(line);
            SQ.UI.drawPanelBg(ctx);
            SQ.UI.drawStatus(ctx, t, qIndex + 1, SQ.QUESTIONS.length, awake, strikes, outAt);
            SQ.UI.drawCentered(ctx, 'REINDEER ' + (qIndex + 1) + ' OF ' + SQ.QUESTIONS.length + ': ' + info(qIndex).name,
                SQ.WIDTH / 2, SH + 22, 3, C.gold);
            SQ.UI.drawCentered(ctx, 'CATEGORY: ' + q().category, SQ.WIDTH / 2, SH + 52, 2, SQ.PANEL.choice);
            SQ.UI.drawBlinkPrompt(ctx, 'CLICK TO WAKE ' + info(qIndex).name, SQ.WIDTH / 2, SH + 78, t, 2, C.white);
            return;
        }

        if (state === 'QUESTION' || state === 'REVEAL') {
            var cur = q();
            var isRevealed = state === 'REVEAL';
            var gotIt = isRevealed && picked === cur.correct;

            if (isRevealed && !gotIt) drawSantaScene(t, strikes >= 2 ? 'despair' : 'worried');
            else drawReindeerScene(t, qIndex, gotIt);

            // Nameplate on the stall, bottom-left of the scene.
            if (!isRevealed || gotIt) {
                var name = info(qIndex).name, nw = SQ.textWidth(name, 1) + 10;
                SQ.Art._rect(ctx, 6, SH - 16, nw, 11, C.woodDark);
                SQ.Art._rect(ctx, 6, SH - 16, nw, 1, C.gold);
                SQ.drawText(ctx, name, 11, SH - 13, 1, C.gold);
            }

            santaSays(isRevealed ? cur.fact : cur.question);

            SQ.UI.drawPanelBg(ctx);
            SQ.UI.drawStatus(ctx, t, qIndex + 1, SQ.QUESTIONS.length, awake, strikes, outAt);
            if (isRevealed) {
                var verdict, vColor = gotIt ? SQ.PANEL.right : SQ.PANEL.wrong;
                if (gotIt) verdict = 'CORRECT! ' + info(qIndex).name + ' IS AWAKE!';
                else if (strikes >= SQ.MAX_STRIKES) verdict = 'THE LAST LANTERN GOES OUT!';
                else verdict = 'WRONG! A LANTERN GOES OUT.';
                SQ.UI.drawCentered(ctx, verdict, SQ.WIDTH / 2, SQ.HEIGHT - 17, 2, vColor);
                SQ.UI.drawBlinkPrompt(ctx, 'CLICK TO CONTINUE', (66 + SQ.WIDTH - 94) / 2, SH + 7, t, 1, C.white);
            } else {
                SQ.UI.drawHeader(ctx, info(qIndex).name + '  -  ' + cur.category, C.gold);
            }
            SQ.UI.drawChoices(ctx, cur.options, cur.correct, isRevealed, picked, hoverChoice);
            return;
        }

        if (state === 'ENDING') {
            var tier = endingTier();
            var fallback = { perfect: SQ.Art.drawEndingPerfect, win: SQ.Art.drawEndingWin, cancelled: SQ.Art.drawEndingCancelled }[tier];
            if (!SQ.Images.draw(ctx, 'ending_' + tier, 0, 0, SQ.WIDTH, SQ.HEIGHT)) fallback(ctx, t, awakeCount());
            var ey = SQ.HEIGHT - 66;
            SQ.UI.drawScrim(ctx, 0, ey, SQ.WIDTH, SQ.HEIGHT - ey, 0.6);
            var headline = {
                perfect: "ALL NINE AWAKE! SANTA'S ON HIS WAY!",
                win: "A REINDEER SHORT, BUT SANTA'S OFF!",
                cancelled: 'THREE LANTERNS OUT. CHRISTMAS IS CANCELLED.'
            }[tier];
            if (tier === 'win' && strikes === 2) headline = "TWO REINDEER SHORT, BUT SANTA'S OFF!";
            SQ.UI.drawSpeech(ctx, headline, SQ.WIDTH / 2, ey + 4, tier === 'cancelled' ? SQ.PANEL.wrong : C.gold);
            SQ.UI.drawOutlined(ctx, 'REINDEER AWAKE: ' + awakeCount() + ' / ' + SQ.QUESTIONS.length,
                SQ.WIDTH / 2, ey + 40, 2, C.white);
            SQ.UI.drawBlinkPrompt(ctx, 'CLICK TO PLAY AGAIN', SQ.WIDTH / 2, ey + 57, t, 1, SQ.PANEL.choice);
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
