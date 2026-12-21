import type { Role, UniverseId } from '../../logic';

/**
 * Illustrazioni delle carte: src/assets/carte/<universo>/<ruolo>.webp (verticali, 2:3).
 * Le carte senza immagine usano il disegno (classico) o lo stemma del ruolo (altri universi).
 */
const FILES = import.meta.glob<string>('../../assets/carte/*/*.webp', { eager: true, query: '?url', import: 'default' });

export function cardPhoto(universe: UniverseId, role: Role): string | undefined {
  return FILES[`../../assets/carte/${universe}/${role}.webp`];
}
