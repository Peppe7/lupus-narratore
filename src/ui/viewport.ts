/**
 * Diagnostica dell'area visibile (mostrata in fondo alle Opzioni).
 * Su alcuni iPhone con iOS 26 l'app aggiunta alla Home riceve un'area più corta dello schermo.
 * Allungare la cornice non funziona (iOS non disegna oltre): la correzione è in CSS
 * (html.standalone), qui si misura soltanto.
 */

export interface ViewportInfo {
  standalone: boolean;
  screenH: number;
  innerH: number;
  visualH: number;
  gap: number;
  fixed: boolean;
  docH: number;
  lvh: number;
}

let last: ViewportInfo | null = null;

function isStandalone(): boolean {
  return (
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    (typeof matchMedia !== 'undefined' && matchMedia('(display-mode: standalone)').matches)
  );
}

function measureLvh(): number {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:100lvh;visibility:hidden;pointer-events:none';
  document.body.appendChild(probe);
  const h = probe.getBoundingClientRect().height;
  probe.remove();
  return Math.round(h);
}

function apply() {
  const portrait = window.innerHeight >= window.innerWidth;
  const screenH = portrait
    ? Math.max(screen.height, screen.width)
    : Math.min(screen.height, screen.width);
  const innerH = window.innerHeight;
  const gap = screenH - innerH;
  const standalone = isStandalone();
  if (standalone) document.documentElement.classList.add('standalone');
  const fixed = document.documentElement.classList.contains('standalone');
  last = {
    standalone,
    screenH,
    innerH,
    visualH: Math.round(window.visualViewport?.height ?? innerH),
    gap,
    fixed,
    docH: Math.round(document.documentElement.getBoundingClientRect().height),
    lvh: document.body ? measureLvh() : 0,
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
