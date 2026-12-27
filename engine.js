// The same calibration and slouch detection as the iPhone app (Plumb/Core in the app's code).

const mean = rows => rows[0].map((_, i) => rows.reduce((sum, row) => sum + row[i], 0) / rows.length);
const length = v => Math.hypot(...v);
const spread = (rows, center) =>
  Math.sqrt(rows.reduce((sum, row) => sum + length(row.map((x, i) => x - center[i])) ** 2, 0) / rows.length);

export const MINIMUM_SEPARATION = 0.07;

const JOINTS = {
  nose: 0, leftEar: 7, rightEar: 8, leftShoulder: 11, rightShoulder: 12,
  leftHip: 23, rightHip: 24, leftKnee: 25, rightKnee: 26, leftAnkle: 27, rightAnkle: 28,
};

/**
 * The joints the detector is sure of. x and y share one unit, the picture's height, so angles
 * come out true. y grows upward. Joints out of view are left out.
 */
export function readPose(landmarks, width, height) {
  if (!landmarks) return null;
  const aspect = width / height, points = {};
  for (const [name, index] of Object.entries(JOINTS)) {
    const point = landmarks[index];
    if (point?.visibility > 0.5) points[name] = { x: point.x * aspect, y: 1 - point.y };
  }
  return { points, aspect };
}

/** Three signs of slouching at a desk, or null if head and shoulders aren't in view. */
export function sittingReading(pose) {
  const { nose, leftShoulder: left, rightShoulder: right } = pose?.points ?? {};
  if (!nose || !left || !right) return null;
  const shoulders = Math.hypot(left.x - right.x, left.y - right.y);
  if (shoulders <= pose.aspect * 0.1) return null;
  return [(nose.y - (left.y + right.y) / 2) / shoulders, Math.log(shoulders / pose.aspect), nose.y];
}

/** Places a reading on the line from the tall pose (0) to the calibrated slouch (1). */
export class PoseProfile {
  constructor(tallReadings, slouchedReadings) {
    if (tallReadings.length < 5 || slouchedReadings.length < 5) throw new Error('not-enough');
    this.tall = mean(tallReadings);
    const slouched = mean(slouchedReadings);
    this.offset = slouched.map((x, i) => x - this.tall[i]);
    const separation = length(this.offset);
    const wobble = Math.max(spread(tallReadings, this.tall), spread(slouchedReadings, slouched));
    if (separation < MINIMUM_SEPARATION || separation < 2 * wobble) throw new Error('too-similar');
  }

  score(reading) {
    const dot = reading.reduce((sum, x, i) => sum + (x - this.tall[i]) * this.offset[i], 0);
    return dot / length(this.offset) ** 2;
  }

  /** Whether the reading is unlike both the tall and the slouched pose, because the person or the camera moved. */
  isStrange(reading) {
    const score = this.score(reading);
    const aside = length(reading.map((x, i) => x - this.tall[i] - score * this.offset[i]));
    return aside > Math.max(length(this.offset), 0.25);
  }
}

const RELEASE_MARGIN = 0.15, SMOOTHING = 1.5, MAXIMUM_GAP = 2;

/** Turns a stream of scores into time totals and nudges. Times are in seconds. */
export class PostureMonitor {
  constructor({ threshold = 0.6, delay = 15, repeat = 60 } = {}) {
    Object.assign(this, { threshold, delay, repeat });
    this.score = null;
    this.isSlouching = false;
    this.tallTime = this.slouchedTime = this.nudges = 0;
    this.lastTime = this.slouchStart = this.lastNudge = null;
  }

  add(score, time) {
    if (this.lastTime === null || time < this.lastTime || time - this.lastTime > MAXIMUM_GAP) {
      this.lastTime = time;
      this.score = score;
      this.isSlouching = score >= this.threshold;
      this.slouchStart = this.isSlouching ? time : null;
      this.lastNudge = null;
      return null;
    }
    const elapsed = time - this.lastTime;
    if (this.isSlouching) this.slouchedTime += elapsed; else this.tallTime += elapsed;
    this.score += (score - this.score) * (1 - Math.exp(-elapsed / SMOOTHING));
    this.lastTime = time;

    if (this.isSlouching && this.score < this.threshold - RELEASE_MARGIN) {
      const wasNudged = this.lastNudge !== null;
      this.isSlouching = false;
      this.slouchStart = this.lastNudge = null;
      return wasNudged ? 'recovered' : null;
    }
    if (!this.isSlouching && this.score >= this.threshold) {
      this.isSlouching = true;
      this.slouchStart = time;
    }
    if (!this.isSlouching) return null;
    const due = this.lastNudge === null
      ? time - this.slouchStart >= this.delay
      : time - this.lastNudge >= this.repeat;
    if (!due) return null;
    this.lastNudge = time;
    this.nudges += 1;
    return 'nudge';
  }
}
