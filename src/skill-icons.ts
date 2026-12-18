// The action bar's pictures: one painting per technique, orb, potion and dodge, made by tools/paint-skills.mjs.
import type { OrbElement } from './elemental-orb';
import { cap } from './equipment-ui';
import type { TechniqueId } from './techniques';

const picture = (name: string) => `${import.meta.env.BASE_URL}inventory/habilidades/${name}.webp`;
export const techniqueImage = (id: TechniqueId) => picture(id);
export const orbImage = (el: OrbElement) => picture(`orb${cap(el)}`);
export const POTION_IMAGE = picture('pocion');
export const DASH_IMAGE = picture('esquiva');
