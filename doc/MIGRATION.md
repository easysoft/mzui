# 从旧版 MZUI 迁移

这一轮改造保留原有 CSS 类名、Flex 布局、Less 定制入口，以及经典 jQuery 插件调用方式。先升级并验证核心行为，再按应用需要启用主题、舒适密度和安全区。

## 构建与依赖

源码构建使用 Node.js 22.22.2+ 或 24.15.0+，推荐按 `.nvmrc` 使用 Node 24。原 Gulp 3 命令改用 npm 命令：

```sh
npm ci
npm test
npm run build:check
```

`build:check` 输出到 `build/verify/`，不会覆盖现有 `dist/`。确认后运行 `npm run build` 生成标准产物；`npm run build -- dist-jquery` 生成包含 jQuery 的兼容脚本。自定义构建和资源校验见 [构建说明](../scripts/README.md)。

经典脚本已在 jQuery **3.7.1、4.0.0** 上运行回归测试。使用完整构建；Ajax Form 和远程 Display 需要 Ajax 模块，不适用 jQuery slim。默认附带的独立 jQuery 文件为锁定的 4.0.0。不要同时加载独立 jQuery 与 `mzui.with-jquery`。

```html
<link rel="stylesheet" href="dist/css/mzui.min.css">
<script src="dist/lib/jquery/jquery.min.js"></script>
<script src="dist/js/mzui.min.js"></script>
```

没有交互插件的页面只需 CSS。旧 Zepto 自定义构建保留为历史入口，不属于现代兼容性测试矩阵。具体浏览器范围由 `package.json` 的 browserslist 描述；微信等嵌入式浏览器还需按实际产品版本验证。

## 普通交互改用原生 click

`$.TapName` 现在固定为 `click`。按钮的触摸、鼠标和键盘激活走同一条路径，滑动起手不会因为 `touchstart` 而打开组件。

- 用 `<button type="button">` 表示动作，用带 `href` 的 `<a>` 表示导航。
- 迁移同时绑定 tap/touchstart/click 的处理器，避免一次操作执行两次。
- 自定义拖拽或滑动手势仍由应用单独处理。

## Ajax Form

表单默认异步提交，同一表单在请求期间只发送一次，完成后恢复各按钮原有的 disabled 和 loading 状态。GET/HEAD 使用查询参数并传递文件名，POST 等方法使用 FormData 发送文件内容。两者都保留重复字段。原生提交按钮的名称、值以及 `formaction`、`formmethod` 会参与提交。

`onSubmit(data)` 继续接收可修改的对象，也可以返回新对象或 FormData。重复字段是数组。为保留 `__proto__`、`hasOwnProperty` 等合法字段，默认对象现在没有原型；判断自有属性请使用 `Object.prototype.hasOwnProperty.call(data, key)`，不要调用 `data.hasOwnProperty(key)`。

运行 `npm run serve:test` 后，可以用下面的表单向本地接口提交用户名。该接口返回字段错误，点击“取消请求”可以中止尚未完成的提交。

```html
<form id="profileForm" method="post" action="/mock/form">
  <div class="control">
    <label for="account">用户名</label>
    <input class="input" id="account" name="account" required>
  </div>
  <button class="btn primary" type="submit">提交</button>
  <button class="btn" id="cancelProfile" type="button">取消请求</button>
</form>
```

```js
$('#profileForm').ajaxform({
    timeout: 30000,
    messages: {
        timeout: '请求超时，请重试。',
        error: '网络不可用，请稍后重试。',
        parsererror: '服务器响应格式错误。'
    },
    onSubmit: function(data) {
        data.intent = 'save';
    }
});
$('#cancelProfile').on('click', function() {
    $('#profileForm').ajaxform('abort');
});
```

取消后可以再次提交。移除表单时调用 `$('#profileForm').ajaxform('destroy')`，释放插件并取消尚未完成的请求。

`timeout` 单位为毫秒，默认 30000；设为 0 可关闭超时，例如由应用管理大文件上传时。插件不自动重试写请求。`messages` 的三个可选键覆盖默认英文文案；后端提供的业务错误消息仍由应用和后端负责本地化。

事件顺序仍是提交前的 `onSubmit`，响应后的 `onResponse`、`onSuccess`、`onResult`，以及请求结束的 `onComplete`。网络错误走 `onError`；`onSuccess` 表示取得可处理的响应，业务成功仍需判断 `response.result`。用户回调抛出异常时会释放提交锁和按钮状态，异常不会被静默吞掉。

字段错误使用独立的提示节点，并通过 `aria-describedby`、`aria-invalid` 关联对应输入；已有帮助文字和描述关联会保留。修改字段、成功响应或销毁时移除生成的错误并恢复原属性。请继续为输入提供唯一 `id`、匹配的 `label`，并用 `.control` 包裹字段。

## 消息默认按文本显示

Ajax Form 的服务器消息、字段错误和 `$.messager` 默认按文本显示。旧项目如果依赖消息中的 HTML，需要先确认内容来源，然后显式开启：

```js
// 只允许应用自己生成或经过清理的可信 HTML。
$('#profileForm').ajaxform({messageHtml: true});
$.messager.success('<strong>保存成功</strong>', {contentType: 'html'});
```

不要对未经清理的后端或用户输入开启 HTML。普通提示不需要设置这些选项。

Display 的 HTML 模板和远程 HTML 仍可用于组件内容；这不等于它们会自动过滤不可信内容。远程片段应由应用控制，严格 CSP 项目应把初始化脚本放到独立模块，避免依赖 HTML 片段内的脚本执行。

## Display、弹窗和销毁

显示动画、自动隐藏、远程请求现在分别管理。新请求、隐藏和销毁会使旧请求失效，过时响应不会重新覆盖内容。远程状态通过回调中的 `options.remoteStatus` 区分 `loading`、`success`、`error`、`abort`；`loaded` 仅在成功加载后触发。

```html
<button id="openDetails" class="btn" type="button">查看远程内容</button>
```

```js
$('#openDetails').display({
    display: 'modal',
    ariaLabel: '远程内容',
    remote: '/doc/part/remote-content-example.html',
    remoteError: '暂时无法加载，请关闭后重试。',
    template: '{0}<button class="btn" type="button" data-dismiss="display">关闭</button>'
});
```

按钮点击时才向本地服务请求 HTML 片段。关闭后可以再次打开并重新加载。应用也可调用 `$('#openDetails').display('hide')` 主动关闭面板，移除触发器前调用 `$('#openDetails').display('destroy')` 释放实例。

Modal 会将焦点移入弹窗，约束 Tab 范围，默认通过 Esc 关闭，并在关闭后恢复触发位置；背景交互会被隔离。`keyboard: false` 关闭 Esc 行为，焦点约束仍保留。弹窗应提供可见标题或 `ariaLabel`，关闭按钮应有明确名称。

远程失败时可以用 `remoteError` 提供文本/内容或回调返回替代内容；重试由用户重新触发。不要依赖旧版“请求失败也触发 loaded”的行为。普通非 modal 面板不应自行添加 `aria-modal`。

滚动容器在挂载时调用 `$('#scrollArea').listenScroll()`。应用更新布局后可用 `listenScroll('refresh')` 立即读取新状态，移除容器时再调用 `listenScroll('destroy')` 停止监听。

## 主题、密度与安全区

默认仍为浅色、紧凑尺寸。主题建议设置在 `<html>`，使动态插入的弹层继承相同颜色：

```html
<html lang="zh-CN" data-mzui-theme="system" data-mzui-density="comfortable">
```

- `data-mzui-theme` 支持 `light`、`dark`、`system`。显式 light/dark 优先于系统设置；没有属性时保持浅色。
- `data-mzui-density="comfortable"` 显式启用至少 44px 的主要控件，并提高控件字号。旧页面的紧凑默认值保留。
- 固定栏、安全区外壳通过 `.safe-area` 启用设备 inset。只有应用需要铺满屏幕边缘时才添加 `viewport-fit=cover`；固定栏高度与内容补偿统一使用 `--mzui-bar-size`，默认 48px。
- 安全区不等于软键盘适配，仍需在实际 iOS、Android 和嵌入式浏览器验证输入、横屏和底部操作。

根字号仍为 **20px**，既有 rem 换算未改变。不要直接改成 16px 来适配现代默认字号，否则旧布局会整体缩放。

浅色和深色主题使用 `--mzui-*` 语义变量。自定义品牌色时同时设置背景、前景和文本颜色，例如 `--mzui-primary`、`--mzui-on-primary`、`--mzui-text-primary`，并验证对比度。亮色按钮不再一律配白字；如旧应用依赖固定白字，需要审查该处覆盖是否仍可读。

系统减少动画偏好、可见键盘焦点和强制色模式由共享样式处理。完整 token、密度及外壳约定见 [DESIGN.md](../DESIGN.md)。

## TypeScript 经典插件声明

包默认入口用于原生模块（见 [原生 API](NATIVE.md)）；经典插件通过 `mzui/jquery` 显式注册。声明扩展现有 `JQuery` / `JQueryStatic`，单纯导入模块不会自动安装插件：

```ts
import $ = require('jquery');
import {install} from 'mzui/jquery';
import type {MZUI} from 'mzui/jquery';

install($);

const options: MZUI.AjaxFormOptions = {
    timeout: 15000,
    onSubmit(data) { data.intent = 'save'; }
};
$('form').ajaxform(options);
```

也可以使用该模块的默认导出 `install`。类型覆盖 Display、Ajax Form、ScrollListener、Skin、Color 和常用插件入口；`install($)` 之后保留原有 data 属性自动初始化。jQuery 是可选 peer 依赖，使用兼容插件的应用自行安装经过验证的版本；CSS-only 和原生模块无需安装 jQuery。
