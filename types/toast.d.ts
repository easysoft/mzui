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
