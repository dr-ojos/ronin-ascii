// Personal eliminations only. The team score multiplier and the hit combo have their own rules.
const WINDOW = 5;
const GRADES = [
  { at: 15, label: '¡Leyenda!',  color: '#ff7051' },
  { at: 10, label: '¡Máster!',   color: '#ffce46' },
  { at: 7, label: '¡Imparable!', color: '#d2a0ff' },
  { at: 4, label: '¡Excelente!', color: '#63e5ff' },
  { at: 2, label: '¡Genial!',    color: '#69ffcb' },
  { at: 1, label: '¡Bien!',      color: '#e2edff' },
] as const;

export class KillStreak {
  count = 0;
  remaining = 0;
  get fraction() { return this.remaining / WINDOW; }
  get grade() { return GRADES.find(g => this.count >= g.at); }

  record() {
    this.count++;
    this.remaining = WINDOW;
  }

  update(dt: number) {
    if (!this.count) return;
    this.remaining -= dt;
    if (this.remaining <= 0) this.reset();
  }

  reset() {
    this.count = this.remaining = 0;
  }
}

export const killStreak = new KillStreak();
