import {emit} from './events.mjs';

/** Fetch form submission; results are events/data, never implicitly inserted HTML. */
export class AjaxForm {
  constructor(form, {url, method, timeout = 30000, fetch: fetcher, responseType = 'json'} = {}) {
    if (form?.tagName !== 'FORM') throw new TypeError('AjaxForm requires a form element');
    if (!Number.isFinite(timeout) || timeout < 0) throw new RangeError('timeout must be non-negative');
    if (!['json', 'text'].includes(responseType)) throw new TypeError('responseType must be json or text');
    this.element = form;
    this.options = {url, method, timeout, responseType};
    this.view = form.ownerDocument.defaultView;
    this.fetcher = fetcher || this.view.fetch?.bind(this.view) || globalThis.fetch?.bind(globalThis);
    if (!this.fetcher) throw new Error('Fetch is unavailable');
    this.pending = null;
    this.destroyed = false;
    this.onSubmit = event => { event.preventDefault(); this.submit(event.submitter).catch(() => {}); };
    form.addEventListener('submit', this.onSubmit);
  }

  submit(submitter) {
    if (this.destroyed) return Promise.reject(new Error('AjaxForm has been destroyed'));
    if (this.pending) return this.pending.promise;
    const request = {controller: new this.view.AbortController(), release: () => {}, timer: null};
    this.pending = request;
    // Reserve the request before dispatching user events, including reentrant submissions.
    request.promise = Promise.resolve().then(() => this.send(request, submitter));
    return request.promise;
  }

  async send(request, submitter) {
    const form = this.element;
    // Named controls can shadow form properties and inherited DOM methods.
    const formPrototype = this.view.HTMLFormElement.prototype;
    const elementPrototype = this.view.Element.prototype;
    const formValue = name => Object.getOwnPropertyDescriptor(formPrototype, name).get.call(form);
    let result = null, error = null, started = false, removeAbort = () => {};
    try {
      if (request.controller.signal.aborted) throw request.controller.signal.reason;
      if (submitter && (submitter.form !== form || !['submit', 'image'].includes(submitter.type))) throw new TypeError('submitter must be a submit button owned by this form');
      if (!formValue('noValidate') && !submitter?.formNoValidate && !formPrototype.reportValidity.call(form)) return null;
      const formData = new this.view.FormData(form, submitter);
      if (!emit(form, 'submit', {formData, submitter: submitter || null}, true)) return null;
      if (request.controller.signal.aborted) throw request.controller.signal.reason;
      const method = (this.options.method || submitter?.getAttribute('formmethod') || formValue('method') || 'get').toUpperCase();
      const url = new URL(this.options.url || submitter?.getAttribute('formaction') || formValue('action'), this.view.document.baseURI);
      if (!['http:', 'https:'].includes(url.protocol)) throw new TypeError('Form action must use HTTP or HTTPS');
      if (!['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) throw new TypeError('Unsupported form method');
      const init = {method, signal: request.controller.signal, credentials: 'same-origin'};
      if (method === 'GET' || method === 'HEAD') {
        for (const [key, value] of formData) url.searchParams.append(key, typeof value === 'string' ? value : value.name);
      } else init.body = formData;
      const controls = Array.from(formValue('elements')).filter(element => ['submit', 'image'].includes(element.type)).map(element => ({element, disabled: element.disabled, loading: element.classList.contains('loading')}));
      const busy = elementPrototype.getAttribute.call(form, 'aria-busy');
      let released = false;
      request.release = () => {
        if (released) return;
        released = true;
        for (const control of controls) {
          control.element.disabled = control.disabled;
          control.element.classList.toggle('loading', control.loading);
        }
        if (busy === null) elementPrototype.removeAttribute.call(form, 'aria-busy');
        else elementPrototype.setAttribute.call(form, 'aria-busy', busy);
      };
      for (const control of controls) { control.element.disabled = true; control.element.classList.add('loading'); }
      elementPrototype.setAttribute.call(form, 'aria-busy', 'true');
      started = true;
      const aborted = new Promise((resolve, reject) => {
        const onAbort = () => reject(request.controller.signal.reason);
        request.controller.signal.addEventListener('abort', onAbort, {once: true});
        removeAbort = () => request.controller.signal.removeEventListener('abort', onAbort);
      });
      if (this.options.timeout) request.timer = setTimeout(() => request.controller.abort(new this.view.DOMException('Request timed out', 'TimeoutError')), this.options.timeout);
      const response = (async () => {
        const response = await this.fetcher(url.href, init);
        if (!response.ok) { const failure = new Error(`HTTP ${response.status}`); failure.status = response.status; failure.response = response; throw failure; }
        const data = response.status === 204 || method === 'HEAD' ? null : await response[this.options.responseType]();
        return {data, response};
      })();
      const completed = await Promise.race([response, aborted]);
      if (request.controller.signal.aborted) throw request.controller.signal.reason;
      result = completed;
      if (!this.destroyed) emit(form, 'success', result);
      return result;
    } catch (failure) {
      error = failure;
      if (!this.destroyed) emit(form, 'error', {error});
      throw failure;
    } finally {
      clearTimeout(request.timer);
      removeAbort();
      request.release();
      if (this.pending === request) this.pending = null;
      if (started && !this.destroyed) emit(form, 'complete', {result, error});
    }
  }

  abort() {
    if (!this.pending) return;
    this.pending.controller.abort(new this.view.DOMException('Request aborted', 'AbortError'));
    this.pending.release();
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.element.removeEventListener('submit', this.onSubmit);
    this.abort();
  }
}
