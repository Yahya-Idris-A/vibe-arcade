/** Kotak pembatas yang bisa dipakai ulang tanpa alokasi. */
export class Bounds {
  left = Infinity;
  top = Infinity;
  right = -Infinity;
  bottom = -Infinity;

  get empty(): boolean {
    return this.right <= this.left || this.bottom <= this.top;
  }

  clear(): void {
    this.left = this.top = Infinity;
    this.right = this.bottom = -Infinity;
  }

  add(left: number, top: number, right: number, bottom: number): void {
    if (left < this.left) this.left = left;
    if (top < this.top) this.top = top;
    if (right > this.right) this.right = right;
    if (bottom > this.bottom) this.bottom = bottom;
  }

  copy(o: Bounds): void {
    this.left = o.left;
    this.top = o.top;
    this.right = o.right;
    this.bottom = o.bottom;
  }

  join(o: Bounds): void {
    this.add(o.left, o.top, o.right, o.bottom);
  }

  touches(o: Bounds): boolean {
    return this.left < o.right && o.left < this.right && this.top < o.bottom && o.top < this.bottom;
  }
}
