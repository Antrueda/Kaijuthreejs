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

SR, PAD, TAIL = 44100, 0.1, 4.0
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


def bass(chords, beats, pattern, center=40, vel=78):
    """pattern: [(pulso, 0 raíz / 1 quinta / 2 octava, duración)]"""
    notes = []
    for bar, name in enumerate(chords):
        tones = chord(name)
        root = near(tones[0], center)
        for at, which, dur in pattern[bar % len(pattern)]:
            notes.append((bar * beats + at, dur, root + (0, (tones[2] - tones[0]) % 12, 12)[which], vel - (8 if at else 0)))
    return notes


def arp(chords, beats, pattern, step=0.5, center=64, vel=60, dur=None):
    """pattern: una cadena por compás; cifras = nota del acorde (3 = raíz una octava arriba), '.' = silencio."""
    notes = []
    for bar, name in enumerate(chords):
        tones = chord(name)[:3]
        low = near(tones[0], center - 5)
        voices = [low + (t - tones[0]) % 12 for t in tones]
        voices += [v + 12 for v in voices]
        for i, c in enumerate(pattern[bar % len(pattern)]):
            if c != '.':
                notes.append((bar * beats + i * step, dur or step * 1.6, voices[int(c)], vel + (6 if i == 0 else 0)))
    return notes


def drums(bars, beats, lines, step=0.5):
    """lines: {nota: [patrón por compás]}; 9 = golpe más fuerte, 1 = apenas se oye."""
    notes = []
    for note, patterns in lines.items():
        for bar in range(bars):
            for i, c in enumerate(patterns[bar % len(patterns)]):
                if c != '.':
                    notes.append((bar * beats + i * step, 0.4, note, 28 + int(c) * 9))
    return notes


# --- sonido ---

def render(notes, program, bpm, length, rng):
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
    # Agudos más suaves: es lo que cansa el oído y donde viven los golpes del juego.
    return 0.6 * out + 0.4 * eq(out, 'low', 3200, 1)


def limit(audio, ceiling):
    """Baja despacio los picos que pasan del techo, sin distorsionar."""
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    peak = np.abs(audio).max(axis=1)
    gain = np.minimum(1, ceiling / np.maximum(peak, 1e-9))
    gain = -maximum_filter1d(-gain, 2 * SR // 100, mode='wrap')
    return audio * uniform_filter1d(gain, SR // 100, mode='wrap')[:, None]


# --- los mapas ---

def city():
    """Metrópolis: orquesta de cine de monstruos, trompa y cuerdas, tambores graves."""
    b = 4
    A = 'Dm Dm Bb C Dm Gm Bb A'.split()
    B = 'F C Gm Dm Bb F Gm A'.split()
    C = 'Bb C Dm Dm Gm Bb C A'.split()
    ma = 'D4:3 E4:1 | F4:2 A4:2 | G4:1.5 F4:.5 D4:2 | E4:3 r:1 | D4:3 E4:1 | G4:2 Bb4:2 | A4:1 G4:1 F4:2 | E4:3 r:1'
    mb = 'A4:3 C5:1 | G4:3 E4:1 | Bb4:2 A4:1 G4:1 | A4:4 | D5:3 C5:1 | A4:2 F4:2 | G4:1.5 A4:.5 Bb4:2 | A4:3 r:1'
    mc = 'r:2 F4:1 D4:1 | E4:3 r:1 | F4:1 G4:1 A4:2 | r:4 | r:2 D5:1 Bb4:1 | D5:2 C5:1 Bb4:1 | G4:4 | E4:2 r:2'
    counter = 'r:4 | r:2 D5:2 | F5:3 D5:1 | C5:4 | r:4 | D5:2 G5:2 | F5:2 D5:2 | C#5:3 r:1'
    walk = [[(0, 0, 1.4), (1.5, 0, .4), (2.5, 1, 1.2)], [(0, 0, 1.4), (2, 2, .9), (3, 1, .9)]]
    long = [[(0, 0, 3.8)]]
    taiko = {48: ['7...3...', '6..3..2.', '7...3...', '6..3.23.'], 45: ['....2...', '.......2']}
    base = [
        ([(A, pad(A, b, 57)), (B, pad(B, b, 60)), (C, pad(C, b, 60)), (A, pad(A, b, 57))], 49, -26, -.1, .5),
        ([(A, bass(A, b, walk)), (B, bass(B, b, walk)), (C, bass(C, b, long)), (A, bass(A, b, walk))], 43, -25, .15, .25),
        ([(A, arp(A, b, ['0.12.1..', '0.2.31..'])), (B, arp(B, b, ['0.12.1.2'])), (C, []), (A, arp(A, b, ['0.12.1..', '0.2.31..']))], 45, -29, .35, .4),
        ([(A, melody(ma)), (B, []), (C, []), (A, melody(ma))], 60, -22, -.2, .5),
        ([(A, []), (B, melody(mb, 0, 76)), (C, []), (A, melody(counter, 0, 60))], 48, -23, -.3, .5),
        ([(A, []), (B, []), (C, melody(mc, 0, 72)), (A, [])], 68, -24, .2, .6),
        ([(A, []), (B, []), (C, arp(C, b, ['0.1.2.3.'], center=66, dur=2)), (A, [])], 46, -27, .3, .6),
        ([(A, drums(8, b, taiko)), (B, drums(8, b, taiko)), (C, drums(8, b, {48: ['4.......']})), (A, drums(8, b, taiko))], 116, -26, 0, .5),
    ]
    return dict(bpm=90, beats=b, room=2.4, seed=1, base=base, fury=orchestral_fury([A, B, C, A], b, brass=61))


def orchestral_fury(sections, b, brass, choir=False):
    eighths = 2 * b
    ost = ['0.0201.2'[:eighths], '0.0201.1'[:eighths]]
    hit = {48: ['9..5..6.'[:eighths], '8..5.45.'[:eighths]], 41: ['5...6...'[:eighths], '5...6..4'[:eighths]]}
    swell = lambda c: pad(c, b, 53, 74)
    tracks = [
        ([(c, arp(c, b, ost, center=50, vel=78, dur=.42)) for c in sections], 48, -24, .25, .3),
        ([(c, arp(c, b, ['0...0...'[:eighths]], center=38, vel=80, dur=1.6)) for c in sections], 43, -25, -.1, .25),
        ([(c, swell(c)) for c in sections], brass, -26, -.25, .5),
        ([(c, drums(8, b, hit)) for c in sections], 116, -22, 0, .45),
    ]
    if choir:
        tracks.append(([(c, pad(c, b, 64, 70)) for c in sections], 52, -26, 0, .7))
    return tracks


def beach():
    """Costa: marimba, guitarra de nailon y flauta, sin apuro."""
    b = 4
    A = 'G Em C D G Em Am D'.split()
    B = 'C D Bm Em C G Am D'.split()
    C = 'Em C G D Em C Am D'.split()
    ma = 'B4:1.5 D5:.5 G4:2 | r:1 G4:.5 A4:.5 B4:2 | C5:1.5 B4:.5 A4:1 G4:1 | A4:3 r:1 | B4:1.5 D5:.5 E5:2 | D5:1 B4:1 G4:2 | A4:1 C5:1 B4:1 A4:1 | A4:3 r:1'
    mb = 'E5:2 C5:1 D5:1 | D5:1.5 C5:.5 A4:2 | B4:1 D5:1 F#5:2 | E5:3 r:1 | E5:1.5 D5:.5 C5:2 | B4:1 D5:1 G5:2 | E5:1 C5:1 A4:2 | D5:3 r:1'
    mc = 'G4:2 r:1 B4:1 | C5:2 G4:2 | B4:2 D5:2 | A4:3 r:1 | G4:2 r:1 B4:1 | E5:2 C5:2 | C5:1 B4:1 A4:2 | F#4:2 r:2'
    sway = [[(0, 0, 1.3), (1.5, 1, .9), (3, 2, .8)], [(0, 0, 1.3), (1.5, 1, .4), (2.5, 1, 1.2)]]
    conga = {63: ['5..4..5.', '5..4.35.'], 64: ['...3...4', '..3....4'], 62: ['..2.4...', '..2.4.2.']}
    shaker = {70: ['3232323.', '32323232']}
    pick = ['0.2.1.3.', '0.2.3.12']
    mar = ['..1..2..', '.1..2.1.']
    s = [A, B, C, A]
    base = [
        ([(c, pad(c, b, 62, 52)) for c in s], 89, -30, 0, .5),
        ([(c, bass(c, b, sway if c is not C else [[(0, 0, 3.6)]], 41)) for c in s], 32, -24, 0, .15),
        ([(c, arp(c, b, pick, center=60, vel=64)) for c in s], 24, -25, -.3, .3),
        ([(A, arp(A, b, mar, center=70)), (B, arp(B, b, mar, center=70)), (C, []), (A, arp(A, b, mar, center=70))], 12, -28, .35, .4),
        ([(A, melody(ma, 0, 74)), (B, melody(mb, 0, 74)), (C, []), (A, [])], 73, -24, .1, .5),
        ([(A, []), (B, []), (C, melody(mc, 0, 72)), (A, melody(ma, 0, 74))], 11, -24, .15, .5),
        ([(c, drums(8, b, conga) if c is not C else []) for c in s], (KIT, 0), -29, -.15, .3),
        ([(c, drums(8, b, shaker)) for c in s], (KIT, 0), -35, .4, .2),
    ]
    fury = [
        ([(c, arp(c, b, ['0..0..1.', '0..0.21.'], center=43, vel=82, dur=.5)) for c in s], 33, -24, 0, .1),
        ([(c, arp(c, b, ['01.12.1.', '01.12.31'], center=67, vel=72)) for c in s], 25, -27, .3, .3),
        ([(c, drums(8, b, {41: ['8..5..7.', '8..5.57.'], 47: ['....5..4', '...45...']})) for c in s], (KIT, 0), -23, 0, .3),
        ([(c, pad(c, b, 60, 70)) for c in s], 61, -29, -.25, .5),
    ]
    return dict(bpm=94, beats=b, room=1.6, seed=2, base=base, fury=fury)


def mountains():
    """Cumbre: tres tiempos lentos, trompa lejana, arpa y coro."""
    b = 3
    A = 'Em C G D Em C Am Bm'.split()
    B = 'G D Em C G D C C'.split()
    C = 'Am Em C D Am Em C Bm'.split()
    ma = 'E4:2 G4:1 | G4:3 | D4:2 G4:1 | A4:3 | B4:2 A4:1 | G4:2 E4:1 | C5:2 B4:1 | F#4:3'
    mb = 'B4:2 D5:1 | A4:3 | G4:2 B4:1 | E5:3 | D5:2 B4:1 | A4:2 F#4:1 | G4:3 | r:3'
    mc = 'C5:2 A4:1 | B4:3 | G4:1 A4:1 G4:1 | F#4:3 | C5:2 E5:1 | B4:2 G4:1 | E4:3 | F#4:2 r:1'
    s = [A, B, C, A]
    harp = ['012345', '013210']
    base = [
        ([(c, pad(c, b, 59, 58)) for c in s], 49, -25, 0, .6),
        ([(c, bass(c, b, [[(0, 0, 2.9)], [(0, 0, 1.9), (2, 1, .9)]])) for c in s], 43, -26, .1, .3),
        ([(A, arp(A, b, harp, center=62, dur=1.6)), (B, arp(B, b, harp, center=62, dur=1.6)), (C, []), (A, arp(A, b, harp, center=62, dur=1.6))], 46, -27, .3, .6),
        ([(A, melody(ma, 0, 76)), (B, []), (C, []), (A, melody(ma, 0, 80))], 60, -22, -.2, .7),
        ([(A, []), (B, melody(mb, 0, 74)), (C, []), (A, [])], 48, -23, -.2, .6),
        ([(A, []), (B, []), (C, melody(mc, 12, 60)), (A, [])], 8, -27, .25, .7),
        ([(A, []), (B, pad(B, b, 64, 56)), (C, pad(C, b, 64, 60)), (A, [])], 52, -28, 0, .8),
        ([(c, drums(8, b, {40: ['6.....', '5...3.']})) for c in (A, B)] + [(C, [])] + [(A, drums(8, b, {40: ['6.....', '5...3.']}))], 116, -29, 0, .7),
    ]
    return dict(bpm=80, beats=b, room=3.2, seed=3, base=base, fury=orchestral_fury(s, b, brass=60, choir=True))


def farm():
    """Valle: folk de campo, guitarra de acero, violín y contrabajo."""
    b = 4
    A = 'D G D A Bm G A D'.split()
    B = 'G D Em A G Bm Em A'.split()
    C = 'Bm G D A Bm G Em A'.split()
    ma = 'F#4:1 A4:1 D5:2 | B4:1.5 A4:.5 G4:2 | F#4:1 A4:1 F#4:1 D4:1 | E4:3 r:1 | F#4:1 B4:1 D5:2 | B4:1 D5:1 B4:1 G4:1 | A4:1 C#5:1 E5:1 C#5:1 | D5:3 r:1'
    mb = 'B4:1 D5:1 G5:2 | F#5:1.5 E5:.5 D5:2 | E5:1 D5:1 B4:1 G4:1 | A4:3 r:1 | D5:1 B4:1 G4:2 | D5:1 C#5:1 B4:2 | G4:1 B4:1 E5:1 D5:1 | C#5:3 r:1'
    mc = 'D5:3 B4:1 | B4:2 G4:2 | A4:3 F#4:1 | E4:3 r:1 | D5:3 B4:1 | D5:2 B4:2 | G4:1 A4:1 B4:2 | A4:3 r:1'
    s = [A, B, C, A]
    two = [[(0, 0, .9), (2, 1, .9)], [(0, 0, .9), (2, 1, .9), (3, 0, .8)]]
    pick = ['0.213.21', '0.312.13']
    kit = {36: ['5.......', '5....2..'], 38: ['..3...3.', '..3...32'], 42: ['2.1.2.1.']}
    base = [
        ([(c, arp(c, b, pick, center=57, vel=62)) for c in s], 25, -24, -.3, .25),
        ([(c, bass(c, b, two if c is not C else [[(0, 0, 3.6)]], 41)) for c in s], 32, -24, 0, .15),
        ([(c, pad(c, b, 62, 50)) for c in s], 49, -30, .1, .5),
        ([(A, melody(ma, 0, 74)), (B, melody(mb, 0, 74)), (C, []), (A, [])], 110, -25, .2, .4),
        ([(A, []), (B, []), (C, melody(mc, 0, 72)), (A, [])], 71, -24, .1, .5),
        ([(A, []), (B, []), (C, []), (A, melody(ma, 0, 74))], 73, -24, .1, .5),
        ([(A, []), (B, arp(B, b, ['..1...2.'], center=67)), (C, []), (A, arp(A, b, ['..1...2.'], center=67))], 45, -30, .4, .4),
        ([(c, drums(8, b, kit) if c is not C else []) for c in s], (KIT, 40), -30, 0, .25),
    ]
    fury = [
        ([(c, arp(c, b, ['0.0201.2', '0.0201.1'], center=55, vel=74, dur=.42)) for c in s], 48, -25, .3, .3),
        ([(c, arp(c, b, ['0...0.0.'], center=41, vel=82, dur=.7)) for c in s], 32, -25, 0, .15),
        ([(c, drums(8, b, {48: ['8..4..6.', '8..4.46.'], 43: ['..5...5.']})) for c in s], 117, -23, 0, .3),
        ([(c, pad(c, b, 57, 72)) for c in s], 60, -27, -.2, .5),
    ]
    return dict(bpm=98, beats=b, room=1.4, seed=4, base=base, fury=fury)


def volcano():
    """Volcán: lento y pesado, coro, trombón y violonchelo."""
    b = 4
    A = 'Cm Cm Ab Bb Cm Ab Fm G'.split()
    B = 'Ab Eb Bb Cm Ab Eb Fm G'.split()
    C = 'Fm Cm Ab Eb Fm Ab Bb Bb'.split()
    ma = 'C4:2 G4:2 | F4:1 Eb4:1 C4:2 | Eb4:2 C4:1 Eb4:1 | D4:3 r:1 | C4:2 G4:2 | Ab4:2 G4:1 Eb4:1 | F4:1 G4:1 Ab4:2 | G4:3 r:1'
    mb = 'C5:3 Eb5:1 | Bb4:4 | D5:2 C5:1 Bb4:1 | C5:3 r:1 | C5:2 Eb5:2 | G4:2 Bb4:2 | Ab4:1 G4:1 F4:2 | G4:4'
    mc = 'Ab3:2 C4:2 | G3:3 r:1 | C4:1 Bb3:1 Ab3:2 | G3:3 Bb3:1 | Ab3:2 C4:2 | Eb4:2 C4:2 | D4:3 r:1 | F4:2 D4:2'
    s = [A, B, C, A]
    slow = [[(0, 0, 2.4), (2.5, 0, 1.3)], [(0, 0, 1.9), (2, 1, 1.8)]]
    taiko = {45: ['8.....4.', '7...4...', '8.....4.', '7...4.43'], 41: ['....3...']}
    base = [
        ([(c, pad(c, b, 55, 62)) for c in s], 49, -25, 0, .5),
        ([(c, bass(c, b, slow if c is not C else [[(0, 0, 3.8)]], 38)) for c in s], 43, -24, .1, .3),
        ([(A, melody(ma, 0, 74)), (B, []), (C, []), (A, melody(ma, 0, 78))], 57, -23, -.2, .5),
        ([(A, []), (B, melody(mb, 0, 74)), (C, []), (A, [])], 52, -23, 0, .7),
        ([(A, []), (B, []), (C, melody(mc, 0, 76)), (A, [])], 42, -22, .15, .5),
        ([(A, []), (B, arp(B, b, ['0.2.1.2.'], center=60)), (C, arp(C, b, ['0...2...'], center=60, dur=2)), (A, [])], 46, -29, .3, .6),
        ([(c, drums(8, b, taiko) if c is not C else drums(8, b, {41: ['4.......']})) for c in s], 116, -24, 0, .5),
    ]
    return dict(bpm=82, beats=b, room=2.8, seed=5, base=base, fury=orchestral_fury(s, b, brass=57, choir=True))


def harbor():
    """Puerto: jazz de noche, piano eléctrico, trompeta con sordina y escobillas."""
    b = 4
    A = 'Gm7 C7 Gm7 C7 Ebmaj7 F Dm7 Gm7'.split()
    B = 'Cm7 F7 Bbmaj7 Ebmaj7 Cm7 D7 Gm7 Gm7'.split()
    C = 'Ebmaj7 Dm7 Gm7 Gm7 Ebmaj7 F Gm7 D7'.split()
    ma = 'r:1 D5:1 C5:.5 Bb4:1.5 | G4:3 r:1 | r:1 Bb4:1 C5:.5 D5:1.5 | E5:2 C5:2 | D5:1.5 Bb4:.5 G4:2 | A4:2 C5:2 | F4:1 A4:1 C5:1 A4:1 | Bb4:3 r:1'
    mb = 'Eb5:2 D5:1 C5:1 | A4:3 r:1 | D5:2 F5:1 D5:1 | Bb4:3 r:1 | C5:1 Eb5:1 D5:1 C5:1 | F#4:2 A4:2 | Bb4:4 | r:4'
    mc = 'r:2 G4:1 Bb4:1 | A4:3 r:1 | r:2 D5:1 Bb4:1 | G4:3 r:1 | r:2 G4:1 Bb4:1 | C5:2 A4:2 | G4:4 | F#4:3 r:1'
    s = [A, B, C, A]
    groove = [[(0, 0, 1.2), (1.5, 0, .4), (2.5, 1, .9), (3.5, 2, .4)], [(0, 0, 1.2), (2, 1, .9), (3, 0, .8)]]
    kit = {36: ['6....3..', '6..3....'], 38: ['..3...3.', '..3...31'], 51: ['3.2.3.2.', '3.223.2.']}
    base = [
        ([(c, pad(c, b, 58, 56)) for c in s], 4, -25, -.2, .35),
        ([(c, bass(c, b, groove if c is not C else [[(0, 0, 2.8), (3, 1, .9)]], 40)) for c in s], 35, -23, 0, .12),
        ([(A, melody(ma, 0, 74)), (B, []), (C, []), (A, [])], 59, -25, .15, .5),
        ([(A, []), (B, melody(mb, 0, 74)), (C, melody(mc, 0, 68)), (A, [])], 11, -24, .2, .5),
        ([(A, []), (B, []), (C, []), (A, melody(ma, -12, 76))], 66, -24, .15, .45),
        ([(c, pad(c, b, 62, 48)) for c in s], 49, -31, .1, .6),
        ([(c, drums(8, b, kit) if c is not C else drums(8, b, {51: ['3...2...']})) for c in s], (KIT, 40), -28, 0, .3),
    ]
    fury = [
        ([(c, arp(c, b, ['0.0.0.1.', '0.0.2.1.'], center=43, vel=82, dur=.6)) for c in s], 33, -24, 0, .1),
        ([(c, arp(c, b, ['0.0201.2', '0.0201.1'], center=55, vel=74, dur=.42)) for c in s], 48, -27, .3, .3),
        ([(c, pad(c, b, 57, 72)) for c in s], 61, -28, -.25, .45),
        ([(c, drums(8, b, {36: ['8..5.6..', '8..5..5.'], 38: ['..6...6.'], 45: ['.......4', '......44']})) for c in s], (KIT, 0), -24, 0, .3),
    ]
    return dict(bpm=88, beats=b, room=1.5, seed=6, base=base, fury=fury)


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
    gain = 10 ** ((-19 - loudness(stems['base'])) / 20)
    OUT.mkdir(parents=True, exist_ok=True)
    for stem, audio in stems.items():
        # La furia suma, no tapa: queda 2 dB por debajo de la base.
        g = gain if stem == 'base' else 10 ** ((-21 - loudness(audio)) / 20)
        audio = limit(audio * g, 0.6 if stem == 'base' else 0.4)
        edge = round(PAD * SR)
        looped = np.vstack([audio[-edge:], audio, audio[:edge]])
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1',
                        '-c:a', 'libmp3lame', '-b:a', '112k', str(OUT / f'{arena}-{stem}.mp3')], input=looped.astype('<f4').tobytes(), check=True)
    print(f'{arena}: {length / SR:.6f} s, {bpm} bpm')


if __name__ == '__main__':
    for name in sys.argv[1:] or THEMES:
        build(name)
