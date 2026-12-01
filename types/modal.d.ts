export interface ModalOptions {
  /** A descendant selector or element. Native dialog focus is used when omitted. */
  initialFocus?: string | HTMLElement;
  /** Fallback accessible name when the dialog has no aria-label/aria-labelledby. */
  label?: string;
}
/** Requires HTMLDialogElement.showModal; the browser owns focus trapping/top-layer stacking. */
export class Modal {
  constructor(dialog: HTMLDialogElement, options?: ModalOptions);
  readonly element: HTMLDialogElement;
  /** Cancelable mzui:show, followed by mzui:shown. Returns false when already open/canceled. */
  show(): boolean;
  /** Cancelable mzui:hide, followed by mzui:hidden. Escape uses the same close path. */
  hide(returnValue?: string): boolean;
  destroy(): void;
}
