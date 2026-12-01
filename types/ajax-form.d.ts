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
