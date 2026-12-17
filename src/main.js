import { trackMatch, sampleIndex } from './match.js';
import { summarize, toCsv, trackFrames } from './tracker.js';
import { drawFrame, drawTimeline, trackColor } from './render.js';
import { detectFrame, loadDetector, seekVideo, waitForMedia } from './detector.js';

const $ = id => document.getElementById(id);
const video = $('video');
let frames = [], summary, index = 0, clip, selected = null, timer, playing = false, busy = false;
let generation = 0, url, duration = 0;

const clock = seconds => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const set = (id, value) => { $(id).textContent = value; };

function stop() {
  playing = false;
  if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(timer);
  else cancelAnimationFrame(timer);
  video.pause();
  set('play', '▶'); $('play').setAttribute('aria-label', 'Play');
}

function clearVideo() {
  video.removeAttribute('src'); video.load(); video.hidden = true;
  if (url) URL.revokeObjectURL(url);
  url = undefined;
}

function renderRows(objects) {
  const tbody = $('trackRows'); tbody.replaceChildren();
  for (const object of [...objects].sort((a, b) => a.id - b.id)) {
    const tr = document.createElement('tr');
    tr.classList.toggle('selected', selected === object.id);
    const idCell = document.createElement('td'), button = document.createElement('button'), swatch = document.createElement('i');
    swatch.className = 'swatch'; swatch.style.background = trackColor(object);
    button.append(swatch, document.createTextNode(`T-${String(object.id).padStart(2, '0')}`));
    button.setAttribute('aria-pressed', String(selected === object.id));
    button.setAttribute('aria-label', `Select track ${object.id}`);
    button.addEventListener('click', () => {
      selected = selected === object.id ? null : object.id; render();
      tbody.querySelector(`[aria-label="Select track ${object.id}"]`)?.focus();
    });
    idCell.append(button); tr.append(idCell);
    const classCell = document.createElement('td'); classCell.textContent = object.label === 'person' ? 'Person' : 'Ball';
    const moveCell = document.createElement('td'); const track = summary.tracks.find(t => t.id === object.id);
    moveCell.textContent = `${(track.distance * 100).toFixed(1)}%`;
    tr.append(classCell, moveCell); tbody.append(tr);
  }
  if (!objects.length) { const row = tbody.insertRow(); const cell = row.insertCell(); cell.colSpan = 3; cell.textContent = 'No detected tracks at this frame'; cell.style.color = '#9caeb9'; }
}

function render() {
  const current = frames[index];
  const objects = current?.objects ?? [];
  set('visible', objects.filter(d => d.label === 'person').length);
  set('time', `${clock(current?.time ?? 0)} / ${clock(duration)}`);
  set('frameLabel', `FRAME ${String(current ? index + 1 : 0).padStart(3, '0')} / ${String(frames.length).padStart(3, '0')}`);
  $('scrub').value = String(index);
  renderRows(objects);
  drawFrame($('canvas'), { frames, index, video, trails: $('trails').checked, boxes: $('boxes').checked, selected });
  drawTimeline($('timeline'), frames, index);
}

function initialize(data, start = 0) {
  frames = data; summary = summarize(frames); selected = null; index = Math.min(start, frames.length - 1); index = Math.max(0, index);
  set('sessionMeta', `${duration.toFixed(1)} s · ${frames.length} samples`);
  set('peak', summary.peakPeople); set('balls', summary.tracks.filter(t => t.label === 'sports ball').length);
  set('observations', summary.detections.toLocaleString()); set('exportRows', `${summary.detections.toLocaleString()} rows available`);
  $('scrub').max = String(Math.max(0, frames.length - 1));
  [...$('timelineTicks').children].forEach((tick, i) => { tick.textContent = clock(duration * i / 4); });
  for (const id of ['play', 'scrub', 'export']) $(id).disabled = busy || !data.length;
  render();
}

function beginSession(name) {
  generation++;
  stop();
  clearVideo();
  busy = true;
  duration = 0;
  clip = name;
  for (const id of ['attack', 'freekick']) {
    $(id).setAttribute('aria-pressed', String(name === id));
  }
  $('credit').hidden = !name;
  $('file').value = '';
  initialize([]);
  return generation;
}

async function loadMatch(name) {
  const token = beginSession(name);
  set('sourceTitle', 'Orange County SC vs Oakland Roots');
  set('sourceDescription', 'Match footage by BZFilms · YOLOX-S detections at 15 samples/s');
  set('mode', 'MATCH FILM');
  set('stageLabel', 'TRACKING');
  set('sessionState', 'LOADING');
  set('viewerSubtitle', name === 'attack' ? 'Open play' : 'Free kick');
  setStatus('Loading match footage…');
  try {
    // A local blob supports exact seeking even on static servers without range requests.
    const [film, data] = await Promise.all([
      fetch('./media/' + name + '.mp4'),
      fetch('./media/' + name + '.json'),
    ]);
    if (!film.ok || !data.ok) throw new Error('Match assets unavailable');
    const [blob, samples] = await Promise.all([film.blob(), data.json()]);
    if (token !== generation) return;
    url = URL.createObjectURL(blob);
    const mediaReady = waitForMedia(video, 'loadeddata', 30000);
    video.preload = 'auto';
    video.src = url;
    video.hidden = false;
    await mediaReady;
    if (token !== generation) return;
    duration = video.duration;
    video.playbackRate = Number($('speed').value);
    busy = false;
    $('videoStatus').hidden = true;
    set('sessionState', 'READY');
    initialize(trackMatch(samples));
  } catch {
    if (token !== generation) return;
    busy = false;
    clearVideo();
    set('sessionState', 'ERROR');
    setStatus('Could not load this clip. Select a play above to retry or import a video.');
  }
}

function setStatus(message, cancel = false) {
  const overlay = $('videoStatus'); overlay.hidden = false; overlay.textContent = message;
  if (cancel) {
    const button = document.createElement('button'); button.className = 'secondary'; button.textContent = 'Cancel analysis'; button.onclick = () => loadMatch("attack"); overlay.append(button);
  }
}

async function analyze(file) {
  if (!file) return;
  const token = beginSession(null);
  url = URL.createObjectURL(file);
  const analysisVideo = document.createElement('video'); analysisVideo.muted = true; analysisVideo.preload = 'auto';
  set('sourceTitle', file.name); set('sourceDescription', 'Local clip · model weights download on first use; video frames stay in this browser.');
  set('mode', 'LOCAL VIDEO'); set('sessionState', 'ANALYZING'); set('stageLabel', 'DETECTION'); set('viewerSubtitle', 'Player and sports ball detection');
  initialize([]); setStatus('Preparing the local video…', true);
  try {
    const mediaReady = waitForMedia(analysisVideo, 'loadeddata');
    analysisVideo.src = url;
    await mediaReady;
    if (token !== generation) return;
    duration = analysisVideo.duration;
    if (!Number.isFinite(duration) || duration <= 0 || duration > 60) throw new Error('Select a video between 0 and 60 seconds.');
    video.src = url; video.hidden = false; video.load();
    setStatus('Loading the pretrained COCO-SSD model (first run may take a moment)…', true);
    const model = await loadDetector();
    if (token !== generation) return;
    const data = [];
    const count = Math.max(1, Math.ceil(duration * 2));
    for (let i = 0; i < count; i++) {
      if (token !== generation) return;
      const time = Math.min(i / 2, Math.max(0, duration - .01));
      setStatus(`Analyzing frame ${i + 1} of ${count}…`, true);
      await seekVideo(analysisVideo, time);
      if (token !== generation) return;
      const detections = await detectFrame(model, analysisVideo);
      data.push({ time, detections });
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    if (token !== generation) return;
    busy = false; $('videoStatus').hidden = true; set('sessionState', 'READY');
    set('sourceDescription', 'Local COCO-SSD detections at 2 samples/s · person and sports ball classes.');
    initialize(trackFrames(data));
    video.playbackRate = Number($('speed').value);
    video.currentTime = 0;
  } catch (error) {
    if (token !== generation) return;
    busy = false; clearVideo(); set('sessionState', 'ERROR'); setStatus(error.message || 'Video analysis failed. Try another clip.');
    set('sourceDescription', 'Analysis failed. Import another clip or choose a match clip.');
  } finally {
    analysisVideo.removeAttribute('src'); analysisVideo.load();
  }
}

function scheduleFrame() {
  timer = video.requestVideoFrameCallback
    ? video.requestVideoFrameCallback((_, frame) => followPlayback(frame.mediaTime))
    : requestAnimationFrame(() => followPlayback(video.currentTime));
}

function followPlayback(time) {
  if (!playing || busy) return;
  const next = sampleIndex(frames, time);
  if (index !== next) {
    index = next;
    render();
  }
  scheduleFrame();
}

for (const id of ['attack', 'freekick']) {
  $(id).addEventListener('click', () => loadMatch(id));
}
$('speed').addEventListener('change', () => {
  video.playbackRate = Number($('speed').value);
});
const viewer = document.querySelector('.viewer');
$('expand').hidden = !document.fullscreenEnabled;
$('expand').addEventListener('click', async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await viewer.requestFullscreen();
});
document.addEventListener('fullscreenchange', () => {
  $('expand').setAttribute('aria-label', document.fullscreenElement ? 'Exit full screen' : 'Full screen');
});
$('file').addEventListener('change', event => analyze(event.target.files[0]));
$('trails').addEventListener('change', render); $('boxes').addEventListener('change', render);
$('clearSelection').addEventListener('click', () => { selected = null; render(); });
$('scrub').addEventListener('input', () => {
  stop(); index = Number($('scrub').value); if (frames[index]) video.currentTime = frames[index].time; render();
});
video.addEventListener('loadedmetadata', () => { if (!busy) render(); });
video.addEventListener('ended', () => {
  stop();
  if (frames.length) { index = frames.length - 1; render(); }
});
$('play').addEventListener('click', async () => {
  if (playing) { stop(); return; }
  if (!frames.length) return;
  if (video.ended || index >= frames.length - 1) { index = 0; video.currentTime = 0; render(); }
  playing = true; set('play', 'Ⅱ'); $('play').setAttribute('aria-label', 'Pause');
  const token = generation;
  try {
    await video.play();
    if (token === generation && playing) scheduleFrame();
  } catch {
    if (token === generation && playing) {
      stop();
      setStatus('Video playback failed. Try selecting the clip again.');
    }
  }
});
$('timeline').addEventListener('click', event => {
  if (!frames.length) return;
  const rect = event.currentTarget.getBoundingClientRect();
  $('scrub').value = String(Math.max(0, Math.min(frames.length - 1, Math.floor((event.clientX - rect.left) / rect.width * frames.length))));
  $('scrub').dispatchEvent(new Event('input'));
});
$('export').addEventListener('click', () => {
  const blob = new Blob([toCsv(frames)], { type: 'text/csv;charset=utf-8' });
  const href = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = href; a.download = `touchline-${clip || 'video'}-tracks.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(href), 1000);
});
loadMatch('attack');
