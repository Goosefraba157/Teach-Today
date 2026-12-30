// node build.mjs path/to/local-fox.png path/to/preview.html
import {readFileSync, writeFileSync} from 'node:fs';
const [art, out] = process.argv.slice(2);
if (!out) throw Error('Supply a local PNG and an output HTML path outside the checkout.');
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const story = JSON.parse(read('story.json'));
const png = readFileSync(art);
if (png.readUInt32BE(0) !== 0x89504e47) throw Error('Expected PNG artwork');
writeFileSync(out, read('preview.html.in')
  .replace('ART_DATA', png.toString('base64'))
  .replace('STORY_DATA', () => JSON.stringify(story).replaceAll('<','\\u003c')));
