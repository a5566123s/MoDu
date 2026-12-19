# 自动化测试

## 浏览器回归测试（CI 自动运行）

`tests/browser.test.js` 用 Puppeteer 驱动本机 Chrome / Edge / Chromium，直接打开 `app/index.html`，覆盖：

- 只进入编辑模式不做修改，直接保存 / 切换源码后保存：不产生下载，也不写盘
- 实际修改后先出现复杂格式警告，确认后下载的 Markdown 正确保留 front matter、表格、任务清单、删除线、代码块和相对图片路径
- 打开 UTF-8 BOM + CRLF + 中文文件名 + Emoji 的 Markdown
- 外部链接归一化：`https://`、`www.`、协议相对 `//`、`mailto:` 统一为新窗口/系统浏览器地址，相对 `.md` 链接保持应用内跳转
- 新建空白文档 → 取消回到首页、再新建 → 输入 → 保存下载
- 编辑草稿自动保存，关闭后重新打开出现恢复提示，恢复后取消会清除草稿

运行：

```powershell
cd tests
npm ci
npm test
```

如果自动探测浏览器失败，可以用 `BROWSER_PATH` 指定 Chrome/Edge/Chromium 的可执行文件：

```powershell
$env:BROWSER_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
npm test
```

GitHub Actions 的 `test` job 会运行这套测试。

## 原生桌面保存回归（Windows 桌面手动运行）

以下项目依赖 WebView2、文件系统权限和真实保存流程，无法在无桌面 CI 里可靠运行，目前需要在本机手动验证：

- 唯一临时文件写入、刷盘、`File.Replace` 原子替换、失败后清理临时文件
- 自动 `.bak` 备份：连续保存两次，备份分别是上一版
- 文件被外部修改后保存：出现冲突弹窗，原文件未被覆盖
- 冲突弹窗的「仍然覆盖」「另存为」「重新加载」三条路径
- 只读文件、文件被占用、文件被删除时保存失败或出现冲突，且不卡在「保存中…」
- 新建空白 → 另存为 → 没有「是否离开网站」提示
- 原生草稿恢复：模拟崩溃后重启，恢复草稿，确认原文件未被修改，保存后才写盘

运行原生手动检查前，建议先关闭正在运行的墨读，并使用一份复制出来的测试 Markdown，不要用重要原稿。
