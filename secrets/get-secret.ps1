param([string]$Name, [switch]$List)
# Decrypts one secret from secrets.json (Windows DPAPI, current user only).
$doc = Get-Content -Raw -Encoding UTF8 (Join-Path $PSScriptRoot 'secrets.json') | ConvertFrom-Json
if ($List) { $doc.entries | Select-Object name, username, url, note | Format-Table -AutoSize; return }
$e = $doc.entries | Where-Object { $_.name -eq $Name }
if (-not $e) { Write-Error "No secret named '$Name'. Use -List to see names."; exit 1 }
$ss = ConvertTo-SecureString $e.secret
[Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($ss))
