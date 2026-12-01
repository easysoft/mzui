# 文档走查发现的组件问题

以下 7 项均已修复。每项保留修复前的复现步骤和根因，并列出对应的回归用例。

### `$.format` 无法替换两位数索引

- 复现：`$.format('{10}', ...Array.from({length: 11}, (_, i) => 'v' + i))`。
- 预期得到 `v10`，实际留下 `{10}`。
- 定位：`src/js/utils.js` 将参数索引拼进正则字符类，`[10]` 只能匹配一个字符。
- 已修复。按完整索引匹配花括号中的占位符。`tests/utils.test.cjs` 在 jQuery 3 和 4 下覆盖位置参数和数组、重复索引及缺失索引。

### `$.format` 改写包含美元符号的替换值

- 复现：`$.format('{0}', '$&')`。
- 预期保留传入的文本 `$&`，实际得到 `{0}`。
- 定位：`src/js/utils.js` 将值直接作为 `String.replace` 的替换模板。
- 已修复。普通值按字面文本插入，函数值仍作为替换回调。`tests/utils.test.cjs` 覆盖位置参数、命名参数、多轮插值和回调参数。

### Skin 无法按名称复用编号 0

- 复现：执行 `$.Skin.set('zero', 0)` 后调用 `$('<span>').skin({skin: 'zero'})`。
- 预期与直接指定 `skin: 0` 颜色一致，实际抛出 `Wrong hex string! (hex: zero)`。
- 定位：`src/js/skin.js` 的 `paint` 以值的真假判断名称是否已注册，跳过了值为 0 的项。
- 已修复。`paint` 按注册表是否含有该名称取值。`tests/skin-color.test.cjs` 验证命名的 0 和直接传入 0 得到相同的背景色。

### Skin 内联命名时丢失十六进制颜色

- 复现：`$('<span>').skin({skin: 'accent:#345264'})`，然后检查 `$.Skin.all.accent`。
- 预期保存并使用 `#345264`，实际保存 `NaN`，元素显示为灰色。
- 定位：`src/js/skin.js` 的 `paint` 使用 `skinNum !== NaN` 判断解析是否成功，该条件始终成立。需要命名固定颜色时可先调用 `$.Skin.set('accent', '#345264')`。
- 已修复。只有解析出整数时才替换原值。`tests/skin-color.test.cjs` 验证十六进制颜色可绘制并按名称复用，内联数字仍保存为编号。

### Color 的校验和解析接受不同的输入

- `$.Color.isColor('#___')` 返回 `true`，`new $.Color('#___').hexStr()` 得到无效的 `#NaNNaNNaN`。预期校验拒绝非法十六进制字符。
- `$.Color.isColor(' #abc ')` 同样返回 `true`，构造时却抛出 `Wrong hex string!`。预期通过校验的颜色可以构造。
- 定位：`src/js/color.js` 的 `hexReg` 使用包含下划线的字符范围 `A-f`。`isColor` 和 `hexToRgb` 对首尾空格的处理也不同。
- 已修复。校验与构造都去掉十六进制字符串的首尾空白，并检查三位或六位合法字符。`tests/skin-color.test.cjs` 覆盖非法字符、混合大小写、空白和透明色。

### 固定布局表格的长文本覆盖相邻列

- 在 Chromium 中加载当前构建的 CSS，查看以下 240px 宽的表格。
  ```html
  <table class="table table-fixed" style="width: 240px">
    <tbody><tr>
      <td>一段超过列宽的长名称内容如果没有裁切就会与第二列重叠</td>
      <td>成功</td>
    </tr></tbody>
  </table>
  ```
- 预期长名称在首列边界裁切，实际覆盖第二列文字。首格宽 120px，内容宽 374px，计算出的 `overflow` 为 `visible`。
- 定位：`src/less/table.less` 在表格上设置 `overflow: hidden`，而单元格从行继承 `overflow`。可先在单元格内用带 `.text-ellipsis` 的块级元素包裹长文本。
- 已修复。固定布局的单元格直接裁切溢出内容，行或单元格上的 `.no-table-fixed` 仍可放开裁切。`tests/css-contract.test.cjs` 覆盖这三种情况。Chromium 复测同一张 240px 表格，首列在 120px 边界裁切，第二列的“成功”完整可见。

### 浅色轮廓按钮悬停时文字与背景同色

- 加载当前构建的完整 CSS，使用默认浅色主题，悬停在 `<button class="primary-pale outline hover-solid">更新</button>` 上。
- 预期悬停时仍能看清文字。实际前景和背景都为 `#1b5fc6`。
- 定位：`src/less/mixins/color-variant.less` 的 `.color-pale-variant` 为轮廓文字设置了 `!important`，悬停文字规则优先级较低，只有背景色变化。
- 已修复。悬停文字现在能覆盖默认轮廓文字。`tests/css-contract.test.cjs` 检查编译结果的样式优先级和文字对比度。Chromium 实测悬停文字为 `#ebf2f9`、背景为 `#1b5fc6`，对比度由 1:1 提升至 5.32:1。
