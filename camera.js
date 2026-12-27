import { FilesetResolver, PoseLandmarker } from './vision/vision_bundle.mjs';
import { readPose } from './engine.js';

const video = document.getElementById('video');
const frame = document.createElement('canvas');
const pen = frame.getContext('2d');
let landmarker, loading, stream, onPose, onError, restUntil = 0;
let lastSeen = 0, patience = 3000, renewals = 0, renewing = false;

const speck = document.createElement('canvas');
speck.width = speck.height = 16;

/** Whether the picture is too dark to find anyone in. */
export function isDark() {
  if (video.readyState < 2) return false;
  const pen = speck.getContext('2d', { willReadFrequently: true });
  pen.drawImage(video, 0, 0, 16, 16);
  const { data } = pen.getImageData(0, 0, 16, 16);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += data[i] * 0.3 + data[i + 1] * 0.6 + data[i + 2] * 0.1;
  return sum / 256 < 35;
}

export const loadDetector = () => (loading ??= load());

async function load() {
  landmarker = await create();
}

async function create() {
  const files = await FilesetResolver.forVisionTasks(new URL('./vision', import.meta.url).href);
  const detector = await PoseLandmarker.createFromOptions(files, {
    // The GPU mode gives scrambled results in Safari on some iPhones.
    baseOptions: { modelAssetPath: new URL('./vision/pose_landmarker_full.task', import.meta.url).href, delegate: 'CPU' },
    runningMode: 'VIDEO',
    numPoses: 1,
    // Left to itself it takes an OffscreenCanvas, which can't do graphics in every version of Safari's engine.
    canvas: document.createElement('canvas'),
  });
  // One run on an empty picture proves that it works here, and makes the first real one fast.
  frame.width = 480;
  frame.height = 640;
  pen.fillRect(0, 0, 480, 640);
  detector.detectForVideo(frame, performance.now());
  return detector;
}

// Now and then, in Safari's engine, the detector starts up blind and never finds anyone.
// That looks the same as an empty room, so after a while of nobody, start a fresh one, less and less often.
async function renew() {
  renewing = true;
  try {
    const fresh = await create(), old = landmarker;
    landmarker = fresh;
    old.close();
  } catch (error) {
    console.error(error);
  }
  lastSeen = performance.now();
  // A few quick tries first, because a fresh one can start up blind too.
  if (++renewals >= 5) patience = Math.min(patience * 2, 60000);
  renewing = false;
}

// Browsers slow down the timers of a tab that isn't in view, but not those of a worker.
// So a worker keeps time, and on a laptop checks go on while you use other windows.
const ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 100)'], { type: 'text/javascript' })));
ticker.onmessage = () => {
  if (!stream || !onPose || !landmarker || video.readyState < 2 || !video.videoWidth || performance.now() < restUntil) return;
  const begin = performance.now();
  let pose;
  try {
    const scale = 640 / Math.max(video.videoWidth, video.videoHeight);
    frame.width = Math.round(video.videoWidth * scale);
    frame.height = Math.round(video.videoHeight * scale);
    pen.drawImage(video, 0, 0, frame.width, frame.height);
    pose = readPose(landmarker.detectForVideo(frame, performance.now()).landmarks[0], frame.width, frame.height);
  } catch (error) {
    console.error(error);
    onError(new Error('detector'));
    return;
  }
  // Rest a little after each look, so the phone stays cool and taps stay quick.
  restUntil = performance.now() + Math.min(performance.now() - begin, 100);
  if (pose) {
    lastSeen = performance.now();
    patience = 3000;
    renewals = 0;
  } else if (!renewing && performance.now() - lastSeen > patience) {
    renew();
  }
  onPose(pose, performance.now() / 1000);
};

/** Opens the camera, unless `isStillWanted` has turned false while the browser was asking. */
export async function open(isStillWanted) {
  const opened = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false,
  });
  if (!isStillWanted()) {
    opened.getTracks().forEach(track => track.stop());
    return;
  }
  stream = opened;
  video.srcObject = stream;
  await video.play();
  await loadDetector().catch(() => { throw new Error('detector'); });
  // iOS ends or pauses the camera when a call comes in or another app takes it.
  stream.getVideoTracks()[0].addEventListener('ended', () => { if (stream === opened) onError?.(new Error('ended')); });
}

/** `pose` calls get what the camera sees up to ten times a second, null for nobody. */
export function watch(pose, error) {
  onPose = pose;
  lastSeen = performance.now();
  onError = error;
}

export function close() {
  stream?.getTracks().forEach(track => track.stop());
  stream = onPose = onError = null;
  video.srcObject = null;
}
