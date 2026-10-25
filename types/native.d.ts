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

export type ToastType = 'gray' | 'primary' | 'success' | 'warning' | 'danger' | 'info';
export interface ToastOptions {
  /** Milliseconds; 0 keeps messages until explicitly dismissed. Default: 5000. */
  duration?: number;
  closeLabel?: string;
}
export interface ToastMessageOptions {duration?: number; type?: ToastType;}
export interface ToastHandle {readonly element: HTMLDivElement; dismiss(): void;}
/** Text-only messages. Mount the container in the intended theme and stacking context. */
export class Toast {
  constructor(container: HTMLElement, options?: ToastOptions);
  readonly region: HTMLDivElement;
  show(text: string, options?: ToastMessageOptions): ToastHandle;
  clear(): void;
  destroy(): void;
}

export interface AjaxFormOptions {
  url?: string;
  method?: 'GET' | 'HEAD' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | Lowercase<'GET' | 'HEAD' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'>;
  /** Milliseconds; 0 disables timeout. Default: 30000. */
  timeout?: number;
  fetch?: typeof globalThis.fetch;
  responseType?: 'json' | 'text';
}
export interface AjaxFormResult<T = unknown> {data: T | string | null; response: Response;}
export interface AjaxFormSubmitDetail {formData: FormData; submitter: HTMLButtonElement | HTMLInputElement | null;}
export interface AjaxFormErrorDetail {error: unknown;}
export interface AjaxFormCompleteDetail<T = unknown> {result: AjaxFormResult<T> | null; error: unknown | null;}
/**
 * GET/HEAD encode query parameters; other methods send FormData with same-origin credentials.
 * mzui:submit is cancelable and allows modifying detail.formData before sending.
 * mzui:success/error/complete carry the corresponding detail objects. No retries or HTML rendering.
 */
export class AjaxForm<T = unknown> {
  constructor(form: HTMLFormElement, options?: AjaxFormOptions);
  readonly element: HTMLFormElement;
  /** Concurrent calls share one promise. Invalid/canceled forms resolve null; request errors reject. */
  submit(submitter?: HTMLButtonElement | HTMLInputElement | null): Promise<AjaxFormResult<T> | null>;
  abort(): void;
  /** Aborts and restores controls, removes the submit listener, suppresses later result events. */
  destroy(): void;
}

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
