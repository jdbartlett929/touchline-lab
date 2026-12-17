"""Regenerate the match detections with the official YOLOX-S ONNX export."""
import hashlib
import json
import sys
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort

MEDIA = Path(__file__).resolve().parents[1] / 'media'
WEIGHTS = 'c5c2d13e59ae883e6af3b45daea64af4833a4951c92d116ec270d9ddbe998063'


def anchors():
    grids, strides = [], []
    for stride in (8, 16, 32):
        side = 640 // stride
        y, x = np.mgrid[:side, :side]
        grids.append(np.stack([x, y], axis=-1).reshape(-1, 2))
        strides.append(np.full((side * side, 1), stride))
    return np.vstack(grids), np.vstack(strides)


GRID, STRIDE = anchors()


def detect(session, frame):
    # The official export takes raw BGR pixels, padded at bottom to a square.
    image = np.full((640, 640, 3), 114, dtype=np.float32)
    image[:360] = cv2.resize(frame, (640, 360))
    tensor = image.transpose(2, 0, 1)[None]
    output = session.run(None, {session.get_inputs()[0].name: tensor})[0][0]
    centers = (output[:, :2] + GRID) * STRIDE
    sizes = np.exp(output[:, 2:4]) * STRIDE
    corners = np.column_stack([centers - sizes / 2, centers + sizes / 2])
    corners = np.clip(corners / [640, 360, 640, 360], 0, 1)
    boxes = corners.copy()
    boxes[:, 2:] -= boxes[:, :2]
    observations = []
    for category, label, threshold in [(0, 'person', .48), (32, 'sports ball', .25)]:
        scores = output[:, 4] * output[:, 5 + category]
        mask = scores >= threshold
        candidates = boxes[mask]
        confidence = scores[mask]
        indices = cv2.dnn.NMSBoxes(candidates.tolist(), confidence.tolist(), threshold, .45)
        for i in indices:
            x, y, w, h = candidates[i]
            # Ignore small people in the stands and invalid edge boxes.
            if min(w, h) <= 0 or (category == 0 and h < .105):
                continue
            observations.append(dict(label=label, score=round(float(confidence[i]), 4),
                                     x=round(x + w/2, 5), y=round(y + h/2, 5),
                                     w=round(w, 5), h=round(h, 5)))
    return observations


def analyze(session, name):
    video = cv2.VideoCapture(str(MEDIA / f'{name}.mp4'))
    assert video.get(cv2.CAP_PROP_FPS) == 30
    samples = []
    for i in range(240):
        ok, frame = video.read()
        if not ok:
            raise RuntimeError(f'Missing video frame {i}')
        if i % 2 == 0:
            samples.append(dict(time=round(i / 30, 5), detections=detect(session, frame)))
    video.release()
    (MEDIA / f'{name}.json').write_text(json.dumps(samples, separators=(',', ':')) + '\n')
    for label in ('person', 'sports ball'):
        counts = [sum(obj['label'] == label for obj in s['detections']) for s in samples]
        print(name, label, sum(counts), 'observations, peak', max(counts))


if __name__ == '__main__':
    weights = Path(sys.argv[1])
    if hashlib.sha256(weights.read_bytes()).hexdigest() != WEIGHTS:
        raise ValueError('Expected YOLOX-S 0.1.1rc0')
    options = ort.SessionOptions()
    options.intra_op_num_threads = 4
    model = ort.InferenceSession(str(weights), options, providers=['CPUExecutionProvider'])
    for clip in ('attack', 'freekick'):
        analyze(model, clip)
