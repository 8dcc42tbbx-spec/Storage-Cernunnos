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
            // ...and a fast limiter after it, so cymbal crashes can't clip.
            var limiter = actx.createDynamicsCompressor();
            limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20;
            limiter.attack.value = 0.002; limiter.release.value = 0.1;
            comp.connect(limiter);
            limiter.connect(actx.destination);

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
            musicGain.gain.value = 0.62;
            musicGain.connect(masterGain);
            var musicSend = actx.createGain();
            musicSend.gain.value = 0.4;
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

            loadOrchestra();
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

    // Plays a note on an orchestral instrument (recorded samples, falling
    // back to a synth voice) or directly on a synth voice by name.
    var PAN = {
        violins: -0.35, violinsPizz: -0.35, violas: 0.05, celli: 0.3, celliPizz: 0.3, basses: 0.4,
        flute: -0.15, clarinet: 0.1, bassoon: 0.15, horn: -0.25, trumpet: 0.2, trombone: 0.3, tuba: 0.35,
        harp: -0.5, glockenspiel: 0.25, timpani: 0, timpaniRoll: 0
    };
    function playNote(inst, note, t, dur, vel, bus, velEnd, opts) {
        var out = bus || sfxGain;
        vel = vel === undefined ? 1 : vel;
        if (FALLBACK[inst]) {
            var o = opts || {};
            if (o.pan === undefined && PAN[inst] !== undefined) { o = Object.assign({}, o, { pan: PAN[inst] }); }
            if (sampleNote(inst, note, t, dur, vel, velEnd, out, o)) return;
            inst = FALLBACK[inst];
        }
        var f = 440 * Math.pow(2, (toMidi(note) - 69) / 12);
        (VOICES[inst] || VOICES.lead)(f, t, dur, vel, out);
    }

    // ---- the orchestra: recorded samples ---------------------------------
    // Real instrument recordings from the Versilian Studios Chamber
    // Orchestra 2 Community Edition (CC0), as trimmed and mapped by the
    // tiny-orchestra project -- see assets/orchestra/CREDITS.md. Each
    // instrument has a few recorded notes; the rest are pitched from the
    // nearest one, and sustained notes loop between baked-in loop points.
    // If the samples can't load, every part falls back to the synth voices.
    var ORCH = { manifest: null, ready: false, failed: false, waiting: [], insts: {} };
    // The recordings are levelled quietly (-20 LUFS); this brings them up to
    // sit with the synth voices and sound effects.
    var SAMPLE_GAIN = 2.4;
    var MP3_PRIMING = [1105 / 44100, (1105 + 1152) / 44100];

    function toMidi(note) {
        if (typeof note === 'number') return note;
        var m = /^([A-G][b#]?)(-?\d+)$/.exec(note);
        return m ? (parseInt(m[2], 10) + 1) * 12 + SEMI[m[1]] : 60;
    }

    // Where the attack actually starts in a decoded buffer, in seconds.
    function detectOnset(x, sr) {
        var hop = Math.max(1, Math.round(sr * 0.001)), n = Math.ceil(x.length / hop);
        var env = new Float32Array(n), peak = 0, i, j;
        for (i = 0; i < n; i++) {
            var m = 0, end = Math.min(x.length, (i + 1) * hop);
            for (j = i * hop; j < end; j++) { var a = x[j] < 0 ? -x[j] : x[j]; if (a > m) m = a; }
            env[i] = m; if (m > peak) peak = m;
        }
        if (!peak) return 0;
        var thr = peak * Math.pow(10, -36 / 20);
        for (i = 0; i < n; i++) if (env[i] >= thr) return Math.max(0, (i - 2) * hop) / sr;
        return 0;
    }

    // Some browsers keep the MP3 encoder's priming silence at the start of
    // the decoded buffer; work out which (if any) so attacks and loop points
    // line up with the manifest.
    function decoderShift(buf, s) {
        if (!(s.duration > 0) || buf.duration - s.duration < 0.01) return 0;
        if (s.mark == null) return MP3_PRIMING[0];
        var d = detectOnset(buf.getChannelData(0), buf.sampleRate) - s.mark, best = MP3_PRIMING[0];
        MP3_PRIMING.forEach(function (c) { if (Math.abs(d - c) < Math.abs(d - best)) best = c; });
        return best;
    }

    function fetchBytes(path) {
        var inline = window.SQ && SQ.AUDIO_DATA && SQ.AUDIO_DATA[path];
        if (inline) {
            var bin = atob(inline), u8 = new Uint8Array(bin.length);
            for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
            return Promise.resolve(u8.buffer);
        }
        return fetch('assets/orchestra/' + path).then(function (r) {
            if (!r.ok) throw new Error(path + ' ' + r.status);
            return r.arrayBuffer();
        });
    }

    function decode(bytes) {
        var a = ctx();
        return new Promise(function (res, rej) {
            var p = a.decodeAudioData(bytes, res, rej);
            if (p && p.then) p.then(res, rej);
        });
    }

    function loadOrchestra() {
        var manifestP = (window.SQ && SQ.AUDIO_MANIFEST)
            ? Promise.resolve(SQ.AUDIO_MANIFEST)
            : fetch('assets/orchestra/manifest.json').then(function (r) { return r.json(); });
        manifestP.then(function (m) {
            ORCH.manifest = m;
            var jobs = [];
            Object.keys(m.instruments).forEach(function (name) {
                var inst = m.instruments[name];
                ORCH.insts[name] = { def: inst, samples: [], rr: 0 };
                inst.samples.forEach(function (s) {
                    jobs.push(fetchBytes(s.file).then(decode).then(function (buf) {
                        var copy = {};
                        for (var k in s) copy[k] = s[k];
                        copy.buffer = buf;
                        copy.shift = decoderShift(buf, s);
                        ORCH.insts[name].samples.push(copy);
                    }));
                });
            });
            return Promise.all(jobs);
        }).then(function () {
            ORCH.ready = true;
        }, function (e) {
            ORCH.failed = true;
            if (window.console) console.warn('Orchestra samples unavailable, using synth voices:', e);
        }).then(function () {
            var w = ORCH.waiting; ORCH.waiting = [];
            w.forEach(function (fn) { fn(); });
        });
    }

    function whenOrchestraSettled(fn) {
        if (ORCH.ready || ORCH.failed) fn(); else ORCH.waiting.push(fn);
    }

    function pickSample(samples, midi, vel) {
        var vels = samples.map(function (s) { return s.vel == null ? 1 : s.vel; })
            .filter(function (v, i, a) { return a.indexOf(v) === i; }).sort();
        var layer = vels[vels.length - 1];
        for (var i = 0; i < vels.length; i++) if (vels[i] >= vel - 1e-9) { layer = vels[i]; break; }
        var best = null;
        samples.forEach(function (s) {
            if ((s.vel == null ? 1 : s.vel) !== layer) return;
            if (!best || Math.abs(s.midi - midi) < Math.abs(best.midi - midi) ||
                (Math.abs(s.midi - midi) === Math.abs(best.midi - midi) && s.midi < best.midi)) best = s;
        });
        return best;
    }

    // Plays one recorded note. Returns false if the instrument isn't loaded,
    // so the caller can fall back to a synth voice.
    //   note: pitch name or MIDI number (ignored for unpitched instruments)
    //   vel / velEnd: 0..1, velEnd ramps across the note (crescendo/fade)
    //   opts.bend: semitones to slide by over the note (sad trombone)
    function sampleNote(name, note, t, dur, vel, velEnd, out, opts) {
        var I = ORCH.ready && ORCH.insts[name];
        if (!I || !I.samples.length) return false;
        var a = ctx(), def = I.def, s, rate;
        vel = Math.max(0.02, Math.min(1, vel === undefined ? 0.7 : vel));
        if (def.pitched) {
            var midi = toMidi(note);
            s = pickSample(I.samples, midi, Math.max(vel, velEnd || 0));
            rate = Math.pow(2, (midi - s.midi - (s.tune || 0) / 100) / 12);
        } else {
            s = I.samples[I.rr++ % I.samples.length];
            rate = 1;
        }
        var level = (def.gain == null ? 1 : def.gain) * (s.gain == null ? 1 : s.gain);
        var sv = s.vel == null ? 1 : s.vel;
        level *= SAMPLE_GAIN;
        var amp = level * vel * vel / (sv * sv);
        var ampEnd = velEnd === undefined ? amp : level * velEnd * velEnd / (sv * sv);
        var offset = (s.offset || 0) + s.shift;
        var release = Math.max(0.02, def.release == null ? 0.3 : def.release);

        var src = a.createBufferSource();
        src.buffer = s.buffer;
        src.playbackRate.setValueAtTime(rate, t);
        if (opts && opts.bend) {
            src.playbackRate.linearRampToValueAtTime(rate * Math.pow(2, opts.bend / 12), t + dur);
        }
        if (opts && opts.vibrato && src.detune) {
            var lfo = a.createOscillator(), depth = a.createGain();
            lfo.frequency.value = 5.5;
            depth.gain.setValueAtTime(0, t);
            depth.gain.linearRampToValueAtTime(opts.vibrato, t + 0.25);
            lfo.connect(depth); depth.connect(src.detune);
            lfo.start(t); lfo.stop(t + dur + release + 0.05);
        }
        var env = a.createGain();
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(Math.max(amp, 0.0001), t + (def.sustain ? 0.003 : 0.001));
        var natural = (s.buffer.duration - offset) / rate;
        var endAt;
        if (def.sustain && dur > 0) {
            if (ampEnd !== amp) env.gain.linearRampToValueAtTime(Math.max(ampEnd, 0.0001), t + dur);
            if (s.loopEnd && dur + release > (s.loopEnd - (s.offset || 0)) / rate - 0.02) {
                src.loop = true;
                src.loopStart = s.loopStart + s.shift;
                src.loopEnd = s.loopEnd + s.shift;
            }
            env.gain.setValueAtTime(Math.max(ampEnd, 0.0001), t + dur);
            env.gain.linearRampToValueAtTime(0, t + dur + release);
            endAt = t + dur + release + 0.02;
        } else {
            endAt = t + natural;
            if (opts && opts.damp && dur > 0 && dur + release < natural) {
                env.gain.setValueAtTime(amp, t + dur);
                env.gain.linearRampToValueAtTime(0, t + dur + release);
                endAt = t + dur + release + 0.02;
            }
        }
        if (opts && opts.pan) {
            var p = a.createStereoPanner(); p.pan.value = opts.pan;
            src.connect(env); env.connect(p); p.connect(out);
        } else {
            src.connect(env); env.connect(out);
        }
        src.start(t, offset);
        src.stop(endAt);
        src.onended = function () { try { src.disconnect(); env.disconnect(); } catch (e) {} };
        return true;
    }

    // Synth stand-ins for each orchestral instrument, used only if the
    // samples didn't load.
    var FALLBACK = {
        violins: 'lead', violas: 'pad', celli: 'pad', basses: 'bass', violinsPizz: 'pluck', celliPizz: 'bass',
        harp: 'pluck', flute: 'lead', clarinet: 'lead', bassoon: 'organ', horn: 'brass', trumpet: 'brass',
        trombone: 'brass', tuba: 'bass', glockenspiel: 'bell', timpani: 'bass', timpaniRoll: 'pad'
    };
    var DRUM_FALLBACK = { cymbal: 'hatO', bassdrum: 'kick', snare: 'snare', snareRoll: 'snare', triangle: 'hatO', woodblock: 'hat' };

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

    function drum(name, t, vel, bus, dur) {
        if (DRUM_FALLBACK[name]) {
            if (sampleNote(name, null, t, dur || 0, vel === undefined ? 0.7 : vel, undefined, bus || sfxGain, { pan: 0.1 })) return;
            name = DRUM_FALLBACK[name];
        }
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
            var last = i === pitches.length - 1;
            playNote('glockenspiel', M(p) + 12, t + i * 0.09, last ? 0.45 : 0.18, 0.75, sfxGain);
            playNote('harp', p, t + i * 0.09, 1, 0.55, sfxGain);
        });
    }

    // ---- TRACKS ---------------------------------------------------------
    // Every melody here is a public-domain carol: Deck the Halls (trad.
    // Welsh), Jingle Bells (Pierpont, 1857) and We Wish You a Merry Christmas
    // (trad. English). Keep it that way -- the game is published openly.
    //
    // A note event is [beat, beats, instrument, pitch, vel, velEnd, opts];
    // drum hits are [beat, beats, 'drum', name, vel]. Pitches are MIDI numbers
    // (or note names) so whole passages can be transposed.
    var MUSIC = {};

    function M(n) { return toMidi(n); }

    // Melody from [pitch, beats] pairs (pitch null = rest), shifted by
    // `trans` semitones. `legato` is the fraction of each note sounded.
    function melody(out, beat, inst, pairs, vel, trans, legato) {
        pairs.forEach(function (p) {
            if (p[0]) out.push([beat, p[1] * (legato || 0.92), inst, M(p[0]) + (trans || 0), vel]);
            beat += p[1];
        });
        return beat;
    }
    // Same, but only the notes that start inside [from, to) beats.
    function melodySlice(out, beat, inst, pairs, vel, trans, from, to, legato) {
        var b = 0;
        pairs.forEach(function (p) {
            if (p[0] && b >= from && b < to) out.push([beat + b, p[1] * (legato || 0.92), inst, M(p[0]) + (trans || 0), vel]);
            b += p[1];
        });
    }
    function note(out, beat, beats, inst, pitch, vel, velEnd, opts) {
        out.push([beat, beats, inst, typeof pitch === 'number' ? pitch : M(pitch), vel, velEnd, opts]);
    }
    function chord(out, beat, beats, inst, pitches, vel, velEnd) {
        pitches.forEach(function (p) { note(out, beat, beats, inst, p, vel, velEnd); });
    }
    function hit(out, beat, name, vel, beats) { out.push([beat, beats || 0, 'drum', name, vel]); }
    function hits(out, beat, every, count, name, vel) {
        for (var i = 0; i < count; i++) hit(out, beat + i * every, name, vel);
    }
    // Close voicing of pitch classes, each the lowest at or above `low`.
    function voicing(pcs, low) {
        return pcs.map(function (pc) {
            var m = low + ((pc - low) % 12 + 12) % 12;
            return m;
        }).sort(function (a, b) { return a - b; });
    }
    // A quick rising harp arpeggio across `beats`.
    function harpRun(out, beat, beats, pcs, low, high, vel) {
        var notes = [];
        for (var m = low; m <= high; m++) if (pcs.indexOf(m % 12) >= 0) notes.push(m);
        notes.forEach(function (m, i) { note(out, beat + i * beats / notes.length, 1.5, 'harp', m, vel); });
    }

    // Deck the Halls, full verse, written in F. 64 beats of 4/4.
    var DECK_PHRASE = [
        ['C5', 1.5], ['Bb4', 0.5], ['A4', 1], ['G4', 1],
        ['F4', 1], ['G4', 1], ['A4', 1], ['F4', 1],
        ['G4', 0.5], ['A4', 0.5], ['Bb4', 0.5], ['G4', 0.5], ['A4', 1.5], ['G4', 0.5],
        ['F4', 1], ['E4', 1], ['F4', 2]
    ];
    var DECK = DECK_PHRASE.concat(DECK_PHRASE, [
        ['G4', 1.5], ['A4', 0.5], ['Bb4', 1], ['G4', 1],
        ['A4', 1.5], ['Bb4', 0.5], ['C5', 1], ['G4', 1],
        ['A4', 0.5], ['B4', 0.5], ['C5', 1], ['D5', 0.5], ['E5', 0.5], ['F5', 1],
        ['E5', 1], ['D5', 1], ['C5', 2],
        ['C5', 1.5], ['Bb4', 0.5], ['A4', 1], ['G4', 1],
        ['F4', 1], ['G4', 1], ['A4', 1], ['F4', 1],
        ['D5', 0.5], ['D5', 0.5], ['D5', 0.5], ['D5', 0.5], ['C5', 1.5], ['Bb4', 0.5],
        ['A4', 1], ['G4', 1], ['F4', 2]
    ]);
    // Chords as [name, beats]; names map to [root pitch class, chord tones].
    var PC = { C: 0, 'C#': 1, Db: 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
    var CHORDS = {
        F: [5, [5, 9, 0]], C: [0, [0, 4, 7]], C7: [0, [0, 4, 7, 10]], Gm: [7, [7, 10, 2]],
        Dm: [2, [2, 5, 9]], Bb: [10, [10, 2, 5]], D7: [2, [2, 6, 9, 0]]
    };
    var DECK_PHRASE_CHORDS = [['F', 4], ['F', 4], ['Gm', 2], ['F', 2], ['C7', 2], ['F', 2]];
    var DECK_CHORDS = DECK_PHRASE_CHORDS.concat(DECK_PHRASE_CHORDS, [
        ['C7', 4], ['F', 2], ['C', 2], ['F', 2], ['Dm', 2], ['C', 4],
        ['F', 4], ['F', 4], ['Bb', 4], ['F', 1], ['C7', 1], ['F', 2]
    ]);

    // One verse of Deck the Halls for full orchestra, starting at `at`,
    // transposed by `tr`. `big` is the second, louder verse: trumpets take
    // the tune, horns sing a descant, and the snare and cymbals join in.
    function deckVerse(n, at, tr, big) {
        // the tune
        if (big) {
            melody(n, at, 'trumpet', DECK, 0.72, tr);
            melody(n, at, 'violins', DECK, 0.62, tr + 12, 0.97);
        } else {
            melody(n, at, 'violins', DECK, 0.74, tr, 0.97);
        }
        melody(n, at, 'flute', DECK, big ? 0.55 : 0.5, tr + 12);
        melody(n, at, 'glockenspiel', DECK, big ? 0.5 : 0.42, tr + 12);
        // brass on every "fa la la la la, la la la la"
        [8, 24, 40, 56].forEach(function (f) {
            if (!big) melodySlice(n, at, 'trumpet', DECK, 0.62, tr, f, f + 8);
            melodySlice(n, at, 'horn', DECK, 0.58, tr - 12, f, f + 8);
            melodySlice(n, at, 'clarinet', DECK, 0.45, tr - 5, f, f + 8);
        });

        var b = at;
        DECK_CHORDS.forEach(function (c, ci) {
            var ch = CHORDS[c[0]], len = c[1];
            var root = ch[0] + tr, tones = ch[1].map(function (p) { return (p + tr + 12) % 12; });
            var bassNote = 36 + ((root % 12) + 12) % 12;            // C2..B2
            if (bassNote > 43) bassNote -= 12;
            // oom-pah: tuba and cello pizz on the beat, violin pizz chords off it
            for (var i = 0; i < len; i += 2) {
                note(n, b + i, 0.9, 'tuba', bassNote, 0.6);
                note(n, b + i, 0.5, 'celliPizz', bassNote + 12, 0.6);
                note(n, b + i, 1.9, 'basses', bassNote, big ? 0.45 : 0.35);
                if (i + 1 < len) chord(n, b + i + 1, 0.5, 'violinsPizz', voicing(tones, 62), 0.5);
            }
            if (len === 1) chord(n, b, 0.5, 'violinsPizz', voicing(tones, 62), 0.45);
            // sustained harmony: violas (and horns in the big verse)
            chord(n, b, len * 0.98, 'violas', voicing(tones, 55), big ? 0.5 : 0.42);
            if (big) chord(n, b, len * 0.98, 'horn', voicing(tones, 62).slice(-2), 0.45);
            // harp sweep on each new chord of two beats or more
            if (len >= 2) harpRun(n, b, 0.5, tones, 53, 77, 0.42);
            b += len;
        });

        // percussion
        hits(n, at, 1, 64, 'jingle', big ? 0.2 : 0.17);
        for (var bar = 0; bar < 16; bar++) {
            if (bar % 2 === 0) hit(n, at + bar * 4, 'triangle', 0.45);
            if (big) { hit(n, at + bar * 4 + 1, 'snare', 0.35); hit(n, at + bar * 4 + 3, 'snare', 0.35); hit(n, at + bar * 4, 'bassdrum', 0.45); }
        }
        [0, 16, 32, 48].forEach(function (p) {
            note(n, at + p, 1, 'timpani', 41 + tr, 0.7);
            hit(n, at + p, 'cymbal', p === 0 || big ? 0.55 : 0.3);
        });
        note(n, at + 60, 1, 'timpani', 48 + tr, 0.6);
        note(n, at + 61, 1, 'timpani', 48 + tr, 0.6);
    }

    // TITLE -- Deck the Halls for full orchestra, 152 bpm, about a minute:
    // a drum-roll and fanfare intro, a verse in F, a lift up to G, and a
    // bigger second verse with the brass on the tune.
    (function () {
        var n = [];
        // Intro: C7 swells under timpani and snare rolls...
        note(n, 0, 8, 'timpaniRoll', 'C3', 0.2, 0.85);
        hit(n, 0, 'snareRoll', 0.25, 8);
        chord(n, 0, 8, 'violas', ['Bb3', 'E4'], 0.25, 0.75);
        chord(n, 0, 8, 'violins', ['G4', 'C5'], 0.25, 0.75);
        chord(n, 0, 8, 'horn', ['E3', 'G3', 'Bb3'], 0.25, 0.7);
        note(n, 0, 8, 'basses', 'C2', 0.3, 0.7);
        harpRun(n, 6, 2, [0, 4, 7, 10], 48, 84, 0.5);
        // ...into a brass fanfare: ta-ta-taaa!
        hit(n, 8, 'cymbal', 0.75); hit(n, 8, 'bassdrum', 0.7);
        note(n, 8, 1, 'timpani', 'C3', 0.9);
        [[8, 0.45], [8.5, 0.45], [9, 0.9], [10, 1.8]].forEach(function (r, i) {
            var top = i < 3 ? 'G4' : 'C5', mid = i < 3 ? 'E4' : 'G4';
            note(n, r[0], r[1], 'trumpet', top, 0.85);
            note(n, r[0], r[1], 'trumpet', mid, 0.7);
            note(n, r[0], r[1], 'horn', i < 3 ? 'C4' : 'E4', 0.75);
            note(n, r[0], r[1], 'trombone', i < 3 ? 'C3' : 'G3', 0.75);
            note(n, r[0], r[1], 'tuba', 'C2', 0.7);
        });
        note(n, 10, 2, 'glockenspiel', 'C7', 0.6);
        hit(n, 10, 'cymbal', 0.5);
        // ...and the strings and flute tumble down into the tune
        var run = ['C6', 'Bb5', 'A5', 'G5', 'F5', 'E5', 'D5', 'B4'];
        run.forEach(function (p, i) {
            note(n, 12 + i * 0.5, 0.45, 'violins', M(p) - 12, 0.6);
            note(n, 12 + i * 0.5, 0.45, 'flute', p, 0.5);
        });
        chord(n, 12, 4, 'violas', ['G3', 'Bb3', 'E4'], 0.4);
        note(n, 12, 0.9, 'tuba', 'C2', 0.55);
        note(n, 14, 0.9, 'tuba', 'C2', 0.55);

        deckVerse(n, 16, 0, false);

        // The lift: D7 swells into G major.
        var L = 80;
        note(n, L, 8, 'timpaniRoll', 'D3', 0.25, 0.9);
        hit(n, L, 'snareRoll', 0.25, 8);
        chord(n, L, 8, 'violins', ['F#4', 'A4', 'C5', 'D5'], 0.35, 0.85);
        chord(n, L, 8, 'horn', ['F#3', 'A3', 'C4'], 0.3, 0.8);
        chord(n, L, 8, 'trombone', ['D3', 'A3'], 0.3, 0.8);
        note(n, L, 8, 'basses', 'D2', 0.4, 0.8);
        note(n, L, 8, 'celli', 'D3', 0.35, 0.8);
        harpRun(n, L + 6, 2, [2, 6, 9, 0], 50, 86, 0.5);
        [L + 4, L + 5, L + 6, L + 6.5, L + 7, L + 7.5].forEach(function (b, i) {
            note(n, b, 0.4, 'trumpet', ['A4', 'A4', 'A4', 'B4', 'C5', 'C#5'][i], 0.55 + i * 0.05);
        });
        hit(n, L + 8, 'cymbal', 0.8);
        hit(n, L + 8, 'bassdrum', 0.7);

        deckVerse(n, 88, 2, true);

        // Big finish on the last chord.
        var E = 150;
        chord(n, E, 2, 'trumpet', ['B4', 'D5', 'G5'], 0.85);
        chord(n, E, 2, 'horn', ['G3', 'B3', 'D4'], 0.8);
        chord(n, E, 2, 'trombone', ['G2', 'D3', 'G3'], 0.8);
        hit(n, E, 'cymbal', 0.85);
        MUSIC.title = { gain: 1.0, bpm: 152, len: 152, loop: true, notes: n };
    })();

    // QUESTION -- a hushed, ticking bed the host can talk over: low strings,
    // pizzicato counting the seconds, a soft timpani heartbeat.
    (function () {
        var n = [];
        chord(n, 0, 7.8, 'celli', ['G2', 'D3'], 0.3);
        note(n, 0, 7.8, 'basses', 'G1', 0.25);
        note(n, 0, 7.8, 'violins', 'D6', 0.1);
        ['D5', 'D5', 'D5', 'Eb5'].forEach(function (p, i) { note(n, i * 2 + 1, 0.4, 'violinsPizz', p, 0.32); });
        note(n, 0, 1, 'timpani', 'G2', 0.32);
        note(n, 4, 1, 'timpani', 'G2', 0.28);
        hits(n, 1, 2, 4, 'jingle', 0.06);
        MUSIC.question = { gain: 2.6, bpm: 96, len: 8, loop: true, notes: n };
    })();

    // ENDING: PERFECT -- We Wish You a Merry Christmas as a big, fast
    // orchestral waltz. 3/4 with a one-beat pickup; 25 beats so the pickup
    // leads straight back in.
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
        melody(n, 0, 'trumpet', WISH, 0.75, -12);
        melody(n, 0, 'violins', WISH, 0.68, 0, 0.97);
        melody(n, 0, 'flute', WISH, 0.5, 0);
        melody(n, 0, 'glockenspiel', WISH, 0.45, 12);
        var bars = [['G', 'G2', [7, 11, 2]], ['C', 'C3', [0, 4, 7]], ['A7', 'A2', [9, 1, 4, 7]], ['D', 'D2', [2, 6, 9]],
                    ['B7', 'B2', [11, 3, 6, 9]], ['Em', 'E2', [4, 7, 11]], ['C', 'C3', [0, 4, 7]], ['G', 'G2', [7, 11, 2]]];
        bars.forEach(function (c, i) {
            var b = 1 + i * 3;
            note(n, b, 0.9, 'tuba', c[1], 0.65);
            note(n, b, 0.5, 'celliPizz', M(c[1]) + 12, 0.6);
            note(n, b, 2.8, 'basses', c[1], 0.4);
            chord(n, b + 1, 0.5, 'violinsPizz', voicing(c[2], 62), 0.5);
            chord(n, b + 2, 0.5, 'violinsPizz', voicing(c[2], 62), 0.5);
            chord(n, b, 2.9, 'horn', voicing(c[2], 55).slice(0, 3), 0.42);
            chord(n, b, 2.9, 'violas', voicing(c[2], 55), 0.38);
            harpRun(n, b, 1, c[2], 55, 79, 0.38);
            hit(n, b, 'triangle', 0.4);
            if (i % 4 === 0) { hit(n, b, 'cymbal', 0.55); note(n, b, 1, 'timpani', i ? 'D3' : 'G2', 0.7); }
        });
        hits(n, 1, 1, 24, 'jingle', 0.2);
        MUSIC.endPerfect = { gain: 1.15, bpm: 168, len: 25, loop: true, notes: n };
    })();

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
    var JINGLE_BARS = [['G2', [7, 11, 2]], ['G2', [7, 11, 2]], ['G2', [7, 11, 2]], ['G2', [7, 11, 2]],
                       ['C3', [0, 4, 7]], ['G2', [7, 11, 2]], ['A2', [9, 1, 4, 7]], ['D2', [2, 6, 9]],
                       ['G2', [7, 11, 2]], ['G2', [7, 11, 2]], ['G2', [7, 11, 2]], ['G2', [7, 11, 2]],
                       ['C3', [0, 4, 7]], ['G2', [7, 11, 2]], ['D2', [2, 6, 9, 0]], ['G2', [7, 11, 2]]];

    // ENDING: WIN (a reindeer or two short) -- Jingle Bells, light and
    // bouncy: flute and clarinet on the tune, pizzicato strings, harp, and
    // a woodblock trotting along like the sleigh's off at last.
    (function () {
        var n = [];
        melody(n, 0, 'flute', JINGLE, 0.62, 12);
        melody(n, 0, 'clarinet', JINGLE, 0.55, 0);
        melody(n, 0, 'glockenspiel', JINGLE, 0.32, 24);
        JINGLE_BARS.forEach(function (c, bar) {
            var b = bar * 4, root = M(c[0]);
            note(n, b, 0.5, 'celliPizz', root, 0.6);
            note(n, b + 2, 0.5, 'celliPizz', root + 7, 0.5);
            chord(n, b + 1, 0.4, 'violinsPizz', voicing(c[1], 62), 0.45);
            chord(n, b + 3, 0.4, 'violinsPizz', voicing(c[1], 62), 0.45);
            chord(n, b, 3.9, 'horn', voicing(c[1], 55).slice(0, 2), 0.28);
            if (bar % 2 === 0) harpRun(n, b, 1, c[1], 55, 79, 0.35);
            if (bar % 4 === 0) hit(n, b, 'triangle', 0.45);
        });
        for (var i = 0; i < 128; i++) hit(n, i * 0.5, 'woodblock', i % 2 ? 0.25 : 0.4);
        hits(n, 0, 1, 64, 'jingle', 0.16);
        MUSIC.endWin = { gain: 1.7, bpm: 150, len: 64, loop: true, notes: n };
    })();

    // ENDING: CANCELLED -- the title tune again, deflated: slow, in F minor,
    // on a mournful solo bassoon over hushed low strings and a muffled drum.
    (function () {
        var n = [];
        var SAD = [
            ['C5', 1.5], ['Bb4', 0.5], ['Ab4', 1], ['G4', 1],
            ['F4', 1], ['G4', 1], ['Ab4', 1], ['F4', 1],
            ['G4', 0.5], ['Ab4', 0.5], ['Bb4', 0.5], ['G4', 0.5], ['Ab4', 1.5], ['G4', 0.5],
            ['F4', 1], ['E4', 1], ['F4', 2]
        ];
        melody(n, 0, 'bassoon', SAD, 0.75, -12, 0.95);
        [[0, 4, ['F2', 'C3', 'Ab3']], [4, 4, ['Db2', 'Ab2', 'F3']], [8, 4, ['Bb1', 'F2', 'Db3']],
         [12, 2, ['C2', 'G2', 'E3']], [14, 2, ['F1', 'C2', 'Ab2']]].forEach(function (c) {
            chord(n, c[0], c[1] * 0.97, 'celli', c[2].slice(1), 0.32);
            note(n, c[0], c[1] * 0.97, 'basses', c[2][0], 0.38);
        });
        note(n, 0, 1, 'timpani', 'F2', 0.35);
        note(n, 8, 1, 'timpani', 'F2', 0.3);
        note(n, 14, 1, 'timpani', 'C3', 0.3);
        note(n, 15, 1, 'timpani', 'F2', 0.4);
        MUSIC.endCancelled = { gain: 2.0, bpm: 64, len: 16, loop: true, notes: n };
    })();

    // ---- music scheduling ----------------------------------------------
    // Look-ahead scheduler: every quarter second, queue the notes due in
    // the next ~1.5 s. Stopping a track stops the queueing as well.
    function runTrack(track, startTime, gen, bus) {
        var beat = 60 / track.bpm, loopDur = track.len * beat;
        var events = track.notes.slice().sort(function (x, y) { return x[0] - y[0]; });
        var idx = 0, iter = 0;
        function tick() {
            if (gen !== musicGen) return;
            var a = ctx(), horizon = a.currentTime + 1.5;
            while (events.length) {
                var ev = events[idx];
                var t = startTime + iter * loopDur + ev[0] * beat;
                if (t > horizon) break;
                if (t >= a.currentTime - 0.05) {
                    if (ev[2] === 'drum') drum(ev[3], t, ev[4], bus, ev[1] * beat);
                    else playNote(ev[2], ev[3], t, ev[1] * beat, ev[4], bus, ev[5], ev[6]);
                }
                idx++;
                if (idx >= events.length) {
                    if (!track.loop) return;
                    idx = 0; iter++;
                }
            }
            musicTimer = setTimeout(tick, 250);
        }
        tick();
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
        if (!ORCH.ready && !ORCH.failed) {
            // samples still loading: start the moment they're in
            pendingTrack = name;
            whenOrchestraSettled(flushPending);
            return;
        }
        stopMusic();
        var a = ctx();
        currentTrack = name;
        musicBus = a.createGain();
        musicBus.gain.value = MUSIC[name].gain || 1;
        musicBus.connect(musicGain);
        runTrack(MUSIC[name], a.currentTime + 0.1, musicGen, musicBus);
    }

    // If the browser hasn't allowed audio yet, remember what we wanted to play
    // and start it the moment a real user gesture unlocks the context. Without
    // this, notes get scheduled against a clock that isn't running and then all
    // fire at once on resume.
    function flushPending() {
        if (pendingTrack && ctx().state === 'running' && (ORCH.ready || ORCH.failed)) {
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
        // For automated checks: resolves once the samples have loaded (true)
        // or failed (false); and queues a whole track at once (offline renders).
        _whenReady: function () { return new Promise(function (r) { whenOrchestraSettled(function () { r(ORCH.ready); }); }); },
        _queueWhole: function (name, loops) {
            var tr = MUSIC[name], a = ctx(), beat = 60 / tr.bpm;
            musicBus = a.createGain(); musicBus.gain.value = tr.gain || 1; musicBus.connect(musicGain);
            for (var k = 0; k < (loops || 1); k++) tr.notes.forEach(function (ev) {
                var t = 0.05 + (k * tr.len + ev[0]) * beat;
                if (ev[2] === 'drum') drum(ev[3], t, ev[4], musicBus, ev[1] * beat);
                else playNote(ev[2], ev[3], t, ev[1] * beat, ev[4], musicBus, ev[5], ev[6]);
            });
        },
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
        select: function () { drum('woodblock', now(0.005), 0.9, sfxGain); },
        confirm: function () { var t = now(0.005); playNote('bell', 'C6', t, 0.1, 0.6); playNote('bell', 'E6', t + 0.07, 0.1, 0.6); },
        tick: function () { struck(1568, now(0.005), 0.08, [[1, 1, 0.08]], sfxGain); },
        tickUrgent: function () { struck(2093, now(0.005), 0.12, [[1, 1, 0.1]], sfxGain); },

        // --- Christmas sounds ---
        // Sleigh bells: a quick flurry of metallic shakes.
        sleighBells: function () {
            var t = now(0.01);
            for (var i = 0; i < 10; i++) jingle(t + i * 0.07 + (i % 2) * 0.015, 0.5 - i * 0.03, sfxGain);
            drum('triangle', t, 0.5, sfxGain);
        },
        // Ho ho ho: three low, round brass syllables with a breathy edge.
        hoHoHo: function () {
            var a = ctx(), t = now(0.01);
            ['A2', 'G2', 'E2'].forEach(function (p, i) {
                var st = t + i * 0.3;
                playNote('tuba', p, st, 0.18, 0.85, sfxGain);
                playNote('trombone', M(p) + 12, st, 0.18, 0.5, sfxGain);
                var b = a.createBufferSource(); b.buffer = noise();
                var bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 1.5;
                var g = a.createGain();
                g.gain.setValueAtTime(0.1, st);
                g.gain.exponentialRampToValueAtTime(0.0001, st + 0.12);
                b.connect(bp); bp.connect(g); g.connect(sfxGain);
                b.start(st); b.stop(st + 0.14);
            });
        },
        // A deflated sigh for the cancelled ending.
        santaSigh: function () {
            // a bassoon sagging down a fifth
            playNote('bassoon', 'G3', now(0.05), 1.3, 1, sfxGain, 0.45, { bend: -7 });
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
            drum('triangle', t + 0.2, 0.55, sfxGain);
            if (big) {
                run2(t + 0.5, ['G5', 'B5', 'D6', 'G6']);
                drum('cymbal', t + 0.5, 0.5, sfxGain);
            }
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
        // Sad trombone: "wah wah wah wahhhh", the last one wobbling.
        wrong: function () {
            var t = now(0.01);
            playNote('trombone', 'G3', t, 0.3, 1, sfxGain);
            playNote('trombone', 'F#3', t + 0.33, 0.3, 1, sfxGain);
            playNote('trombone', 'F3', t + 0.66, 0.3, 1, sfxGain);
            playNote('trombone', 'E3', t + 1.0, 1.1, 1, sfxGain, 0.4, { bend: -0.6, vibrato: 40 });
        }
    };
})();
