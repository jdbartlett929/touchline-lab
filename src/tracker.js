const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Coordinates are normalized image-plane box centers, never physical field positions. */
export function trackFrames(frames, { maxDistance = .16, maxGap = 1.25, confidence = .5, predict = true } = {}) {
  const active = new Map();
  let nextId = 1;
  return frames.map(({ time, detections }) => {
    for (const [id, track] of active) {
      if (time - track.time > maxGap) active.delete(id);
    }
    const objects = detections.filter(d => d.score >= confidence && ['person', 'sports ball'].includes(d.label));
    const candidates = [];
    for (const [id, track] of active) {
      const elapsed = time - track.time;
      const center = predict ? { x: track.x + track.vx * elapsed, y: track.y + track.vy * elapsed } : track;
      objects.forEach((object, index) => {
        const cost = distance(center, object);
        if (object.label === track.label && cost <= maxDistance) candidates.push({ id, index, cost });
      });
    }
    candidates.sort((a, b) => a.cost - b.cost || a.id - b.id || a.index - b.index);
    const assigned = new Set();
    const ids = new Map();
    for (const { id, index } of candidates) {
      if (assigned.has(id) || ids.has(index)) continue;
      assigned.add(id);
      ids.set(index, id);
    }
    return {
      time,
      objects: objects.map((object, index) => {
        const id = ids.get(index) ?? nextId++;
        const last = active.get(id);
        const elapsed = last ? time - last.time : 0;
        active.set(id, {
          ...object, time,
          vx: elapsed > 0 ? (object.x - last.x) / elapsed : 0,
          vy: elapsed > 0 ? (object.y - last.y) / elapsed : 0,
        });
        return { ...object, id };
      }),
    };
  });
}

export function summarize(frames) {
  const tracks = new Map();
  let peakPeople = 0;
  let detections = 0;
  for (const [frameIndex, frame] of frames.entries()) {
    peakPeople = Math.max(peakPeople, frame.objects.filter(d => d.label === 'person').length);
    detections += frame.objects.length;
    for (const object of frame.objects) {
      const track = tracks.get(object.id) ?? { id: object.id, label: object.label, distance: 0, points: [], confidence: 0 };
      const prior = track.points.at(-1);
      // A missed detection is an unknown interval; only accumulate consecutive observations.
      if (prior?.frameIndex === frameIndex - 1) track.distance += distance(prior, object);
      track.points.push({ x: object.x, y: object.y, time: frame.time, frameIndex });
      track.confidence += object.score;
      tracks.set(object.id, track);
    }
  }
  return { peakPeople, detections, tracks: [...tracks.values()].map(track => ({ ...track, confidence: track.confidence / track.points.length })) };
}

export function toCsv(frames) {
  return ['time_sec,track_id,class,confidence,center_x,center_y,width,height', ...frames.flatMap(({ time, objects }) => objects.map(o => [time.toFixed(3), o.id, o.label, o.score.toFixed(4), o.x.toFixed(5), o.y.toFixed(5), o.w.toFixed(5), o.h.toFixed(5)].join(',')))].join('\n');
}
