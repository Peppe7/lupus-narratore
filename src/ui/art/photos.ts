import type { Role, UniverseId } from '../../logic';

/**
 * Illustrazioni delle carte: src/assets/carte/<universo>/<ruolo>.webp (verticali, 2:3).
 * Le carte senza immagine usano il disegno (classico) o lo stemma del ruolo (altri universi).
 */
const FILES = import.meta.glob<string>('../../assets/carte/*/*.webp', { eager: true, query: '?url', import: 'default' });

/**
 * Universi con il nome già disegnato sulle carte: la carta le mostra intere, dentro `card` (la carta è 120×190);
 * le scene ne ritagliano l'interno, senza il nome (`crop`, in pixel dell'immagine, proporzioni 100:112).
 * `crops` corregge il ritaglio dove il volto sta più in alto; `ground` è il colore della carta dove l'immagine non arriva.
 */
export const FRAMED: Partial<Record<UniverseId, { width: number; height: number; card: { x: number; y: number; width: number; height: number }; crop: string; crops?: Partial<Record<Role, string>>; ground?: string }>> = {
  classico: { width: 720, height: 1080, card: { x: 0, y: 0, width: 120, height: 180 }, crop: '0 0 720 806', ground: '#04080b' },
  harrypotter: { width: 864, height: 1152, card: { x: 0, y: 0, width: 120, height: 160 }, crop: '102 188 660 739', crops: { lupo: '102 118 660 739' } },
  pirati: { width: 832, height: 1248, card: { x: 2, y: 2, width: 116, height: 174 }, crop: '91 232 650 728' },
};

export function cardPhoto(universe: UniverseId, role: Role): string | undefined {
  return FILES[`../../assets/carte/${universe}/${role}.webp`];
}
