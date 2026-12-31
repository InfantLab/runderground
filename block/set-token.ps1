# Ask for the CapRover app token, store it on block (readable only by caddy), then start the updates.
$token = (Read-Host -MaskInput 'Paste the runderground app token from CapRover, then press Enter').Trim()
if (-not $token) { Write-Host 'Nothing pasted, nothing changed.'; return }
"CAPROVER_APP_TOKEN=$token" | ssh block "bash -c 'umask 077; mkdir -p ~/.config/runderground; tr -d ""\r"" > ~/.config/runderground/env'"
if ($LASTEXITCODE) { Write-Host 'Could not reach block. Nothing stored.'; return }
Write-Host 'Stored. Publishing now, which takes a minute or two...'
ssh block "bash -c 'systemctl --user daemon-reload; systemctl --user enable --now runderground-update.timer; systemctl --user start runderground-update.service; journalctl --user -u runderground-update -n 8 --no-pager -o cat'"
