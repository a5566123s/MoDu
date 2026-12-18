# 参与贡献

感谢你愿意改进墨读！

## 提交 Issue

- 先搜索已有 Issue，避免重复。
- 请写明 Windows 版本（如 Windows 11 24H2，64 位）、复现步骤、期望结果和实际结果。
- 涉及界面的问题，最好附上截图或一小段示例 Markdown。
- 如果通过 GitHub 下载的 exe 被 SmartScreen 拦截，请说明是「更多信息 → 仍要运行」后仍然失败，还是被直接阻止。

## 提交 Pull Request

1. Fork 仓库并创建分支。
2. 保持改动聚焦，不要混入无关的格式化或重构。
3. 运行构建和基本验证：

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\build.ps1
   ```

   浏览器回归测试：

   ```powershell
   cd tests
   npm ci
   npm test
   ```

4. 至少手动验证以下流程：
   - 双击 `dist\墨读\墨读.exe`，打开、拖入 Markdown。
   - 通过「打开文件」选择 Markdown。
   - 进入编辑模式，修改正文、切换源码模式并保存（桌面版应写回原文件）。
   - 新建空白文档并保存；只进入编辑模式不做修改时，文件哈希不应变化。
   - 切换深浅色、打开设置、查找、点击图片放大。
   - 打开带相对路径图片的 Markdown。
5. 在 PR 描述中说明改了什么、为什么改，以及如何验证。

## 代码约定

- 界面层（`app/`）保持无构建依赖，不引入需要打包器的框架；第三方库请放在 `app/vendor/` 并更新许可证说明。
- 原生外壳（`src/MarkdownReader.cs`）使用 .NET Framework 4.8 自带的 C# 编译器即可编译，不新增 NuGet 依赖（WebView2 SDK 由构建脚本下载）。
- 界面文案以中文为主；提交信息可用中文或英文。
- 新增功能或修复 bug 时，请同步更新 `CHANGELOG.md` 和 README 中受影响的说明。

## 许可证

提交 Pull Request 即表示你同意你的贡献以项目的 MIT 许可证发布。
