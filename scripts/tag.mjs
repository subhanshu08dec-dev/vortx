// Turns the bare sample songs into ordinary MP3 files, with title, artist, album and cover inside.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const src = readFileSync('web/app.js', 'utf8'), a = src.indexOf('const SAMPLES = '), list = new Function(src.slice(a, src.indexOf('\n];', a) + 3) + 'return SAMPLES')();
for (const [cover, album, artist, genre, year, songs] of list) songs.forEach(([f, title], i) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', `web/songs/${f}.mp3`, '-i', `web/covers/${cover}.jpg`, '-map', '0:a', '-map', '1:v', '-c', 'copy', '-id3v2_version', '3', '-disposition:v', 'attached_pic', ...Object.entries({ title, artist, album, genre, date: year, track: i + 1 }).flatMap(([k, v]) => ['-metadata', `${k}=${v}`]), `tagged/${f}.mp3`]));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', 'web/songs/caravan-of-one.mp3', '-c', 'copy', '-map_metadata', '-1', 'tagged/Some Band - No Tags Here.mp3']);
