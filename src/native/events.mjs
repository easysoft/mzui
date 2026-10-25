export function emit(target, name, detail, cancelable = false) {
  const view = target.ownerDocument?.defaultView || target.defaultView || target;
  return target.dispatchEvent(new view.CustomEvent(`mzui:${name}`, {detail, bubbles: true, cancelable}));
}
