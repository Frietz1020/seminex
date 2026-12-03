// Class strings for dashboard actions rendered as links or buttons. 44px minimum height.
const base =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 font-body-sm-medium text-body-sm-medium transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out';

const pressable = 'cursor-pointer motion-safe:active:scale-[0.97]';

export const actionPrimary = `${base} ${pressable} bg-primary-container text-on-primary shadow-card hover:bg-maroon-dark`;
export const actionSecondary = `${base} ${pressable} border border-outline-variant/80 bg-surface-card text-on-surface shadow-card hover:border-outline hover:bg-surface-container-low`;
export const actionTonal = `${base} ${pressable} border border-outline-variant/80 bg-surface-container text-on-surface shadow-card hover:border-outline hover:bg-surface-container-high`;
export const actionDisabled = `${base} cursor-not-allowed bg-surface-container-high text-text-secondary`;
