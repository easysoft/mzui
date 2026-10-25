import {Modal, Toast, AjaxForm, ScrollObserver} from '/build/verify/esm/index.mjs';
const get = id => document.getElementById(id);
const theme = new URLSearchParams(location.search).get('theme');
if (['light', 'dark', 'system'].includes(theme)) document.documentElement.dataset.mzuiTheme = theme;
get('theme').textContent = theme === 'dark' ? '切换浅色' : '切换深色';
get('theme').addEventListener('click', () => {
  const dark = document.documentElement.dataset.mzuiTheme === 'dark';
  document.documentElement.dataset.mzuiTheme = dark ? 'light' : 'dark';
  get('theme').textContent = dark ? '切换深色' : '切换浅色';
});
const modal = new Modal(get('dialog'), {initialFocus: '#nickname'});
const events = [];
for (const name of ['show', 'shown', 'hide', 'hidden']) get('dialog').addEventListener(`mzui:${name}`, () => {
  events.push(name);
  get('events').textContent = events.join(' → ');
});
get('open').addEventListener('click', () => modal.show());
get('reopen').addEventListener('click', () => { get('dialog').close(); modal.show(); });
get('close-focus').addEventListener('click', () => { get('dialog').close(); get('outside').focus(); });
const toast = new Toast(get('toast-region'), {closeLabel: '关闭通知', duration: 0});
get('toast').addEventListener('click', () => toast.show('<b>消息作为文本显示</b>', {type: 'success'}));
const ajax = new AjaxForm(get('form'));
get('abort').addEventListener('click', () => ajax.abort());
get('form').addEventListener('mzui:submit', () => { get('form-status').textContent = '正在提交，可以继续操作页面'; });
get('form').addEventListener('mzui:success', event => { get('form-status').textContent = '本地响应：' + JSON.stringify(event.detail.data); });
get('form').addEventListener('mzui:error', event => { get('form-status').textContent = '请求结束：' + event.detail.error.name; });
const scroll = new ScrollObserver(get('scrollbox'), {onChange: state => { get('scroll-status').textContent = state.atEnd ? '已到底部' : '尚未到底'; }});
addEventListener('pagehide', () => { modal.destroy(); toast.destroy(); ajax.destroy(); scroll.destroy(); }, {once: true});
