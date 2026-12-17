$ErrorActionPreference = 'Stop'

foreach ($command in @('pi', 'npm', 'npx', 'node')) {
    if (-not (Get-Command $command -ErrorAction SilentlyContinue)) {
        throw "Required command missing: $command"
    }
}
if ($env:PI_CODING_AGENT_DIR) {
    throw 'Unset PI_CODING_AGENT_DIR; this installer targets ~/.pi/agent.'
}

$source = Join-Path $PSScriptRoot 'pi/.pi/agent'
$target = Join-Path $HOME '.pi/agent'
# pi-lsp 0.1.7 does not fall back to USERPROFILE on Windows.
$lspAgentDir = $env:PI_AGENT_DIR
if (-not $lspAgentDir -and $env:HOME) {
    $lspAgentDir = Join-Path $env:HOME '.pi/agent'
}
if (-not $lspAgentDir -or [System.IO.Path]::GetFullPath($lspAgentDir) -ne [System.IO.Path]::GetFullPath($target)) {
    throw 'pi-lsp requires PI_AGENT_DIR pointing to ~/.pi/agent (or HOME matching your profile). See README.md Windows setup; restart your terminal afterward.'
}
$files = @('settings.json', 'models.json', 'APPEND_SYSTEM.md', 'mcp.json', 'active-memory.json', 'lsp.json') | ForEach-Object {
    Get-Item -LiteralPath (Join-Path $source $_)
}
$prompts = @('lplan.md', 'grill-with-me.md', 'grill-with-docs.md') | ForEach-Object {
    Get-Item -LiteralPath (Join-Path $source "prompts/$_")
}
$promptTarget = Join-Path $target 'prompts'

# Check every destination before copying anything.
foreach ($directory in @((Join-Path $HOME '.pi'), $target, $promptTarget)) {
    if ((Test-Path -LiteralPath $directory) -and -not (Test-Path -LiteralPath $directory -PathType Container)) {
        throw "Not a directory: $directory"
    }
}
foreach ($entry in @($files | ForEach-Object { @{ file = $_; dir = $target } }) + @($prompts | ForEach-Object { @{ file = $_; dir = $promptTarget } })) {
    $destination = Join-Path $entry.dir $entry.file.Name
    if (Test-Path -LiteralPath $destination) {
        throw "Config already exists: $destination. Back it up and move it aside first."
    }
}

New-Item -ItemType Directory -Path $promptTarget -Force | Out-Null
foreach ($file in $files) {
    [System.IO.File]::Copy($file.FullName, (Join-Path $target $file.Name), $false)
}
foreach ($file in $prompts) {
    [System.IO.File]::Copy($file.FullName, (Join-Path $promptTarget $file.Name), $false)
}

Push-Location $HOME
try {
    & pi update --extensions
    if ($LASTEXITCODE -ne 0) {
        throw "Plugin installation failed (exit $LASTEXITCODE). Configs remain installed; retry: pi update --extensions"
    }
    & npm install --prefix (Join-Path $target 'lsp-servers') --no-save --package-lock=false --ignore-scripts basedpyright yaml-language-server vscode-langservers-extracted
    if ($LASTEXITCODE -ne 0) {
        throw "LSP server installation failed (exit $LASTEXITCODE). Configs remain installed; see README.md for retry command."
    }
    & npx --yes skills add mattpocock/skills --global --agent pi --skill grill-me --skill grill-with-docs --skill grilling --skill domain-modeling --yes
    if ($LASTEXITCODE -ne 0) {
        throw "Grilling skills installation failed (exit $LASTEXITCODE). Retry after checking network."
    }
    & npx --yes skills add lucasmeijer/lucas-skills --global --agent pi --skill lplan --yes
    if ($LASTEXITCODE -ne 0) {
        throw "lplan installation failed (exit $LASTEXITCODE). Retry after checking network."
    }
    & node (Join-Path $PSScriptRoot 'scripts/finalize-skills.mjs')
    if ($LASTEXITCODE -ne 0) {
        throw "Skill finalization failed (exit $LASTEXITCODE). Review script output."
    }
} finally {
    Pop-Location
}
Write-Host 'Installed. Run pi, then /login. Memory embeddings need OPENROUTER_API_KEY.'
