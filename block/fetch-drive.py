#!/usr/bin/env python3
"""Copy new OpenTracks files from the Runderground folder in Google Drive into $INBOX. Read-only on Drive.

Uses block's existing gog login. DRIVE_ACCOUNT and DRIVE_FOLDER come from ~/.config/runderground/drive.env, which is not in this repo.
"""
import json, os, subprocess, sys

GOG = "/home/linuxbrew/.linuxbrew/bin/gog"
inbox = os.environ["INBOX"]
conf = dict(l.strip().split("=", 1) for l in open(os.path.expanduser("~/.config/runderground/drive.env")) if "=" in l)


def run(cmd, env=None):
    p = subprocess.run(cmd, capture_output=True, text=True, env=env, timeout=120)
    if p.returncode:
        sys.exit(f"Error: Google Drive: {cmd[0].rsplit('/', 1)[-1]} failed: {p.stderr.strip()[-300:]}")
    return p.stdout


env = {**os.environ, "GOG_KEYRING_PASSWORD": run(["/home/caddy/assistant/bin/secret", "openclaw/gog/keyring-password"]).strip()}
gog = [GOG, "drive", "--readonly", "--no-input", "--account", conf["DRIVE_ACCOUNT"]]
for f in json.loads(run(gog + ["ls", "--parent", conf["DRIVE_FOLDER"], "--max", "100", "--json"], env))["files"]:
    name = f["name"].replace("/", "_")
    if "#runderground" not in name.lower() or not name.lower().endswith(".gpx"):
        continue
    dest = os.path.join(inbox, name)
    if os.path.exists(dest) and os.path.getsize(dest) == int(f["size"]):
        continue
    part = os.path.join(inbox, f["id"] + ".part")
    run(gog + ["download", f["id"], "--out", part], env)
    if os.path.getsize(part) != int(f["size"]):
        sys.exit(f"Error: Google Drive: {name} did not download fully")
    os.replace(part, dest)
    print("fetched", name)
