import { sampleFrames } from './sample.js';
import { summarize, toCsv, trackFrames } from './tracker.js';
import { drawFrame, drawTimeline, trackColor } from './render.js';
import { detectFrame, loadDetector, seekVideo, waitForMedia } from './detector.js';

const $ = id => document.getElementById(id);
const video = $('video');
let frames = [], summary, index = 0, sample = true, selected = null, timer, playing = false, busy = false;
let generation = 0, url, duration = 20;

const clock = seconds => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const set = (id, value) => { $(id).textContent = value; };

function stop() {
  playing = false; clearInterval(timer); video.pause();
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
    swatch.className = 'swatch'; swatch.style.background = trackColor(object, sample);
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
  drawFrame($('canvas'), { frames, index, sample, video, trails: $('trails').checked, boxes: $('boxes').checked, selected });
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

function loadSample() {
  generation++; stop(); clearVideo(); busy = false; sample = true; duration = 20;
  $('file').value = ''; $('videoStatus').hidden = true;
  set('sourceTitle', 'Training drill · synthetic tracking sample');
  set('sourceDescription', 'Explore a deterministic, 20-second animation with eight players and a ball.');
  set('mode', 'SAMPLE DATA'); set('stageLabel', 'TRACKING SAMPLE'); set('sessionState', 'READY');
  set('viewerSubtitle', 'Simulated overhead pitch'); set('speedLabel', '4 samples/s');
  initialize(trackFrames(sampleFrames()), 24);
}

function setStatus(message, cancel = false) {
  const overlay = $('videoStatus'); overlay.hidden = false; overlay.textContent = message;
  if (cancel) {
    const button = document.createElement('button'); button.className = 'secondary'; button.textContent = 'Cancel analysis'; button.onclick = loadSample; overlay.append(button);
  }
}

async function analyze(file) {
  if (!file) return;
  const token = ++generation; stop(); clearVideo(); sample = false; busy = true; duration = 0;
  url = URL.createObjectURL(file);
  const analysisVideo = document.createElement('video'); analysisVideo.muted = true; analysisVideo.preload = 'auto';
  set('sourceTitle', file.name); set('sourceDescription', 'Local clip · model weights download on first use; video frames stay in this browser.');
  set('mode', 'LOCAL VIDEO'); set('sessionState', 'ANALYZING'); set('stageLabel', 'DETECTION'); set('viewerSubtitle', 'Player and sports ball detection'); set('speedLabel', '2 samples/s');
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
    initialize(trackFrames(data)); video.currentTime = 0;
  } catch (error) {
    if (token !== generation) return;
    busy = false; clearVideo(); set('sessionState', 'ERROR'); setStatus(error.message || 'Video analysis failed. Try another clip.');
    set('sourceDescription', 'Analysis failed. Import another clip or reset the sample.');
  } finally {
    analysisVideo.removeAttribute('src'); analysisVideo.load();
    $('file').value = '';
  }
}

function frameAtTime(time) {
  return Math.max(0, frames.findLastIndex(frame => frame.time <= time + .03));
}

$('sample').addEventListener('click', loadSample);
$('file').addEventListener('change', event => analyze(event.target.files[0]));
$('trails').addEventListener('change', render); $('boxes').addEventListener('change', render);
$('clearSelection').addEventListener('click', () => { selected = null; render(); });
$('scrub').addEventListener('input', () => {
  stop(); index = Number($('scrub').value); if (!sample && frames[index]) video.currentTime = frames[index].time; render();
});
video.addEventListener('timeupdate', () => { if (!sample && playing && !busy) { const next = frameAtTime(video.currentTime); if (next !== index) { index = next; render(); } } });
video.addEventListener('loadedmetadata', () => { if (!sample && !busy) render(); });
video.addEventListener('ended', stop);
$('play').addEventListener('click', async () => {
  if (playing) { stop(); return; }
  if (!frames.length) return;
  if (index >= frames.length - 1) { index = 0; if (!sample) video.currentTime = 0; render(); }
  playing = true; set('play', 'Ⅱ'); $('play').setAttribute('aria-label', 'Pause');
  if (sample) timer = setInterval(() => { if (index + 1 >= frames.length) { stop(); return; } index++; render(); }, 250);
  else try { await video.play(); } catch { stop(); setStatus('Video playback failed. Try scrubbing the timeline.'); }
});
$('timeline').addEventListener('click', event => {
  if (!frames.length) return;
  const rect = event.currentTarget.getBoundingClientRect();
  $('scrub').value = String(Math.max(0, Math.min(frames.length - 1, Math.floor((event.clientX - rect.left) / rect.width * frames.length))));
  $('scrub').dispatchEvent(new Event('input'));
});
$('export').addEventListener('click', () => {
  const blob = new Blob([toCsv(frames)], { type: 'text/csv;charset=utf-8' });
  const href = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = href; a.download = `touchline-${sample ? 'sample' : 'video'}-tracks.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(href), 1000);
});
loadSample();
