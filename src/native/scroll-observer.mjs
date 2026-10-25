import {emit} from './events.mjs';

/** Observe scroll state without taking over application classes or navigation. */
export class ScrollObserver {
  constructor(target, {onChange} = {}) {
    const document = target?.nodeType === 9 ? target : target?.document || target?.ownerDocument;
    if (!document?.defaultView) throw new TypeError('ScrollObserver requires a window, document or element');
    this.view = document.defaultView;
    this.isPage = target === this.view || target === document;
    if (!this.isPage && target.nodeType !== 1) throw new TypeError('ScrollObserver requires an element');
    this.target = target;
    this.root = this.isPage ? document.scrollingElement || document.documentElement : target;
    this.eventTarget = this.isPage ? this.view : target;
    this.onChange = onChange;
    this.destroyed = false;
    this.frame = null;
    this.state = null;
    this.schedule = () => {
      if (!this.destroyed && this.frame === null) this.frame = this.view.requestAnimationFrame(() => { this.frame = null; this.refresh(); });
    };
    this.eventTarget.addEventListener('scroll', this.schedule, {passive: true});
    this.view.addEventListener('resize', this.schedule, {passive: true});
    this.root.addEventListener('load', this.schedule, true);
    this.mutations = new this.view.MutationObserver(this.schedule);
    this.mutations.observe(this.root, {subtree: true, childList: true, characterData: true});
    if (this.view.ResizeObserver) {
      this.resize = new this.view.ResizeObserver(this.schedule);
      this.resize.observe(this.root);
    }
    try { this.refresh(); }
    catch (error) { this.destroy(); throw error; }
  }

  refresh() {
    if (this.destroyed) return this.state;
    const scrollTop = Math.max(0, this.root.scrollTop);
    const clientHeight = this.root.clientHeight || (this.isPage ? this.view.innerHeight : 0);
    const scrollHeight = this.root.scrollHeight;
    const previous = this.state?.scrollTop ?? scrollTop;
    const state = {scrollTop, clientHeight, scrollHeight, atStart: scrollTop <= 1, atEnd: scrollTop + clientHeight >= scrollHeight - 1, direction: scrollTop === previous ? 'none' : scrollTop > previous ? 'down' : 'up'};
    // A consumer may update text inside the observed root after every notification.
    if (this.state && Object.keys(state).every(key => state[key] === this.state[key])) return this.state;
    this.state = state;
    emit(this.target, 'scroll', this.state);
    this.onChange?.(this.state);
    return this.state;
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.eventTarget.removeEventListener('scroll', this.schedule);
    this.view.removeEventListener('resize', this.schedule);
    this.root.removeEventListener('load', this.schedule, true);
    if (this.frame !== null) this.view.cancelAnimationFrame(this.frame);
    this.mutations.disconnect();
    this.resize?.disconnect();
  }
}
