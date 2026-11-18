param([Parameter(Mandatory=$true)][string]$InputPath,[Parameter(Mandatory=$true)][string]$OutputPath)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$sourceImage=[System.Drawing.Image]::FromFile($InputPath)
try {
  $bitmap=New-Object System.Drawing.Bitmap($sourceImage.Width,$sourceImage.Height)
  try {
    $graphics=[System.Drawing.Graphics]::FromImage($bitmap)
    try {
      $graphics.Clear([System.Drawing.Color]::White)
      $graphics.DrawImage($sourceImage,0,0,$bitmap.Width,$bitmap.Height)
    } finally { $graphics.Dispose() }
    $bitmap.Save($OutputPath,[System.Drawing.Imaging.ImageFormat]::Png)
  } finally { $bitmap.Dispose() }
} finally { $sourceImage.Dispose() }
