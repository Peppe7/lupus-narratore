import type { Role, UniverseId } from '../../logic';

/**
 * Illustrazioni delle carte: src/assets/carte/<universo>/<ruolo>.webp (verticali, 2:3).
 * Le carte senza immagine usano il disegno (classico) o lo stemma del ruolo (altri universi).
 */
const FILES = import.meta.glob<string>('../../assets/carte/*/*.webp', { eager: true, query: '?url', import: 'default' });

/**
 * Universi con il nome già disegnato sulle carte: la carta le mostra intere, dentro `card` (la carta è 120×190);
 * le scene ne ritagliano l'interno, senza il nome (`crop`, in pixel dell'immagine, proporzioni 100:112).
 */
export const FRAMED: Partial<Record<UniverseId, { width: number; height: number; card: { x: number; y: number; width: number; height: number }; crop: string }>> = {
  harrypotter: { width: 864, height: 1152, card: { x: 0, y: 0, width: 120, height: 160 }, crop: '102 110 660 739' },
  pirati: { width: 832, height: 1248, card: { x: 2, y: 2, width: 116, height: 174 }, crop: '91 232 650 728' },
};

export function cardPhoto(universe: UniverseId, role: Role): string | undefined {
  return FILES[`../../assets/carte/${universe}/${role}.webp`];
}
