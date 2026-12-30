/** Getar hanya masuk akal di perangkat sentuh; Safari di iPhone tidak menyediakannya. */
export const canVibrate = (): boolean => 'vibrate' in navigator && matchMedia('(pointer: coarse)').matches;

export const vibrateFlag = (): void => void navigator.vibrate(22);
export const vibrateLose = (): void => void navigator.vibrate([110, 40, 60, 40, 180]);
export const vibrateWin = (): void => void navigator.vibrate([40, 50, 40, 50, 120]);
