# Touchline Lab

Touchline Lab is a sports video analysis workspace that runs entirely in a browser. Import a short clip, detect people and sports balls with a pretrained model, associate boxes between frames, and download a timestamped tracking CSV.

**Live workspace:** [jdbartlett929.github.io/touchline-lab](https://jdbartlett929.github.io/touchline-lab/)

## Run locally

```sh
npm test
npm run benchmark
npm run build
npm run dev
```

Open `http://localhost:4177/`. Node.js 22+ is used for tests and building; the development server uses Python 3. No package installation or credentials are necessary. The sample works without an internet connection after the static files are available. Importing a video requires an initial download of the pinned TensorFlow.js library and COCO-SSD model.

## What you can do

- Replay an original 20-second synthetic tracking sample containing eight virtual players and a ball. The animation is generated data rather than match footage or model output.
- Import an MP4 or WebM clip up to 60 seconds. The browser samples two frames per second and runs the pretrained COCO-SSD Lite MobileNet v2 detector, filtering for people and sports balls at confidence ≥ 0.5.
- Inspect bounding boxes, identity labels and recent movement trails. Select a track to isolate it. Scrub the timeline or play the clip.
- Review the current and peak player counts, ball track count, total observations, and normalized movement per track.
- Export the full session as CSV with one row per detected object, including timestamp, track ID, class, confidence and normalized center/width/height.

## Architecture

```text
Local video → frame sampler → COCO-SSD detector ──┐
                                                 ├→ Tracker → Canvas, metrics, CSV
Original deterministic sample ──────────────────┘
```

`src/detector.js` loads TensorFlow.js on demand and converts detection boxes to normalized image-plane coordinates. `src/tracker.js` associates observations of the same class across frames, using predicted centers from the last observed velocity, a distance gate and track expiration. `src/sample.js` generates a repeatable sample, `src/render.js` draws the tracking overlay and detection timeline, and `src/main.js` manages video import, analysis, play controls and export. User video is read through a browser object URL; no server processes or uploads the frames.

## Reproducible association experiment

The benchmark adapts the baseline/candidate comparison method from [Karpathy's autoresearch](https://github.com/karpathy/autoresearch). Twenty-four deterministic two-player crossing trajectories are held fixed. The metric is the proportion of observations retaining their original synthetic identity across subsequent frames. The only variant is whether association uses predicted velocity or the previous centroid.

| Association method | Retained identities | Retention |
|---|---:|---:|
| Previous centroid (baseline) | 528 / 1,104 | 47.83% |
| Velocity-assisted (retained) | 1,104 / 1,104 | 100.00% |

Reproduce these results with `npm run benchmark`. These are association results on a small synthetic dataset and do not measure object-detection accuracy on sports footage.

## Constraints

The detector was pretrained for generic COCO object classes. Small balls, fast motion, obstructed people and crowded scenes can cause missed detections. Track IDs are temporary and can change after occlusion or camera cuts. A single camera view has no calibrated field geometry. The reported movement value sums consecutive detections in normalized image coordinates, scaling by 100; it may exceed 100%, and camera movement affects it. The app does not estimate real field distance, speed, possession or player identity.

The public deployment uses static GitHub Pages. Inference runs on the visitor's device, so analysis time depends on the browser and hardware. The model files are loaded from public TensorFlow.js distribution servers and no paid API is required.

## References

- [COCO-SSD model documentation](https://github.com/tensorflow/tfjs-models/tree/master/coco-ssd)
- [TensorFlow.js](https://www.tensorflow.org/js)
- [Autoresearch](https://github.com/karpathy/autoresearch)
