#requires -Version 5.0
param([switch]$Quiet)

$ErrorActionPreference = 'Continue'

$paths = @(
    'Software\Classes\SystemFileAssociations\.md\shell\MoDu',
    'Software\Classes\SystemFileAssociations\.markdown\shell\MoDu',
    'Software\Classes\SystemFileAssociations\.mdown\shell\MoDu',
    'Software\Classes\SystemFileAssociations\.mkd\shell\MoDu',
    'Software\Classes\MoDu.md',
    'Software\Classes\Applications\墨读.exe'
)

foreach ($path in $paths) {
    try {
        [Microsoft.Win32.Registry]::CurrentUser.DeleteSubKeyTree($path, $false)
    }
    catch { }
}

foreach ($ext in @('.md', '.markdown', '.mkd')) {
    try {
        $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey("Software\Classes\$ext\OpenWithProgids", $true)
        if ($key) {
            $key.DeleteValue('MoDu.md', $false)
            $key.Close()
        }
    }
    catch { }
}

Write-Host ''
Write-Host '  已移除墨读的右键菜单和“打开方式”登记。' -ForegroundColor Green
Write-Host '  如果之前把墨读设为了 .md 的默认程序，请在 Windows 设置中改回其他应用。'
Write-Host ''
if (-not $Quiet) { Read-Host '按回车键退出' }
