import { useEffect, useState } from 'react';
import { Maximize, Minimize } from 'lucide-react';

/** Hidden where the browser cannot do it (iPhone, embedded copies) and in the installed app, which is already full screen. */
export function FullscreenButton({ className }: { className: string }) {
  const [active, setActive] = useState(!!document.fullscreenElement);

  useEffect(() => {
    const update = () => setActive(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  if (!document.fullscreenEnabled || (!active && window.matchMedia('(display-mode: fullscreen)').matches)) return null;

  const toggle = () => {
    const change = active ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    change.catch((error) => console.warn('Pantalla completa rechazada:', error));
  };

  const label = active ? 'Salir de pantalla completa' : 'Pantalla completa';
  const Icon = active ? Minimize : Maximize;
  return (
    <button type="button" onClick={toggle} aria-label={label} title={label} className={className}>
      <Icon className="w-4 h-4 text-amber-400" />
    </button>
  );
}
