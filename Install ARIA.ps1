$ErrorActionPreference = 'Stop'
$python = (Get-Command python.exe).Source
$pythonw = Join-Path (Split-Path $python) 'pythonw.exe'
$launcher = Join-Path $PSScriptRoot 'launch.py'
$icon = Join-Path $PSScriptRoot 'public\aria-mark.ico'
foreach ($required in @($pythonw, $launcher, $icon, (Join-Path $PSScriptRoot 'dist\index.html'))) {
    if (!(Test-Path -LiteralPath $required)) { throw "Missing file: $required" }
}
$shell = New-Object -ComObject WScript.Shell
foreach ($folder in @('DesktopDirectory','Programs')) {
    $path = Join-Path ([Environment]::GetFolderPath($folder)) 'ARIA.lnk'
    $link = $shell.CreateShortcut($path)
    if ((Test-Path -LiteralPath $path) -and $link.Description -ne 'ARIA Personal Audio') {
        throw "An unrelated shortcut already exists at $path"
    }
    $link.TargetPath = $pythonw
    $link.Arguments = '"' + $launcher + '"'
    $link.WorkingDirectory = $PSScriptRoot
    $link.IconLocation = "$icon,0"
    $link.Description = 'ARIA Personal Audio'
    $link.Save()
    $check = $shell.CreateShortcut($path)
    if ($check.TargetPath -ne $pythonw -or $check.Arguments -ne $link.Arguments) {
        throw "Could not verify $path"
    }
    Write-Output $path
}
