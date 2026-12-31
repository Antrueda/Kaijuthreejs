import { getFaceButtonLabels } from '../game/inputManager';
import { formatKeyCode } from '../game/settingsStore';
import type { PlayerInputSource, RebindableKeys } from '../game/types';

type HelpRow = { label: string; text: string };

/** What each control does, named as the player really presses it: their own keys, or their gamepad's buttons. */
export function getControlRows(
  source: PlayerInputSource,
  keys: RebindableKeys,
  { sharedKeyboard = false, glides = false } = {}
): { move: HelpRow[]; strike: HelpRow[] } {
  const pad = source.kind === 'gamepad' ? getFaceButtonLabels(source.vendor) : null;
  const mouse = !pad && !sharedKeyboard && source.kind !== 'keyboard_p2';
  const key = (action: keyof RebindableKeys, click = '') =>
    pad && action !== 'taunt' ? pad[action] : `${formatKeyCode(keys[action])}${mouse ? click : ''}`;
  // I is player 2's attack when both share the keyboard (see readPlayerFrame).
  const vertical = sharedKeyboard && source.kind === 'keyboard_p1' && keys.vertical === 'KeyI' ? 'V' : key('vertical', ' / rueda');
  return {
    move: [
      { label: pad ? 'Stick' : source.kind === 'keyboard_p2' ? 'Flechas' : 'WASD', text: 'Mover' },
      { label: key('jump'), text: glides ? 'Salto ×2, 3.º recupera, mantener planea' : 'Salto ×2, 3.º recupera' },
      { label: pad ? 'L3' : key('run'), text: 'Correr' },
      { label: key('dodge'), text: 'Esquivar' },
      { label: key('guard'), text: 'Escudo' },
    ],
    strike: [
      { label: key('attack', ' / clic'), text: 'Combo ×3' },
      { label: vertical, text: 'Arriba / abajo' },
      { label: key('heavy'), text: 'Fuerte' },
      { label: key('special', ' / clic der.'), text: 'Especial' },
      { label: key('grab'), text: 'Agarre' },
      { label: key('ultimate'), text: 'Definitiva, mantener rayo' },
      ...(pad ? [] : [{ label: key('taunt'), text: 'Rugido' }]),
    ],
  };
}

export function ControlsHelp({ rows, title, className }: { rows: HelpRow[]; title?: string; className: string }) {
  return (
    <div className={`px-2.5 py-2 bg-[#0d141f]/85 border border-white/12 rounded-lg text-[11px] text-slate-300 ${className}`}>
      {title && <strong className="text-amber-300">{title}</strong>}
      {rows.map((row) => (
        <span key={row.text} className="flex items-center gap-1.5 whitespace-nowrap">
          <kbd className="px-1.5 py-px rounded bg-slate-800 border border-white/20 font-semibold text-white">{row.label}</kbd>
          {row.text}
        </span>
      ))}
    </div>
  );
}
