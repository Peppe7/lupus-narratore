/**
 * Diagnostica dell'area visibile (mostrata in fondo alle Opzioni).
 * Su alcuni iPhone con iOS 26 l'app aggiunta alla Home riceve un'area più corta dello schermo.
 * Allungare la cornice non funziona (iOS non disegna oltre), quindi l'app resta nell'area
 * assegnata e il fondo sotto il menu ha lo stesso colore del menu.
 */

export interface ViewportInfo {
  standalone: boolean;
  screenH: number;
  innerH: number;
  visualH: number;
  gap: number;
  fixed: boolean;
}

let last: ViewportInfo | null = null;

function isStandalone(): boolean {
  return (
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    (typeof matchMedia !== 'undefined' && matchMedia('(display-mode: standalone)').matches)
  );
}

function apply() {
  const portrait = window.innerHeight >= window.innerWidth;
  const screenH = portrait
    ? Math.max(screen.height, screen.width)
    : Math.min(screen.height, screen.width);
  const innerH = window.innerHeight;
  const gap = screenH - innerH;
  const standalone = isStandalone();
  const fixed = false;
  last = {
    standalone,
    screenH,
    innerH,
    visualH: Math.round(window.visualViewport?.height ?? innerH),
    gap,
    fixed,
  };
}

export function installViewportFix() {
  apply();
  window.addEventListener('resize', apply);
  window.addEventListener('orientationchange', () => setTimeout(apply, 350));
  window.addEventListener('pageshow', apply);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') setTimeout(apply, 100);
  });
}

export function viewportInfo(): ViewportInfo | null {
  apply();
  return last;
}
