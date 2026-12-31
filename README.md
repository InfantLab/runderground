# Runderground

Running home to Brixton from every station on the London Underground. This repo builds [runderground.onemonkey.org](https://runderground.onemonkey.org): one static page with every run, the Tube lines and the achievement lists.

## The rules

1. Start at a Tube station.
2. Run home to Brixton.
3. Record the route, distance, time and Strava ID.
4. Write the run up with notes, a station fact and photos.
5. Name runs consistently: `#runderground NNN Station Name`, numbered in order.

There are 272 stations, named as TfL names them. The achievements (lines, zones, compass points, parks and so on) are lists of stations; one is complete when every station on its list has been run.

## Files

| File | What it does |
|---|---|
| `build.mjs` | Builds `dist/` from the inputs below |
| `import.mjs` | Adds new OpenTracks runs: track, tracker entry and draft run page |
| `update.mjs`, `block/` | Import, rebuild and publish in one go; the timer that runs it on block |
| `paths.mjs` | Where the private inputs live |
| `photos.mjs`, `review.html` | Match phone photos to runs by time, and pick which to publish |
| `tfl.mjs`, `data/tfl/` | Station and line data from TfL |
| `data/sub-goals.json` | The achievement lists |
| `facts.json` | Station facts for runs whose notes page has none |
| `picks.json` | Photos chosen for each run, main photo first |
| `goals.mjs` | One-off repair (2026-12-23) that derived line, zone and name-based goals from TfL data |
| `template.html`, `site/` | The page, fonts and icons |

## Inputs that are not in this repo

The build reads these from outside the repo, so a clone alone can't rebuild the page. These are the default paths; environment variables in `paths.mjs` override them:

| Input | Path |
|---|---|
| Run tracker | `~/brain/2_Areas/runderground/stats/tube-runs-tracker.md` |
| Run pages | `~/brain/2_Areas/runderground/notes/` |
| GPS tracks, `NNN_YYYY-MM-DD_station-name.gpx` | `~/OneDrive/Library/running/runderground/` |
| Original photos | `~/OneDrive/Gallery/Camera/` and the other folders listed in `photos.mjs` |

The build stops with an error if a run in the tracker has no GPX file, or if a picked photo is missing.

## Build

    npm install
    node build.mjs

## Automatic updates

A timer on block runs `update.mjs` every half hour. It pulls this repo, imports new runs, rebuilds the site and publishes it if anything changed. So a new run, a photo pick pushed to this repo, or a code change all reach the site without anyone publishing by hand.

- A run is imported if OpenTracks named it `#runderground NNN Station` (a dash is fine). Anything recorded after reaching home is cut off.
- A run is held back, with a message to Caspar, if the station isn't recognised or has been run already, or if the track doesn't start at the station and finish at home. To let one through: `node import.mjs <folder holding the file> --force NNN`.
- Distances and times come from the track, and are within about 1% of Strava's.
- New runs go up without photos, and without a station fact until one is added to the run page or `facts.json`.
- It never publishes fewer runs than are already on the site.

`block/fetch-drive.py` copies new files from the Google Drive folder OpenTracks exports to into `~/.local/state/runderground/inbox`. It uses block's existing Google login, read-only. The account and folder are in `~/.config/runderground/drive.env` on block, not here.

Publishing needs an app token, because CapRover logins expire. In CapRover, open the `runderground` app, then Deployment, then Enable App Token. Save it in Bitwarden Secrets Manager as `runderground/caprover-token`, in the project block reads. The job reads it on every publish.

Install on block, from `/home/caddy/projects/runderground`:

    systemctl --user link $PWD/block/runderground-update.service
    systemctl --user enable --now $PWD/block/runderground-update.timer

See what it did: `journalctl --user -u runderground-update`. Try it without publishing: `node update.mjs --dry-run`.

## Photos

`photos.mjs` finds phone photos taken from 10 minutes before to 10 minutes after each run. `PXL_` filenames and GPX times are both UTC, so no clock correction is needed.

- `node photos.mjs list`: how many photos each run has.
- `node photos.mjs review`: review page at http://localhost:8766. Clicks save to `picks.json`.
- `node build.mjs` turns the picks into resized copies without metadata, in the run log and as map pins.

Only picked photos are published. After adding a run: start the review, let Caspar pick, then commit and push `picks.json`; block publishes it.

## Publish by hand

CapRover app `runderground` on `captmonkey` (login: `caprover login`).

    node build.mjs
    tar -cf deploy.tar captain-definition Dockerfile dist
    caprover deploy -n captmonkey -a runderground -t deploy.tar

On Node 26 the caprover CLI crashes without open keyboard input. An agent should append `< <(sleep 150)` to the deploy command (bash).

## Credits

Station and line data: Powered by TfL Open Data. Contains OS data © Crown copyright and database rights 2016 and Geomni UK Map data © and database rights 2019. Fonts: Cabin and Hammersmith One, both under the SIL Open Font License.
