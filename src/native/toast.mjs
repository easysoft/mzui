/** Independent, text-only notifications mounted in an application-owned container. */
export class Toast {
  constructor(container, {duration = 5000, closeLabel = 'Dismiss message'} = {}) {
    if (container?.nodeType !== 1) throw new TypeError('Toast requires a container element');
    if (!Number.isFinite(duration) || duration < 0) throw new RangeError('duration must be non-negative');
    this.duration = duration;
    this.closeLabel = closeLabel;
    this.destroyed = false;
    this.items = new Map();
    this.region = container.ownerDocument.createElement('div');
    this.region.setAttribute('role', 'status');
    this.region.setAttribute('aria-live', 'polite');
    this.region.setAttribute('aria-atomic', 'false');
    container.append(this.region);
  }

  show(text, {duration = this.duration, type = 'gray'} = {}) {
    if (this.destroyed) throw new Error('Toast has been destroyed');
    if (!Number.isFinite(duration) || duration < 0) throw new RangeError('duration must be non-negative');
    if (!['gray', 'primary', 'success', 'warning', 'danger', 'info'].includes(type)) throw new TypeError('Unknown toast type');
    const document = this.region.ownerDocument;
    const element = document.createElement('div');
    element.className = `messager list-item ${type}`;
    const content = document.createElement('div');
    content.className = 'title';
    content.textContent = String(text ?? '');
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'btn';
    close.textContent = '×';
    close.setAttribute('aria-label', this.closeLabel);
    const dismiss = () => {
      if (!this.items.has(element)) return;
      clearTimeout(this.items.get(element).timer);
      this.items.delete(element);
      close.removeEventListener('click', dismiss);
      element.remove();
    };
    close.addEventListener('click', dismiss);
    element.append(content, close);
    this.region.append(element);
    this.items.set(element, {timer: duration ? setTimeout(dismiss, duration) : null, dismiss});
    return {element, dismiss};
  }

  clear() {
    for (const item of this.items.values()) item.dismiss();
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.clear();
    this.region.remove();
  }
}
