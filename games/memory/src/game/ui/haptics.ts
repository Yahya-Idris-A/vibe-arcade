/** Getar hanya masuk akal di perangkat sentuh; Safari di iPhone tidak menyediakannya. */
export const canVibrate = (): boolean => 'vibrate' in navigator && matchMedia('(pointer: coarse)').matches;

export const vibrateMatch = (combo: number): void => void navigator.vibrate(Math.min(45, 14 + combo * 6));
export const vibrateWin = (): void => void navigator.vibrate([40, 50, 40, 50, 120]);
