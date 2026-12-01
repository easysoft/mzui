export interface ScrollState {
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
  atStart: boolean;
  atEnd: boolean;
  direction: 'up' | 'down' | 'none';
}
export interface ScrollObserverOptions {onChange?: (state: ScrollState) => void;}
/** Passive scroll events are coalesced with requestAnimationFrame; emits mzui:scroll. */
export class ScrollObserver {
  constructor(target: Window | Document | HTMLElement, options?: ScrollObserverOptions);
  readonly target: Window | Document | HTMLElement;
  readonly state: ScrollState;
  /** Also call after application-driven geometry changes that observers cannot see. */
  refresh(): ScrollState;
  destroy(): void;
}
