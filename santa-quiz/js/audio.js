// Synthesized 16-bit-era soundtrack -- no audio files, everything is generated
// at runtime. The voice model is 2-operator FM (one sine modulator driving a
// sine carrier's frequency), which is the core of the Yamaha YM2612 chip in the
// Sega Genesis. That's why this lands closer to Golden Axe / Streets of Rage
// than to the plain square-wave bleeps of an NES-era 8-bit soundtrack.
//
// The other half of the FM sound is the modulation-index envelope: a bright,
// buzzy attack that decays to a mellower sustain. Without that, FM just sounds
// like a detuned sine. Every instrument below sets it deliberately.
var SQ = SQ || {};
SQ.Audio = (function () {
    var actx = null;
    var masterGain, musicGain, sfxGain;
    var noiseBuf = null;
    var musicBus = null;      // per-track bus so stopping a track kills it cleanly
    var musicTimer = null;
    var musicGen = 0;         // bumped on stop; stale loop callbacks check it
    var currentTrack = null;
    var pendingTrack = null;  // track waiting on the browser's autoplay unlock
    var muted = false;

    function ctx() {
        if (!actx) {
            var AC = window.AudioContext || window.webkitAudioContext;
            actx = new AC();
            masterGain = actx.createGain();
            masterGain.gain.value = 0.85;
            masterGain.connect(actx.destination);

            musicGain = actx.createGain();
            musicGain.gain.value = 0.62;
            musicGain.connect(masterGain);

            sfxGain = actx.createGain();
            sfxGain.gain.value = 1.0;
            sfxGain.connect(masterGain);
        }
        return actx;
    }

    // ---- note names -> frequency -------------------------------------
    var SEMI = {
        'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5,
        'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11
    };
    function freq(name) {
        var m = /^([A-G][b#]?)(-?\d+)$/.exec(name);
        if (!m) return 440;
        var midi = (parseInt(m[2], 10) + 1) * 12 + SEMI[m[1]];
        return 440 * Math.pow(2, (midi - 69) / 12);
    }

    function noise() {
        var a = ctx();
        if (!noiseBuf) {
            var n = a.sampleRate * 2;
            noiseBuf = a.createBuffer(1, n, a.sampleRate);
            var d = noiseBuf.getChannelData(0);
            for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        }
        return noiseBuf;
    }

    // ---- instruments ---------------------------------------------------
    // ratio: modulator freq / carrier freq (integer ratios = harmonic/brassy,
    //        non-integer = bell-like and metallic)
    // index: modulation depth at attack; indexDecay: what it falls to
    var INST = {
        bell:    { ratio: 3.5,  index: 2.6, indexDecay: 0.03, iDec: 0.45, atk: 0.002, dec: 0.55, sus: 0.12, rel: 0.7,  gain: 0.30 },
        lead:    { ratio: 2.0,  index: 1.9, indexDecay: 0.14, iDec: 0.30, atk: 0.010, dec: 0.30, sus: 0.55, rel: 0.35, gain: 0.30, spread: 5 },
        brass:   { ratio: 1.0,  index: 1.7, indexDecay: 0.40, iDec: 0.22, atk: 0.025, dec: 0.14, sus: 0.78, rel: 0.14, gain: 0.34, spread: 7 },
        bass:    { ratio: 1.0,  index: 1.3, indexDecay: 0.12, iDec: 0.14, atk: 0.004, dec: 0.12, sus: 0.60, rel: 0.10, gain: 0.50 },
        pluck:   { ratio: 2.0,  index: 2.2, indexDecay: 0.04, iDec: 0.18, atk: 0.002, dec: 0.26, sus: 0.04, rel: 0.22, gain: 0.32 },
        pad:     { ratio: 1.005, index: 0.7, indexDecay: 0.55, iDec: 1.30, atk: 0.45, dec: 0.70, sus: 0.72, rel: 1.30, gain: 0.20, spread: 10 },
        organ:   { ratio: 2.0,  index: 0.9, indexDecay: 0.65, iDec: 0.90, atk: 0.06,  dec: 0.35, sus: 0.80, rel: 0.55, gain: 0.26, spread: 4 },
        toll:    { ratio: 1.41, index: 3.4, indexDecay: 0.02, iDec: 1.60, atk: 0.003, dec: 1.70, sus: 0.04, rel: 1.60, gain: 0.42 }
    };

    function fmNote(inst, f, t, dur, vel, bus) {
        var a = ctx();
        var p = INST[inst] || INST.lead;
        var amp = (vel === undefined ? 1 : vel) * p.gain;

        var car = a.createOscillator();
        var mod = a.createOscillator();
        var modGain = a.createGain();
        var vca = a.createGain();

        car.frequency.setValueAtTime(f, t);
        mod.frequency.setValueAtTime(f * p.ratio, t);

        var i0 = Math.max(p.index * f, 0.001);
        var i1 = Math.max(p.index * f * p.indexDecay, 0.001);
        modGain.gain.setValueAtTime(i0, t);
        modGain.gain.exponentialRampToValueAtTime(i1, t + p.iDec);
        mod.connect(modGain);
        modGain.connect(car.frequency);

        var susLvl = Math.max(amp * p.sus, 0.0001);
        vca.gain.setValueAtTime(0.0001, t);
        vca.gain.exponentialRampToValueAtTime(Math.max(amp, 0.0002), t + p.atk);
        vca.gain.exponentialRampToValueAtTime(susLvl, t + p.atk + p.dec);
        var relStart = Math.max(t + dur, t + p.atk + p.dec + 0.01);
        vca.gain.setValueAtTime(susLvl, relStart);
        vca.gain.exponentialRampToValueAtTime(0.0001, relStart + p.rel);

        car.connect(vca);
        vca.connect(bus || sfxGain);

        var stopAt = relStart + p.rel + 0.03;
        car.start(t); car.stop(stopAt);
        mod.start(t); mod.stop(stopAt);
    }

    // Renders one note, doubling it detuned for instruments with `spread`
    // (cents) so leads and pads sit wider than a single bare oscillator.
    function playNote(inst, note, t, dur, vel, bus) {
        var p = INST[inst] || INST.lead;
        var f = typeof note === 'number' ? note : freq(note);
        if (p.spread) {
            var d = Math.pow(2, p.spread / 1200);
            fmNote(inst, f * d, t, dur, (vel || 1) * 0.55, bus);
            fmNote(inst, f / d, t, dur, (vel || 1) * 0.55, bus);
        } else {
            fmNote(inst, f, t, dur, vel, bus);
        }
    }

    // ---- drums ---------------------------------------------------------
    function kick(t, vel, bus) {
        var a = ctx();
        var o = a.createOscillator(), g = a.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(150, t);
        o.frequency.exponentialRampToValueAtTime(45, t + 0.08);
        g.gain.setValueAtTime(Math.max(vel || 0.9, 0.0001), t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        o.connect(g); g.connect(bus || sfxGain);
        o.start(t); o.stop(t + 0.32);
    }

    function snare(t, vel, bus) {
        var a = ctx();
        var s = a.createBufferSource(); s.buffer = noise();
        var bp = a.createBiquadFilter(); bp.type = 'bandpass';
        bp.frequency.value = 1900; bp.Q.value = 0.8;
        var g = a.createGain();
        g.gain.setValueAtTime(Math.max((vel || 0.7) * 0.8, 0.0001), t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        s.connect(bp); bp.connect(g); g.connect(bus || sfxGain);
        s.start(t); s.stop(t + 0.2);

        var o = a.createOscillator(), og = a.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(190, t);
        og.gain.setValueAtTime(Math.max((vel || 0.7) * 0.35, 0.0001), t);
        og.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
        o.connect(og); og.connect(bus || sfxGain);
        o.start(t); o.stop(t + 0.12);
    }

    function hat(t, vel, bus, open) {
        var a = ctx();
        var s = a.createBufferSource(); s.buffer = noise();
        var hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7500;
        var g = a.createGain();
        var d = open ? 0.22 : 0.05;
        g.gain.setValueAtTime(Math.max((vel || 0.4) * 0.35, 0.0001), t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        s.connect(hp); hp.connect(g); g.connect(bus || sfxGain);
        s.start(t); s.stop(t + d + 0.02);
    }

    function timpani(t, vel, bus, f) {
        var a = ctx();
        var o = a.createOscillator(), g = a.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(f || 90, t);
        o.frequency.exponentialRampToValueAtTime((f || 90) * 0.75, t + 0.5);
        g.gain.setValueAtTime(Math.max(vel || 0.7, 0.0001), t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
        o.connect(g); g.connect(bus || sfxGain);
        o.start(t); o.stop(t + 0.95);
        var s = a.createBufferSource(); s.buffer = noise();
        var lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400;
        var ng = a.createGain();
        ng.gain.setValueAtTime(Math.max((vel || 0.7) * 0.5, 0.0001), t);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        s.connect(lp); lp.connect(ng); ng.connect(bus || sfxGain);
        s.start(t); s.stop(t + 0.14);
    }

    function drum(name, t, vel, bus) {
        if (name === 'kick') kick(t, vel, bus);
        else if (name === 'snare') snare(t, vel, bus);
        else if (name === 'hat') hat(t, vel, bus, false);
        else if (name === 'hatO') hat(t, vel, bus, true);
        else if (name === 'timp') timpani(t, vel, bus, 90);
        else if (name === 'timpLo') timpani(t, vel, bus, 62);
        else if (name === 'jingle') jingle(t, vel, bus);
    }

    // One shake of sleigh bells: bright noise plus a cluster of inharmonic
    // high bell partials, so it reads as metal rather than a hi-hat.
    function jingle(t, vel, bus) {
        vel = vel || 0.4;
        hat(t, vel * 1.4, bus, true);
        [2637, 3322, 3951].forEach(function (f, i) {
            fmNote('bell', f, t + i * 0.008, 0.08, vel * 0.35, bus || sfxGain);
        });
    }

    // Quick rising bell arpeggio for SFX.
    function run2(t, pitches) {
        pitches.forEach(function (p, i) {
            playNote('bell', p, t + i * 0.09, i === pitches.length - 1 ? 0.45 : 0.18, 0.7, sfxGain);
        });
    }

    // ---- track building helpers ---------------------------------------
    // A note is [beat, durationBeats, instrument, pitch, velocity].
    function seq(out, beat, dur, inst, pitches, vel) {
        (typeof pitches === 'string' ? [pitches] : pitches).forEach(function (p) {
            out.push([beat, dur, inst, p, vel === undefined ? 1 : vel]);
        });
        return out;
    }
    // Repeats a pitch pattern as consecutive steps starting at `beat`.
    function run(out, beat, step, inst, pitches, vel, dur) {
        pitches.forEach(function (p, i) {
            if (p) out.push([beat + i * step, dur || step, inst, p, vel === undefined ? 1 : vel]);
        });
        return out;
    }
    // Repeats a drum hit every `every` beats, `count` times.
    function beatline(out, beat, every, count, name, vel) {
        for (var i = 0; i < count; i++) out.push([beat + i * every, 0, 'drum', name, vel]);
        return out;
    }

    // ---- TRACKS ---------------------------------------------------------
    var MUSIC = {};

    // Every melody here is a public-domain carol: Jingle Bells (Pierpont,
    // 1857), We Wish You a Merry Christmas (trad. English) and Deck the Halls
    // (trad. Welsh).

    // Builds a melody from [pitch, beats] pairs (pitch null = rest).
    function melody(out, beat, inst, pairs, vel) {
        pairs.forEach(function (p) {
            if (p[0]) out.push([beat, p[1] * 0.92, inst, p[0], vel]);
            beat += p[1];
        });
        return beat;
    }

    // Jingle Bells chorus, in G. 64 beats.
    var JINGLE = [
        ['B4', 1], ['B4', 1], ['B4', 2], ['B4', 1], ['B4', 1], ['B4', 2],
        ['B4', 1], ['D5', 1], ['G4', 1.5], ['A4', 0.5], ['B4', 4],
        ['C5', 1], ['C5', 1], ['C5', 1.5], ['C5', 0.5], ['C5', 1], ['B4', 1], ['B4', 1], ['B4', 0.5], ['B4', 0.5],
        ['B4', 1], ['A4', 1], ['A4', 1], ['B4', 1], ['A4', 2], ['D5', 2],
        ['B4', 1], ['B4', 1], ['B4', 2], ['B4', 1], ['B4', 1], ['B4', 2],
        ['B4', 1], ['D5', 1], ['G4', 1.5], ['A4', 0.5], ['B4', 4],
        ['C5', 1], ['C5', 1], ['C5', 1.5], ['C5', 0.5], ['C5', 1], ['B4', 1], ['B4', 1], ['B4', 0.5], ['B4', 0.5],
        ['D5', 1], ['D5', 1], ['C5', 1], ['A4', 1], ['G4', 4]
    ];
    // one chord root per bar (4 beats)
    var JINGLE_ROOTS = ['G2', 'G2', 'G2', 'G2', 'C3', 'G2', 'A2', 'D2',
                        'G2', 'G2', 'G2', 'G2', 'C3', 'G2', 'D2', 'G2'];
    var FIFTH = { 'G2': 'D3', 'C3': 'G3', 'A2': 'E3', 'D2': 'A2' };

    // TITLE -- Jingle Bells on bells and brass, sleigh bells on every beat.
    (function () {
        var n = [];
        melody(n, 0, 'bell', JINGLE, 0.55);
        melody(n, 0, 'lead', JINGLE, 0.32);
        JINGLE_ROOTS.forEach(function (r, bar) {
            var b = bar * 4;
            n.push([b, 0.9, 'bass', r, 0.55]);
            n.push([b + 1, 0.9, 'bass', FIFTH[r], 0.45]);
            n.push([b + 2, 0.9, 'bass', r, 0.55]);
            n.push([b + 3, 0.9, 'bass', FIFTH[r], 0.45]);
        });
        beatline(n, 0, 1, 64, 'jingle', 0.35);
        beatline(n, 0.5, 1, 64, 'hat', 0.18);
        MUSIC.title = { bpm: 150, len: 64, loop: true, notes: n };
    })();

    // QUESTION -- tension bed under the answer window. Nearly featureless so
    // the host can talk over it: a low drone, a slow heartbeat, and a quiet
    // music-box pluck counting the seconds.
    (function () {
        var n = [];
        seq(n, 0, 7.6, 'pad', ['G2', 'D3'], 0.18);
        seq(n, 0, 7.6, 'pad', ['G3'], 0.08);
        beatline(n, 0, 2, 4, 'kick', 0.28);
        run(n, 1, 2, 'pluck', ['D5', 'D5', 'D5', 'Eb5'], 0.09, 0.3);
        beatline(n, 1, 2, 4, 'jingle', 0.08);
        MUSIC.question = { bpm: 96, len: 8, loop: true, notes: n };
    })();

    // ENDING: PERFECT -- We Wish You a Merry Christmas as a brass waltz.
    // 3/4 with a one-beat pickup; 25 beats so the pickup leads straight back in.
    (function () {
        var n = [];
        var WISH = [
            ['D5', 1],
            ['G5', 1], ['G5', 0.5], ['A5', 0.5], ['G5', 0.5], ['F#5', 0.5],
            ['E5', 1], ['E5', 1], ['E5', 1],
            ['A5', 1], ['A5', 0.5], ['B5', 0.5], ['A5', 0.5], ['G5', 0.5],
            ['F#5', 1], ['D5', 1], ['D5', 1],
            ['B5', 1], ['B5', 0.5], ['C6', 0.5], ['B5', 0.5], ['A5', 0.5],
            ['G5', 1], ['E5', 1], ['D5', 0.5], ['D5', 0.5],
            ['E5', 1], ['A5', 1], ['F#5', 1],
            ['G5', 3]
        ];
        melody(n, 0, 'brass', WISH, 0.8);
        melody(n, 0, 'bell', WISH, 0.3);
        // oom-pah-pah, one chord per bar starting after the pickup
        var bars = [['G2', 'B3', 'D4'], ['C3', 'C4', 'E4'], ['A2', 'C#4', 'G4'], ['D2', 'D4', 'F#4'],
                    ['B2', 'D#4', 'A4'], ['E2', 'E4', 'G4'], ['C3', 'C4', 'E4'], ['G2', 'B3', 'D4']];
        bars.forEach(function (c, i) {
            var b = 1 + i * 3;
            n.push([b, 0.9, 'bass', c[0], 0.6]);
            seq(n, b + 1, 0.6, 'pluck', [c[1], c[2]], 0.35);
            seq(n, b + 2, 0.6, 'pluck', [c[1], c[2]], 0.35);
        });
        beatline(n, 1, 1, 24, 'jingle', 0.3);
        beatline(n, 1, 3, 8, 'kick', 0.6);
        MUSIC.endPerfect = { bpm: 160, len: 25, loop: true, notes: n };
    })();

    // ENDING: WIN (a reindeer or two short) -- Deck the Halls on plucks and
    // lead, a bit lighter: a happy ending, not the full fanfare. F major.
    (function () {
        var n = [];
        var DECK = [
            ['C5', 1.5], ['Bb4', 0.5], ['A4', 1], ['G4', 1],
            ['F4', 1], ['G4', 1], ['A4', 1], ['F4', 1],
            ['G4', 0.5], ['A4', 0.5], ['Bb4', 0.5], ['G4', 0.5], ['A4', 1.5], ['G4', 0.5],
            ['F4', 1], ['E4', 1], ['F4', 2]
        ];
        melody(n, 0, 'lead', DECK, 0.55);
        melody(n, 16, 'lead', DECK, 0.55);
        melody(n, 16, 'bell', DECK, 0.3);
        var roots = ['F2', 'F2', 'C2', 'F2', 'F2', 'F2', 'C2', 'F2'];
        roots.forEach(function (r, bar) {
            n.push([bar * 4, 1.8, 'bass', r, 0.55]);
            n.push([bar * 4 + 2, 1.8, 'bass', r === 'F2' ? 'C3' : 'G2', 0.45]);
        });
        beatline(n, 0, 2, 16, 'kick', 0.5);
        beatline(n, 1, 2, 16, 'snare', 0.3);
        beatline(n, 0, 1, 32, 'jingle', 0.25);
        MUSIC.endWin = { bpm: 128, len: 32, loop: true, notes: n };
    })();

    // ENDING: CANCELLED -- Jingle Bells again, but slow, in G minor, on organ
    // with a tolling bell. The joke is that it's the title tune, deflated.
    (function () {
        var n = [];
        var SAD = [
            ['Bb4', 1], ['Bb4', 1], ['Bb4', 2], ['Bb4', 1], ['Bb4', 1], ['Bb4', 2],
            ['Bb4', 1], ['D5', 1], ['G4', 1.5], ['A4', 0.5], ['Bb4', 4]
        ];
        melody(n, 0, 'organ', SAD, 0.8);
        seq(n, 0, 3.8, 'pad', ['G2', 'Bb2', 'D3'], 0.32);
        seq(n, 4, 3.8, 'pad', ['Eb2', 'G2', 'Bb2'], 0.32);
        seq(n, 8, 3.8, 'pad', ['C3', 'Eb3', 'G3'], 0.32);
        seq(n, 12, 3.8, 'pad', ['D2', 'F#2', 'A2'], 0.32);
        run(n, 0, 4, 'toll', ['G1', 'G1', 'G1', 'G1'], 0.45, 3.5);
        beatline(n, 0, 2, 8, 'timpLo', 0.45);
        MUSIC.endCancelled = { bpm: 58, len: 16, loop: true, notes: n };
    })();

    // ---- music scheduling ----------------------------------------------
    function scheduleIteration(track, startTime, gen, bus) {
        var beat = 60 / track.bpm;
        track.notes.forEach(function (ev) {
            var t = startTime + ev[0] * beat;
            var dur = ev[1] * beat;
            if (ev[2] === 'drum') drum(ev[3], t, ev[4], bus);
            else playNote(ev[2], ev[3], t, dur, ev[4], bus);
        });
        if (track.loop) {
            var loopDur = track.len * beat;
            var next = startTime + loopDur;
            var waitMs = (next - ctx().currentTime - 0.3) * 1000;
            musicTimer = setTimeout(function () {
                if (gen !== musicGen) return;
                scheduleIteration(track, next, gen, bus);
            }, Math.max(20, waitMs));
        }
    }

    function stopMusic() {
        musicGen++;
        currentTrack = null;
        pendingTrack = null;
        if (musicTimer) { clearTimeout(musicTimer); musicTimer = null; }
        if (musicBus) {
            // Fade and disconnect the whole bus: already-scheduled notes keep
            // running but are routed nowhere, so they die silently.
            var a = ctx(), b = musicBus;
            try {
                b.gain.cancelScheduledValues(a.currentTime);
                b.gain.setValueAtTime(b.gain.value, a.currentTime);
                b.gain.linearRampToValueAtTime(0, a.currentTime + 0.25);
            } catch (e) { /* bus already torn down */ }
            setTimeout(function () { try { b.disconnect(); } catch (e) {} }, 500);
            musicBus = null;
        }
    }

    function startTrackNow(name) {
        stopMusic();
        var a = ctx();
        currentTrack = name;
        musicBus = a.createGain();
        musicBus.gain.value = 1;
        musicBus.connect(musicGain);
        scheduleIteration(MUSIC[name], a.currentTime + 0.08, musicGen, musicBus);
    }

    // If the browser hasn't allowed audio yet, remember what we wanted to play
    // and start it the moment a real user gesture unlocks the context. Without
    // this, notes get scheduled against a clock that isn't running and then all
    // fire at once on resume.
    function flushPending() {
        if (pendingTrack && ctx().state === 'running') {
            var t = pendingTrack;
            pendingTrack = null;
            startTrackNow(t);
        }
    }

    function playMusic(name) {
        if (!MUSIC[name]) return;
        if (currentTrack === name) return; // already playing, don't restart
        var a = ctx();
        if (a.state !== 'running') {
            pendingTrack = name;
            a.resume().then(flushPending, function () { /* needs a gesture first */ });
            return;
        }
        startTrackNow(name);
    }

    // ---- SFX -------------------------------------------------------------
    function blip(f, t, dur, type, vel) {
        var a = ctx();
        var o = a.createOscillator(), g = a.createGain();
        o.type = type || 'square';
        o.frequency.setValueAtTime(f, a.currentTime + t);
        g.gain.setValueAtTime(0.0001, a.currentTime + t);
        g.gain.exponentialRampToValueAtTime(vel || 0.14, a.currentTime + t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t + dur);
        o.connect(g); g.connect(sfxGain);
        o.start(a.currentTime + t); o.stop(a.currentTime + t + dur + 0.02);
    }

    function now(offset) { return ctx().currentTime + (offset || 0); }

    return {
        unlock: function () {
            var a = ctx();
            if (a.state !== 'running') a.resume().then(flushPending, function () {});
            else flushPending();
        },
        isMuted: function () { return muted; },
        nowPlaying: function () { return currentTrack || pendingTrack; },
        toggleMute: function () {
            muted = !muted;
            var a = ctx();
            masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, a.currentTime, 0.02);
            return muted;
        },
        playMusic: playMusic,
        stopMusic: stopMusic,

        // --- interface blips ---
        select: function () { blip(440, 0, 0.06, 'square', 0.12); },
        confirm: function () { blip(523, 0, 0.07, 'square', 0.13); blip(659, 0.07, 0.1, 'square', 0.13); },
        tick: function () { blip(880, 0, 0.03, 'square', 0.06); },
        tickUrgent: function () { blip(1046, 0, 0.05, 'square', 0.1); },

        // --- Christmas sounds ---
        // Sleigh bells: a quick flurry of metallic shakes.
        sleighBells: function () {
            var t = now(0.01);
            for (var i = 0; i < 10; i++) jingle(t + i * 0.07 + (i % 2) * 0.015, 0.5 - i * 0.03, sfxGain);
        },
        // Ho ho ho: three low, round brass syllables with a breathy edge.
        hoHoHo: function () {
            var a = ctx(), t = now(0.01);
            ['A2', 'G2', 'E2'].forEach(function (p, i) {
                var s = t + i * 0.3;
                playNote('brass', p, s, 0.2, 0.75, sfxGain);
                playNote('organ', p, s, 0.2, 0.45, sfxGain);
                var b = a.createBufferSource(); b.buffer = noise();
                var bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 1.5;
                var g = a.createGain();
                g.gain.setValueAtTime(0.12, s);
                g.gain.exponentialRampToValueAtTime(0.0001, s + 0.12);
                b.connect(bp); bp.connect(g); g.connect(sfxGain);
                b.start(s); b.stop(s + 0.14);
            });
        },
        // A deflated sigh for the cancelled ending.
        santaSigh: function () {
            var a = ctx(), t = now(0.01);
            var o = a.createOscillator(), g = a.createGain();
            o.type = 'triangle';
            o.frequency.setValueAtTime(220, t);
            o.frequency.exponentialRampToValueAtTime(90, t + 1.1);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(0.18, t + 0.1);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
            o.connect(g); g.connect(sfxGain);
            o.start(t); o.stop(t + 1.25);
        },
        // Snort + bells as a reindeer leaps up. Rudolph gets a bigger flourish.
        reindeerWake: function (big) {
            var a = ctx(), t = now(0.25);
            var s = a.createBufferSource(); s.buffer = noise();
            var bp = a.createBiquadFilter(); bp.type = 'bandpass';
            bp.frequency.setValueAtTime(500, t);
            bp.frequency.exponentialRampToValueAtTime(1600, t + 0.18);
            var g = a.createGain();
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(0.3, t + 0.03);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
            s.connect(bp); bp.connect(g); g.connect(sfxGain);
            s.start(t); s.stop(t + 0.25);
            for (var i = 0; i < (big ? 12 : 6); i++) jingle(t + 0.2 + i * 0.07, 0.4, sfxGain);
            if (big) run2(t + 0.5, ['G5', 'B5', 'D6', 'G6']);
        },
        // Slow comic snore.
        reindeerSnore: function () {
            var a = ctx(), t = now(0.01);
            var s = a.createBufferSource(); s.buffer = noise();
            var lp = a.createBiquadFilter(); lp.type = 'lowpass';
            lp.frequency.setValueAtTime(300, t);
            lp.frequency.linearRampToValueAtTime(900, t + 0.5);
            lp.frequency.linearRampToValueAtTime(260, t + 1.1);
            var g = a.createGain();
            g.gain.setValueAtTime(0.0001, t);
            g.gain.linearRampToValueAtTime(0.2, t + 0.5);
            g.gain.linearRampToValueAtTime(0.0001, t + 1.15);
            s.connect(lp); lp.connect(g); g.connect(sfxGain);
            s.start(t); s.stop(t + 1.2);
        },
        // Lantern snuffed: a soft breathy puff that falls away.
        lanternOut: function () {
            var a = ctx(), t = now(0.35);
            var s = a.createBufferSource(); s.buffer = noise();
            var lp = a.createBiquadFilter(); lp.type = 'lowpass';
            lp.frequency.setValueAtTime(2400, t);
            lp.frequency.exponentialRampToValueAtTime(200, t + 0.5);
            var g = a.createGain();
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
            s.connect(lp); lp.connect(g); g.connect(sfxGain);
            s.start(t); s.stop(t + 0.6);
        },

        // --- verdicts ---
        correct: function () { run2(now(0.01), ['G5', 'B5', 'D6']); },
        // Sad-trombone "wah wah wahhh".
        wrong: function () {
            var t = now(0.01);
            playNote('brass', 'C4', t, 0.28, 0.6, sfxGain);
            playNote('brass', 'B3', t + 0.3, 0.28, 0.6, sfxGain);
            playNote('brass', 'Bb3', t + 0.6, 0.7, 0.6, sfxGain);
        }
    };
})();
