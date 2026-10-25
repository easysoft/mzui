# 构建与验证

使用 Node.js 22.12+（CI 验证 Node 22、24），建议按 `.nvmrc` 使用 Node 24。

```sh
npm ci
npm test
npm run build:check
```

`build:check` 输出到被忽略的 `build/verify/`，不会覆盖工作区的 `dist/`。

```sh
npm run build                         # 标准版 + 独立 jQuery，输出 dist/
npm run build -- dist-jquery           # 包含 jQuery 的兼容脚本
npm run build -- all --outdir build/release
npm run build -- custom --outdir build/custom-preview
```

原 Gulp 3 命令替换为上述 npm 命令。构建继续读取 `mzui.json`；`mzui.custom.json` 可以按模块名和构建名覆盖配置。数组使用替换语义。自定义变量与应用脚本是可选入口；声明的其他源文件缺失或依赖循环都会使构建失败。Zepto 仅保留显式的历史自定义构建，不属于现代浏览器测试矩阵。

构建不清空目录，只写自身负责的产物。发布前应在干净目录构建，并检查产物清单。压缩 JavaScript 提供 source map；相同源码与锁定依赖会得到相同输出。

自动测试位于 `tests/`。旧 `test/` 中的外部站点资源不会作为自动化测试执行。
