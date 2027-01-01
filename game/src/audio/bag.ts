/** an order without repeats: every take once, then shuffled again, and the last one never comes first */
export class Bag {
  private n: number; private rnd: () => number; private q: number[] = []; private last = -1;
  constructor(n: number, rnd: () => number = Math.random) { this.n = n; this.rnd = rnd; }
  next() {
    if (!this.q.length) { const q = Array.from({ length: this.n }, (_, i) => i); for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; } if (q.length > 1 && q[q.length - 1] === this.last) q.unshift(q.pop()!); this.q = q; }
    return (this.last = this.q.pop()!);
  }
}
