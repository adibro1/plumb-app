// The posture check of the iPhone app (Plumb/Core/PostureCheck.swift and PoseCapture.swift), with two
// differences: it needs only head to hips in view, and it measures between left and right joints.
// Levels: 0 looks fine, 1 some signs, 2 clear signs, null not checked.

const degrees = radians => radians * 180 / Math.PI;
const level = (value, mild, clear) => (value < mild ? 0 : value < clear ? 1 : 2);

/** Two head angles closer than this can't be told apart. */
export const NOISE = 5;

/** How far the shoulders may be apart, as a share of the torso, to count as side-on. */
const SIDE_ON = 0.5;

/**
 * Ears forward of the shoulders, in degrees from vertical. Null unless the person stands side-on.
 * It uses the point halfway between left and right, because few people turn exactly side-on,
 * and measuring from one shoulder then puts the angle off by 20 degrees or more.
 */
export function sideView({ points }) {
  const { nose, leftShoulder, rightShoulder } = points;
  const [ear, shoulder, hip, knee, ankle] = ['Ear', 'Shoulder', 'Hip', 'Knee', 'Ankle']
    .map(joint => middle(points['left' + joint], points['right' + joint]));
  if (!nose || !ear || !shoulder || !hip) return null;
  const torso = Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y);
  if (leftShoulder && rightShoulder && Math.abs(leftShoulder.x - rightShoulder.x) >= torso * SIDE_ON) return null;
  if (ear.y <= shoulder.y || Math.abs(nose.x - ear.x) <= 0.005) return null;
  const facesRight = nose.x > ear.x;
  const angle = degrees(Math.atan2((ear.x - shoulder.x) * (facesRight ? 1 : -1), ear.y - shoulder.y));
  return { angle, facesRight, outline: [ear, shoulder, hip, ...(knee ? [knee] : []), ...(knee && ankle ? [ankle] : [])] };
}

const middle = (a, b) => (a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a ?? b);

/** Slope of the shoulder line in degrees, positive when the left shoulder is higher. */
export function frontView({ points }) {
  const { leftShoulder: left, rightShoulder: right, leftHip, rightHip } = points;
  if (!left || !right || !leftHip || !rightHip) return null;
  const torso = (left.y + right.y - leftHip.y - rightHip.y) / 2;
  const width = Math.abs(left.x - right.x);
  if (torso <= 0 || width <= torso * SIDE_ON) return null;
  return { tilt: degrees(Math.atan2(left.y - right.y, width)) };
}

// People standing normally in photos measure about 16 to 21 degrees, so lower limits would flag everyone.
export const headLevel = angle => level(angle, 25, 35);

/** answers: { touches: bool, back: 0-2, pencils: 0-2 }, each missing if skipped. */
export function findings({ side, front, answers }) {
  const camera = side ? headLevel(side.angle) : null;
  const { touches, back, pencils } = answers;
  const head = touches === undefined ? camera
    : camera === null ? (touches ? 0 : 1)
    : touches ? camera : camera === 0 ? 1 : 2;
  return [
    { sign: 'head', level: head },
    { sign: 'shoulders', level: pencils ?? null },
    { sign: 'back', level: back ?? null },
    { sign: 'uneven', level: front ? level(Math.abs(front.tilt), 4, 7) : null },
  ].sort((a, b) => (b.level ?? -1) - (a.level ?? -1));
}

// The detector can lag for up to three seconds after someone moves, so only the last part of the hold counts.
const HOLD = 4, MEASURED = 2, SETTLED = 6, MINIMUM_POSES = 3, LONGEST_GAP = 1, STILLNESS = 0.2, STRAYS = 3;

/** Waits until someone stands in view, turned the right way and still, then takes the middle of the poses. */
export class PoseCapture {
  constructor(view) {
    this.view = view;
    this.held = [];
    this.strays = 0;
    this.hint = 'Step into view.';
  }

  get progress() {
    if (!this.held.length) return 0;
    return Math.min((this.held.at(-1).time - this.held[0].time) / HOLD, 1);
  }

  /** The steady pose, once there is one. */
  get result() {
    if (this.progress < 1) return null;
    const from = this.held.at(-1).time - MEASURED;
    const poses = this.held.filter(h => h.time >= from).map(h => h.pose);
    if (poses.length < MINIMUM_POSES) return null;
    const read = pose => (this.view === 'side' ? sideView(pose) : frontView(pose));
    const angles = poses.map(pose => this.view === 'side' ? read(pose).angle : read(pose).tilt);
    // Single readings jump about, so look for a drift between the two halves of the measured time instead.
    const half = angles.length >> 1;
    if (Math.abs(median(angles.slice(0, half)) - median(angles.slice(half))) > SETTLED) return null;

    const points = {};
    for (const joint of new Set(poses.flatMap(p => Object.keys(p.points)))) {
      const seen = poses.map(p => p.points[joint]).filter(Boolean);
      if (seen.length * 2 <= poses.length) continue;
      points[joint] = { x: median(seen.map(p => p.x)), y: median(seen.map(p => p.y)) };
    }
    return read({ points, aspect: poses[0].aspect });
  }

  add(pose, time) {
    const problem = this.problem(pose);
    if (problem) {
      // The detector loses people for a moment now and then.
      if (this.held.length && time - this.held.at(-1).time <= LONGEST_GAP) return;
      this.held = [];
      this.hint = problem;
      return;
    }
    // One reading that jumps is the detector's doing. Several in a row mean that the person moved.
    if (this.held.length && moved(this.held.map(h => h.pose), pose)) {
      if (++this.strays < STRAYS) return;
      this.held = [];
    }
    this.strays = 0;
    this.held.push({ pose, time });
    this.hint = 'Hold still.';
  }

  /** What is right so far, for the ticks on the screen. */
  steps(pose) {
    const { nose, leftShoulder, rightShoulder, leftHip, rightHip } = pose?.points ?? {};
    return {
      head: inPicture(nose) && Boolean(leftShoulder || rightShoulder),
      hips: inPicture(leftHip) || inPicture(rightHip),
      turned: Boolean(pose && (this.view === 'side' ? sideView(pose) : frontView(pose))),
    };
  }

  problem(pose) {
    const { leftShoulder, rightShoulder } = pose?.points ?? {};
    const middle = leftShoulder ?? rightShoulder;
    if (!middle) return 'Step into view.';
    const { head, hips } = this.steps(pose);
    if (!head) return hips ? 'Your head is cut off. Raise the phone or step back.' : 'Step back.';
    if (!hips) return 'Step back until I can see your hips.';
    if (torso(pose) < 0.12) return 'Come closer.';
    if (this.view === 'side' && !sideView(pose)) return 'Turn side-on to the camera.';
    if (this.view === 'front' && !frontView(pose)) return 'Turn to face the camera.';
    const place = middle.x / pose.aspect;
    return place < 0.2 || place > 0.8 ? 'Move to the middle of the picture.' : null;
  }
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b), half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

const inPicture = point => Boolean(point) && point.y > 0.01 && point.y < 0.99;

/** From shoulder to hip, as a share of the picture's height. */
function torso({ points }) {
  const lengths = ['left', 'right'].filter(s => points[s + 'Shoulder'] && points[s + 'Hip'])
    .map(s => Math.hypot(points[s + 'Shoulder'].x - points[s + 'Hip'].x, points[s + 'Shoulder'].y - points[s + 'Hip'].y));
  return Math.max(0, ...lengths);
}

const body = ({ points: p }) => [middle(p.leftShoulder, p.rightShoulder), middle(p.leftHip, p.rightHip)];

/** Whether the body is away from where it mostly was during `before`. */
function moved(before, pose) {
  const places = before.map(body), limit = STILLNESS * torso(pose);
  return body(pose).some((now, i) => Math.hypot(
    now.x - median(places.map(place => place[i].x)), now.y - median(places.map(place => place[i].y))) > limit);
}
