import test from 'node:test';
import assert from 'node:assert/strict';
import { trackFrames, summarize, toCsv } from '../src/tracker.js';
import { sampleFrames } from '../src/sample.js';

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

test('synthetic sample is deterministic and has time-ordered data', () => {
  assert.deepEqual(sampleFrames(), sampleFrames());
  const sample = sampleFrames();
  assert.equal(sample.length, 81);
  assert.equal(sample.at(-1).time, 20);
  assert.ok(sample[0].detections.every(d => d.score === 1));
  assert.ok(summarize(trackFrames(sample)).peakPeople >= 6);
});
