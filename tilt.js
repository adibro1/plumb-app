// How far the phone leans, from its motion sensor. Browsers give that only to a page at its own address,
// not to one shown inside another site, so everywhere else `lean()` stays null and nothing is checked.

let latest = null;
export const LIMIT = 8;

const degrees = radians => radians * 180 / Math.PI;

/** Degrees off upright, from the angles that browsers report. Leaning back is positive. */
export function fromAngles(beta, gamma) {
  const b = beta * Math.PI / 180, g = gamma * Math.PI / 180;
  return { back: degrees(Math.asin(Math.cos(b) * Math.cos(g))), side: degrees(Math.atan2(Math.cos(b) * Math.sin(g), Math.sin(b))) };
}

function read({ beta, gamma }) {
  if (beta !== null && gamma !== null) latest = { ...fromAngles(beta, gamma), at: performance.now() };
}

/** Call from a tap: iPhones ask the person first. */
export async function start() {
  if (window !== window.top || !('DeviceOrientationEvent' in window)) return;
  try {
    if (await DeviceOrientationEvent.requestPermission?.() === 'denied') return;
    addEventListener('deviceorientation', read);
  } catch (error) { console.error(error); }
}

export function stop() {
  removeEventListener('deviceorientation', read);
  latest = null;
}

export const lean = () => (latest && performance.now() - latest.at < 2000 ? latest : null);

/** What to do about the phone, or null when it stands straight enough or can't be measured. */
export function advice(now = lean()) {
  if (!now) return null;
  if (now.back > LIMIT) return `The phone leans back ${Math.round(now.back)}°. Stand it up straight.`;
  if (now.back < -LIMIT) return `The phone leans forward ${Math.round(-now.back)}°. Stand it up straight.`;
  if (Math.abs(now.side) > LIMIT) return 'The phone is crooked. Turn it upright.';
  return null;
}
