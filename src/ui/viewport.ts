/**
 * Correzione per le app aggiunte alla Home su iOS 26: in alcuni casi l'area della pagina
 * (window.innerHeight) risulta più corta dello schermo e sotto il menu resta una fascia vuota.
 * Se succede, allunghiamo la cornice dell'app fino all'altezza reale dello schermo.
 * Sui dispositivi senza il problema la differenza è zero e non cambia nulla.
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
  const fixed = standalone && portrait && gap >= 16 && gap <= 220;
  const root = document.documentElement;
  if (fixed) {
    root.style.setProperty('--app-h', `${screenH}px`);
    root.classList.add('vp-fix');
  } else {
    root.style.removeProperty('--app-h');
    root.classList.remove('vp-fix');
  }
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
