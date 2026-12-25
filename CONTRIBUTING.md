# 一起改进 PaperMint

欢迎提出能复现的问题、翻译界面、完善打印场景和加入小型测试。建议先试用内置样例。一条反馈只处理一个场景，方便确认修复结果。

## 保护资料

- 请勿在 Issue、PR、日志或截图中附上真实学生信息、学校试卷、带有姓名的文件名和个人路径。可以用几何图形和短文本自己生成最小复现材料。
- 安全问题请先阅读 [SECURITY.md](SECURITY.md)。不要公开包含敏感内容的复现文件。
- 请勿上传生成的 PDF、班级设置、批次文件、下载包或依赖目录。提交前核对 `git diff --cached --name-only`。

## 本地开发

推荐 Node 24、Microsoft Edge。每次修改源码后先运行 `npm run build`，然后刷新本地 `build/paper.html`。初次获取依赖运行 `npm ci --ignore-scripts --omit=optional`。

| 目录或文件 | 工作范围 |
| --- | --- |
| `paper/layout.js`、`paper/output.js` | 选页、拼版、旋转和输出 |
| `paper/photo.js` | 照片解码、尺寸限制和白底 A4 |
| `paper/rules.js`、`paper/batch.js` | 年级识别、份数、补白、清单 |
| `paper/compare.js`、`paper/verify-ui.js` | 题号、允许变化的框、渲染差异 |
| `paper/examples.js` | 内置合成样例和只发学生卷检查 |
| `shared/local.js` | 日期、ZIP、CSV 等本地工具 |
| `paper/build.cjs` | 把静态依赖和声明放入离线 HTML |
| `native/` | Windows 外壳、另存为对话框和独立自测 |
| `tests/` | 纯函数、合成 PDF 与离线浏览器回归测试 |

## 提交之前

1. 先建自己的功能分支，尽量让一次修改对应一个具体问题。
2. 运行 `npm test` 和 `npm run test:browser`。例如，只验证照片可用 `node tests/edge.cjs photo`。对比测试需要先生成合成材料，运行 `node tests/edge.cjs genpairs verifytest`。
3. 页面布局改动需检查窄屏、键盘操作和中文文件名。打印改动需读回 PDF，核对页序、单双面、每一份的起始位置。涉及依赖时同时检查许可与离线运行。
4. 在 Pull Request 里说明改动、如何验证、已知限制。测试截图仅使用合成资料。提交的代码按本项目 MIT 许可分发。

## 维护者发布

确认 `package.json`、锁文件、原生项目、界面和 `releases/v版本.md` 的版本一致。将 `[release]` 放进主分支发布提交的消息，或在 main 分支手动运行工作流并勾选 publish。普通 PR 只能运行验证，发布作业会先核对 ZIP 摘要。已存在同名版本时不会覆盖，请递增补丁版本。

Windows 本地发布需要 .NET 10 SDK。`./Build.ps1 -Install -BrowserTest` 编译，`./Pack.ps1 -SelfTest` 核对压缩包清单并从新解压的副本执行自测。结果在 `dist/`。
