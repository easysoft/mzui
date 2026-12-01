# 文档走查发现的组件问题

以下问题待修复。JavaScript 示例在加载当前源码的 jQuery 4.0.0 页面中执行。

### `$.format` 无法替换两位数索引

- 复现：`$.format('{10}', ...Array.from({length: 11}, (_, i) => 'v' + i))`。
- 预期得到 `v10`，实际留下 `{10}`。
- 定位：`src/js/utils.js` 将参数索引拼进正则字符类，`[10]` 只能匹配一个字符。

### `$.format` 改写包含美元符号的替换值

- 复现：`$.format('{0}', '$&')`。
- 预期保留传入的文本 `$&`，实际得到 `{0}`。
- 定位：`src/js/utils.js` 将值直接作为 `String.replace` 的替换模板。

### Skin 无法按名称复用编号 0

- 复现：执行 `$.Skin.set('zero', 0)` 后调用 `$('<span>').skin({skin: 'zero'})`。
- 预期与直接指定 `skin: 0` 颜色一致，实际抛出 `Wrong hex string! (hex: zero)`。
- 定位：`src/js/skin.js` 的 `paint` 以值的真假判断名称是否已注册，跳过了值为 0 的项。

### Skin 内联命名时丢失十六进制颜色

- 复现：`$('<span>').skin({skin: 'accent:#345264'})`，然后检查 `$.Skin.all.accent`。
- 预期保存并使用 `#345264`，实际保存 `NaN`，元素显示为灰色。
- 定位：`src/js/skin.js` 的 `paint` 使用 `skinNum !== NaN` 判断解析是否成功，该条件始终成立。需要命名固定颜色时可先调用 `$.Skin.set('accent', '#345264')`。
