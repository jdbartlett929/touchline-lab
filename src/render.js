const colors = ['#baff83', '#baff83', '#baff83', '#baff83', '#81d8ef', '#81d8ef', '#81d8ef', '#81d8ef'];
export const trackColor = (object, sample) => object.label === 'sports ball' ? '#e9ed89' : sample ? colors[(object.id - 1) % colors.length] : ['#baff83', '#81d8ef', '#f2af81', '#d0b1f1'][(object.id - 1) % 4];

function pitch(ctx, w, h) {
  ctx.fillStyle = '#132c25'; ctx.fillRect(0, 0, w, h);
  const margin = 48, top = 43, width = w - 2 * margin, height = h - 2 * top;
  ctx.fillStyle = '#244839'; ctx.fillRect(margin, top, width, height);
  for (let i = 0; i < 10; i += 2) { ctx.fillStyle = '#2a5342'; ctx.fillRect(margin + width * i / 10, top, width / 10, height); }
  ctx.strokeStyle = '#b6d2acaa'; ctx.lineWidth = 2;
  ctx.strokeRect(margin, top, width, height);
  ctx.beginPath(); ctx.moveTo(w / 2, top); ctx.lineTo(w / 2, h - top); ctx.stroke();
  ctx.beginPath(); ctx.arc(w / 2, h / 2, height * .18, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#b6d2ac'; ctx.beginPath(); ctx.arc(w / 2, h / 2, 3, 0, Math.PI * 2); ctx.fill();
  const penaltyWidth = width * .15, penaltyHeight = height * .59;
  ctx.strokeRect(margin, (h - penaltyHeight) / 2, penaltyWidth, penaltyHeight);
  ctx.strokeRect(w - margin - penaltyWidth, (h - penaltyHeight) / 2, penaltyWidth, penaltyHeight);
  ctx.strokeRect(margin, h / 2 - height * .15, width * .055, height * .3);
  ctx.strokeRect(w - margin - width * .055, h / 2 - height * .15, width * .055, height * .3);
  ctx.strokeRect(margin - 13, h / 2 - 27, 13, 54); ctx.strokeRect(w - margin, h / 2 - 27, 13, 54);
  return { x: margin, y: top, w: width, h: height };
}

export function drawFrame(canvas, { frames, index, sample, video, trails, boxes, selected }) {
  const ctx = canvas.getContext('2d'), { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  let area;
  if (sample) area = pitch(ctx, width, height);
  else {
    const scale = Math.min(width / (video.videoWidth || width), height / (video.videoHeight || height));
    const w = (video.videoWidth || width) * scale, h = (video.videoHeight || height) * scale;
    area = { x: (width - w) / 2, y: (height - h) / 2, w, h };
  }
  const point = object => [area.x + object.x * area.w, area.y + object.y * area.h];
  const current = frames[index];
  if (!current) return;
  for (const object of current.objects) {
    if (selected !== null && selected !== object.id) continue;
    const color = trackColor(object, sample);
    if (trails) {
      ctx.strokeStyle = color; ctx.lineWidth = object.label === 'sports ball' ? 2.5 : 2; ctx.globalAlpha = .6;
      ctx.beginPath(); let started = false;
      for (let i = Math.max(0, index - 20); i <= index; i++) {
        const match = frames[i].objects.find(item => item.id === object.id);
        if (!match) { started = false; continue; }
        const [x, y] = point(match);
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
      ctx.stroke(); ctx.globalAlpha = 1;
    }
    const [x, y] = point(object);
    if (sample) {
      const radius = object.label === 'person' ? 10 : 6;
      ctx.fillStyle = '#091a17'; ctx.beginPath(); ctx.arc(x, y, radius + 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
      if (object.label === 'person') { ctx.fillStyle = '#102a24'; ctx.font = 'bold 10px Segoe UI, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(object.id, x, y + .5); }
    }
    if (boxes) {
      const w = object.w * area.w, h = object.h * area.h;
      ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.strokeRect(x - w / 2, y - h / 2, w, h);
      ctx.font = '12px Consolas, monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      const label = `${object.label === 'person' ? 'P' : 'BALL'}${String(object.id).padStart(2, '0')}`;
      const labelW = ctx.measureText(label).width + 10;
      ctx.fillStyle = '#172821ed'; ctx.fillRect(x - w / 2, y - h / 2 - 18, labelW, 18);
      ctx.fillStyle = color; ctx.fillText(label, x - w / 2 + 5, y - h / 2 - 5);
    }
  }
}

export function drawTimeline(canvas, frames, index) {
  const ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const count = Math.max(1, frames.length), peak = Math.max(1, ...frames.map(frame => frame.objects.length));
  const bar = w / count;
  ctx.strokeStyle = '#314049'; ctx.lineWidth = 1;
  for (let i = 1; i <= 4; i++) { ctx.beginPath(); ctx.moveTo(0, h * i / 4); ctx.lineTo(w, h * i / 4); ctx.stroke(); }
  frames.forEach((frame, i) => {
    const people = frame.objects.filter(o => o.label === 'person').length, balls = frame.objects.length - people;
    const peopleHeight = (h - 12) * people / peak, ballHeight = (h - 12) * balls / peak;
    ctx.fillStyle = '#75b293'; ctx.fillRect(i * bar, h - peopleHeight, Math.max(1, bar - 2), peopleHeight);
    ctx.fillStyle = '#e7ed89'; ctx.fillRect(i * bar, h - peopleHeight - ballHeight, Math.max(1, bar - 2), ballHeight);
  });
  ctx.strokeStyle = '#eff6ef'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo((index + .5) * bar, 0); ctx.lineTo((index + .5) * bar, h); ctx.stroke();
}
