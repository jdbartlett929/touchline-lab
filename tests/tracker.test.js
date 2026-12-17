import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFrames, summarize, toCsv } from '../src/tracker.js';
import { readFileSync } from 'node:fs';
import { trackMatch, sampleIndex } from '../src/match.js';

const player = (x, y, score = .9) => ({ x, y, w: .04, h: .1, label: 'person', score });

test('retains IDs when detector ordering changes and tracks cross', () => {
  const frames = [
    { time: 0, detections: [player(.2, .5), player(.8, .5)] },
    { time: 1, detections: [player(.65, .5), player(.35, .5)] },
    { time: 2, detections: [player(.5, .5), player(.5, .5)] },
    { time: 3, detections: [player(.65, .5), player(.35, .5)] },
  ];
  const result = trackFrames(frames, { maxDistance: .3 });
  assert.equal(result[3].objects[0].id, 1);
  assert.equal(result[3].objects[1].id, 2);
});

test('maintains a track through one missed frame but expires long gaps', () => {
  const frames = [
    { time: 0, detections: [player(.2, .5)] },
    { time: .5, detections: [] },
    { time: 1, detections: [player(.25, .5)] },
    { time: 4, detections: [player(.25, .5)] },
  ];
  const result = trackFrames(frames);
  assert.equal(result[2].objects[0].id, 1);
  assert.equal(result[3].objects[0].id, 2);
});

test('cannot match a sports ball to a person and filters weak detections', () => {
  const result = trackFrames([
    { time: 0, detections: [player(.2, .5), player(.8, .7, .1)] },
    { time: 1, detections: [{ ...player(.2, .5), label: 'sports ball' }] },
  ]);
  assert.equal(result[0].objects.length, 1);
  assert.equal(result[1].objects[0].id, 2);
});

test('derives normalized distance and writes numeric CSV', () => {
  const frames = trackFrames([
    { time: 0, detections: [player(.2, .5)] },
    { time: 1, detections: [player(.3, .5)] },
  ]);
  const result = summarize(frames);
  assert.equal(result.tracks.length, 1);
  assert.equal(result.peakPeople, 1);
  assert.ok(Math.abs(result.tracks[0].distance - .1) < 1e-9);
  assert.equal(toCsv(frames).split('\n').length, 3);
  assert.match(toCsv(frames), /time_sec,track_id,class/);
});

for (const name of ['attack', 'freekick']) {
  test(name + ' has timed detections paired with an MP4', () => {
    const media = new URL('../media/' + name, import.meta.url);
    assert.equal(readFileSync(new URL(media + '.mp4')).toString('ascii', 4, 8), 'ftyp');
    const raw = JSON.parse(readFileSync(new URL(media + '.json')));
    const frames = trackMatch(raw);
    assert.equal(frames.length, 120);
    assert.ok(frames.some(f => f.objects.some(o => o.label === 'sports ball')));
    assert.ok(summarize(frames).peakPeople >= 5);
    for (const [i, frame] of frames.entries()) {
      assert.ok(Math.abs(frame.time - i / 15) < .00001);
      assert.equal(sampleIndex(frames, frame.time), i);
      assert.ok(frame.objects.filter(o => o.label === 'sports ball').length <= 1);
      assert.ok(frame.objects.every(o => o.score > 0 && o.score <= 1));
    }
    assert.equal(sampleIndex(frames, 8), 119);
    assert.equal(sampleIndex(frames, .065), 1);
  });
}
