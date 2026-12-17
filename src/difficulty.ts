// Device preference, independent of each warrior's local or cloud save.
export const difficulties = {
  principiante: {
    name: 'Principiante', initial: 7, capacity: 7, fullHeal: true, damage: .7, bossHp: .65,
    hint: '7 pociones de curación total. Recibes un 30 % menos de daño y los jefes tienen un 35 % menos de vida.',
  },
  normal: {
    name: 'Normal', initial: 3, capacity: 5, fullHeal: false, damage: 1, bossHp: 1,
    hint: 'El desafío original. Empiezas con 3 pociones que restauran el 40 % de tu vida cada una.',
  },
  gamer: {
    name: 'Gamer', initial: 3, capacity: 5, fullHeal: false, damage: 1.25, bossHp: 1.25,
    hint: 'Recibes un 25 % más de daño y los jefes tienen un 25 % más de vida. Empiezas con 3 pociones que curan el 40 %.',
  },
} as const;
export type Difficulty = keyof typeof difficulties;
const key = 'the-last-warrior.difficulty';
export function difficultyId(value: unknown): Difficulty {
  return value === 'principiante' || value === 'gamer' ? value : 'normal';
}
function readDifficulty() {
  try { return difficultyId(localStorage.getItem(key)); }
  catch { return 'normal' as const; }
}
export let selectedDifficulty = readDifficulty();
export const rules = () => difficulties[selectedDifficulty];

export function selectDifficulty(id: Difficulty) {
  selectedDifficulty = id;
  try { localStorage.setItem(key, id); } catch { /* still works for this session */ }
}
