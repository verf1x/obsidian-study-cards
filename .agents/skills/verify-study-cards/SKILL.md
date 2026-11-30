---
name: verify-study-cards
description: Verify the Study Cards first-use flow in desktop Obsidian by connecting a collection and a single-card note in a clean vault and starting a free check. Capture evidence on the requested commit.
---

# Verify Study Cards

Read [project settings](../../../docs/agents/project-settings.md) for when to run and how the PR records the result. This recipe uses the real Obsidian app on Windows. Use the requested revision in a dedicated worktree and record its exact SHA. For release acceptance, use the published procedure in [docs/release.md](../../../docs/release.md).

## Launch

Confirm the worktree is clean and `git rev-parse HEAD` equals the requested SHA. Use the Node version in `.node-version` and PowerShell 7.4 or later for a process-local `APPDATA`. Change the executable path if Obsidian is installed elsewhere.

```powershell
$port = 9769
if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) { throw 'Choose a free debug port' }
npm ci
if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed' }
npm run build
if ($LASTEXITCODE -ne 0) { throw 'Plugin build failed' }
$run = Join-Path ([IO.Path]::GetTempPath()) "study-cards-verify-$([guid]::NewGuid())"
$vault = Join-Path $run 'vault'
$profile = Join-Path $run 'appdata\obsidian'
$evidence = Join-Path $run 'evidence'
New-Item -ItemType Directory -Path $profile, $evidence -ErrorAction Stop | Out-Null
npm run test-vault -- "$vault"
if ($LASTEXITCODE -ne 0) { throw 'Test vault setup failed' }
Set-Content -LiteralPath (Join-Path $vault '.obsidian\community-plugins.json') -Value '["study-cards"]' -Encoding utf8NoBOM
@{ vaults = @{ '5354554459434152' = @{ path = $vault; open = $true; ts = 1 } } } |
  ConvertTo-Json -Depth 4 -Compress |
  Set-Content -LiteralPath (Join-Path $profile 'obsidian.json') -Encoding utf8NoBOM

# Reuse the installed app update when the base installer is older.
$update = Get-ChildItem -LiteralPath (Join-Path $env:APPDATA 'obsidian') -Filter 'obsidian-*.asar' -File -ErrorAction SilentlyContinue |
  Where-Object { $_.Name -match '^obsidian-\d+\.\d+\.\d+\.asar$' } |
  Sort-Object { [version]($_.Name -replace '^obsidian-|\.asar$') } -Descending |
  Select-Object -First 1
if ($update) { Copy-Item -LiteralPath $update.FullName -Destination $profile }
$appProcess = Start-Process -FilePath 'C:\Program Files\Obsidian\Obsidian.exe' -ArgumentList @(
  "--remote-debugging-port=$port", "--user-data-dir=`"$profile`""
) -Environment @{ APPDATA = (Split-Path -Parent $profile) } -WindowStyle Hidden -PassThru -ErrorAction Stop
[pscustomobject]@{ Run = $run; Vault = $vault; Evidence = $evidence; Pid = $appProcess.Id; Port = $port }
```

Keep the run path and process ID for cleanup.

## Doctor

Before interacting with Obsidian, check that `Get-NetTCPConnection -LocalPort $port -State Listen` reports only the launched PID and a loopback address. Check that the renderer's `app.vault.adapter.getBasePath()` equals `$vault`. Use the bundled CDP helper to check the vault and inspect the window title and plugin readiness from the terminal:

```powershell
$cdp = '.agents/skills/verify-study-cards/scripts/obsidian-cdp.mjs'
node $cdp $port "$vault" evaluate '({ title: document.title, loaded: Boolean(app.plugins.plugins["study-cards"]) })'
```

Once the vault identity is verified, accept **Trust author and enable plugins** if prompted. If needed, enable Study Cards under **Settings → Community plugins** in that vault. Check that the plugin is loaded and that the installed `main.js`, `manifest.json`, and `styles.css` match the build's SHA-256 hashes. Ready means the command palette offers **Open Study Cards** (or **Открыть Study Cards**) in that window. Report a setup blocker if readiness cannot be established.

## Drive

Use the isolated window or its verified CDP target. To open the pane over CDP, evaluate the same registered command as the palette: `app.commands.executeCommandById("study-cards:open-study-cards")`. Use the visible controls and record what happens after each action. The helper's `evaluate` action accepts a JavaScript expression. Inspect the rendered DOM for labels and use the corresponding controls for actions.

1. Open Study Cards from the command palette. Confirm the first-use panel offers **Connect notes** and shows both Markdown examples. Capture the panel before connecting.
2. Choose **Connect notes**. In the note list, select **HTTP — 100 вопросов** (its saved format is H2) and **Энтропия источника** (choose **Whole note** / **Вся заметка**). Name the section **First-use verification**. Confirm the selection shows 101 cards and capture the form. Select **Create and connect** / **Создать и подключить**. Verify and capture the section and 101 cards in **Cards** / **Карточки**.
3. In **Practice** / **Практика**, choose **Test yourself** / **Проверить себя** and **Start free check** / **Начать проверку**. Verify a visible first question and **Show answer** / **Показать ответ**. Capture that state.

## Evidence

Save the captures beside the report in `$evidence`. From the terminal, use `node $cdp $port "$vault" capture (Join-Path $evidence 'first-use.png')` and choose a distinct filename for each capture. Before cleanup, read `Study Cards/data.json` from the test vault. Check the source paths in `data.sections` and match `data.freeSession.sectionId` to the new section. Record the relevant counts and names in the report. Inspect the files without changing study state.

## Report

Write `$evidence/report.md` with the commit SHA, OS, Obsidian version and overall verdict. Use one row per scenario with the action, expected result, actual observation, verdict and relative evidence link. Use `PASS` for confirmed behavior, `PASS+NOTES` for confirmed behavior with caveats, `FAIL` for incorrect behavior and `BLOCKED` for a check that could not run. Report the independent learner walkthrough from #44 separately if it was part of the request.

## Cleanup

Close only the Obsidian window started for this run, or close it through its verified debugging endpoint. If it is unresponsive, stop the process object returned by the launch. Confirm the process and its debug listener have stopped. Resolve the paths before removing the test vault and isolated `appdata` directory. Both must be direct children of this run's temporary directory. Keep `evidence/` and confirm the report and captures still exist.
