import type { Role, UniverseId } from '../../logic';

/**
 * Illustrazioni delle carte: src/assets/carte/<universo>/<ruolo>.webp (verticali, 2:3).
 * Le carte senza immagine usano il disegno (classico) o lo stemma del ruolo (altri universi).
 */
const FILES = import.meta.glob<string>('../../assets/carte/*/*.webp', { eager: true, query: '?url', import: 'default' });

/**
 * Universi con carte 3:4 già complete di cornice e nome: la carta le mostra intere,
 * le scene ne ritagliano l'interno (in pixel dell'immagine, proporzioni 100:112).
 */
export const FRAMED: Partial<Record<UniverseId, { width: number; height: number; crop: string }>> = {
  harrypotter: { width: 864, height: 1152, crop: '102 110 660 739' },
};

export function cardPhoto(universe: UniverseId, role: Role): string | undefined {
  return FILES[`../../assets/carte/${universe}/${role}.webp`];
}
