const colors = ['#baff83', '#81d8ef', '#ffbc79', '#dfbbff'];
export const trackColor = object => object.label === 'sports ball' ? '#fff256' : colors[(object.id - 1) % colors.length];

export function drawFrame(canvas, { frames, index, video, trails, boxes, selected }) {
  const ctx = canvas.getContext('2d'), { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  const scale = Math.min(width / (video.videoWidth || width), height / (video.videoHeight || height));
  const w = (video.videoWidth || width) * scale, h = (video.videoHeight || height) * scale;
  const area = { x: (width - w) / 2, y: (height - h) / 2, w, h };
  const point = object => [area.x + object.x * area.w, area.y + object.y * area.h];
  const current = frames[index];
  if (!current) return;
  for (const object of current.objects) {
    if (selected !== null && selected !== object.id) continue;
    const color = trackColor(object);
    const [x, y] = point(object);
    const left = x - object.w * area.w / 2;
    const top = y - object.h * area.h / 2;
    const ball = object.label === 'sports ball';
    ctx.save();
    ctx.shadowColor = '#000b';
    ctx.shadowBlur = 3;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    if (trails) {
      ctx.beginPath();
      let started = false;
      for (let i = Math.max(0, index - 12); i <= index; i++) {
        const match = frames[i].objects.find(item => item.id === object.id);
        if (!match) { started = false; continue; }
        const [tx, ty] = point(match);
        const foot = ty + (ball ? 0 : match.h * area.h / 2);
        if (!started) { ctx.moveTo(tx, foot); started = true; }
        else ctx.lineTo(tx, foot);
      }
      ctx.stroke();
    }
    if (boxes) {
      if (ball) {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(12, object.w * area.w * .8), 0, 2 * Math.PI);
        ctx.stroke();
      } else {
        ctx.strokeRect(left, top, object.w * area.w, object.h * area.h);
      }
      ctx.font = 'bold 12px Consolas, monospace';
      const label = ball ? 'BALL' : 'T-' + String(object.id).padStart(2, '0');
      const labelW = ctx.measureText(label).width + 10;
      const labelX = Math.min(width - labelW, Math.max(0, left));
      const labelY = Math.max(0, top - (ball ? 26 : 18));
      ctx.fillStyle = color;
      ctx.fillRect(labelX, labelY, labelW, 18);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#0b151d';
      ctx.fillText(label, labelX + 5, labelY + 13);
    }
    ctx.restore();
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
