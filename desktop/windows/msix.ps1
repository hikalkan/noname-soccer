# Package the entire Electron folder for the existing Microsoft Store product.
param(
    [Parameter(Mandatory)][string]$Folder,
    [Parameter(Mandatory)][ValidatePattern('^\d+\.\d+\.\d+$')][string]$Version
)
$ErrorActionPreference = 'Stop'
$source = (Resolve-Path -LiteralPath $Folder).Path
$out = Split-Path -Parent $source
$kits = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows Kits\Installed Roots').KitsRoot10
$tool = Get-ChildItem -LiteralPath (Join-Path $kits 'bin') -Recurse -Filter makeappx.exe |
    Where-Object { $_.Directory.Name -eq 'x64' -and $_.Directory.Parent.Name -match '^\d+\.\d+\.\d+\.\d+$' } |
    Sort-Object { [version]$_.Directory.Parent.Name } -Descending | Select-Object -First 1
if (!$tool) { throw 'Install Windows SDK with the MSIX packaging tools.' }
foreach ($part in 'NonameSoccer.exe', 'resources\app.asar', 'icudtl.dat', 'locales\tr.pak', 'locales\en-US.pak', 'ffmpeg.dll') {
    if (!(Test-Path -LiteralPath (Join-Path $source $part) -PathType Leaf)) { throw "Missing $part" }
}
$package = Join-Path $out "NonameSoccer_$Version.0_x64.msix"
$stage = Join-Path $out ('msix-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage | Out-Null
try {
    Get-ChildItem -LiteralPath $source -Force | Copy-Item -Destination $stage -Recurse
    Copy-Item -LiteralPath (Join-Path $out 'StoreAssets') -Destination (Join-Path $stage 'Assets') -Recurse
    $manifest = [xml](Get-Content -LiteralPath (Join-Path $PSScriptRoot 'AppxManifest.xml') -Raw)
    $manifest.Package.Identity.Version = "$Version.0"
    $manifest.Save((Join-Path $stage 'AppxManifest.xml'))
    & $tool.FullName pack /o /d $stage /p $package
    if ($LASTEXITCODE) { throw 'MSIX validation or packaging failed' }
    Write-Output "Store upload (unsigned): $package"
} finally {
    $actual = (Resolve-Path -LiteralPath $stage).Path
    if ((Split-Path -Parent $actual) -eq $out -and (Split-Path -Leaf $actual) -match '^msix-[0-9a-f]{32}$') {
        Remove-Item -LiteralPath $actual -Recurse -Force
    }
}
