import { AccessibilitySettings, AudioSettings, KeyBindings, MatchRules } from './types';

const SETTINGS_KEY = 'kaiju_brawler_settings_v1';

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  master: 0.85,
  combat: 1.0,
  events: 0.9,
  ui: 0.85,
  music: 0.72,
};

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  p1: {
    attack: 'KeyJ',
    heavy: 'KeyU',
    special: 'KeyK',
    vertical: 'KeyI',
    grab: 'KeyF',
    dodge: 'KeyL',
    jump: 'Space',
    guard: 'KeyC',
    ultimate: 'KeyQ',
    taunt: 'KeyT',
    run: 'ShiftLeft',
  },
  p2: {
    attack: 'Numpad1',
    heavy: 'Numpad3',
    special: 'Numpad2',
    vertical: 'Numpad9',
    grab: 'Numpad4',
    dodge: 'Numpad5',
    jump: 'Enter',
    guard: 'ShiftRight',
    ultimate: 'Numpad6',
    taunt: 'Numpad7',
    run: 'Numpad8',
  },
};

export const DEFAULT_MATCH_RULES: MatchRules = {
  stocks: 3,
  timeLimitSeconds: 0,
  itemsEnabled: true,
  eventsEnabled: true,
  initialFury: 0,
};

export const DEFAULT_ACCESSIBILITY_SETTINGS: AccessibilitySettings = {
  highContrast: false,
  hudScale: 1,
};

export interface SavedSettings {
  audio: AudioSettings;
  keys: KeyBindings;
  rules: MatchRules;
  accessibility: AccessibilitySettings;
}

export function loadSettings(): SavedSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      return {
        audio: { ...DEFAULT_AUDIO_SETTINGS },
        keys: { p1: { ...DEFAULT_KEY_BINDINGS.p1 }, p2: { ...DEFAULT_KEY_BINDINGS.p2 } },
        rules: { ...DEFAULT_MATCH_RULES },
        accessibility: { ...DEFAULT_ACCESSIBILITY_SETTINGS },
      };
    }
    const parsed = JSON.parse(raw) as Partial<SavedSettings>;
    return {
      audio: {
        master: clamp01(parsed.audio?.master, DEFAULT_AUDIO_SETTINGS.master),
        combat: clamp01(parsed.audio?.combat, DEFAULT_AUDIO_SETTINGS.combat),
        events: clamp01(parsed.audio?.events, DEFAULT_AUDIO_SETTINGS.events),
        ui: clamp01(parsed.audio?.ui, DEFAULT_AUDIO_SETTINGS.ui),
        music: clamp01(parsed.audio?.music, DEFAULT_AUDIO_SETTINGS.music),
      },
      keys: (() => {
        const p1 = { ...DEFAULT_KEY_BINDINGS.p1, ...(parsed.keys?.p1 ?? {}) };
        // Non-destructive migration: only swap if the player still had the exact legacy defaults.
        if (parsed.keys?.p1?.guard === 'ShiftLeft' && parsed.keys?.p1?.run === 'KeyC') {
          p1.guard = 'KeyC';
          p1.run = 'ShiftLeft';
        }
        return {
          p1,
          p2: { ...DEFAULT_KEY_BINDINGS.p2, ...(parsed.keys?.p2 ?? {}) },
        };
      })(),
      rules: {
        stocks: parsed.rules?.stocks === 1 || parsed.rules?.stocks === 5 ? parsed.rules.stocks : 3,
        timeLimitSeconds:
          parsed.rules?.timeLimitSeconds === 90 ||
          parsed.rules?.timeLimitSeconds === 180 ||
          parsed.rules?.timeLimitSeconds === 300
            ? parsed.rules.timeLimitSeconds
            : 0,
        itemsEnabled: parsed.rules?.itemsEnabled ?? true,
        eventsEnabled: parsed.rules?.eventsEnabled ?? true,
        initialFury:
          parsed.rules?.initialFury === 50 || parsed.rules?.initialFury === 100
            ? parsed.rules.initialFury
            : 0,
      },
      accessibility: {
        highContrast: Boolean(parsed.accessibility?.highContrast),
        hudScale:
          parsed.accessibility?.hudScale === 0.85 ||
          parsed.accessibility?.hudScale === 1.15 ||
          parsed.accessibility?.hudScale === 1.3
            ? parsed.accessibility.hudScale
            : 1,
      },
    };
  } catch {
    return {
      audio: { ...DEFAULT_AUDIO_SETTINGS },
      keys: { p1: { ...DEFAULT_KEY_BINDINGS.p1 }, p2: { ...DEFAULT_KEY_BINDINGS.p2 } },
      rules: { ...DEFAULT_MATCH_RULES },
      accessibility: { ...DEFAULT_ACCESSIBILITY_SETTINGS },
    };
  }
}

export function saveSettings(settings: SavedSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore private-mode storage restrictions
  }
}

function clamp01(v: unknown, fallback: number): number {
  const n = Number(v);
  if (Number.isNaN(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

export function formatKeyCode(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  if (code === 'Space') return 'Espacio';
  if (code === 'ShiftLeft') return 'Shift Izq';
  if (code === 'ShiftRight') return 'Shift Der';
  if (code === 'AltLeft') return 'Alt Izq';
  if (code === 'AltRight') return 'Alt Der';
  if (code === 'ControlLeft') return 'Ctrl Izq';
  if (code === 'ControlRight') return 'Ctrl Der';
  if (code === 'Enter') return 'Enter';
  if (code === 'Slash') return '/';
  if (code === 'Semicolon') return ';';
  if (code === 'Quote') return "'";
  return code;
}
