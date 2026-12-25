# PaperMint · 薄荷打印助手

把几张作业照片、几份 PDF 整理成一本小册子。把一周的学生卷和教师版分开印。换完两道题，再看一眼有没有改动别处。

[下载最新版](https://github.com/Gikl1103/PaperMint/releases/latest) · [上手指南](docs/GettingStarted.md) · [English](README.en.md) · [提交反馈](https://github.com/Gikl1103/PaperMint/issues/new/choose)

**本地处理 · 无需账号 · 原稿只读 · MIT 开源**

![PaperMint 中的合成数学练习，页面可以拖动，右侧可设置小册子和边距](docs/demo.png)

## 两种用法

| 使用环境 | 到 Releases 下载 | 解压后 |
| --- | --- | --- |
| Windows x64 | 名称以 `-win-x64.zip` 结尾的文件 | 双击 `PaperMint.exe`，需 Edge WebView2 |
| 有新版 Edge 或 Chrome 的电脑 | 名称以 `-offline.zip` 结尾的文件 | 直接打开 `PaperMint.html`，不依赖本地服务器 |

每个工作区都有「试用样例」。刚开始可以只用合成的练习页，不必准备自己的资料。Windows 程序未作商业代码签名。建议从本仓库的 Releases 下载，核对同名 `.sha256`。自动生成的 Source code 压缩包是源码。

## 三个日常场景

### 01　整理页面

- 把 PDF、JPG、PNG 拖进同一工作区。照片按横竖方向放在白底 A4 上。点击选页，拖动排序，Shift 连选，Ctrl+Z 撤销。
- 用 `1,3-5` 这样的范围取出需要的页。可以旋转、插空白、复制、反转顺序，也能逐页拆成单独 PDF。
- 原尺寸合并、统一到 A4、两页拼一面、左装订小册子。预览的是实际成品。八页的小册子从外到内，页序为 `8|1`、`2|7`、`6|3`、`4|5`。横向双面短边翻页，先试一张。

### 02　按班级分印

把文件命名为 `2030-01-18_五年级_数学_三角形面积_学生卷.pdf`。在「人数与星期」中保存常用设置。文件名缺日期时可按所选周推算，默认每个年级一人、星期待填。

例如，一张三页的练习卷印两份，一页教师版印一份。如果按双面分开印，纸张这样安排。

| 文件 | 印刷面 | 补白 | 纸张 |
| --- | ---: | ---: | ---: |
| 学生卷 × 2 | 6 | 2 | 4 |
| 教师版 × 1 | 1 | 1 | 1 |
| 合计 | 7 | 3 | 5 |

**打印机的份数选 1，关闭「跳过空白页」。** 每份从新纸开始。完整 ZIP 附原件清单、分组概览、页码对照和可读回的批次设置。

给学生或打印店用「只发学生卷」。阅读版每份放一次，打印店版按人数补白。两种都重新绘制为图片 PDF，不带原始文本层和批次清单。程序逐页查找常见答案字样，扫描件会提示人工检查。姓名、手写答案、可见批注仍需自己核对。按班级选择文件后再发送。

### 03　检查改卷差异

放入修改前后的 PDF，指定允许变化的题目或手动画框。逐页复核框外变化、题号和页数。可以分别比对学生卷、教师版，并导出带定位图的离线报告。这里检查版面差异，题意与答案需要人工判断。

## 隐私和限制

处理过程不需要外部接口、统计脚本或在线字体，应用不自动送印。原稿列表与编辑记录只保留在当前会话。主动保存的班级设置会写入本地浏览器存储。批次、打印清单和报告可能包含文件名或页面内容，不要上传到公开 Issue。

仅处理可信文件。图像化会失去选字与搜索能力。表单、加密文件、签名、书签、注释、特殊字体和复杂图层有兼容限制。请保留原稿并核对成品。详见[使用限制与排查](docs/GettingStarted.md)。

## 从源码运行

推荐 Node.js 24。Windows 打包还需要 .NET 10 SDK、Microsoft Edge 与 WebView2 Runtime。

```sh
npm ci --ignore-scripts --omit=optional
npm run build
npm test
npm run test:browser
```

离线入口在 `build/paper.html`。浏览器回归测试使用本机 Microsoft Edge，在断网环境中生成合成资料并检查输出。Windows 的完整发布命令如下。

```powershell
./Build.ps1 -Install -BrowserTest
./Pack.ps1 -SelfTest
```

压缩包与摘要保存在 `dist/`。测试解压后在独立目录运行程序，生成小册子并验证下载。实现与维护细节见[贡献指南](CONTRIBUTING.md)。

## 许可

PaperMint 采用 [MIT 许可](LICENSE)。PDF 渲染使用 [PDF.js](https://github.com/mozilla/pdf.js)，输出使用 [pdf-lib](https://github.com/Hopding/pdf-lib)。发行包包含相应第三方声明。Windows 分发另附 .NET 与 WebView2 许可。
