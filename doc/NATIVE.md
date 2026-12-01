# 原生模块

原生组件不依赖 jQuery，也不会扫描整个文档或导入时访问 DOM。在挂载时创建实例、卸载时 `destroy()`；重复销毁安全。ESM 和 CommonJS 入口均带类型声明。CSS 由应用显式导入：

```js
import 'mzui/css';
import {Modal, Toast, AjaxForm, ScrollObserver} from 'mzui';
```

只用一个组件时可从 `mzui/modal`、`mzui/toast`、`mzui/ajax-form` 或 `mzui/scroll-observer` 导入。它们和总入口支持 tree shaking。此 API 与旧 jQuery 插件独立，旧调用迁移见 [迁移说明](MIGRATION.md)。

## Modal

```html
<button class="btn" id="open-details" type="button">查看配送详情</button>
<dialog id="delivery" aria-labelledby="delivery-title">
  <h2 id="delivery-title">配送详情</h2>
  <p>预计两个工作日内送达。</p>
  <button class="btn" type="button" data-mzui-dismiss>关闭</button>
</dialog>
```

```js
const modal = new Modal(document.querySelector('#delivery'));
document.querySelector('#open-details').addEventListener('click', () => modal.show());
```

点击按钮打开弹窗，通过关闭按钮或 Esc 返回页面。构造函数要求传入 `<dialog>`，浏览器管理顶层显示、背景交互和 Tab 焦点范围。可用 `initialFocus` 指定弹窗内的选择器或元素作为初始焦点。没有可见标题时，可通过 `label` 提供名称。

| 事件 | 是否可取消 | detail |
| --- | --- | --- |
| `mzui:show` | 是 | `{}` |
| `mzui:shown` | 否 | `{}` |
| `mzui:hide` | 是 | `{returnValue}` |
| `mzui:hidden` | 否 | `{returnValue}` |

`show()`、`hide()` 返回是否完成本次操作，已处于对应状态或事件被取消时返回 false。代码关闭弹窗时可调用 `modal.hide('saved')`，在 `mzui:hidden` 的 `detail.returnValue` 读取结果。Esc 经过 `mzui:hide`，可用 `event.preventDefault()` 阻止关闭。应用直接调用原生 `dialog.close()` 或使用 `method="dialog"` 时，也会收到 `mzui:hidden`，但原生关闭没有可取消的前置 hide 事件。

关闭时在适当条件下恢复触发器焦点；如果应用已把焦点移到其他操作，不再抢回。调用销毁后的 `show()` 会抛错。旧浏览器若没有 `showModal()`，由应用选择经过验证的 dialog polyfill，库不隐式加载补丁。

## Toast

```html
<button class="btn" id="preview-notice" type="button">预览通知</button>
<div id="notifications"></div>
```

```js
const toast = new Toast(document.querySelector('#notifications'), {
  duration: 5000,
  closeLabel: '关闭通知'
});
document.querySelector('#preview-notice').addEventListener('click', () => {
  toast.show('通知预览', {type: 'info'});
});
```

每次点击显示一条通知，五秒后自动消失，也可单独关闭。将 `duration` 设为 `0` 可以保持通知。需要程序控制时，`show()` 返回的句柄提供 `dismiss()`，`toast.clear()` 则移除该实例的全部通知。销毁时会一并移除消息播报区域。

`type` 可选 gray、primary、success、warning、danger、info，默认 gray。消息以纯文本呈现。容器位置和堆叠上下文由应用设置。若消息属于弹窗，应把容器放在该弹窗内，以免原生顶层覆盖外部消息。

## AjaxForm

在仓库的本地测试服务中，下面的表单以 GET 请求读取固定的 JSON 回执。接入业务时将 `action` 和 `method` 换成自己的接口与请求方法。

```html
<form id="gift-form" action="/doc/part/ajax-form-example.json" method="get">
  <label for="gift">礼物</label>
  <select id="gift" name="gift">
    <option value="book">书</option>
    <option value="notebook">笔记本</option>
  </select>
  <button class="btn primary" type="submit">查看回执</button>
</form>
<p id="gift-result" role="status"></p>
```

```js
const form = document.querySelector('#gift-form');
const result = document.querySelector('#gift-result');
const ajax = new AjaxForm(form);
form.addEventListener('mzui:submit', () => {
  result.textContent = '正在读取回执…';
});
form.addEventListener('mzui:success', ({detail}) => {
  result.textContent = detail.data?.result === 'success'
    ? detail.data.message
    : '礼物选择未确认。';
});
form.addEventListener('mzui:error', () => {
  result.textContent = '读取回执失败，请重试。';
});
```

原生 submit 事件自动触发请求，也可调用 `await ajax.submit(submitter)`。并发提交共享同一个 Promise。原生约束验证失败或 `mzui:submit` 事件被取消时，Promise 以 null 完成。请求成功返回 `{data, response}`，网络、HTTP、JSON 解析、超时或主动取消时拒绝 Promise。从代码调用时要捕获拒绝。

选项包括 `url`、`method`、`timeout`、`fetch`、`responseType`（json 或 text）。缺省使用表单和提交按钮的 action/method。GET/HEAD 使用查询参数，文件字段仅发送文件名。其他支持的方法使用 FormData 发送文件内容。重复字段和提交按钮名称与值会保留。请求默认使用 same-origin credentials；需要 CSRF 令牌时在表单或 `mzui:submit` 中提供。

| 事件 | detail | 说明 |
| --- | --- | --- |
| `mzui:submit` | `{formData, submitter}` | 可取消，可修改 FormData |
| `mzui:success` | `{data, response}` | HTTP 成功并完成解析；204/HEAD 的 data 为 null |
| `mzui:error` | `{error}` | 可用 error.name 判断 AbortError / TimeoutError，HTTP 错误带 status |
| `mzui:complete` | `{result, error}` | 已开始的请求完成后触发，控件已恢复 |

`abort()` 取消当前请求并恢复按钮；`destroy()` 还会解绑 submit，抑制迟到结果的事件。timeout 默认 30000ms，0 关闭超时。组件不自动重试写请求，不渲染服务器 HTML，不决定字段错误的视觉结构；应用按业务协议把错误关联到输入的 `aria-describedby` 和 `aria-invalid`。

## ScrollObserver

```html
<ol id="list" class="scroll-y" style="height: 3rem" aria-label="配送记录" tabindex="0">
  <li>订单已确认</li>
  <li>仓库已打包</li>
  <li>包裹已发出</li>
  <li>快递员派送中</li>
  <li>包裹已签收</li>
</ol>
<output id="scroll-status"></output>
```

```js
const status = document.querySelector('#scroll-status');
const observer = new ScrollObserver(document.querySelector('#list'), {
  onChange({atEnd}) {
    status.textContent = atEnd ? '已显示全部记录' : '还有更多记录';
  }
});
```

初始化时就会收到当前位置，滚动到底部后提示文字会更新。支持 Window、Document 和滚动 HTMLElement。`state` 包含 scrollTop、clientHeight、scrollHeight、atStart、atEnd、direction（up / down / none），也可通过目标上的 `mzui:scroll` 事件读取 `detail`。滚动使用 passive listener 与 requestAnimationFrame 合并，组件会观察内容、尺寸和图片加载变化。应用引起但观察器不能感知的几何变化（例如内部 transform）后调用 `observer.refresh()`。卸载时调用 `observer.destroy()` 停止监听并保留最后一次 state。

## 集成边界

- 在 React/Vue 等框架的挂载/卸载钩子中创建和销毁，不需要框架专用包装库。
- 原生 API 不兼容旧插件的方法签名，逐个组件迁移即可，不要求同时重写整个页面。
- 样式和 JS 不自动附带路由、数据缓存、Service Worker 或业务状态管理。
- `tests/browser/native.html` 是无 jQuery、无图标字体的可运行示例，通过 `npm run build:check` 与 `npm run serve:test` 查看。
