# 构建与验证

开发环境使用 Node 22.22.2+ 或 24.15.0+（对应维护分支的最新补丁版本），建议按 `.nvmrc` 使用 Node 24。版本下限来自锁定的 jsdom 测试依赖。前端运行时无需 Node。

```sh
npm ci
npm run check
```

| 命令 | 验证内容 / 输出 |
| --- | --- |
| `npm test` | 构建可重复性、原生与经典行为、CSS / 无障碍契约 |
| `npm run test:jquery4` | jQuery 4 的 Ajax Form、Display 和 ScrollListener 回归 |
| `npm run test:types` | 工作区的严格 TypeScript 使用与错误用例 |
| `npm run test:package` | 临时打包、隔离消费、ESM/CJS、SSR、类型、摇树与体积预算 |
| `npm run build:check` | 完整构建到 `build/verify/`，保留当前 dist |
| `npm run check` | 顺序运行上述所有检查 |
| `npm run serve:test` | 启动仅监听 127.0.0.1 的交互验收页 |
| `npm run pack:local` | 从干净临时目录构建，tarball 输出到 `build/packages/` |

`test:package` 和 `pack:local` 使用 `npm pack --ignore-scripts`，跳过 package 的 prepack，避免二次构建覆盖工作区 dist；只打包本地文件，不执行发布。验证 consumer 使用离线安装，测试过程中不访问业务系统。构建输出与测试数据均在临时目录；成功后清理，失败或传入 `--keep` 时保留并输出路径，方便诊断。

## 生成发布资源

```sh
npm run build                         # 库写入 dist/，文档资源更新到 doc/
npm run build -- dist-jquery           # 包含 jQuery 的兼容脚本
npm run build -- all --outdir build/release
npm run build -- custom --outdir build/custom-preview
```

`npm run build` 会更新 dist 和首页引用的 doc/js、doc/css；只想检查时使用 `build:check`。显式 `--outdir` 则把文档资源写入 `<outdir>/doc/`，不会更新根目录 doc。直接 `npm pack` 的 prepack 也会更新 dist，发布准备优先使用隔离的 `pack:local`。

标准输出包含：

- `css/mzui.core(.min).css`：无图标字体、无可选入场动画；保留 collapse 显隐和加载状态。
- `css/mzui(.min).css`：完整经典样式。
- `css/mzui.icons(.min).css`、`css/mzui.animations(.min).css`：可选图标和动画。
- `esm/`、`cjs/`：原生组件与显式 jQuery installer，包含 source maps。手动部署时复制所选格式的整个目录；CommonJS 总入口通过相邻组件文件共享构造器。
- `js/mzui(.min).js`：经典插件；`js/mzui.with-jquery(.min).js`：内含 jQuery 的脚本。
- `lib/jquery/`、`fonts/`：独立 jQuery 和图标字体资源。

构建不清空目录，只写自身负责的产物。部署应使用干净构建目录，不要把旧 dist 内的残留文件误认为本次产物。

## 自定义构建

原 Gulp 3 命令已替换为 npm 命令。构建继续读取 `mzui.json`；`mzui.custom.json` 可以按模块名和构建名覆盖配置，数组使用替换语义。自定义变量与应用脚本是可选入口；声明的其他源文件缺失或依赖循环会使构建失败。

Less 是源主题的编译入口；运行时 CSS 变量用于深浅色和应用主题切换。Zepto 仅保留显式的历史自定义构建，不属于现代测试矩阵。

相同源码与锁定依赖会得到相同输出，不注入构建日期。自动测试在 `tests/`；旧 `test/` 中的外部站点资源不会作为自动化测试执行。真实浏览器和设备清单见 [验证记录](../doc/VALIDATION.md)。
