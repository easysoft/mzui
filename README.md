# MZUI

轻量的移动 Web 界面基础：Flex 布局、可组合的 CSS 类、Less 定制，以及可选的交互组件。适合服务端页面、小型 Web 应用，也可以在现有前端工程中按需使用。

当前分支包含现代化改造。下面的新入口以本分支构建的包为准，不代表 npm、CDN 或线上文档已经发布。旧项目升级前请阅读 [迁移说明](doc/MIGRATION.md)。

## 选择引入方式

| 用途 | 入口 | 额外运行时依赖 |
| --- | --- | --- |
| 仅布局和控件外观 | `mzui/css` | 无 |
| 原生交互 | `mzui` 或 `mzui/modal` 等组件入口 | 无 |
| 既有 jQuery 插件 | `mzui/jquery`，显式调用 `install($)` | jQuery 完整版 3.7.1 或 4.0.0 |
| 传统 script 页面 | `dist/js/mzui.min.js` | 先加载 jQuery |
| 单文件兼容脚本 | `dist/js/mzui.with-jquery.min.js` | 已包含 jQuery，不要重复加载 |

`mzui/css` 不包含图标字体和可选动画。需要时分别导入 `mzui/css/icons`、`mzui/css/animations`；`mzui/css/full` 保留原有完整样式。图标样式通过相对路径加载 `dist/fonts/`，静态部署时请一起复制。复选框在 core CSS 下不依赖字体图标。

### 原生模块

在页面中放置触发按钮和弹窗。点击“查看营业时间”打开弹窗，点击“关闭”或按 Esc 返回页面。

```html
<button id="open-hours" class="btn primary" type="button">查看营业时间</button>
<dialog id="hours" aria-labelledby="hours-title">
  <div class="heading">
    <strong id="hours-title" class="title">营业时间</strong>
    <button class="btn" type="button" data-mzui-dismiss aria-label="关闭弹窗">关闭</button>
  </div>
  <p class="content box">周一至周五，09:00 至 18:00。</p>
</dialog>
```

使用支持 npm 包导入的构建工具，在上述元素挂载后初始化。

```js
import 'mzui/css';
import {Modal} from 'mzui/modal';

const dialog = new Modal(document.querySelector('#hours'));
document.querySelector('#open-hours').addEventListener('click', () => dialog.show());
// 页面卸载时调用 dialog.destroy()。
```

原生入口导出 `Modal`、`Toast`、`AjaxForm`、`ScrollObserver`，提供 ESM、CommonJS 和 TypeScript 声明。导入时不读取 DOM，实例化放在页面挂载后；所有组件都提供 `destroy()`。原生弹窗使用 `<dialog>`，原生表单使用 Fetch 和 FormData，没有自动重试和隐式 HTML 插入。详见 [原生 API](doc/NATIVE.md)。

没有构建工具时，可以直接导入 `dist/esm/index.mjs` 或单组件文件；部署整个 `dist/esm/`，保留模块间的相对路径。

### 经典 jQuery 插件

```js
import $ from 'jquery';
import {install} from 'mzui/jquery';
import 'mzui/css/full';
install($);
$('#profileForm').ajaxform({timeout: 30000});
```

这里按 ID 启用异步提交。包含配套表单、取消按钮和本地接口的示例见[表单迁移示例](doc/MIGRATION.md#ajax-form)。

或者在传统页面依次加载：

```html
<link rel="stylesheet" href="dist/css/mzui.min.css">
<script src="dist/lib/jquery/jquery.min.js"></script>
<script src="dist/js/mzui.min.js"></script>
```

默认构建附带锁定的 jQuery 4.0.0；3.7.1 仍参与兼容回归。Ajax Form 和远程 Display 需要完整 jQuery，不适用 slim。历史 Zepto 自定义入口保留，但不属于现代支持矩阵。

## 移动体验与主题

原有类名、根字号 20px 和紧凑尺寸保留。新应用可以显式启用跟随系统的深浅色主题和舒适尺寸：

```html
<html lang="zh-CN" data-mzui-theme="system" data-mzui-density="comfortable">
```

舒适模式的主要操作目标至少 44px，输入字号至少 16px。主题使用 `--mzui-*` 语义变量，提供键盘焦点、减少动画和强制色模式支持。固定栏和全屏页面可以用 `.safe-area` 启用设备安全区；软键盘、横屏及嵌入式浏览器仍需要真实设备验证。约定见 [DESIGN.md](DESIGN.md)。

## 支持目标与验证范围

- 构建：Node.js 22.22.2+ 或 24.15.0+，CI 配置覆盖 Node 22、24 的最新补丁版本；建议按 `.nvmrc` 使用 Node 24。
- 浏览器目标：最近两个 Chrome、Edge、Firefox 版本，以及最近三个 Safari、iOS Safari 主版本，具体由 browserslist 管理。原生模块需要 Fetch、AbortController 和原生 dialog；不面向 IE 或旧 WebView。
- jQuery：3.7.1、4.0.0 的自动化行为回归；原生入口和 CSS 不需要 jQuery。
- Android 微信、小程序 WebView、iOS 软键盘、刘海和底部安全区按实际产品设备单独验收，不能从桌面测试推定通过。

验证命令、实测结果与待验收项目见 [验证记录](doc/VALIDATION.md)。浏览器目标是维护范围，不是所有版本都已经测试通过的声明。

## 开发

```sh
npm ci
npm run check
npm run serve:test
```

`check` 在独立目录验证构建与实际打包结果，不覆盖工作区 `dist/`。测试页包括传统组件、原生模块和窄屏对照；所有示例请求都只发给本地测试服务。

要浏览当前分支的文档和交互示例，先运行 `npm run build`，再运行 `npm run serve:test`。在终端打印的地址后加上 `/index.html` 打开文档首页。首页的「基础」「控件」「JS」「示例」通过 HTTP 加载章节；服务根路径 `/` 是交互验收页。

`npm run build` 会写入 `dist/` 并更新 `doc/` 下的文档资源；本地发布准备使用 `npm run pack:local`，在干净的临时目录构建后把 tarball 放入 `build/packages/`。均不会自动发布或推送。命令、自定义构建和产物说明见 [构建说明](scripts/README.md)。

MZUI 只负责界面与小型交互。路由、状态管理、业务请求策略、离线缓存和框架适配由应用按需选择，避免把它们变成使用基础 CSS 的前提。

## 相关项目

桌面端界面可以使用 [ZUI](https://www.openzui.com/)。历史示例：[MZUI 文档](http://zui.sexy/m/)。
