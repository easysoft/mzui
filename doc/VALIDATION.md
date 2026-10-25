# 验证与发布检查

本轮验收日期：2026-10-25。代码、构建、真实浏览器、真实设备和发布状态分别记录，不能相互替代。

## 自动化

```sh
npm ci
npm run check
```

`check` 包含默认 jQuery 3.7.1 下的行为回归与原生组件、jQuery 4.0.0 回归、严格 TypeScript 检查、隔离打包后的真实消费验证及独立目录构建。构建测试比较连续两次输出，拒绝不存在或循环引用的模块。

当前默认主回归 75 项、jQuery 4 回归 44 项通过（含原生 22 项）。测试覆盖表单异步、重复字段和文件、重复提交、超时/取消/销毁、异常回调、文本消息和字段无障碍；弹层的动画与请求竞态、键盘焦点、嵌套、销毁；滚动观察和回调反馈循环；主题文字对比度、舒适密度与基础无障碍样式。

发布验证从临时目录生成 tarball，安装到隔离 consumer，检查 ESM/CommonJS、SSR 安全导入、组件子路径、jQuery 显式适配、严格类型、CSS 副作用与 tree shaking。它不会覆盖工作区 dist，也不发布到 registry。

CI 在 Node 22、24 的最新补丁版本执行 `npm run check`。本地分别使用 Node 22.22.2、24.15.0 执行完整检查；当前尚未推送，因此不能把本地通过描述成远程 CI 通过。锁定的 jsdom 需要 Node 22.22.2+ 或 24.15.0+，请使用对应受支持分支。

## 体积预算

预算针对 minify 后再 gzip 的内容，单位为字节。每次 `npm run test:package` 重新测量并断言；版本升级和 source map 体积变化不应掩盖运行时代码增长。

| 入口 | gzip 上限 |
| --- | ---: |
| 全部原生 JS | 4608 |
| 单独 Modal | 1600 |
| jQuery 适配器（不含 jQuery） | 14336 |
| core CSS | 17408 |
| full CSS | 21504 |
| 经典 JS（不含 jQuery） | 14336 |
| 经典 JS + jQuery | 49152 |

本轮实测 gzip：原生总入口 3684 B、单独 Modal 1164 B、core CSS 15367 B、full CSS 18742 B、经典 JS 12297 B、含 jQuery 的经典 JS 44008 B。包体积会随文档与 source map 更新，以命令输出为准。

CSS-only 页面不加载 JS；core CSS 不请求图标字体，但保留基础显隐和加载状态。需要图标的页面显式加载 icons CSS；需要额外入场动画的页面加载 animations CSS。应用级 LCP、INP、CLS 取决于内容、资源和业务脚本，应在真实应用中单独测量。

## 浏览器复验

```sh
npm run build:check
npm run serve:test
```

打开终端显示的本地地址：

- `/`：经典插件、主题、密度、长文本按钮、表单、滚动。
- `/tests/browser/native.html`：不加载 jQuery 的 dialog、Toast、Fetch 表单和 ScrollObserver。
- `/tests/browser/narrow.html`：320px/390px iframe 对照，显示实际内容宽度和按钮高度。

已在 Codex 内置 Chromium 浏览器验证传统弹窗 Tab / Shift+Tab / Esc 与焦点恢复、表单请求期间继续操作页面、错误按文本显示，以及深浅色和窄屏布局。原生入口已验证 Esc 和焦点恢复、异步 close 后立即重开的事件顺序、关闭时保留新焦点选择、真实 Fetch 的待处理/成功/取消状态、同名字段兼容、Toast 文本与滚动到底。原生页控制台未发现 error/warn。

经典和原生页的 320px / 390px iframe 都没有内容横向溢出（扣除滚动条后的 viewport/content 分别为 305/305、375/375）；主要按钮高 44px，经典长文本按钮能自动增高。iframe 只验证布局，不等于真实手机验收。加 `?native` 可切换窄屏页为原生组件。

以下发布前仍需真实设备或独立环境验证，当前不标记为通过：

| 环境 | 操作和通过条件 |
| --- | --- |
| iOS Safari | 竖横屏、安全区、地址栏伸缩；输入时底部操作可见、页面可滚动 |
| Android Chrome / 微信 WebView | 软键盘、长表单、返回/恢复页面、文件选择与上传 |
| Safari / Firefox | 原生 dialog 的 Tab / Esc / 嵌套、取消和关闭事件时序 |
| VoiceOver / TalkBack | 控件名称、错误描述、弹窗焦点顺序、通知播报 |
| 减少动画 / 强制色 / 200% 缩放 | 状态仍清晰，焦点可见，无关键操作被裁切 |
| 低端设备及弱网 | 请求不阻塞交互、超时可恢复，应用性能符合自身预算 |

## 发布流程

1. 确认变更清单、迁移文档和版本号。默认包入口改为原生模块、消息默认文本等属于兼容性变化，不应直接覆盖旧版 1.0.1 发布；当前版本号尚未作为新版本发布。
2. 执行 `npm run check`，在实际产品页面运行上面的设备矩阵并记录型号和系统版本。
3. 运行 `npm run pack:local`，检查 `build/packages/` 中的包和白名单文件，试用 tarball。
4. 在获得发布授权后再发布 npm/CDN/线上文档。推送、远程 CI、npm 发布和部署各自留证。

当前工作只进行本地开发和提交，未推送、未发布。
