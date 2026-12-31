// Where the private inputs live. Defaults suit CODER; block overrides them in block/env.
import os from 'os';
const H=os.homedir(),E=process.env;
export const VAULT=E.RUNDERGROUND_VAULT||H+'/brain/2_Areas/runderground';
export const TRACKS=E.RUNDERGROUND_TRACKS||H+'/OneDrive/Library/running/runderground';
export const PHOTOS=E.RUNDERGROUND_PHOTOS?E.RUNDERGROUND_PHOTOS.split(':'):['Gallery/Camera','Pictures/Uploads','Pictures/Camera Roll','Pictures/Camera'].map(d=>`${H}/OneDrive/${d}`);
export const TRACK_FILE=/^\d{3}_.*gpx$/;
