// Synthesized soundtrack -- no audio files, everything is generated at
// runtime with the Web Audio API. The instruments aim for a warm, orchestral
// sound (celesta, flute, strings, brass, organ, bells) in a reverberant hall,
// in the spirit of the General MIDI scores of 90s LucasArts adventures.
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
            // A gentle compressor glues the mix and stops chords clipping.
            var comp = actx.createDynamicsCompressor();
            comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3;
            comp.attack.value = 0.01; comp.release.value = 0.25;
            comp.connect(actx.destination);

            masterGain = actx.createGain();
            masterGain.gain.value = 0.85;
            masterGain.connect(comp);

            // Hall reverb from a synthetic impulse: decaying stereo noise.
            var verb = actx.createConvolver();
            verb.buffer = hallImpulse(actx, 2.6);
            var verbOut = actx.createGain();
            verbOut.gain.value = 0.9;
            verb.connect(verbOut);
            verbOut.connect(masterGain);

            musicGain = actx.createGain();
            musicGain.gain.value = 0.7;
            musicGain.connect(masterGain);
            var musicSend = actx.createGain();
            musicSend.gain.value = 0.32;
            musicGain.connect(musicSend);
            musicSend.connect(verb);

            sfxGain = actx.createGain();
            sfxGain.gain.value = 1.0;
            sfxGain.connect(masterGain);
            var sfxSend = actx.createGain();
            sfxSend.gain.value = 0.18;
            sfxGain.connect(sfxSend);
            sfxSend.connect(verb);

            // Some browsers only flip to 'running' a moment after resume();
            // start any waiting music the instant they do.
            actx.onstatechange = function () { flushPending(); };
        }
        return actx;
    }

    function hallImpulse(a, seconds) {
        var len = Math.floor(a.sampleRate * seconds);
        var buf = a.createBuffer(2, len, a.sampleRate);
        for (var ch = 0; ch < 2; ch++) {
            var d = buf.getChannelData(ch);
            for (var i = 0; i < len; i++) {
                var k = i / len;
                // fast early build-up, then an exponential tail
                d[i] = (Math.random() * 2 - 1) * Math.pow(1 - k, 3.2) * Math.min(1, i / (a.sampleRate * 0.012));
            }
        }
        return buf;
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
    // Orchestral-style voices built from filtered, layered oscillators and
    // additive partials -- closer to the General MIDI / MT-32 scores of the
    // LucasArts games than to a console sound chip. Everything runs through
    // a hall reverb (see ctx()), which does a lot of the "real room" work.

    function osc(type, f, t, stopAt, cents, bus) {
        var o = ctx().createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(f, t);
        if (cents) o.detune.setValueAtTime(cents, t);
        o.connect(bus);
        o.start(t); o.stop(stopAt);
        return o;
    }

    // ADSR on a fresh gain node; returns { node, end } where end is when the
    // release has finished.
    function envGain(t, dur, amp, atk, dec, sus, rel, out) {
        var g = ctx().createGain();
        var peak = Math.max(amp, 0.0002), susLvl = Math.max(amp * sus, 0.0001);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + atk);
        g.gain.exponentialRampToValueAtTime(susLvl, t + atk + dec);
        var relStart = Math.max(t + dur, t + atk + dec * 0.5);
        g.gain.setValueAtTime(susLvl, relStart);
        g.gain.exponentialRampToValueAtTime(0.0001, relStart + rel);
        g.connect(out);
        return { node: g, end: relStart + rel + 0.05 };
    }

    // A struck, ringing sound made of sine partials: [ratio, level, decay s].
    function struck(f, t, amp, partials, out) {
        var a = ctx();
        partials.forEach(function (p) {
            var g = a.createGain();
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(Math.max(amp * p[1], 0.0002), t + 0.003);
            g.gain.exponentialRampToValueAtTime(0.0001, t + p[2]);
            g.connect(out);
            osc('sine', f * p[0], t, t + p[2] + 0.05, 0, g);
        });
    }

    // Gentle pitch vibrato that fades in, for sustained voices.
    function vibrato(oscs, t, endAt, rate, cents, delay) {
        var a = ctx();
        var lfo = a.createOscillator(), depth = a.createGain();
        lfo.frequency.value = rate;
        depth.gain.setValueAtTime(0, t);
        depth.gain.linearRampToValueAtTime(cents, t + delay);
        lfo.connect(depth);
        oscs.forEach(function (o) { depth.connect(o.detune); });
        lfo.start(t); lfo.stop(endAt);
    }

    function lowpass(f, q, out) {
        var lp = ctx().createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = f;
        lp.Q.value = q || 0.7;
        lp.connect(out);
        return lp;
    }

    var VOICES = {
        // Celesta / glockenspiel: bright, short, ringing.
        bell: function (f, t, dur, amp, out) {
            struck(f, t, amp * 0.55, [[1, 1, 1.1], [2, 0.3, 0.6], [2.76, 0.12, 0.35], [5.4, 0.05, 0.18]], out);
        },
        // Flute: soft sine/triangle blend with breath and delayed vibrato.
        lead: function (f, t, dur, amp, out) {
            var e = envGain(t, dur, amp * 0.42, 0.05, 0.15, 0.8, 0.18, out);
            var o1 = osc('sine', f, t, e.end, 0, e.node);
            var tg = ctx().createGain(); tg.gain.value = 0.3; tg.connect(e.node);
            var o2 = osc('triangle', f, t, e.end, 3, tg);
            vibrato([o1, o2], t, e.end, 5.2, 9, 0.25);
            breath(f * 2, t, Math.min(dur, 0.12), amp * 0.05, out);
        },
        // Brass section: detuned saws through a swelling low-pass filter.
        brass: function (f, t, dur, amp, out) {
            var e = envGain(t, dur, amp * 0.22, 0.04, 0.2, 0.8, 0.14, out);
            var lp = lowpass(f * 1.5, 1.2, e.node);
            lp.frequency.setValueAtTime(f * 1.5, t);
            lp.frequency.exponentialRampToValueAtTime(Math.min(f * 7, 9000), t + 0.07);
            lp.frequency.exponentialRampToValueAtTime(Math.min(f * 3.5, 6000), t + 0.3);
            var os = [-8, 0, 7].map(function (c) { return osc('sawtooth', f, t, e.end, c, lp); });
            vibrato(os, t, e.end, 5, 6, 0.3);
        },
        // Pizzicato double bass: round, short, woody.
        bass: function (f, t, dur, amp, out) {
            var e = envGain(t, Math.min(dur, 0.12), amp * 0.6, 0.004, 0.25, 0.3, 0.35, out);
            var lp = lowpass(f * 5, 1, e.node);
            lp.frequency.setValueAtTime(f * 8, t);
            lp.frequency.exponentialRampToValueAtTime(f * 2.5, t + 0.2);
            osc('triangle', f, t, e.end, 0, lp);
            osc('sine', f, t, e.end, 0, e.node);
        },
        // Pizzicato strings: plucked saw with a fast-closing filter.
        pluck: function (f, t, dur, amp, out) {
            var e = envGain(t, 0.05, amp * 0.3, 0.003, 0.18, 0.15, 0.25, out);
            var lp = lowpass(f * 6, 2, e.node);
            lp.frequency.setValueAtTime(f * 9, t);
            lp.frequency.exponentialRampToValueAtTime(f * 1.6, t + 0.18);
            osc('sawtooth', f, t, e.end, -4, lp);
            osc('sawtooth', f, t, e.end, 5, lp);
        },
        // String section pad: four detuned saws, darkened, slow bow.
        pad: function (f, t, dur, amp, out) {
            var e = envGain(t, dur, amp * 0.16, 0.5, 0.6, 0.85, 1.1, out);
            var lp = lowpass(Math.min(Math.max(f * 4, 900), 2600), 0.5, e.node);
            var os = [-14, -5, 5, 13].map(function (c) { return osc('sawtooth', f, t, e.end, c, lp); });
            vibrato(os, t, e.end, 4.6, 5, 0.6);
        },
        // Church organ: stacked sine harmonics with a touch of chorus.
        organ: function (f, t, dur, amp, out) {
            var e = envGain(t, dur, amp * 0.3, 0.04, 0.2, 0.9, 0.25, out);
            var os = [[1, 0.7], [2, 0.45], [3, 0.22], [4, 0.14], [0.5, 0.3]].map(function (h) {
                var g = ctx().createGain(); g.gain.value = h[1]; g.connect(e.node);
                return osc('sine', f * h[0], t, e.end, 0, g);
            });
            vibrato(os, t, e.end, 6.2, 4, 0.1);
        },
        // Tolling church bell: inharmonic partials with a long ring.
        toll: function (f, t, dur, amp, out) {
            struck(f, t, amp * 0.5, [[0.5, 0.5, 4.5], [1, 1, 3.6], [1.19, 0.5, 2.6], [1.5, 0.35, 2.2],
                                     [2, 0.4, 1.8], [2.74, 0.2, 1.2], [3.0, 0.15, 0.9]], out);
        }
    };

    // A puff of band-passed noise: breath on the flute, chuffs on the brass.
    function breath(centre, t, dur, amp, out) {
        var a = ctx();
        var s = a.createBufferSource(); s.buffer = noise();
        var bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = centre; bp.Q.value = 1.2;
        var g = a.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(Math.max(amp, 0.0002), t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
        s.connect(bp); bp.connect(g); g.connect(out);
        s.start(t); s.stop(t + dur + 0.08);
    }

    function playNote(inst, note, t, dur, vel, bus) {
        var f = typeof note === 'number' ? note : freq(note);
        (VOICES[inst] || VOICES.lead)(f, t, dur, vel === undefined ? 1 : vel, bus || sfxGain);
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

    // One shake of sleigh bells: a burst of bright noise plus a scatter of
    // tiny high bells at slightly random times, so it shimmers like metal.
    function jingle(t, vel, bus) {
        vel = vel || 0.4;
        var out = bus || sfxGain;
        hat(t, vel * 0.45, out, true);
        for (var i = 0; i < 4; i++) {
            var f = 3800 + Math.random() * 3200;
            struck(f, t + Math.random() * 0.025, vel * 0.12, [[1, 1, 0.14], [1.48, 0.4, 0.09]], out);
        }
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

    // Every melody here is a public-domain carol: Deck the Halls (trad.
    // Welsh), Jingle Bells (Pierpont, 1857) and We Wish You a Merry Christmas
    // (trad. English). Keep it that way -- the game is published openly.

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

    // Deck the Halls, full verse in F. 64 beats of 4/4.
    var DECK_PHRASE = [                     // "Deck the halls ... fa la la la la, la la la la"
        ['C5', 1.5], ['Bb4', 0.5], ['A4', 1], ['G4', 1],
        ['F4', 1], ['G4', 1], ['A4', 1], ['F4', 1],
        ['G4', 0.5], ['A4', 0.5], ['Bb4', 0.5], ['G4', 0.5], ['A4', 1.5], ['G4', 0.5],
        ['F4', 1], ['E4', 1], ['F4', 2]
    ];
    var DECK = DECK_PHRASE.concat(DECK_PHRASE, [
        ['G4', 1.5], ['A4', 0.5], ['Bb4', 1], ['G4', 1],      // "Don we now our gay apparel"
        ['A4', 1.5], ['Bb4', 0.5], ['C5', 1], ['G4', 1],
        ['A4', 0.5], ['B4', 0.5], ['C5', 1], ['D5', 0.5], ['E5', 0.5], ['F5', 1],
        ['E5', 1], ['D5', 1], ['C5', 2],
        ['C5', 1.5], ['Bb4', 0.5], ['A4', 1], ['G4', 1],      // "Troll the ancient Yuletide carol"
        ['F4', 1], ['G4', 1], ['A4', 1], ['F4', 1],
        ['D5', 0.5], ['D5', 0.5], ['D5', 0.5], ['D5', 0.5], ['C5', 1.5], ['Bb4', 0.5],
        ['A4', 1], ['G4', 1], ['F4', 2]
    ]);
    // Harmony as [beat, beats, chord name], 16 bars.
    var CH = {
        F: ['F2', ['F3', 'A3', 'C4']], C: ['C2', ['E3', 'G3', 'C4']], C7: ['C2', ['E3', 'Bb3', 'C4']],
        Gm: ['G2', ['G3', 'Bb3', 'D4']], Dm: ['D2', ['F3', 'A3', 'D4']], Bb: ['Bb1', ['F3', 'Bb3', 'D4']]
    };
    var DECK_CHORDS = [];
    [['F', 4], ['F', 4], ['Gm', 2], ['F', 2], ['C7', 2], ['F', 2]].forEach(function (c) { DECK_CHORDS.push(c); });
    DECK_CHORDS = DECK_CHORDS.concat(DECK_CHORDS, [
        ['C7', 4], ['F', 2], ['C', 2], ['F', 2], ['Dm', 2], ['C', 4],
        ['F', 4], ['F', 4], ['Bb', 4], ['F', 1], ['C7', 1], ['F', 2]
    ]);

    // TITLE -- Deck the Halls on celesta and flute over strings and
    // pizzicato bass, with a brass lift on every "fa la la".
    (function () {
        var n = [];
        melody(n, 0, 'bell', DECK, 0.5);
        melody(n, 0, 'lead', DECK, 0.36);
        // brass doubles the melody on the fa-la-la bars (3-4 of each phrase)
        [8, 24, 40, 56].forEach(function (startBeat) {
            var beat = 0;
            DECK.forEach(function (p) {
                if (beat >= startBeat && beat < startBeat + 8) n.push([beat, p[1] * 0.9, 'brass', p[0], 0.42]);
                beat += p[1];
            });
        });
        var beat = 0;
        DECK_CHORDS.forEach(function (c) {
            var ch = CH[c[0]];
            seq(n, beat, c[1] - 0.15, 'pad', ch[1], 0.45);
            for (var i = 0; i < c[1]; i += 2) {
                n.push([beat + i, 0.9, 'bass', ch[0], 0.6]);
                if (i + 1 < c[1]) n.push([beat + i + 1, 0.9, 'bass', ch[1][1].replace(/\d/, function (d) { return d - 1; }), 0.45]);
            }
            beat += c[1];
        });
        beatline(n, 0, 1, 64, 'jingle', 0.2);
        MUSIC.title = { bpm: 132, len: 64, loop: true, notes: n };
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
        beatline(n, 1, 1, 24, 'jingle', 0.2);
        beatline(n, 1, 3, 8, 'kick', 0.6);
        MUSIC.endPerfect = { bpm: 160, len: 25, loop: true, notes: n };
    })();

    // ENDING: WIN (a reindeer or two short) -- Jingle Bells, light and
    // bouncy on flute and pizzicato: a happy ending, not the full fanfare.
    (function () {
        var n = [];
        melody(n, 0, 'lead', JINGLE, 0.55);
        melody(n, 0, 'bell', JINGLE, 0.3);
        var CHORD = { 'G2': ['G3', 'B3', 'D4'], 'C3': ['G3', 'C4', 'E4'], 'A2': ['A3', 'C#4', 'E4'], 'D2': ['F#3', 'A3', 'D4'] };
        JINGLE_ROOTS.forEach(function (r, bar) {
            var b = bar * 4;
            n.push([b, 0.9, 'bass', r, 0.55]);
            n.push([b + 2, 0.9, 'bass', FIFTH[r], 0.45]);
            seq(n, b + 1, 0.5, 'pluck', CHORD[r], 0.3);
            seq(n, b + 3, 0.5, 'pluck', CHORD[r], 0.3);
        });
        beatline(n, 0, 1, 64, 'jingle', 0.16);
        MUSIC.endWin = { bpm: 144, len: 64, loop: true, notes: n };
    })();

    // ENDING: CANCELLED -- the title tune again, but slow, in F minor, on
    // organ with a tolling bell. The joke is that it's Deck the Halls, deflated.
    (function () {
        var n = [];
        var SAD = [
            ['C5', 1.5], ['Bb4', 0.5], ['Ab4', 1], ['G4', 1],
            ['F4', 1], ['G4', 1], ['Ab4', 1], ['F4', 1],
            ['G4', 0.5], ['Ab4', 0.5], ['Bb4', 0.5], ['G4', 0.5], ['Ab4', 1.5], ['G4', 0.5],
            ['F4', 1], ['E4', 1], ['F4', 2]
        ];
        melody(n, 0, 'organ', SAD, 0.8);
        seq(n, 0, 3.8, 'pad', ['F2', 'Ab2', 'C3'], 0.32);
        seq(n, 4, 3.8, 'pad', ['Db2', 'F2', 'Ab2'], 0.32);
        seq(n, 8, 3.8, 'pad', ['Bb1', 'Db2', 'F2'], 0.32);
        seq(n, 12, 1.8, 'pad', ['C2', 'E2', 'G2'], 0.32);
        seq(n, 14, 1.8, 'pad', ['F1', 'C2', 'F2'], 0.32);
        run(n, 0, 4, 'toll', ['F1', 'F1', 'F1', 'F1'], 0.45, 3.5);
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
    function now(offset) { return ctx().currentTime + (offset || 0); }

    // Browsers keep audio muted until the first user gesture, and they don't
    // all agree on which events count (Safari ignores pointerdown, for one).
    // So listen for every kind of first input and unlock on whichever the
    // browser accepts, playing a silent sample inside the gesture as well --
    // that's what finally convinces Safari. Once running, the title music
    // that was waiting starts straight away.
    var UNLOCK_EVENTS = ['pointerdown', 'mousedown', 'touchstart', 'touchend', 'pointerup', 'mouseup', 'click', 'keydown'];
    function unlock() {
        var a = ctx();
        if (a.state === 'running') {
            flushPending();
            UNLOCK_EVENTS.forEach(function (ev) { window.removeEventListener(ev, unlock, true); });
            return;
        }
        try {
            var s = a.createBufferSource();
            s.buffer = a.createBuffer(1, 1, 22050);
            s.connect(a.destination);
            s.start(0);
        } catch (e) { /* not fatal */ }
        a.resume().then(function () { unlock(); }, function () { /* wait for a gesture */ });
    }
    UNLOCK_EVENTS.forEach(function (ev) { window.addEventListener(ev, unlock, true); });

    return {
        unlock: unlock,
        isMuted: function () { return muted; },
        nowPlaying: function () { return currentTrack || pendingTrack; },
        _debug: function () { return { state: actx && actx.state, current: currentTrack, pending: pendingTrack }; },
        toggleMute: function () {
            muted = !muted;
            var a = ctx();
            masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, a.currentTime, 0.02);
            return muted;
        },
        playMusic: playMusic,
        stopMusic: stopMusic,

        // --- interface blips ---
        select: function () { struck(784, now(0.005), 0.22, [[1, 1, 0.25], [4, 0.15, 0.06]], sfxGain); },
        confirm: function () { var t = now(0.005); playNote('bell', 'C6', t, 0.1, 0.6); playNote('bell', 'E6', t + 0.07, 0.1, 0.6); },
        tick: function () { struck(1568, now(0.005), 0.08, [[1, 1, 0.08]], sfxGain); },
        tickUrgent: function () { struck(2093, now(0.005), 0.12, [[1, 1, 0.1]], sfxGain); },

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
