import { trackFrames } from './tracker.js';

export function trackMatch(samples) {
  const frames = samples.map(({ time, detections }) => {
    const people = detections.filter(d => d.label === 'person');
    // A single match ball can be in play. Keep the strongest candidate.
    const ball = detections.filter(d => d.label === 'sports ball' && d.score >= .4)
      .sort((a, b) => b.score - a.score)[0];
    return { time, detections: ball ? [...people, ball] : people };
  });
  return trackFrames(frames, { confidence: .4, maxDistance: .095, maxGap: .21 });
}

export function sampleIndex(frames, time) {
  const before = Math.max(0, frames.findLastIndex(f => f.time <= time));
  const next = frames[before + 1];
  return next && next.time - time < time - frames[before].time ? before + 1 : before;
}
