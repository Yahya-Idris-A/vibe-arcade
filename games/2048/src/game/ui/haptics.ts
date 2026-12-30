/** Getar hanya masuk akal di perangkat sentuh; Safari di iPhone tidak menyediakannya. */
export const canVibrate = (): boolean => 'vibrate' in navigator && matchMedia('(pointer: coarse)').matches;

export function vibrateMerge(value: number): void {
  if (value >= 64) navigator.vibrate(value >= 512 ? 28 : 12);
}

export const vibrateWin = (): void => void navigator.vibrate([40, 50, 40, 50, 120]);
