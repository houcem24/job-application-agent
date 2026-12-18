param(
    [Parameter(Mandatory=$true)][string]$Name,
    [string]$Username,
    [string]$Url,
    [string]$Note,
    [string]$Value
)
# Adds or replaces one secret in secrets.json (Windows DPAPI, current user only).
# Without -Value the secret is prompted for (hidden input).
$path = Join-Path $PSScriptRoot 'secrets.json'
$doc = Get-Content -Raw -Encoding UTF8 $path | ConvertFrom-Json
if ($Value) { $ss = ConvertTo-SecureString $Value -AsPlainText -Force }
else { $ss = Read-Host -AsSecureString "Secret for '$Name'" }
$enc = ConvertFrom-SecureString $ss
$entries = @($doc.entries | Where-Object { $_.name -ne $Name })
$old = $doc.entries | Where-Object { $_.name -eq $Name }
$entry = [ordered]@{
    name     = $Name
    username = $(if ($Username) { $Username } elseif ($old) { $old.username } else { '' })
    url      = $(if ($Url) { $Url } elseif ($old) { $old.url } else { '' })
    note     = $(if ($Note) { $Note } elseif ($old) { $old.note } else { '' })
    secret   = $enc
}
$doc.entries = $entries + [pscustomobject]$entry
$doc | ConvertTo-Json -Depth 5 | Out-File -Encoding utf8 $path
Write-Output "Saved secret '$Name'."
