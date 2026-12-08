// State machine + main loop. Host-paced, like the Odyssey quiz: one person
// runs the screen while the room shouts or writes answers, so every
// transition waits for a click/keypress. The countdown bar is advisory and
// never forces a transition on its own.
//
// Rules: one question per reindeer, nine in all. A right answer wakes that
// reindeer. A wrong answer (or no answer) leaves it snoring and blows out
// one of the stable's three lanterns. The third lantern out cancels
// Christmas on the spot. Survive all nine and Santa flies.
var SQ = SQ || {};
SQ.Game = (function () {
    var canvas, ctx;
    var state = 'TITLE';
    var pageIndex = 0;
    var qIndex = 0;          // 0-based into SQ.QUESTIONS
    var awake = [];          // one boolean per reindeer
    var strikes = 0;         // lanterns out
    var outAt = 0;           // performance.now() when the last lantern went out
    var timerStart = 0;
    var timerRunning = false;
    var lastTickSecond = -1;
    var picked = null;       // the room's locked-in answer for this question
    var lastResult = null;   // 'correct' | 'wrong' | 'none'
    var line = '';           // Santa's line, chosen once per round
    var hoverOption = -1;

    // Santa portraits are shrunk to fit this height above the text rather
    // than cropped, so the eyes and mouth always read together.
    var FACE_H = 164;

    var CRAWL = [
        'IT IS CHRISTMAS EVE AT THE NORTH POLE. THE SACKS ARE PACKED AND THE SLEIGH IS POLISHED.',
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

    function startTimer() {
        timerStart = performance.now();
        timerRunning = true;
        lastTickSecond = -1;
    }

    function timeLeftSeconds() {
        return Math.max(0, SQ.TIMER_SECONDS - (performance.now() - timerStart) / 1000);
    }

    // Lock in the room's guess (0-3), or null for no answer / time up.
    function pick(index) {
        picked = index;
        state = 'REVEAL';
        timerRunning = false;
        SQ.Audio.stopMusic();
        if (index !== null && index === q().correct) {
            lastResult = 'correct';
            awake[qIndex] = true;
            SQ.Audio.correct();
            SQ.Audio.reindeerWake(q().reindeer === 'rudolph');
        } else {
            lastResult = index === null ? 'none' : 'wrong';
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
                    startTimer();
                    SQ.Audio.playMusic('question');
                }
                break;
            case 'QUESTION':
                if (letterIndex >= 0) pick(letterIndex);
                else if (advance) pick(null);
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
    function inBox(b, x, y) {
        return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    }

    function optionAt(x, y) {
        if (x < SQ.UI.OPTION_X || x > SQ.UI.OPTION_X + SQ.UI.OPTION_W) return -1;
        for (var i = 0; i < 4; i++) {
            var ry = SQ.UI.OPTION_Y + i * SQ.UI.OPTION_ROW_H;
            if (y >= ry && y < ry + SQ.UI.OPTION_ROW_H) return i;
        }
        return -1;
    }

    function hitTest(x, y) {
        if (state === 'QUESTION') {
            if (optionAt(x, y) >= 0) return 'PICK';
            if (inBox(SQ.UI.NO_ANSWER_BOX, x, y)) return 'NOANSWER';
            return null;
        }
        if (state === 'TITLE' && y >= 226) return 'FULLSCREEN';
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

    function updateTimerAudio() {
        if (!timerRunning) return;
        var sec = Math.ceil(timeLeftSeconds());
        if (sec !== lastTickSecond) {
            lastTickSecond = sec;
            if (sec <= 5 && sec > 0) SQ.Audio.tickUrgent();
        }
    }

    // ---------------------------------------------------------------- draw
    function drawStableBg(t) {
        if (!SQ.Images.draw(ctx, 'stable_backdrop', 0, 0, SQ.WIDTH, SQ.HEIGHT)) {
            SQ.Art.drawStableBackdrop(ctx, t);
        }
    }

    // Santa portrait in a rect: painted art if present, else procedural.
    function drawSantaIn(t, mood, x, y, w, h) {
        var r = SQ.Images.drawContain(ctx, 'santa_' + mood, x, y, w, h);
        if (r) { SQ.UI.drawFrame(ctx, r); return; }
        var scale = Math.min(1, h / 160);
        SQ.Art.drawSanta(ctx, x + w / 2, y + 2, scale, mood, t);
    }

    function drawReindeer(t, i, isAwake) {
        var id = SQ.QUESTIONS[i].reindeer;
        var key = 'reindeer_' + id + (isAwake ? '_awake' : '_asleep');
        if (!SQ.Images.draw(ctx, key, 4, 14, SQ.WIDTH - 8, 118)) {
            SQ.Art.drawReindeerBanner(ctx, 4, 14, SQ.WIDTH - 8, 118, id, isAwake, t);
        }
        // Nameplate over the stall -- drawn here, never baked into the art.
        var name = info(i).name, w = SQ.textWidth(name, 1) + 12;
        SQ.Art._rect(ctx, SQ.WIDTH / 2 - w / 2, 17, w, 11, SQ.COLORS.woodDark);
        SQ.Art._rect(ctx, SQ.WIDTH / 2 - w / 2, 17, w, 1, SQ.COLORS.gold);
        SQ.UI.drawCentered(ctx, name, SQ.WIDTH / 2, 19, 1, SQ.COLORS.gold);
    }

    function draw(t) {
        var C = SQ.COLORS;

        if (state === 'TITLE') {
            if (!SQ.Images.draw(ctx, 'title', 0, 0, SQ.WIDTH, SQ.HEIGHT)) SQ.Art.drawTitle(ctx, t);
            SQ.UI.drawOutlined(ctx, "SANTA'S", SQ.WIDTH / 2, 14, 2, C.white);
            SQ.UI.drawOutlined(ctx, 'WAKE-UP CALL', SQ.WIDTH / 2, 32, 3, C.red);
            SQ.UI.drawScrim(ctx, 0, 186, SQ.WIDTH, 40, 0.55);
            SQ.UI.drawCentered(ctx, 'NINE SLEEPING REINDEER. NINE QUESTIONS.', SQ.WIDTH / 2, 190, 1, C.white);
            SQ.UI.drawCentered(ctx, 'THREE STRIKES AND CHRISTMAS IS CANCELLED.', SQ.WIDTH / 2, 200, 1, C.paperDark);
            SQ.UI.drawBlinkPrompt(ctx, 'CLICK TO BEGIN', SQ.WIDTH / 2, 214, t, 1, C.gold);
            SQ.UI.drawScrim(ctx, 0, 226, SQ.WIDTH, 14, 0.7);
            SQ.UI.drawCentered(ctx, 'FULLSCREEN  (F)   -   M MUTES', SQ.WIDTH / 2, 229, 1, C.paperDark);
            return;
        }

        if (state === 'CRAWL') {
            drawStableBg(t);
            SQ.UI.drawCentered(ctx, (pageIndex + 1) + '/' + CRAWL.length, SQ.WIDTH - 22, 140, 1, C.paper);
            SQ.UI.drawDialogue(ctx, 20, 150, SQ.WIDTH - 40, 74, CRAWL[pageIndex], 1);
            SQ.UI.drawBlinkPrompt(ctx, 'CLICK TO CONTINUE', SQ.WIDTH / 2, 230, t, 1, C.paper);
            return;
        }

        if (state === 'SANTA_INTRO') {
            var last = pageIndex === SANTA_INTRO.length - 1;
            var introMood = pageIndex === 0 ? 'laugh' : (last ? 'worried' : 'jolly');
            drawStableBg(t);
            drawSantaIn(t, introMood, 0, 2, SQ.WIDTH, FACE_H);
            SQ.UI.drawDialogue(ctx, 6, FACE_H + 10, SQ.WIDTH - 12, 46, SANTA_INTRO[pageIndex], 1);
            SQ.UI.drawBlinkPrompt(ctx, 'CLICK TO CONTINUE', SQ.WIDTH / 2, 228, t, 1, C.paper);
            return;
        }

        if (state === 'ROUND_INTRO') {
            drawStableBg(t);
            drawSantaIn(t, santaMood(), 0, 2, SQ.WIDTH, FACE_H);
            var head = 'REINDEER ' + (qIndex + 1) + ' OF ' + SQ.QUESTIONS.length + ': ' +
                info(qIndex).name + '  -  ' + q().category;
            SQ.UI.drawScrim(ctx, 0, FACE_H + 5, SQ.WIDTH, 11, 0.6);
            SQ.UI.drawCentered(ctx, head, SQ.WIDTH / 2, FACE_H + 7, 1, C.gold);
            SQ.UI.drawDialogue(ctx, 6, FACE_H + 18, SQ.WIDTH - 12, 44, line, 1);
            SQ.UI.drawBlinkPrompt(ctx, 'CLICK TO CONTINUE', SQ.WIDTH / 2, 230, t, 1, C.white);
            return;
        }

        if (state === 'QUESTION' || state === 'REVEAL') {
            updateTimerAudio();
            var cur = q();
            var isRevealed = state === 'REVEAL';
            var gotIt = picked !== null && picked === cur.correct;

            // Art first, HUD second -- the fallbacks paint their whole slot.
            if (isRevealed && !gotIt) {
                // A miss: Santa's reaction fills the banner slot.
                drawStableBg(t);
                drawSantaIn(t, strikes >= 2 ? 'despair' : 'worried', 4, 14, SQ.WIDTH - 8, 118);
            } else {
                drawStableBg(t);
                drawReindeer(t, qIndex, isRevealed && gotIt);
            }

            SQ.UI.drawHUD(ctx, t, qIndex + 1, SQ.QUESTIONS.length, awake, strikes, outAt,
                isRevealed ? 'CLICK TO CONTINUE' : 'NO ANSWER', !isRevealed);

            var frac = isRevealed ? 0 : (timeLeftSeconds() / SQ.TIMER_SECONDS);
            SQ.UI.drawTimerBar(ctx, 4, 133, SQ.WIDTH - 8, 5, frac);
            SQ.UI.drawPanel(ctx, 4, 139, SQ.WIDTH - 8, 99);

            if (isRevealed) {
                var verdict;
                if (gotIt) verdict = 'CORRECT! ' + info(qIndex).name + ' IS AWAKE!';
                else if (strikes >= SQ.MAX_STRIKES) verdict = (picked === null ? 'NO ANSWER' : 'WRONG') + ' -- THE LAST LANTERN GOES OUT...';
                else verdict = (picked === null ? 'NO ANSWER!' : 'WRONG!') + ' A LANTERN GOES OUT.';
                SQ.drawText(ctx, verdict, 12, 144, 1, gotIt ? C.greenDark : C.red);
                SQ.drawTextBlock(ctx, cur.fact, 12, 155, 1, C.ink, SQ.WIDTH - 24, 2);
            } else {
                SQ.drawTextBlock(ctx, cur.question, 12, 147, 1, C.ink, SQ.WIDTH - 24, 3);
            }
            SQ.UI.drawOptions(ctx, SQ.UI.OPTION_X, SQ.UI.OPTION_Y, SQ.UI.OPTION_W,
                cur.options, cur.correct, isRevealed, picked, hoverOption);

            if (state === 'QUESTION' && timeLeftSeconds() <= 0) {
                SQ.UI.drawBlinkPrompt(ctx, "TIME'S UP! PICK AN ANSWER", SQ.WIDTH / 2, 236, t, 1, C.red);
            }
            return;
        }

        if (state === 'ENDING') {
            var tier = endingTier();
            var fallback = { perfect: SQ.Art.drawEndingPerfect, win: SQ.Art.drawEndingWin, cancelled: SQ.Art.drawEndingCancelled }[tier];
            if (!SQ.Images.draw(ctx, 'ending_' + tier, 0, 0, SQ.WIDTH, SQ.HEIGHT)) fallback(ctx, t, awakeCount());
            SQ.UI.drawScrim(ctx, 0, 188, SQ.WIDTH, SQ.HEIGHT - 188, 0.72);
            var headline = {
                perfect: 'ALL NINE AWAKE! SANTA IS ON HIS WAY!',
                win: 'A REINDEER SHORT, BUT SANTA IS ON HIS WAY!',
                cancelled: 'THREE LANTERNS OUT. CHRISTMAS IS CANCELLED.'
            }[tier];
            if (tier === 'win' && strikes === 2) headline = 'TWO REINDEER SHORT, BUT SANTA IS ON HIS WAY!';
            SQ.UI.drawCentered(ctx, headline, SQ.WIDTH / 2, 194, 1, tier === 'cancelled' ? C.red : C.gold);
            SQ.UI.drawCentered(ctx, 'REINDEER AWAKE: ' + awakeCount() + ' / ' + SQ.QUESTIONS.length,
                SQ.WIDTH / 2, 210, 1, C.paper);
            SQ.UI.drawBlinkPrompt(ctx, 'CLICK TO PLAY AGAIN', SQ.WIDTH / 2, 226, t, 1, C.white);
            return;
        }
    }

    function loop(t) {
        ctx.imageSmoothingEnabled = false;
        draw(t);
        requestAnimationFrame(loop);
    }

    return {
        action: function (a) { dispatch(a); },
        toggleMute: function () { return SQ.Audio.toggleMute(); },
        // exposed for automated checks only
        _state: function () { return { state: state, qIndex: qIndex, strikes: strikes, awake: awakeCount() }; },

        pointerMove: function (x, y) {
            hoverOption = state === 'QUESTION' ? optionAt(x, y) : -1;
            return hitTest(x, y) !== null;
        },
        // Returns 'FULLSCREEN' when the caller should request fullscreen --
        // that has to happen inside the original gesture.
        pointerClick: function (x, y) {
            var hit = hitTest(x, y);
            if (hit === 'PICK') { dispatch(['A', 'B', 'C', 'D'][optionAt(x, y)]); return null; }
            if (hit === 'NOANSWER' || hit === 'ADVANCE') { dispatch('ADVANCE'); return null; }
            if (hit === 'FULLSCREEN') { SQ.Audio.unlock(); return 'FULLSCREEN'; }
            return null;
        },
        init: function (canvasEl) {
            canvas = canvasEl;
            ctx = canvas.getContext('2d');
            ctx.imageSmoothingEnabled = false;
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
