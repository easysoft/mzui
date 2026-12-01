# MZUI 维护地图

MZUI 提供可单独引入的移动端 CSS、四个原生交互组件，以及经典插件。维护一个概念时，从下面的源文件和对应消费契约入手。版本、路径及打包白名单以 `package.json` 为准。迭代记录、架构决策与待确认项见 [治理记录](doc/GOVERNANCE.md)。

## 依赖图

箭头表示左侧使用右侧。运行时与构建时分别读取各自的图。

```text
应用 ─┬─ mzui/css、css/full、css/icons、css/animations → 编译后的 CSS
      ├─ mzui 或组件子路径 → src/native/{modal,toast,ajax-form,scroll-observer}
      │                     Modal、AjaxForm、ScrollObserver → events.emit → DOM
      └─ mzui/jquery 的 install($) 或经典脚本 → src/js 中的同一批插件
          display.plugs → Display → utils
          Skin → Color、utils              ScrollListener → utils
          Ajax Form → jQuery.ajax；字段外消息 → $.messager
          Display 加载的片段 → 已注册的 skin、listenScroll、display
          文档首页 → doc.js → Display、messager、第三方代码高亮

npm run build → build.mjs → build-manifest.mjs → mzui.json + 可选 mzui.custom.json
                          → build-css.mjs → Less → PostCSS/autoprefixer → esbuild
                          → build-modules.mjs → 原生 ESM/CJS、jQuery installer
npm run test:package → 临时构建 → npm pack → 隔离 consumer → 导入、类型、摇树和 gzip
```

## 所有权与改动入口

| 修改对象 | 权威实现与状态所有者 | 消费方及验证 |
| --- | --- | --- |
| 颜色、主题、布局、控件 | `colorset.less`、`variables.less` 给出编译默认值，`theme.less` 暴露运行时语义变量。布局和控件在 `src/less/` 对应文件。应用持有主题/密度属性 | core、full 和 Less 自定义调用方。设计约定见 [DESIGN.md](DESIGN.md)，覆盖见 `tests/css-contract.test.cjs` |
| 图标、动效、字体 | `src/less/icons/` 定义 CSS 选择器和码点，`src/fonts/` 保存字体与目录。基础折叠和加载动画由 `animations.base.less` 负责 | 可选 CSS 入口、full、旧 Less 导入、仅用 core 的复选框；安装包验证字体副作用和相对路径 |
| 原生 Modal、Toast | 每个实例管理自己的监听器。dialog 持有 open 状态和焦点约束，Modal 记录生命周期及返回焦点。Toast 持有通知元素、计时器和 dismiss | 同名 `src/native/*.mjs` 与 `types/*.d.ts`；`src/native/index.mjs` 和 `types/native.d.ts` 汇总公开入口 |
| 原生表单、滚动 | AjaxForm 实例持有一次 pending 请求、AbortController 和控件还原操作。ScrollObserver 实例持有状态快照、观察器和待执行帧 | Fetch、FormData、DOM 事件、页面传入的 fetch/onChange；`tests/native.test.cjs`、[原生 API](doc/NATIVE.md) |
| 经典弹层和消息 | `src/js/display.js` 管实例、目标、栈、焦点、过渡、请求和注册表；`display.plugs.js` 管 modal/dropdown/popover/collapse 等预设和 messager。每个安装环境各有一套注册表 | `$.Display`、插件方法、data 属性和事件。测试覆盖取消、重入、动画和双版本 jQuery |
| 经典表单、滚动、皮肤 | `ajax.form.js` 在 form.data 中保存请求、按钮、错误和跳转计时器；`scroll-listener.js` 持有阈值、类名及 observer；`skin.js` 持有命名颜色表，`color.js` 提供颜色计算；`utils.js` 管插件注册和调用约定 | `$.fn.*`、`$.ajaxForm`、`$.Skin`、`$.Color`，公开声明在 `types/jquery.d.ts`；经典测试及本地验收页 |
| 构建变体与第三方资源 | `mzui.json` 的 lib/dpds 和 builds 记录来源、顺序、资源目的地与变体。覆盖以模块名、构建名为单位。jQuery 版本由 npm 锁定；Zepto、touch 和 prettify 来自 `assets/` | `standard`、`dist`、`dist-jquery`、`custom`、`onlyZepto`、`doc` 以及独立模块构建。保留 `build.mjs` 的 CLI 和已用的函数入口 |
| 发布入口、测试、示例 | `package.json` 管 npm 导出、浏览器目标和命令，lockfile 管解析结果，`.github/workflows/ci.yml` 调用 `npm run check`。文档源码是 `index.html`、`doc/part/`、`src/js/doc.js`、`src/less/doc.less` | `dist/`、`doc/js`、`doc/css` 是静态交付物，发布准备在干净输出目录重建。Bower 仍引用原有经典路径 |

## 业务边界与数据流

- 请求策略属于表单和弹层各自的契约。原生表单通过事件交回结果，使用同源凭据，取消和超时会恢复按钮。经典表单解释既有响应字段并驱动消息、字段错误或跳转。远程 Display 另外处理内容替换和过期响应。详见 [迁移说明](doc/MIGRATION.md)。
- 页面负责登录、授权、业务模型、缓存、重试和持久化。库的调用从用户事件或显式方法进入，状态随实例销毁。文档页单独使用 `localStorage.mzuiTip` 并报告页面浏览。原生运行时没有遥测客户端。
- 工具配置从 CLI 参数、清单和 npm 环境读取。本地验收服务用 `PORT`，jQuery 专项测试用 `MZUI_TEST_JQUERY`。生产 bundle 无需读取这些环境变量。
- 发布成本由 `scripts/check-package.mjs` 实测压缩体积、可摇树性和 CSS 副作用。焦点时序、安全区、键盘等设备验收项目见 [验证记录](doc/VALIDATION.md)。

## 并行开发与验收

组件改动从对应实现、同名类型和行为测试开始。经典页面与显式 installer 共用源码时，两种装载方式都要验收。增加公共入口时，在 `package.json` 声明导出，并让安装后的 ESM、CJS 和 TypeScript 消费者一起通过。

用 `npm test` 检查本地行为与模块图，用 `npm run check` 做交付验收。检查在临时目录或 `build/verify` 生成产物。处理发行资源时以 [构建说明](scripts/README.md) 为准。
