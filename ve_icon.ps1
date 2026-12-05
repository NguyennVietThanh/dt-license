# Ve icon cho app Tao License tren iPhone (icon-180.png, icon-192.png, icon-512.png).
# Chay 1 lan truoc khi dang len GitHub:
#   powershell -ExecutionPolicy Bypass -File .\ve_icon.ps1
# Icon iPhone phai DAY KIN nen (iPhone tu bo goc, nen trong suot bi to den).
# Cung hinh chia khoa vang tren nen xanh tham nhu TaoLicense.exe (tao-license\make-icon.ps1).

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$colBack = [System.Drawing.Color]::FromArgb(255, 23, 37, 62)
$colKey = [System.Drawing.Color]::FromArgb(255, 232, 178, 58)

function New-IconPng([int]$Size, [string]$Path) {
    $s = [single]$Size
    $bmp = New-Object System.Drawing.Bitmap -ArgumentList $Size, $Size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    try {
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $g.Clear($colBack)
        $brush = New-Object System.Drawing.SolidBrush -ArgumentList $colKey
        $pen = New-Object System.Drawing.Pen -ArgumentList $colKey, ($s * 0.09)
        try {
            $r = $s * 0.15; $cx = $s * 0.34; $cy = $s * 0.50
            $g.DrawEllipse($pen, ($cx - $r), ($cy - $r), ($r * 2), ($r * 2))
            $h = $s * 0.09
            $left = $cx + $r + ($s * 0.03); $right = $s * 0.80
            $g.FillRectangle($brush, $left, ($cy - $h / 2), ($right - $left), $h)
            $tw = $s * 0.07; $th = $s * 0.14
            $g.FillRectangle($brush, ($right - $tw * 3.4), ($cy + $h / 2), $tw, $th)
            $g.FillRectangle($brush, ($right - $tw), ($cy + $h / 2), $tw, $th)
        } finally {
            $brush.Dispose(); $pen.Dispose()
        }
    } finally {
        $g.Dispose()
    }
    try { $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png) } finally { $bmp.Dispose() }
    Write-Host "Da ve $Path"
}

foreach ($size in @(180, 192, 512)) {
    New-IconPng $size (Join-Path $PSScriptRoot "icon-$size.png")
}
