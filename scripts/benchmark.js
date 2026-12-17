import { trackFrames } from '../src/tracker.js';

// Fixed workload: 24 crossing scenarios, variable offsets/speeds, alternating detector order.
function scenario(seed) {
  const delta = (seed % 6 + 1) * .001, start = .12 + (seed % 4) * .01;
  return Array.from({ length: 24 }, (_, i) => {
    const fraction = i / 23, time = i / 4;
    const a = start + fraction * (1 - 2 * start);
    const b = 1 - start - fraction * (1 - 2 * start);
    const base = { w: .04, h: .08, label: 'person', score: 1 };
    const detections = [{ ...base, x: a, y: .5 - delta, truth: 1 }, { ...base, x: b, y: .5 + delta, truth: 2 }];
    if ((seed + i) % 2) detections.reverse();
    return { time, detections };
  });
}

function evaluate(predict) {
  let correct = 0, total = 0;
  for (let seed = 0; seed < 24; seed++) {
    const tracked = trackFrames(scenario(seed), { predict });
    const original = new Map(tracked[0].objects.map(o => [o.truth, o.id]));
    for (const frame of tracked.slice(1)) for (const object of frame.objects) {
      total++; if (original.get(object.truth) === object.id) correct++;
    }
  }
  return { correct, total, rate: correct / total };
}

console.log('variant\tcorrect\ttotal\tidentity_retention');
const baseline = evaluate(false), candidate = evaluate(true);
for (const [name, result] of [['nearest centroid', baseline], ['velocity-assisted', candidate]]) {
  console.log(`${name}\t${result.correct}\t${result.total}\t${(result.rate * 100).toFixed(2)}%`);
}
console.log(candidate.rate > baseline.rate ? 'Candidate retained for this synthetic workload.' : 'Candidate did not improve this synthetic workload.');
