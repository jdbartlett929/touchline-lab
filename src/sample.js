const clamp = value => Math.max(.05, Math.min(.95, value));

export function sampleFrames() {
  const formations = [
    [.18, .28, .042, .06, 0], [.21, .71, .046, .04, 1.1],
    [.36, .48, .075, .075, 2.2], [.52, .25, .052, .065, 1.8],
    [.62, .74, .084, .04, 2.7], [.78, .48, .07, .07, 3.7],
    [.82, .18, .041, .046, 4.4], [.86, .8, .04, .055, 5.1],
  ];
  return Array.from({ length: 81 }, (_, index) => {
    const time = index / 4;
    const players = formations.map(([x, y, ampX, ampY, phase], truth) => ({
      x: clamp(x + Math.sin(time / 4 + phase) * ampX),
      y: clamp(y + Math.cos(time / 3 + phase) * ampY),
      w: .035, h: .065, label: 'person', score: 1, truth,
    }));
    const ball = { x: .2 + time / 32, y: .5 + Math.sin(time / 3) * .21, w: .017, h: .025, label: 'sports ball', score: 1, truth: 8 };
    // Detector order varies across frames. Truth labels are available only for this simulation.
    const detections = [...players, ball];
    if (index % 2) detections.reverse();
    return { time, detections };
  });
}
