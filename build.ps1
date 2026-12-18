#requires -Version 5.1
<#
.SYNOPSIS
    构建墨读 Markdown 阅读器的 Windows 发布包。

.DESCRIPTION
    使用 Windows 自带的 .NET Framework C# 编译器编译原生外壳，生成：
      dist\墨读\                    可直接运行的便携目录
      dist\墨读-网页版.html          单文件网页版
      dist\MoDu-v*-win-x64.zip       压缩包（ASCII 文件名，兼容 GitHub Release）

    首次构建会下载 Microsoft.Web.WebView2 NuGet 包。离线环境可以提前
    准备好包含以下三个文件的目录，并通过 -WebView2Dir 传入：
      Microsoft.Web.WebView2.Core.dll
      Microsoft.Web.WebView2.WinForms.dll
      WebView2Loader.dll

.PARAMETER WebView2Dir
    包含上述三个 WebView2 文件的目录。留空时自动使用 vendor\webview2、
    NuGet 缓存或从 nuget.org 下载。

.PARAMETER NoZip
    只生成 dist\墨读 目录，不创建 zip。

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\build.ps1

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\build.ps1 -WebView2Dir C:\sdk\webview2
#>
[CmdletBinding()]
param(
    [string]$WebView2Dir = '',
    [switch]$NoZip
)

$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$AppSource = Join-Path $Root 'app'
$SrcDir = Join-Path $Root 'src'
$DistRoot = Join-Path $Root 'dist'
$OutDir = Join-Path $DistRoot '墨读'
$CacheRoot = Join-Path $Root '.build-cache'
$WebView2Version = '1.0.4370.26'
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Read-Utf8 {
    param([string]$Path)
    return [System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8)
}

function Write-Utf8 {
    param([string]$Path, [string]$Text)
    [System.IO.File]::WriteAllText($Path, $Text, $Utf8NoBom)
}

function Find-Csc {
    $candidates = @(
        (Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'),
        (Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe')
    )
    foreach ($candidate in $candidates) {
        if (Test-Path -LiteralPath $candidate) { return $candidate }
    }
    throw '找不到 .NET Framework 4.x 的 csc.exe。请确认系统是 Windows 10/11 64 位，并已启用 .NET Framework 4.8。'
}

function Resolve-WebView2Files {
    param([string]$PreferredDir)

    $coreName = 'Microsoft.Web.WebView2.Core.dll'
    $winFormsName = 'Microsoft.Web.WebView2.WinForms.dll'
    $loaderName = 'WebView2Loader.dll'

    function Use-FlatDirectory {
        param([string]$Dir)
        $core = Join-Path $Dir $coreName
        $winForms = Join-Path $Dir $winFormsName
        $loader = Join-Path $Dir $loaderName
        if ((Test-Path -LiteralPath $core) -and (Test-Path -LiteralPath $winForms) -and (Test-Path -LiteralPath $loader)) {
            return @{ Core = $core; WinForms = $winForms; Loader = $loader; Source = $Dir }
        }
        return $null
    }

    if ($PreferredDir) {
        if (-not (Test-Path -LiteralPath $PreferredDir)) {
            throw "WebView2Dir 不存在：$PreferredDir"
        }
        $resolved = (Resolve-Path -LiteralPath $PreferredDir).Path
        $found = Use-FlatDirectory $resolved
        if (-not $found) {
            throw "WebView2Dir 中缺少 $coreName / $winFormsName / $loaderName：$resolved"
        }
        return $found
    }

    $vendorDir = Join-Path $Root 'vendor\webview2'
    if (Test-Path -LiteralPath $vendorDir) {
        $found = Use-FlatDirectory $vendorDir
        if ($found) { return $found }
    }

    $sdkDir = Join-Path $CacheRoot ("webview2\" + $WebView2Version)
    $core = Join-Path $sdkDir 'lib\net462\Microsoft.Web.WebView2.Core.dll'
    $winForms = Join-Path $sdkDir 'lib\net462\Microsoft.Web.WebView2.WinForms.dll'
    $loader = Join-Path $sdkDir 'build\native\x64\WebView2Loader.dll'

    if (-not ((Test-Path -LiteralPath $core) -and (Test-Path -LiteralPath $winForms) -and (Test-Path -LiteralPath $loader))) {
        Write-Host "==> 下载 WebView2 SDK $WebView2Version"
        New-Item -ItemType Directory -Force -Path $sdkDir | Out-Null
        $url = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$WebView2Version/microsoft.web.webview2.$WebView2Version.nupkg"
        $nupkg = Join-Path $sdkDir 'sdk.nupkg'
        $zipPath = Join-Path $sdkDir 'sdk.zip'

        $curl = Get-Command curl.exe -ErrorAction SilentlyContinue
        if ($curl) {
            & $curl.Source -L --fail --silent --show-error -o $nupkg $url
            if ($LASTEXITCODE -ne 0) { throw "下载 WebView2 SDK 失败：$url" }
        }
        else {
            try {
                [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
            }
            catch { }
            Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $nupkg
        }

        Copy-Item -LiteralPath $nupkg -Destination $zipPath -Force
        Expand-Archive -LiteralPath $zipPath -DestinationPath $sdkDir -Force
        Remove-Item -LiteralPath $nupkg, $zipPath -Force -ErrorAction SilentlyContinue
    }

    if (-not ((Test-Path -LiteralPath $core) -and (Test-Path -LiteralPath $winForms) -and (Test-Path -LiteralPath $loader))) {
        throw 'WebView2 SDK 文件不完整。请删除 .build-cache 后重试，或通过 -WebView2Dir 指定包含三个 DLL 的目录。'
    }

    return @{ Core = $core; WinForms = $winForms; Loader = $loader; Source = $sdkDir }
}

# ---------- 版本号 ----------

$sourceFile = Join-Path $SrcDir 'MarkdownReader.cs'
$sourceText = Read-Utf8 $sourceFile
$versionMatch = [regex]::Match($sourceText, 'AssemblyVersion\("([^"]+)"\)')
if (-not $versionMatch.Success) { throw '无法从 src\MarkdownReader.cs 读取 AssemblyVersion。' }
$assemblyVersion = $versionMatch.Groups[1].Value
$displayVersion = $assemblyVersion -replace '\.0$', ''

Write-Host "==> 构建墨读 v$displayVersion"

# ---------- 依赖 ----------

$webView2 = Resolve-WebView2Files -PreferredDir $WebView2Dir
Write-Host "==> 使用 WebView2 SDK：$($webView2.Source)"
$csc = Find-Csc

# ---------- 准备输出目录 ----------

if (Test-Path -LiteralPath $DistRoot) {
    try {
        Remove-Item -LiteralPath $DistRoot -Recurse -Force
    }
    catch {
        throw "无法清理旧构建目录 $DistRoot。请先关闭正在运行的墨读，然后重试。（$($_.Exception.Message)）"
    }
}
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$outApp = Join-Path $OutDir 'app'
New-Item -ItemType Directory -Force -Path $outApp, (Join-Path $outApp 'assets'), (Join-Path $outApp 'vendor'), (Join-Path $OutDir 'licenses') | Out-Null

# ---------- 编译 exe ----------

$exeOut = Join-Path $OutDir '墨读.exe'
$icon = Join-Path $Root 'assets\app.ico'
$manifest = Join-Path $SrcDir 'app.manifest'
$cscArgs = @(
    '/nologo',
    '/target:winexe',
    '/platform:x64',
    '/langversion:5',
    '/codepage:65001',
    "/out:$exeOut",
    "/win32icon:$icon",
    "/win32manifest:$manifest",
    '/r:System.dll',
    '/r:System.Core.dll',
    '/r:System.Drawing.dll',
    '/r:System.Windows.Forms.dll',
    "/r:$($webView2.Core)",
    "/r:$($webView2.WinForms)",
    $sourceFile
)
& $csc @cscArgs
if ($LASTEXITCODE -ne 0) { throw "C# 编译失败（csc 退出码 $LASTEXITCODE）。" }

# ---------- 复制界面资源 ----------

foreach ($name in @('index.html', 'app.js', 'styles.css', 'app.ico')) {
    $source = Join-Path $AppSource $name
    if (-not (Test-Path -LiteralPath $source)) { throw "缺少界面文件：$source" }
    Copy-Item -LiteralPath $source -Destination $outApp -Force
}
Copy-Item -Path (Join-Path $AppSource 'assets\*') -Destination (Join-Path $outApp 'assets') -Force
Copy-Item -Path (Join-Path $AppSource 'vendor\*') -Destination (Join-Path $outApp 'vendor') -Force

# 从 sample.md 生成内嵌示例，避免两个文件不同步
$sampleMd = Read-Utf8 (Join-Path $AppSource 'sample.md')
$sampleObject = [ordered]@{
    name = '示例文档.md'
    text = $sampleMd
}
$sampleJs = 'window.SAMPLE_DOC = ' + ($sampleObject | ConvertTo-Json -Compress) + ';'
$sampleJs = $sampleJs.Replace('</script>', '<\/script>')
Write-Utf8 (Join-Path $outApp 'sample.js') $sampleJs

# ---------- 复制 WebView2 运行时、脚本和文档 ----------

Copy-Item -LiteralPath $webView2.Core -Destination $OutDir -Force
Copy-Item -LiteralPath $webView2.WinForms -Destination $OutDir -Force
Copy-Item -LiteralPath $webView2.Loader -Destination $OutDir -Force

Copy-Item -Path (Join-Path $Root 'scripts\*.bat') -Destination $OutDir -Force
Copy-Item -Path (Join-Path $Root 'scripts\*.ps1') -Destination $OutDir -Force

foreach ($name in @('README.md', '使用说明.txt', 'screenshot.png', 'screenshot-edit.png', 'THIRD-PARTY-NOTICES.txt', 'LICENSE')) {
    $source = Join-Path $Root $name
    if (Test-Path -LiteralPath $source) {
        Copy-Item -LiteralPath $source -Destination $OutDir -Force
    }
}
Copy-Item -Path (Join-Path $Root 'licenses\*') -Destination (Join-Path $OutDir 'licenses') -Force

# ---------- 生成单文件网页版 ----------

$indexHtml = Read-Utf8 (Join-Path $AppSource 'index.html')
$stylesCss = Read-Utf8 (Join-Path $AppSource 'styles.css')
$markedJs = Read-Utf8 (Join-Path $AppSource 'vendor\marked.min.js')
$purifyJs = Read-Utf8 (Join-Path $AppSource 'vendor\purify.min.js')
$highlightJs = Read-Utf8 (Join-Path $AppSource 'vendor\highlight.min.js')
$turndownJs = Read-Utf8 (Join-Path $AppSource 'vendor\turndown.js')
$turndownGfmJs = Read-Utf8 (Join-Path $AppSource 'vendor\turndown-plugin-gfm.js')
$appJs = Read-Utf8 (Join-Path $AppSource 'app.js')

foreach ($js in @($markedJs, $purifyJs, $highlightJs, $turndownJs, $turndownGfmJs, $appJs, $sampleJs)) {
    if ($js.IndexOf('</script>', [System.StringComparison]::OrdinalIgnoreCase) -ge 0) {
        throw '内联脚本中包含 </script>，无法安全生成单文件网页版。'
    }
}

$svgBase64 = [Convert]::ToBase64String([System.IO.File]::ReadAllBytes((Join-Path $AppSource 'assets\cover.svg')))
$inlineSample = $sampleJs.Replace('assets/cover.svg', 'data:image/svg+xml;base64,' + $svgBase64)

$singleHtml = $indexHtml.Replace('<link rel="stylesheet" href="styles.css">', "<style>`n$stylesCss`n</style>")
$singleHtml = $singleHtml.Replace('<script src="vendor/marked.min.js"></script>', "<script>`n$markedJs`n</script>")
$singleHtml = $singleHtml.Replace('<script src="vendor/purify.min.js"></script>', "<script>`n$purifyJs`n</script>")
$singleHtml = $singleHtml.Replace('<script src="vendor/highlight.min.js"></script>', "<script>`n$highlightJs`n</script>")
$singleHtml = $singleHtml.Replace('<script src="vendor/turndown.js"></script>', "<script>`n$turndownJs`n</script>")
$singleHtml = $singleHtml.Replace('<script src="vendor/turndown-plugin-gfm.js"></script>', "<script>`n$turndownGfmJs`n</script>")
$singleHtml = $singleHtml.Replace('<script src="sample.js"></script>', "<script>`n$inlineSample`n</script>")
$singleHtml = $singleHtml.Replace('<script src="app.js"></script>', "<script>`n$appJs`n</script>")

if (($singleHtml -match '<script src=') -or ($singleHtml -match '<link rel="stylesheet"')) {
    throw '单文件网页版仍包含外部资源引用。'
}

$singlePath = Join-Path $DistRoot '墨读-网页版.html'
Write-Utf8 $singlePath $singleHtml
Copy-Item -LiteralPath $singlePath -Destination $OutDir -Force

# ---------- 打包 ----------

$zipPath = Join-Path $DistRoot ("MoDu-v{0}-win-x64.zip" -f $displayVersion)
if (-not $NoZip) {
    Compress-Archive -Path $OutDir -DestinationPath $zipPath -CompressionLevel Optimal -Force
    Write-Host "==> 已生成：$zipPath"
}

Write-Host "==> 已生成：$OutDir\墨读.exe"
Write-Host "==> 完成，版本 v$displayVersion"
