// Draws the measured body over the live camera picture.

const canvas = document.getElementById('lines'), video = document.getElementById('video');
const pen = canvas.getContext('2d');
export const TALL = '#8aa8ff', SLOUCH = '#ffb547';
let target = null, shown = {}, seenAt = 0, running = false;

/** Latest pose, or null. `label` is { text, at: joint name }. `plumb` draws the upright line to compare with. */
export function follow(pose, color = TALL, label = null) {
  if (pose) {
    target = { ...pose, color, label };
    seenAt = performance.now();
  }
  if (!running) {
    running = true;
    requestAnimationFrame(frame);
  }
}

export function clear() {
  target = null;
  shown = {};
}

const middle = (a, b) => (a && b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : a ?? b);

function frame() {
  const { clientWidth: width, clientHeight: height } = canvas;
  const fine = Math.min(devicePixelRatio, 2);
  if (canvas.width !== width * fine || canvas.height !== height * fine) {
    canvas.width = width * fine;
    canvas.height = height * fine;
  }
  pen.setTransform(fine, 0, 0, fine, 0, 0);
  pen.clearRect(0, 0, width, height);
  if (!target) {
    running = false;
    return;
  }
  requestAnimationFrame(frame);
  if (performance.now() - seenAt > 1000 || width < 20) return;

  // Place points the way the video is fitted into its box, mirrored like the video.
  const { points, aspect, color, label } = target;
  const whole = getComputedStyle(video).objectFit === 'contain';
  const tall = (whole ? Math.min : Math.max)(height, width / aspect);
  const top = (height - tall) * (whole ? 0.5 : 0.25);   // matches object-position in index.html
  const at = {};
  for (const [name, p] of Object.entries(points)) {
    const x = width - ((width - tall * aspect) / 2 + p.x * tall), y = top + (1 - p.y) * tall;
    const old = shown[name];
    // Glide between measurements, which come only a few times a second.
    at[name] = old ? [old[0] + (x - old[0]) * 0.3, old[1] + (y - old[1]) * 0.3] : [x, y];
  }
  shown = at;

  const shoulders = middle(at.leftShoulder, at.rightShoulder), ears = middle(at.leftEar, at.rightEar) ?? at.nose;
  const bones = [
    [at.leftShoulder, at.rightShoulder], [shoulders, ears],
    [at.leftShoulder, at.leftHip], [at.rightShoulder, at.rightHip], [at.leftHip, at.rightHip],
    [at.leftHip, at.leftKnee], [at.leftKnee, at.leftAnkle], [at.rightHip, at.rightKnee], [at.rightKnee, at.rightAnkle],
  ].filter(([a, b]) => a && b);
  pen.lineCap = 'round';
  if (shoulders) {
    pen.setLineDash([3, 7]);
    stroke([[shoulders[0], 0], [shoulders[0], height]], '#fff', 2);
    pen.setLineDash([]);
  }
  for (const bone of bones) stroke(bone, 'rgba(0,0,0,.45)', 9);
  for (const bone of bones) stroke(bone, color, 5);
  for (const joint of new Set(bones.flat())) {
    pen.beginPath();
    pen.arc(joint[0], joint[1], 5.5, 0, 7);
    pen.fillStyle = '#fff';
    pen.fill();
  }
  const place = label && (at[label.at] ?? ears);
  if (place) {
    pen.font = '700 22px -apple-system,"Segoe UI",Arial,sans-serif';
    const wide = pen.measureText(label.text).width + 20;
    const x = Math.min(Math.max(place[0] + 18, 6), width - wide - 6), y = Math.max(place[1] - 40, 6);
    pen.fillStyle = color;
    pen.beginPath();
    pen.roundRect(x, y, wide, 34, 10);
    pen.fill();
    pen.fillStyle = '#10141d';
    pen.fillText(label.text, x + 10, y + 25);
  }
}

function stroke([a, b], color, width) {
  pen.strokeStyle = color;
  pen.lineWidth = width;
  pen.beginPath();
  pen.moveTo(...a);
  pen.lineTo(...b);
  pen.stroke();
}
