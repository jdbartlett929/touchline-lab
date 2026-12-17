let modelPromise;

function loadScript(url, check) {
  if (check()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timeout = setTimeout(() => { script.remove(); reject(new Error('Model library download timed out.')); }, 30000);
    script.src = url;
    script.onload = () => { clearTimeout(timeout); resolve(); };
    script.onerror = () => { clearTimeout(timeout); script.remove(); reject(new Error('Could not download detector library. Check your connection.')); };
    document.head.append(script);
  });
}

export function loadDetector() {
  if (!modelPromise) {
    modelPromise = (async () => {
      await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js', () => window.tf);
      await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js', () => window.cocoSsd);
      await window.tf.ready();
      return window.cocoSsd.load({ base: 'lite_mobilenet_v2' });
    })().catch(error => { modelPromise = undefined; throw error; });
  }
  return modelPromise;
}

export async function detectFrame(model, video) {
  const predictions = await model.detect(video, 60, .5);
  return predictions.filter(p => ['person', 'sports ball'].includes(p.class)).map(p => {
    const [x, y, w, h] = p.bbox;
    return { x: (x + w / 2) / video.videoWidth, y: (y + h / 2) / video.videoHeight, w: w / video.videoWidth, h: h / video.videoHeight, score: p.score, label: p.class };
  });
}

export function waitForMedia(element, event, timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    function cleanup() { clearTimeout(timer); element.removeEventListener(event, loaded); element.removeEventListener('error', failed); }
    function loaded() { cleanup(); resolve(); }
    function failed() { cleanup(); reject(new Error('This video could not be decoded by the browser.')); }
    const timer = setTimeout(() => { cleanup(); reject(new Error('Video decoding timed out.')); }, timeoutMs);
    element.addEventListener(event, loaded, { once: true });
    element.addEventListener('error', failed, { once: true });
  });
}

export async function seekVideo(video, time) {
  if (Math.abs(video.currentTime - time) < .001 && video.readyState >= 2) return;
  const pending = waitForMedia(video, 'seeked');
  video.currentTime = time;
  await pending;
}
