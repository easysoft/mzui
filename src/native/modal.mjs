import {emit} from './events.mjs';

/** A native modal dialog. The browser owns focus containment and top-layer stacking. */
export class Modal {
  constructor(dialog, {initialFocus, label} = {}) {
    if (dialog?.tagName !== 'DIALOG') throw new TypeError('Modal requires a dialog element');
    this.element = dialog;
    this.initialFocus = initialFocus;
    this.destroyed = false;
    this.opened = dialog.open;
    this.showing = false;
    this.hiding = false;
    this.previousFocus = null;
    dialog.classList.add('modal');
    dialog.classList.toggle('hidden', !dialog.open);
    if (!dialog.hasAttribute('aria-label') && !dialog.hasAttribute('aria-labelledby')) {
      dialog.setAttribute('aria-label', label || dialog.querySelector('.title,h1,h2,h3')?.textContent.trim() || 'Dialog');
    }
    this.onClose = () => this.finishClose();
    this.onCancel = event => {
      if (this.destroyed || this.hiding) { event.preventDefault(); return; }
      this.hiding = true;
      try {
        if (!emit(dialog, 'hide', {returnValue: ''}, true) || this.destroyed) event.preventDefault();
      } finally { this.hiding = false; }
    };
    this.onClick = event => {
      const close = event.target.closest?.('[data-mzui-dismiss]');
      if (close && close.closest('dialog') === dialog) this.hide();
    };
    dialog.addEventListener('close', this.onClose);
    dialog.addEventListener('cancel', this.onCancel);
    dialog.addEventListener('click', this.onClick);
  }

  show() {
    if (this.destroyed) throw new Error('Modal has been destroyed');
    const dialog = this.element;
    if (dialog.open || this.showing) return false;
    if (typeof dialog.showModal !== 'function') throw new Error('This browser requires a dialog polyfill');
    this.showing = true;
    try {
      // Native close events are queued; finish a closed cycle before reopening it.
      this.finishClose();
      if (this.destroyed || dialog.open) return false;
      if (!emit(dialog, 'show', {}, true) || this.destroyed || dialog.open) return false;
      const focus = typeof this.initialFocus === 'string' ? dialog.querySelector(this.initialFocus) : this.initialFocus;
      this.previousFocus = dialog.ownerDocument.activeElement;
      dialog.returnValue = '';
      dialog.classList.remove('hidden');
      this.opened = true;
      try { dialog.showModal(); }
      catch (error) {
        this.opened = false;
        this.previousFocus = null;
        dialog.classList.add('hidden');
        throw error;
      }
      if (this.destroyed || !dialog.open) return false;
      if (focus && dialog.contains(focus)) focus.focus({preventScroll: true});
      else if (!dialog.contains(dialog.ownerDocument.activeElement)) {
        const first = dialog.querySelector('[autofocus],button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])');
        (first || dialog).focus({preventScroll: true});
      }
      if (this.destroyed || !dialog.open) return false;
      emit(dialog, 'shown', {});
      return true;
    } finally { this.showing = false; }
  }

  hide(returnValue = '') {
    if (this.destroyed || !this.element.open || this.hiding) return false;
    this.hiding = true;
    try {
      if (!emit(this.element, 'hide', {returnValue}, true) || this.destroyed) return false;
      this.element.close(returnValue);
      this.finishClose();
      return true;
    } finally { this.hiding = false; }
  }

  finishClose() {
    if (this.element.open || !this.opened) return;
    this.opened = false;
    this.element.classList.add('hidden');
    const {activeElement, body} = this.element.ownerDocument;
    const focus = this.previousFocus;
    const returnValue = this.element.returnValue;
    this.previousFocus = null;
    // Preserve focus moved by the application before a delayed native close event.
    if (focus?.isConnected && (activeElement === body || this.element.contains(activeElement))) focus.focus({preventScroll: true});
    if (!this.destroyed) emit(this.element, 'hidden', {returnValue});
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.element.open) this.element.close();
    this.finishClose();
    this.element.removeEventListener('close', this.onClose);
    this.element.removeEventListener('cancel', this.onCancel);
    this.element.removeEventListener('click', this.onClick);
  }
}
