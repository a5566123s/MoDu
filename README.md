# 墨读 · MoDu

> 一个安静、纯本地的 Windows Markdown 阅读器。打开即读，不联网、不追踪。

[![Build](https://github.com/a5566123s/MoDu/actions/workflows/build.yml/badge.svg)](https://github.com/a5566123s/MoDu/actions/workflows/build.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Platform](https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-0078D4.svg)

**English:** MoDu is a lightweight, local-first Markdown reader and WYSIWYG editor for Windows 10/11. It is a portable app built on WebView2, with a single-file browser fallback. Download binaries from [Releases](https://github.com/a5566123s/MoDu/releases/latest).

![墨读界面](screenshot.png)

## 下载

前往 [Releases](https://github.com/a5566123s/MoDu/releases/latest) 下载最新版本，解压后双击 `墨读.exe`。

- **不要只复制 exe**：`app` 文件夹、`Microsoft.Web.WebView2.Core.dll`、`Microsoft.Web.WebView2.WinForms.dll`、`WebView2Loader.dll` 必须和 exe 放在同一目录。
- 建议完整解压到一个固定文件夹再使用；如果之后移动了文件夹，右键菜单脚本需要重新运行一次。
- 未签名程序首次运行可能触发 SmartScreen，选择「更多信息 → 仍要运行」即可。

> v1.3.1：修复 Markdown 外部链接点击后不调用系统默认浏览器的问题；阅读模式单击外链打开浏览器，编辑模式按住 `Ctrl` 点击打开。

## 功能

- **专注阅读的排版**：中文行高、版心宽度、无衬线 / 衬线字体可调，浅色 / 深色 / 跟随系统。
- **即见即所得编辑**：直接在渲染后的正文上修改，支持标题、加粗、斜体、删除线、引用、列表、代码、链接、分隔线；也可以切到 Markdown 源码。
- **写回文件**：桌面版保存回原文件（没有本地路径时另存为）；网页版下载编辑后的副本。
- **新建空白文档**：顶部「新建」、空白页按钮或 `Ctrl + N`，直接进入编辑模式。
- **保存可靠性**：唯一临时文件 + 刷盘 + 原子替换；覆盖前自动生成 `.bak` 备份；检测外部修改并提示冲突；编辑草稿自动保存在本机，重启后可恢复。
- **文档大纲**：自动提取标题，滚动时高亮当前章节，点击即可跳转。
- **GFM 渲染**：表格、任务清单、删除线、自动链接、代码块、引用、折叠块。
- **代码高亮与复制**：常见语言自动识别，代码块右上角一键复制。
- **本地图片**：通过「打开文件」或双击打开时，支持与 Markdown 同目录的相对路径图片；图片可点击放大。
- **相对链接**：点击指向另一份 `.md` 的相对链接，可以直接继续阅读。
- **外部链接**：`https://`、`mailto:`、`www.example.com`、`//example.com` 等链接会交给 Windows 默认浏览器 / 邮件程序打开；阅读模式单击即可。编辑模式下按住 `Ctrl` 点击，避免误触。
- **查找**：`Ctrl + F` 打开查找栏，支持全文高亮、上一个 / 下一个。
- **阅读统计**：字数、预计阅读时间、阅读进度。
- **打印 / 导出 PDF**：调用系统打印对话框。
- **编码识别**：UTF-8 / GBK / UTF-16 自动识别。
- **记住偏好**：主题、字号、字体、版心宽度保存在本机。

## 使用

1. 解压完整文件夹。
2. 双击 `墨读.exe`。
3. 点击「打开文件」，或者把 `.md` 直接拖进窗口。

支持 `.md`、`.markdown`、`.mdown`、`.mkd`、`.txt`。

### 让 `.md` 默认用墨读打开

Windows 不会自动把新程序设为默认程序。二选一：

- 双击 `Set-Default-App.bat`，在弹出窗口中选择「墨读 Markdown 阅读器」，勾选「始终」。如果列表里没有，点「更多应用」→「在这台电脑上查找其他应用」，手动选择 `墨读.exe`。
- 右键 `.md` 文件 →「打开方式」→「选择其他应用」→ 墨读 →「始终使用」。

### 编辑与保存

1. 打开文档后，点击顶部「编辑」，或按 `Ctrl + E`。
2. 直接在渲染后的正文里修改；工具栏支持段落样式、加粗、斜体、删除线、引用、列表、行内代码、代码块、链接、分隔线和撤销 / 重做。
3. 点击工具栏里的「源码」可切换到 Markdown 源码模式，适合精确调整表格、任务清单或原始 HTML；再点一次回到所见即所得。
4. 点击「保存」或按 `Ctrl + S`。
   - 桌面版：写回当前文件；文档没有本地路径时弹出「另存为」。
   - 网页版 / 单文件版：下载一份编辑后的 `.md` 副本，不会覆盖原文件。
   - 保存前会检测桌面文件是否被其他程序改过；如果发生冲突，可选择重新加载、另存为或仍然覆盖。
   - 覆盖已有文件前，旧版本会保存为同目录下的 `.bak`（每次保存更新这一份 .bak）。
   - 所见即所得模式首次保存包含表格、任务清单、原始 HTML、`<details>` 等复杂格式的文档前，会显示格式警告，可另存为副本或取消。

编辑中的内容会约每 0.8 秒自动保存为本地草稿；应用异常关闭后重新打开，会提示恢复。草稿只保存在本机，恢复后不会直接改写原文件。

![编辑模式](screenshot-edit.png)

### 新建空白 Markdown

点击顶部「新建」，或在空白页点击「新建空白」，或按 `Ctrl + N`。新文档会直接进入所见即所得编辑模式。

保存时：桌面版弹出「另存为」让你选择文件名和位置；网页版 / 单文件版下载 `未命名.md`。

### 打开外部链接

- 阅读模式：单击（或双击）Markdown 里的外部链接，会用 Windows 默认浏览器打开。
- 编辑模式：按住 `Ctrl` 再点击链接；普通点击仍然是在编辑正文。
- 支持 `https://`、`http://`、`mailto:`、协议相对链接 `//example.com`，以及省略协议的 `www.example.com` / `example.com`。
- 如果默认浏览器调用失败，应用会显示错误提示。

### 键盘快捷键

| 操作 | 快捷键 |
| --- | --- |
| 打开文件 | `Ctrl + O` |
| 新建空白 Markdown | `Ctrl + N` |
| 进入 / 退出编辑并保存 | `Ctrl + E` |
| 保存编辑内容 | `Ctrl + S` |
| 在文档中查找 | `Ctrl + F` |
| 收起 / 展开大纲 | `Ctrl + B` |
| 放大 / 缩小字号 | `Ctrl + +` / `Ctrl + -` |
| 恢复默认字号 | `Ctrl + 0` |
| 打印 / 导出 PDF | `Ctrl + P` |
| 全屏阅读 | `F11` |
| 关闭查找 / 面板 | `Esc` |

### 右键菜单

双击 `Add-RightClick-Menu.bat`，为 `.md` / `.markdown` / `.mdown` / `.mkd` 添加「用墨读打开」右键菜单。脚本只写入当前用户注册表（`HKCU`），不需要管理员权限。

Windows 11 的右键菜单可能收在「显示更多选项」里。不需要时运行 `Remove-RightClick-Menu.bat`。

### 单文件网页版

`墨读-网页版.html` 把界面、样式和依赖全部内联在一个文件里，不依赖 `app` 文件夹和 WebView2，适合：

- 电脑上没有 WebView2 运行时；
- 只想快速确认某个 Markdown 能不能正常渲染；
- 临时在另一台电脑上阅读。

双击后用「打开文件」选择文档即可。浏览器安全限制下，网页版无法读取 Markdown 旁边的相对路径图片。

### 打不开 `.md`？

1. **双击 `.md` 没反应**：这是默认程序没设置，不是文件问题。先打开 `墨读.exe` 把文件拖进去；能读就按上面的方法设置默认程序。
2. **点「打开文件」没反应**：如果系统文件选择框跑到了窗口后面，按 `Alt + Tab` 找一下；也可以先直接拖入文件。
3. **提示缺少 WebView2**：安装 [WebView2 运行时](https://developer.microsoft.com/microsoft-edge/webview2/)，或使用单文件网页版 / `Open-In-Browser.bat`。
4. **只复制了 exe**：重新完整解压发布包。

## 隐私与安全

- 阅读器本身不联网，没有统计、没有更新检查。
- Markdown 文件只在本机读取；设置保存在 `%LOCALAPPDATA%\MoDu`（不可写时会回退到程序目录或临时目录）。
- 如果文档引用了外部图片，WebView2 会按需加载那张图片。
- Markdown 里的原始 HTML 会经过 DOMPurify 过滤，脚本、iframe 等危险内容会被移除。

## 运行要求

- Windows 10 / Windows 11，64 位。
- Microsoft Edge WebView2 运行时。Windows 11 和较新的 Windows 10 一般已自带；缺少时从 [微软官网](https://developer.microsoft.com/microsoft-edge/webview2/) 安装。
- 不需要管理员权限。

## 已知限制

- 不渲染 LaTeX 数学公式，`$...$` 会按普通文本显示。
- 不支持 Mermaid；mermaid 代码块会按普通代码显示。
- 通过拖入或单文件网页版打开时，无法读取相对路径图片。
- 浏览器兜底模式无法通过「打开方式」直接打开文件。
- 只有实际修改才会写回文件；一旦修改并保存，所见即所得模式需要把 HTML 转回 Markdown，列表间距、复杂表格、原始 HTML、`<details>` 内文等格式可能会重排或归一化。重要文档请先备份；需要逐字控制时请使用「源码」模式。
- 外部修改检测使用文件大小和修改时间（不是内容哈希），极少数保留同样大小和修改时间的外部改动无法识别。自动备份只保留最近一版 `.bak`。
- 草稿保存在本机浏览器的本地存储中，受可用磁盘/存储配额限制；保存成功后对应草稿会自动清除。
- 保存时统一写为 UTF-8；已有文件的 UTF-8 BOM 和 CRLF 换行会尽量保留。
- 另存为到其他目录后，文档里的相对图片和相对链接需要随文件一起移动。
- 未做代码签名，SmartScreen 可能提示。

## 从源码构建

### 环境

- Windows 10 / 11 x64。
- .NET Framework 4.8（Windows 自带 `csc.exe` 即可，不需要安装 Visual Studio）。
- 首次构建需要联网，从 nuget.org 下载 `Microsoft.Web.WebView2` SDK；之后会缓存在 `.build-cache/`。

### 构建

```powershell
git clone https://github.com/a5566123s/MoDu.git
cd MoDu
powershell -ExecutionPolicy Bypass -File .\build.ps1
```

输出：

```text
dist\
├─ 墨读\                          可直接运行的便携目录
├─ 墨读-网页版.html                单文件网页版
└─ MoDu-v1.3.1-win-x64.zip        发布压缩包（ASCII 文件名，兼容 GitHub Release）
```

可选参数：

```powershell
# 离线构建：传入包含 3 个 WebView2 DLL 的目录
.\build.ps1 -WebView2Dir C:\path\to\webview2

# 只生成目录，不打包 zip
.\build.ps1 -NoZip
```

构建脚本会从 `app/sample.md` 重新生成内嵌示例，并把界面、样式和依赖内联成单文件网页版。`dist/` 和 `.build-cache/` 已在 `.gitignore` 中，不会被提交。

构建只下载 WebView2 **SDK**；最终用户运行时仍需要系统安装 WebView2 **Runtime**。

### 仓库结构

```text
.
├─ app/                       阅读器界面（无打包器依赖）
│  ├─ index.html
│  ├─ app.js
│  ├─ styles.css
│  ├─ sample.md / sample.js
│  ├─ assets/
│  └─ vendor/                 marked / DOMPurify / highlight.js / Turndown
├─ src/
│  ├─ MarkdownReader.cs       WinForms + WebView2 原生外壳
│  └─ app.manifest
├─ assets/app.ico
├─ scripts/                   右键菜单、默认打开方式、浏览器兜底脚本
├─ licenses/                  第三方组件许可证
├─ tests/                     浏览器回归测试（npm test）
├─ build.ps1                  本地构建 / 打包
├─ .github/workflows/build.yml  GitHub Actions 自动构建与 Release
├─ 使用说明.txt
├─ CHANGELOG.md
├─ CONTRIBUTING.md
├─ THIRD-PARTY-NOTICES.txt
└─ LICENSE
```

### 发版

1. 更新 `src/MarkdownReader.cs` 里的 `AssemblyVersion` / `AssemblyFileVersion` 和 `CHANGELOG.md`。
2. 提交并推送一个 `vX.Y.Z` 标签。
3. GitHub Actions 会运行构建脚本，并把 `dist/*.zip` 自动附加到对应的 GitHub Release。

标签版本必须和源码里的程序集版本一致（`v1.3.1` 对应 `1.3.1.0`），否则工作流会失败。

### 测试

```powershell
cd tests
npm ci
npm test
```

浏览器回归测试覆盖：无修改不写盘、源码切换、格式警告与往返转换、BOM/CRLF/中文/Emoji、新建空白、草稿恢复。GitHub Actions 会自动运行。原生 WebView2 的原子保存、备份、外部修改冲突等场景的检查清单见 [tests/README.md](tests/README.md)。

## 第三方组件

- [marked](https://github.com/markedjs/marked) — MIT
- [DOMPurify](https://github.com/cure53/DOMPurify) — Apache-2.0 / MPL-2.0
- [highlight.js](https://github.com/highlightjs/highlight.js) — BSD-3-Clause
- [Turndown](https://github.com/mixmark-io/turndown) — MIT
- [turndown-plugin-gfm](https://github.com/mixmark-io/turndown-plugin-gfm) — MIT

完整许可证见 `licenses/` 和 `THIRD-PARTY-NOTICES.txt`。Microsoft Edge WebView2 的使用受微软相关条款约束。

## 参与贡献

欢迎提交 Issue 和 Pull Request。提交前请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 许可证

[MIT](LICENSE) © 2026 a5566123s
