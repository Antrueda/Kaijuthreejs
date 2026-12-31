"""Compone y mezcla la música de cada mapa: public/assets/music/<mapa>-{base,fury}.mp3

  apt install fluidsynth fluid-soundfont-gm ffmpeg && pip install numpy scipy mido
  python3 scripts/music/compose.py [mapa ...]

Instrumentos: FluidR3 GM (Frank Wen, licencia MIT). "fury" es una capa que suena
encima de "base": mismo tempo, misma armonía y mismo largo, así entra y sale sin cortes.
Cada archivo lleva PAD segundos de más a cada lado; el juego repite solo lo del medio.
"""
import random, re, subprocess, sys, tempfile
from pathlib import Path
import mido
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt

SR, PAD = 44100, 0.1
SF2 = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
OUT = Path(__file__).resolve().parents[2] / 'public/assets/music'
KIT = 'kit'

PITCH = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
QUALITY = {'': (0, 4, 7), 'm': (0, 3, 7), 'm7': (0, 3, 7, 10), '7': (0, 4, 7, 10), 'maj7': (0, 4, 7, 11)}


def pc(name):
    return (PITCH[name[0]] + name.count('#') - name[1:].count('b')) % 12


def chord(name):
    root, quality = re.match(r'([A-G][#b]?)(.*)', name).groups()
    return [(pc(root) + i) % 12 for i in QUALITY[quality]]


def near(p, center):
    """La nota de clase p más cercana a center."""
    return center + (p - center + 6) % 12 - 6


# --- partes: cada una devuelve [(inicio en pulsos, duración, nota, fuerza)] ---

def melody(text, shift=0, vel=84):
    notes, t = [], 0.0
    for token in text.replace('|', ' ').split():
        name, dur = token.split(':')
        dur = float(dur)
        if name != 'r':
            octave = int(name[-1])
            strong = 6 if t % 2 == 0 else 0
            notes.append((t, dur * 0.97, 12 * (octave + 1) + PITCH[name[0]] + name.count('#') - name[1:].count('b') + shift, vel + strong))
        t += dur
    return notes, t


def pad(chords, beats, center=60, vel=62):
    notes, last, held = [], center, {}
    for bar, name in enumerate(chords):
        voices = sorted({near(p, last) for p in chord(name)})
        last = round((sum(voices) / len(voices) + center) / 2)
        # La nota que comparten dos acordes se sostiene (hasta 4 compases) en vez de repetirse.
        held = {n: held.get(n, bar) if bar - held.get(n, bar) < 4 else bar for n in voices}
        for n, start in held.items():
            if start < bar:
                notes.remove((start * beats, (bar - start) * beats * 1.0, n, vel))
            notes.append((start * beats, (bar + 1 - start) * beats * 1.0, n, vel))
    return notes


def arp(chords, beats, pattern, step=0.5, center=64, vel=60, dur=None):
    """pattern: una cadena por compás; cifras = nota del acorde (3 = raíz una octava arriba), '.' = silencio."""
    notes = []
    for bar, name in enumerate(chords):
        tones = chord(name)[:3]
        low = near(tones[0], center - 5)
        voices = [low + (t - tones[0]) % 12 for t in tones]
        voices += [v + 12 for v in voices]
        assert all(abs(len(p) * step - beats) < 1e-6 for p in pattern), f'patrón que no llena el compás: {pattern}'
        for i, c in enumerate(pattern[bar % len(pattern)]):
            if c != '.':
                accent = 12 if i * step % 1 == 0 else 0
                notes.append((bar * beats + i * step, dur or step * 0.9, voices[int(c)], vel + accent))
    return notes


def drums(bars, beats, lines, step=0.5):
    """lines: {nota: [patrón por compás]}; 9 = golpe más fuerte, 1 = apenas se oye."""
    notes = []
    for note, patterns in lines.items():
        assert all(abs(len(p) * step - beats) < 1e-6 for p in patterns), f'patrón que no llena el compás: {patterns}'
        for bar in range(bars):
            for i, c in enumerate(patterns[bar % len(patterns)]):
                if c != '.':
                    notes.append((bar * beats + i * step, 0.4, note, 28 + int(c) * 9))
    return notes


# --- sonido ---

def boom(seconds, note, rng):
    """Golpe de tráiler: grave que cae y una explosión de ruido."""
    t = np.arange(int(2.6 * SR)) / SR
    phase = 2 * np.pi * np.cumsum(34 + 62 * np.exp(-t * 16)) / SR
    body = np.tanh(2.2 * np.sin(phase) * np.exp(-t * 2.1))
    noise = sosfilt(butter(2, [90, 2400], 'band', fs=SR, output='sos'), rng.standard_normal((len(t), 2)), axis=0)
    return body[:, None] + 1.1 * noise * np.exp(-t * 9)[:, None]


def braam(seconds, note, rng):
    """El bocinazo grave de las películas de acción: sierras desafinadas que se abren y se cierran."""
    t = np.arange(int((seconds + 0.6) * SR)) / SR
    shape = np.minimum(1, t / 0.06) * np.minimum(1, np.maximum(0, (seconds + 0.6 - t) / 0.7))
    out = np.zeros((len(t), 2))
    for octave, level in ((0, 1), (12, 0.8), (19, 0.35)):
        for side in (0, 1):
            for cents in (-9, 0, 8):
                f = 440 * 2 ** ((note + octave - 69 + (cents + side * 4) / 100) / 12)
                out[:, side] += level * (2 * ((f * t + rng.random()) % 1) - 1)
    open_ = np.exp(-t * 1.6)[:, None]
    dark = sosfilt(butter(2, 380, 'low', fs=SR, output='sos'), out, axis=0)
    bright = sosfilt(butter(2, 1700, 'low', fs=SR, output='sos'), out, axis=0)
    return np.tanh(0.5 * (dark + bright * open_)) * shape[:, None]


def riser(seconds, note, rng):
    """Viento que crece hasta cortarse justo en el golpe."""
    t = np.arange(int(seconds * SR)) / SR
    x = (t / seconds)[:, None]
    noise = rng.standard_normal((len(t), 2))
    low = sosfilt(butter(2, [250, 900], 'band', fs=SR, output='sos'), noise, axis=0)
    high = sosfilt(butter(2, [900, 4500], 'band', fs=SR, output='sos'), noise, axis=0)
    return (low * (1 - x) + high * x) * x ** 2.2 * np.minimum(1, (1 - x) * 60)


def synth(notes, make, bpm, length, seed):
    rng = np.random.default_rng(seed)
    out = np.zeros((length, 2))
    for at, dur, note, vel in notes:
        sound = make(dur * 60 / bpm, note, rng) * (vel / 100) ** 1.5
        np.add.at(out, (round(at * 60 / bpm * SR) + np.arange(len(sound))) % length, sound)
    return out


def render(notes, program, bpm, length, rng):
    if callable(program):
        return synth(notes, program, bpm, length, rng.randrange(1 << 30))
    midi = mido.MidiFile(ticks_per_beat=480)
    track = mido.MidiTrack()
    midi.tracks.append(track)
    track.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(bpm)))
    channel = 9 if isinstance(program, tuple) else 0
    number = program[1] if channel == 9 else program
    track.append(mido.Message('program_change', channel=channel, program=number))
    events, following = [], {}
    for at, dur, note, vel in sorted(notes, reverse=True):
        start = max(0, at + rng.gauss(0, 0.006) * bpm / 60)
        vel = max(12, min(118, round(vel + rng.gauss(0, 4))))
        # Se suelta antes de volver a tocarse; si no, el apagado corta a la nota nueva.
        end = min(start + dur, following.get(note, 1e9) - 0.02)
        following[note] = start
        events.append((start, 1, note, vel))
        events.append((max(end, start + 0.05), 0, note, 0))
    now = 0
    for at, on, note, vel in sorted(events):
        tick = round(at * 480)
        track.append(mido.Message('note_on' if on else 'note_off', channel=channel, note=note, velocity=vel, time=tick - now))
        now = tick
    with tempfile.TemporaryDirectory() as tmp:
        midi.save(f'{tmp}/a.mid')
        subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.4', '-r', str(SR), '-O', 'float', '-T', 'raw',
                        '-F', f'{tmp}/a.raw', SF2, f'{tmp}/a.mid'], check=True, capture_output=True)
        audio = np.fromfile(f'{tmp}/a.raw', dtype='<f4').reshape(-1, 2).astype(float)
    # Lo que queda sonando al final cae sobre el principio: la vuelta no se nota.
    folded = np.zeros((length, 2))
    for i in range(0, len(audio), length):
        part = audio[i:i + length]
        folded[:len(part)] += part
    return folded


def eq(audio, kind, freq, order=2):
    return sosfiltfilt(butter(order, freq, kind, fs=SR, output='sos'), np.vstack([audio] * 3), axis=0)[len(audio):2 * len(audio)]


def loudness(audio):
    """dB de la parte que suena, con el peso K aproximado del oído (graves menos, 2 kHz más)."""
    k = sosfilt(butter(2, 60, 'high', fs=SR, output='sos'), audio, axis=0)
    k = k + 0.58 * sosfilt(butter(2, 1500, 'high', fs=SR, output='sos'), audio, axis=0)
    block = SR // 5
    power = (k[:len(k) // block * block] ** 2).reshape(-1, block, 2).mean(axis=(1, 2)) * 2
    return 10 * np.log10(power[power > power.max() * 0.01].mean() + 1e-12)


def reverb(length, seconds, seed=5):
    rng = np.random.default_rng(seed)
    n = int(seconds * 1.4 * SR)
    t = np.arange(n) / SR
    ir = rng.standard_normal((n, 2)) * (10 ** (-3 * t / seconds))[:, None]
    ir[:int(0.018 * SR)] = 0
    ir = sosfilt(butter(1, [220, 4200], 'band', fs=SR, output='sos'), ir, axis=0)
    ir /= np.sqrt((ir ** 2).sum(axis=0))
    full = np.zeros((length, 2))
    full[:n] = ir
    return np.fft.rfft(full, axis=0)


def mix(tracks, bpm, length, room, seed):
    """tracks: [(notas, programa, dB, paneo -1..1, envío a sala)]"""
    dry, wet = np.zeros((length, 2)), np.zeros((length, 2))
    for i, (notes, program, db, pan, send) in enumerate(tracks):
        audio = render(notes, program, bpm, length, random.Random(seed * 100 + i))
        audio = audio * 10 ** ((db - loudness(audio)) / 20)
        audio = audio * [min(1, 1 - pan), min(1, 1 + pan)]
        dry += audio
        wet += audio * send
    wet = np.fft.irfft(np.fft.rfft(wet, axis=0) * reverb(length, room), n=length, axis=0)
    out = dry + wet
    out = eq(out, 'high', 32)
    # Un poco menos de agudos: es lo que cansa el oído y donde viven los golpes del juego.
    out = 0.75 * out + 0.25 * eq(out, 'low', 4500, 1)
    # Aprieta los picos y suma cuerpo, como una mezcla de cine.
    drive = 2.5 * np.sqrt((out ** 2).mean())
    return np.tanh(out / (2 * drive)) * 2 * drive


def limit(audio, ceiling):
    """Baja despacio los picos que pasan del techo, sin distorsionar."""
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    peak = np.abs(audio).max(axis=1)
    gain = np.minimum(1, ceiling / np.maximum(peak, 1e-9))
    gain = -maximum_filter1d(-gain, 2 * SR // 100, mode='wrap')
    return audio * uniform_filter1d(gain, SR // 100, mode='wrap')[:, None]


# --- los mapas ---
# Todos comparten la forma de un tráiler de acción (48 compases):
#   arranque - tema A - tema B - respiro - tema A a tope - tema B a tope

HORN, TROMBONE, TRUMPET, BRASS, STRINGS, SLOW_STRINGS, CHOIR, TAIKO = 60, 57, 56, 61, 48, 49, 52, 116


def trailer(bpm, seed, room, a, b, tune_a, tune_b, low, high, groove, solo, solo_shift=0, lead_shift=0, color=(), triplets=False):
    """low/high: motor de cuerdas graves y agudas. groove: tambores. solo: quién canta en el respiro.
    color: [(instrumento, patrón, centro, dB, paneo)] propio del mapa. Con triplets cada pulso tiene 3 pasos en vez de 4."""
    beats, per = 4, 3 if triplets else 4
    step, A, B = 1 / per, a.split(), b.split()
    form = [A, A, B, B, A, B]
    START, TEMA_A, TEMA_B, BREATH, FULL_A, FULL_B = range(6)
    size = 8 * beats

    def part(**kinds):
        """Arma una pista: qué toca en cada sección (lo que no se nombra queda en silencio)."""
        names = dict(start=START, a=TEMA_A, b=TEMA_B, breath=BREATH, full_a=FULL_A, full_b=FULL_B)
        out = [(c, []) for c in form]
        for name, notes in kinds.items():
            out[names[name]] = (form[names[name]], notes)
        return out

    def engine(pattern, center, vel):
        return lambda c, v=0: arp(c, beats, pattern, step, center, vel + v)

    lows, highs = engine(low, 45, 78), engine(high, 64, 70)
    pulse = engine(['0.' * (per * beats // 2)] if per == 4 else ['0..' * beats], 33, 84)
    root = near(chord(A[0])[0], 36)
    after = lambda notes, beat: [n for n in notes if n[0] >= beat]
    roll = [(24 + i * 0.25, 0.2, 45, 40 + 2 * i) for i in range(32)]
    hits = [(0, 1, 36, 110)]
    four = [(0, 1, 36, 110), (16, 1, 36, 95)]
    crash = [(0, 4, 49, 105)]
    bar = per * beats
    back = {36: ['9' + '.' * (bar - 1)], 38: ['.' * (bar // 2) + '9' + '.' * (bar // 2 - 1)]}
    drive = {36: ['9' + '.' * (bar // 4 * 2 - per // 2 - 1) + '7' + '.' * (bar - bar // 4 * 2 + per // 2 - 1)], 38: ['.' * (bar // 2) + '9' + '.' * (bar // 2 - 1)]}
    beat = lambda lines: drums(8, beats, lines, step)
    chords = lambda c, center, vel: pad(c, beats, center, vel)
    # La trompa se queda en su registro aunque la trompeta vaya arriba.
    sing = lambda tune, shift=0, vel=96: melody(tune, shift, vel)

    base = [
        # motor
        (part(start=lows(A), a=lows(A), b=lows(B), full_a=lows(A, 8), full_b=lows(B, 8)), STRINGS, -22, .35, .25),
        (part(start=lows(A), a=lows(A), b=lows(B), full_a=lows(A, 8), full_b=lows(B, 8)), 42, -25, .15, .2),
        (part(start=after(highs(A), 16), a=highs(A), b=highs(B), full_a=highs(A, 8), full_b=highs(B, 8)), STRINGS, -25, -.4, .3),
        (part(start=pulse(A), a=pulse(A), b=pulse(B), full_a=pulse(A), full_b=pulse(B)), 38, -25, 0, .05),
        # armonía
        (part(start=chords(A, 57, 60), a=chords(A, 57, 66), b=chords(B, 60, 72), breath=chords(B, 58, 56), full_a=chords(A, 60, 84), full_b=chords(B, 62, 88)), SLOW_STRINGS, -27, 0, .5),
        (part(b=chords(B, 52, 74), full_a=chords(A, 52, 92), full_b=chords(B, 52, 96)), BRASS, -24, .2, .45),
        (part(breath=chords(B, 62, 50), full_a=chords(A, 65, 92), full_b=chords(B, 66, 100)), CHOIR, -23, 0, .7),
        # melodía
        (part(a=sing(tune_a, lead_shift), b=sing(tune_b, -12), full_a=sing(tune_a, lead_shift, 108), full_b=sing(tune_b, -12, 108)), HORN, -19, -.2, .4),
        (part(a=sing(tune_a, lead_shift - 12), full_a=sing(tune_a, lead_shift - 12, 108), full_b=sing(tune_b, -12, 108)), TROMBONE, -22, .25, .35),
        (part(b=sing(tune_b), full_b=sing(tune_b, 0, 108)), STRINGS, -21, -.25, .45),
        (part(full_a=sing(tune_a, 0, 104), full_b=sing(tune_b, 0, 104)), TRUMPET, -22, .1, .45),
        (part(breath=sing(tune_b, solo_shift, 80)), solo, -22, 0, .7),
        # percusión
        (part(start=beat(groove), a=beat(groove), b=beat(groove), breath=roll, full_a=beat(groove), full_b=beat(groove)), TAIKO, -18, 0, .4),
        (part(b=beat(back), full_a=beat(drive), full_b=beat(drive)), (KIT, 16), -21, 0, .3),
        (part(start=crash, a=crash, b=crash, full_a=crash + [(16, 4, 57, 95)], full_b=crash + [(16, 4, 57, 100)]), (KIT, 48), -27, .1, .4),
        (part(start=four, a=four, b=four, breath=hits, full_a=four, full_b=four), boom, -17, 0, .35),
        (part(start=[(0, 7, root, 100), (16, 7, root, 100)], breath=[(0, 6, root, 80)], full_a=[(0, 6, root, 90)]), braam, -20, 0, .4),
        (part(start=[(28, 4, 0, 85)], breath=[(24, 8, 0, 100)]), riser, -24, 0, .3),
    ]
    for program, pattern, center, db, pan in color:
        play = engine(pattern, center, 78)
        base.append((part(start=play(A), a=play(A), b=play(B), full_a=play(A), full_b=play(B)), program, db, pan, .25))

    # Furia: guitarras, doble bombo, metales a golpes y coro. En el respiro también empuja.
    chug = ['0.00.00.0.00.000', '0.00.00.0.0.0.0.'] if per == 4 else ['0.00.00.0000', '0.00.00.0.0.']
    stab = ['0.....0.....0...', '0.....0...0.0.0.'] if per == 4 else ['0....0..0...', '0....0..0.0.']
    fast = ['3.23123.3.23123.', '3.23123.34343212'] if per == 4 else ['323123323123', '323123343212']
    double = ({36: ['9.7.9.779.7.9.77'], 38: ['....8.......9...', '....8.......9.78'], 45: ['..............56']} if per == 4 else
              {36: ['9.79.79.79.7'], 38: ['...8.....9..', '...8.....978']})
    every = lambda play: [(c, play(c)) for c in form]
    fifth = lambda c: [(t, d, n + i, v) for t, d, n, v in arp(c, beats, chug, step, 41, 86) for i in (0, 7)]
    stabs = lambda c: [(t, .5, n + i, v) for t, _, n, v in arp(c, beats, stab, step, 53, 96) for i in (0, 7, 12)]
    fury = [
        (every(fifth), 30, -23, .35, .15),
        (every(fifth), 29, -24, -.35, .15),
        (every(stabs), BRASS, -23, .1, .4),
        (every(engine(fast, 72, 80)), STRINGS, -25, -.3, .35),
        (every(lambda c: chords(c, 67, 96)), CHOIR, -24, 0, .7),
        (every(lambda c: beat(double)), (KIT, 16), -20, 0, .25),
    ]
    return dict(bpm=bpm, beats=beats, room=room, seed=seed, base=base, fury=fury)


def city():
    """Metrópolis: el tráiler de monstruos, en re menor."""
    return trailer(
        140, 1, 2.2, 'Dm Dm Bb C Dm F Gm A', 'Bb F C Dm Bb F Gm A',
        'D4:1.5 D4:.5 A4:2 | G4:1 F4:1 E4:1 F4:1 | Bb4:1.5 A4:.5 F4:2 | G4:2 E4:1 C4:1 | D4:1.5 D4:.5 A4:2 | C5:2 A4:1 F4:1 | Bb4:1 A4:1 G4:1 Bb4:1 | A4:3 r:1',
        'D5:3 C5:.5 Bb4:.5 | A4:2 C5:2 | E5:2 D5:1 C5:1 | D5:3 r:1 | F5:3 D5:1 | C5:2 A4:2 | Bb4:1 D5:1 G5:2 | E5:3 r:1',
        ['0.000.0.0.002.1.', '0.000.0.0.001.2.'], ['0121012101210121', '0121012103230121'],
        {48: ['9..5..7.8.5.....', '9..5..7.8.5.7.78'], 41: ['....6.......7...', '....6.......7.6.']}, solo=HORN, solo_shift=-12)


def beach():
    """Costa: aventura de piratas, con trompetas, guitarras y tambores latinos."""
    return trailer(
        132, 2, 1.7, 'Am F G Am Am F G E', 'F C G Am F C Dm E',
        'A4:1 B4:.5 C5:.5 E5:2 | F5:1 E5:1 C5:2 | D5:1.5 C5:.5 B4:1 G4:1 | A4:3 r:1 | A4:1 B4:.5 C5:.5 E5:2 | A5:1.5 G5:.5 F5:2 | G5:1 F5:1 D5:1 B4:1 | E5:3 r:1',
        'C5:3 A4:1 | G4:2 C5:2 | D5:1.5 E5:.5 D5:1 B4:1 | C5:3 r:1 | F5:3 E5:1 | E5:2 C5:2 | D5:1 F5:1 A5:2 | G#5:3 r:1',
        ['0..0..0.0..0..1.', '0..0..0.2..1..0.'], ['0.12.12.0.12.121'],
        {48: ['9..6..8.....7.6.', '9..6..8...7.7.78'], 45: ['....5.....6.....']}, solo=24, solo_shift=-12, lead_shift=-12,
        color=[(25, ['01.12.1201.12.12'], 60, -25, .4)])


def mountains():
    """Cumbre: cabalgata épica en tresillos, en mi menor."""
    return trailer(
        116, 3, 3.0, 'Em C G D Em C Am B', 'C D Em G C D B B',
        'E4:2 B4:2 | C5:1 B4:1 G4:2 | D5:2 B4:1 G4:1 | A4:3 r:1 | E4:2 B4:2 | E5:2 D5:1 C5:1 | C5:1 B4:1 A4:1 C5:1 | B4:3 r:1',
        'E5:3 D5:1 | D5:2 F#5:2 | G5:2 F#5:1 E5:1 | D5:3 r:1 | E5:2 G5:2 | F#5:2 D5:1 A4:1 | B4:2 D#5:2 | F#5:3 r:1',
        ['0.00.00.01.2', '0.00.00.02.1'], ['012321012321'],
        {48: ['9.58.57.58.5', '9.58.57.5789'], 41: ['6.....7.....']}, solo=CHOIR, triplets=True)


def farm():
    """Valle: duelo del oeste, con guitarras de acero y violín."""
    return trailer(
        144, 4, 1.8, 'Bm G D A Bm G Em F#', 'G D A Bm G D Em F#',
        'F#4:1 B4:1 D5:1.5 C#5:.5 | B4:2 G4:2 | A4:1 D5:1 F#5:1.5 E5:.5 | E5:3 r:1 | F#4:1 B4:1 D5:1.5 E5:.5 | D5:2 B4:2 | G4:1 B4:1 E5:1.5 D5:.5 | C#5:3 r:1',
        'B4:1 D5:1 G5:2 | F#5:3 D5:1 | E5:1.5 D5:.5 C#5:1 A4:1 | B4:3 r:1 | G5:2 D5:2 | F#5:2 A5:2 | G5:1 F#5:1 E5:1 B4:1 | A#4:3 r:1',
        ['0.000.000.000.00', '0.000.000.001.2.'], ['0.121.210.121.21'],
        {48: ['9.448.449.448.44', '9.448.449.448.78'], 41: ['....7.......7...']}, solo=110,
        color=[(25, ['0.120.120.120.12', '0.120.120.123.21'], 57, -23, -.35)])


def volcano():
    """Volcán: el más pesado, en do menor, con coro oscuro."""
    return trailer(
        128, 5, 2.8, 'Cm Ab Cm Db Cm Ab Fm G', 'Ab Eb Bb Cm Ab Fm G G',
        'C4:1.5 C4:.5 G4:2 | Ab4:2 Eb4:2 | G4:1.5 F4:.5 Eb4:1 C4:1 | Db4:3 r:1 | C4:1.5 C4:.5 G4:2 | C5:2 Ab4:2 | F4:1 G4:1 Ab4:1 C5:1 | B4:3 r:1',
        'C5:3 Eb5:1 | Bb4:2 G4:2 | D5:1.5 Eb5:.5 D5:1 Bb4:1 | C5:3 r:1 | Eb5:2 C5:2 | F5:2 C5:2 | D5:2 B4:2 | G5:3 r:1',
        ['0..00.0.0..00.1.', '0..00.0.0.0.2.1.'], ['0.1.2.1.0.1.2.1.'],
        {45: ['9.....8.9...6.6.', '9.....8.9.6.7.89'], 38: ['....7.......8...']}, solo=42, solo_shift=-12,
        color=[(30, ['0.......0.......'], 41, -27, .3)])


def harbor():
    """Puerto: persecución de espías, con bajo eléctrico y trompetas."""
    return trailer(
        136, 6, 1.6, 'Gm Eb F Gm Gm Eb Cm D', 'Eb Bb F Gm Eb Bb Cm D',
        'G4:.5 A4:.5 Bb4:1 D5:2 | Eb5:1 D5:1 Bb4:2 | C5:1.5 Bb4:.5 A4:1 F4:1 | G4:3 r:1 | G4:.5 A4:.5 Bb4:1 D5:2 | G5:2 F5:1 Eb5:1 | Eb5:1 D5:1 C5:1 G4:1 | F#4:3 r:1',
        'G5:3 F5:1 | F5:2 D5:2 | C5:1.5 D5:.5 C5:1 A4:1 | Bb4:3 r:1 | Eb5:2 G5:2 | F5:2 D5:2 | C5:1 Eb5:1 G5:2 | F#5:3 r:1',
        ['0..0..0.0.1.2.1.', '0..0..0.0.2.1.0.'], ['..12..12..12.121'],
        {48: ['9.....6.7..6....', '9.....6.7..6.678'], 43: ['....7.......8...']}, solo=59,
        color=[(33, ['0..0..3.0.2.3.2.', '0..0..3.0.3.2.1.'], 38, -22, 0)])


THEMES = dict(city=city, beach=beach, mountains=mountains, farm=farm, volcano=volcano, harbor=harbor)


def lay_out(sections, beats):
    """Une las secciones en una sola lista de notas."""
    notes, at = [], 0
    for chords, part in sections:
        size = len(chords) * beats
        if isinstance(part, tuple):
            part, total = part
            assert total == size, f'la melodía dura {total} pulsos y la sección {size}'
        notes += [(at + n[0], *n[1:]) for n in part]
        at += size
    return notes, at


def build(arena):
    theme = THEMES[arena]()
    bpm, beats = theme['bpm'], theme['beats']
    stems = {}
    for stem in ('base', 'fury'):
        tracks = []
        for sections, program, db, pan, send in theme[stem]:
            notes, total = lay_out(sections, beats)
            tracks.append((notes, program, db, pan, send))
        length = round(total * 60 / bpm * SR)
        stems[stem] = mix(tracks, bpm, length, theme['room'], theme['seed'] + (50 if stem == 'fury' else 0))
    gain = 10 ** ((-16 - loudness(stems['base'])) / 20)
    OUT.mkdir(parents=True, exist_ok=True)
    for stem, audio in stems.items():
        # La furia suma, no tapa: queda 2 dB por debajo de la base.
        g = gain if stem == 'base' else 10 ** ((-18 - loudness(audio)) / 20)
        audio = limit(audio * g, 0.8 if stem == 'base' else 0.55)
        edge = round(PAD * SR)
        looped = np.vstack([audio[-edge:], audio, audio[:edge]])
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1',
                        '-c:a', 'libmp3lame', '-b:a', '112k', str(OUT / f'{arena}-{stem}.mp3')], input=looped.astype('<f4').tobytes(), check=True)
    print(f'{arena}: {length / SR:.6f} s, {bpm} bpm')


if __name__ == '__main__':
    for name in sys.argv[1:] or THEMES:
        build(name)
