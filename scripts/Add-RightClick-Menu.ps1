#requires -Version 5.0
param([switch]$Quiet)

$ErrorActionPreference = 'Stop'

$exe = Join-Path $PSScriptRoot '墨读.exe'
if (-not (Test-Path -LiteralPath $exe)) {
    Write-Host ''
    Write-Host '  找不到 墨读.exe。' -ForegroundColor Red
    Write-Host '  请把这个脚本放在与 墨读.exe 相同的文件夹里。'
    Write-Host ''
    if (-not $Quiet) { Read-Host '按回车键退出' }
    exit 1
}

$command = '"' + $exe + '" "%1"'
$registry = [Microsoft.Win32.Registry]::CurrentUser
$classes = $registry.CreateSubKey('Software\Classes')

try {
    # 1. 注册一个 ProgID，让“打开方式”里能看到墨读
    $progId = $classes.CreateSubKey('MoDu.md')
    $progId.SetValue('', 'Markdown 文档')
    $progIdIcon = $progId.CreateSubKey('DefaultIcon')
    $progIdIcon.SetValue('', "$exe,0")
    $progIdIcon.Close()
    $progIdCmd = $progId.CreateSubKey('shell\open\command')
    $progIdCmd.SetValue('', $command)
    $progIdCmd.Close()
    $progId.Close()

    # 2. 为常见扩展名添加右键菜单
    foreach ($ext in @('.md', '.markdown', '.mdown', '.mkd')) {
        $verb = $classes.CreateSubKey("SystemFileAssociations\$ext\shell\MoDu")
        $verb.SetValue('', '用墨读打开')
        $verb.SetValue('Icon', "$exe,0")
        $verbCmd = $verb.CreateSubKey('command')
        $verbCmd.SetValue('', $command)
        $verbCmd.Close()
        $verb.Close()
    }

    # 3. 加入 OpenWithProgids
    foreach ($ext in @('.md', '.markdown', '.mkd')) {
        $openWith = $classes.CreateSubKey("$ext\OpenWithProgids")
        $openWith.SetValue('MoDu.md', '')
        $openWith.Close()
    }

    # 4. 注册到“打开方式”的应用列表
    $app = $classes.CreateSubKey('Applications\墨读.exe')
    $app.SetValue('FriendlyAppName', '墨读 Markdown 阅读器')
    $appIcon = $app.CreateSubKey('DefaultIcon')
    $appIcon.SetValue('', "$exe,0")
    $appIcon.Close()
    $appCmd = $app.CreateSubKey('shell\open\command')
    $appCmd.SetValue('', $command)
    $appCmd.Close()
    $supported = $app.CreateSubKey('SupportedTypes')
    $supported.SetValue('.md', '')
    $supported.SetValue('.markdown', '')
    $supported.SetValue('.mkd', '')
    $supported.Close()
    $app.Close()
}
finally {
    $classes.Close()
    $registry.Close()
}

Write-Host ''
Write-Host '  完成：右键菜单已添加。' -ForegroundColor Green
Write-Host '  现在右键点击 .md 文件，就能看到“用墨读打开”。'
Write-Host ''
Write-Host '  如果想设为默认程序：'
Write-Host '  右键 .md 文件 → 打开方式 → 选择其他应用 → 墨读 → 勾选“始终使用”。'
Write-Host ''
if (-not $Quiet) { Read-Host '按回车键退出' }
