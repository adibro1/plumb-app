import * as camera from './camera.js';
import { findings, frontView, headLevel, NOISE, PoseCapture, sideView } from './check.js';
import { PoseProfile, PostureMonitor, sittingReading } from './engine.js';
import { duration, EXERCISES, momentAt, planFor } from './exercises.js';
import * as draw from './figures.js';
import * as tilt from './tilt.js';
import * as lines from './lines.js';
import { chime, hush, say, unlock } from './sound.js';

const $ = id => document.getElementById(id);
const wait = ms => new Promise(done => setTimeout(done, ms));
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const day = time => new Date(time).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
const BLUE = 'var(--chalk)', BRASS = 'var(--brass)', DAY = 86400e3;
const isPhone = matchMedia('(pointer: coarse)').matches;

// ---- Saved in this browser

const load = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private window */ } };
let sessions = load('plumb-sessions', []);   // { start, tall, slouched, nudges }
let checks = load('plumb-checks', []);       // { date, side, front, answers }
let workouts = load('plumb-workouts', []);   // times

const latest = () => checks.at(-1);
const plan = () => planFor(latest() ? findings(latest()) : []);
const planDays = () => new Set(workouts.filter(t => t > new Date().setHours(0, 0, 0, 0) - 6 * DAY).map(t => new Date(t).toDateString())).size;
const doneToday = () => workouts.some(t => new Date(t).toDateString() === new Date().toDateString());

const saved = load('plumb-settings', {});
if (saved.sensitivity) $('sensitivity').value = saved.sensitivity;
if (saved.delay) $('delay').value = saved.delay;
if ('chime' in saved) $('chime').checked = saved.chime;
$('settings').addEventListener('submit', event => event.preventDefault());
$('settings').addEventListener('change', () =>
  save('plumb-settings', { sensitivity: $('sensitivity').value, delay: $('delay').value, chime: $('chime').checked }));
$('test').addEventListener('click', () => { chime(659.3, 493.9); say('Sit tall.'); });

// ---- Words for each sign

const LEVELS = ['Looks fine', 'Some signs', 'Clear signs'];
const SIGNS = {
  head: { title: 'Head forward',
    about: 'Your head sits in front of your shoulders. Common with low screens.',
    tip: 'At your desk: raise the screen until its top edge is at eye level.' },
  shoulders: { title: 'Rounded shoulders',
    about: 'Your shoulders roll in. Often a tight chest together with a weak upper back, from long hours reaching for a keyboard.',
    tip: 'At your desk: bring the keyboard close, so your elbows rest by your sides.' },
  back: { title: 'Arched lower back',
    about: 'A possible sign of anterior pelvic tilt (APT): hips tipped forward. Long sitting can leave the front of the hips tight and the buttocks and stomach weak.',
    tip: 'At your desk: sit right back in the chair, and stand up every 30 to 45 minutes.' },
  uneven: { title: 'Uneven shoulders',
    about: 'One shoulder sits higher. A little is normal. A bag on one side or leaning on one elbow can add to it.',
    tip: 'At your desk: rest both forearms at the same height, and swap the side you carry your bag on.' },
};

function measurement(sign, { side, front }) {
  if (sign === 'head' && side) return `Your ear is ${Math.round(Math.max(side.angle, 0))}° forward of your shoulder.`;
  if (sign !== 'uneven' || !front) return '';
  const slope = Math.round(Math.abs(front.tilt));
  return slope ? `Your ${front.tilt > 0 ? 'left' : 'right'} shoulder is higher, by ${slope}°.` : 'Your shoulders are level.';
}

function resultHTML(check, earlier) {
  const person = (c, label) => `<div>${draw.outline(c.side, headLevel(c.side.angle) ? BRASS : BLUE)}<span class="f">${label}</span></div>`;
  let figures = '';
  if (check.side) {
    let change = '';
    if (earlier?.side) {
      const moved = check.side.angle - earlier.side.angle;
      change = Math.abs(moved) < NOISE ? 'Head angle about the same as last time.'
        : `Head ${Math.round(Math.abs(moved))}° further ${moved < 0 ? 'back' : 'forward'} than last time.`;
    }
    figures = `<div class="card"><div class="you">${earlier?.side ? person(earlier, day(earlier.date)) + person(check, 'Now') : person(check, 'You, from the side')}</div>${change && `<h3>${change}</h3>`}</div>`;
  }
  return figures + findings(check).map(({ sign, level }) => {
    const { title, about, tip } = SIGNS[sign], number = measurement(sign, check);
    return `<div class="card"><div class="top"><h3>${title}</h3><span class="tag${level ? ' on' : ''}">${level === null ? 'Not checked' : LEVELS[level]}</span></div>
      ${number && `<p>${number}</p>`}${level ? `<p class="s">${about}</p><p>${tip}</p>` : ''}</div>`;
  }).join('') + `<p class="f">This is a rough guide, not a diagnosis. The cut-offs are Plumb's own, and people with perfectly healthy backs vary a lot. See a doctor or physiotherapist about pain, numbness or tingling.</p>`;
}

// ---- Pages

function drawPages() {
  drawToday();
  drawCheck();
  drawExercises();
  drawHistory();
}

function drawToday() {
  const today = sessions.filter(s => new Date(s.start).toDateString() === new Date().toDateString());
  const tall = today.reduce((sum, s) => sum + s.tall, 0), total = today.reduce((sum, s) => sum + s.tall + s.slouched, 0);
  $('todayFigure').innerHTML = draw.spine(total ? 1 - tall / total : 0);
  $('todayText').innerHTML = total
    ? `<div class="big">${Math.round(100 * tall / total)}%</div><p class="s">of your session time was spent tall</p><p>${clock(tall)} tall today</p>`
    : '<h3>No sessions yet today</h3><p class="s">Five minutes is enough to start.</p>';
  const due = !latest() || Date.now() - latest().date > 14 * DAY;
  $('planLink').innerHTML = due
    ? `<button class="row t" data-go="check"><div><b>${latest() ? 'Time to check again' : 'Check your posture'}</b><span>${latest() ? "It's been two weeks. See what has changed." : 'Find out what sitting has done to it, and get exercises that fit.'}</span></div>›</button>`
    : `<button class="row t" data-go="exercises"><div><b>${doneToday() ? 'Exercises done today' : "Today's exercises"}</b><span>${planDays()} of the last 7 days. Aim for 3 or more.</span></div>›</button>`;
}

function drawCheck() {
  $('check').innerHTML = '<h1>Posture check</h1>' + (latest()
    ? `<p class="s">Checked ${day(latest().date)}</p>${resultHTML(latest(), checks.at(-2))}
       <button data-go="exercises">See your exercises</button><button class="q" data-do="check">Check again</button>`
    : `<div class="card"><div style="max-width:150px;width:100%;margin:auto">${draw.spine(.6, BRASS)}</div></div>
       <p>Long desk days tend to leave the same marks. This check looks for four of them and picks exercises that fit. It takes about three minutes.</p>
       <div class="card">${Object.values(SIGNS).map(s => `<h3>${s.title}</h3>`).join('')}</div>
       <button data-do="check">Start check</button>`);
}

const exerciseRow = e => `<button class="row" data-exercise="${e.id}">${draw.exercise(e)}<div><b>${e.name}</b><span>${e.purpose}</span></div><span>${e.seconds} s</span></button>`;

function drawExercises() {
  const mine = plan();
  $('exercises').innerHTML = `<h1>Exercises</h1>
    <div class="card"><h2 style="margin:0">${latest() ? 'Your plan' : 'A general desk plan'}</h2>
      <p class="s">${latest() ? 'Chosen from your last posture check. In studies, exercises like these took 6 to 12 weeks to show, done about 3 times a week.' : 'Do a posture check to get exercises that fit you.'}</p>
      <p><b>${planDays()} of the last 7 days</b></p>
      <button data-do="plan">Start, ${Math.round(duration(mine) / 60)} min</button></div>
    <h2>In your plan</h2>${mine.map(exerciseRow).join('')}
    <h2>More exercises</h2>${EXERCISES.filter(e => !mine.includes(e)).map(exerciseRow).join('')}
    <p class="f">Stop if anything hurts. See a doctor or physiotherapist about pain that lasts, numbness or tingling.</p>`;
}

function drawHistory() {
  $('list').replaceChildren(...sessions.slice(-30).reverse().map(s => {
    const row = document.createElement('li'), total = s.tall + s.slouched;
    const when = new Date(s.start).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    row.append(...[['span', when], ['span', `${clock(total)}, nudges: ${s.nudges}`], ['b', `${Math.round(100 * s.tall / total)}%`]]
      .map(([tag, text]) => Object.assign(document.createElement(tag), { textContent: text })));
    return row;
  }));
  $('empty').textContent = sessions.length
    ? "The percentage is the share of time you sat tall. It's all kept in this browser only."
    : "Finished sessions show up here. They're kept in this browser only.";
  $('clear').hidden = !sessions.length && !checks.length;
  $('clear').textContent = 'Clear sessions and checks';
}

const PAGES = ['today', 'check', 'exercises', 'history'];
function showPage() {
  const page = PAGES.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'today';
  for (const id of PAGES) $(id).hidden = id !== page;
  document.querySelectorAll('nav a').forEach(a => a.toggleAttribute('aria-current', a.hash === `#${page}`));
  scrollTo(0, 0);
}
addEventListener('hashchange', showPage);

// Deleting takes two taps, since the page can't show a system dialog.
$('clear').addEventListener('click', () => {
  if ($('clear').textContent !== 'Tap again to delete everything') {
    $('clear').textContent = 'Tap again to delete everything';
    return;
  }
  [sessions, checks, workouts] = [[], [], []];
  save('plumb-sessions', sessions); save('plumb-checks', checks); save('plumb-workouts', workouts);
  drawPages();
});

$('main').addEventListener('click', event => {
  const { go, do: action, exercise } = event.target.closest('button')?.dataset ?? {};
  if (go) location.hash = go;
  if (action === 'check') openFlow(checkFlow);
  if (action === 'plan') openFlow(me => playFlow(me, plan(), true));
  if (exercise) openFlow(me => playFlow(me, [EXERCISES.find(e => e.id === exercise)], false));
});
$('start').addEventListener('click', () => openFlow(sitFlow));

// ---- Full-screen flows. Each one runs until it ends or the person closes it.

class Closed extends Error {}
let flow = null, wakeLock = null;

async function openFlow(run) {
  unlock();
  const me = flow = { retry: () => openFlow(run) };
  $('flow').hidden = false;
  $('close').hidden = false;
  document.body.style.overflow = 'hidden';
  await keepAwake();
  try {
    if (flow === me) await run(me);
  } catch (error) {
    if (!(error instanceof Closed) && flow === me) showProblem(me, error);
  }
}

/** The browser drops the lock whenever the page is hidden, so this runs again on return. */
async function keepAwake() {
  try { wakeLock = await navigator.wakeLock?.request('screen') ?? null; } catch { wakeLock = null; }
}
document.addEventListener('visibilitychange', () => { if (flow && !document.hidden) keepAwake(); });

function closeFlow() {
  flow = null;
  lines.clear();
  camera.close();
  tilt.stop();
  hush();
  wakeLock?.release().catch(() => {});
  wakeLock = null;
  $('flow').hidden = true;
  $('body').innerHTML = '';
  $('cam').className = 'cam';
  document.body.style.overflow = '';
  document.title = 'Plumb';
  drawPages();
}
$('close').addEventListener('click', closeFlow);

/** Fills the screen of the current flow. `picture` is '', 'big', 'whole' or 'small'. */
function screen(html, picture = '') {
  $('body').innerHTML = html;
  $('cam').className = `cam ${picture === 'whole' ? 'big whole' : picture}`;
  $('flow').scrollTo(0, 0);
}

/** Waits for a tap on one of the buttons with a data-pick, and returns its value. */
const pick = () => new Promise(done => {
  $('body').onclick = event => {
    const button = event.target.closest('[data-pick]');
    if (button) done(button.dataset.pick);
  };
});

async function pause(me, ms) {
  await wait(ms);
  if (flow !== me) throw new Closed();
}

async function openCamera(me) {
  screen('<div class="mid center"><div><h1>Starting the camera</h1><p class="s">Choose Allow if you\'re asked.</p></div></div>');
  await camera.open(() => flow === me);
  if (flow !== me) throw new Closed();
  me.failed = new Promise((_, reject) => { me.fail = reject; });
  me.failed.catch(() => {});
}

function showProblem(me, error) {
  camera.close();
  const settings = isPhone ? 'tap the page menu in the address bar, then the website settings, and set Camera to Allow' : 'allow the camera for this page from the icon in the address bar';
  const [title, text] = {
    NotAllowedError: ['Plumb needs the camera', `If you just allowed it, press Try again. If you opened this inside another app, such as Claude or LinkedIn, copy the link and open it in ${isPhone ? 'Safari or Chrome' : 'Chrome or Edge'}, because apps often block the camera. Otherwise, ${settings}.`],
    NotFoundError: ['No camera found', 'Connect a webcam, or open its privacy shutter, and try again.'],
    NotReadableError: ['The camera is busy', 'Close other apps that use it and try again.'],
    'too-similar': ['Those poses looked the same', 'Hold still in each one, and slouch as far as you do on a tired afternoon.'],
    'not-enough': ["Plumb can't see you", 'Move until your head and both shoulders are in the picture, with light on your face.'],
    detector: ["Plumb can't read the picture", 'Reload the page and try again.'],
    ended: ['The camera stopped', 'Another app may have taken it. Try again.'],
  }[error.name === 'Error' ? error.message : error.name] ?? ['Something went wrong', 'Reload the page and try again.'];
  console.error(error);
  screen(`<div class="mid center"><div><h1>${title}</h1><p class="s">${text}</p></div></div><button data-pick="again">Try again</button>`);
  pick().then(() => me.retry());
}

// ---- Sitting session

async function sitFlow(me) {
  await openCamera(me);
  let readings = null, lastSeen = null, profile, monitor, state, unseen;
  const moments = [];   // one { score, slouching } a second

  const whyPaused = () => (camera.isDark() ? "It's too dark to see you. Turn on a light."
    : unseen === 'moved' ? 'You or the phone moved. Sit as you did at the start, or end this session and start again.'
    : unseen === 'shoulders' ? 'Move back until both shoulders show.' : 'Move back into view to carry on.');
  const update = (pose, now) => {
    const reading = sittingReading(pose);
    // Readings unlike both calibrated poses can't be judged, so they count for neither.
    const isStrange = Boolean(reading && profile?.isStrange(reading));
    if (reading && !isStrange) {
      lastSeen = now;
      readings?.push(reading);
    }
    if (isStrange || !reading) unseen = isStrange ? 'moved' : pose?.points.nose ? 'shoulders' : 'nobody';
    lines.follow(pose, monitor?.isSlouching ? lines.SLOUCH : lines.TALL);
    if (!monitor) return;
    if (reading && !isStrange && monitor.add(profile.score(reading), now) === 'nudge' && $('chime').checked) chime(659.3, 493.9);
    const away = now - lastSeen > 3, slouching = monitor.isSlouching;
    const next = away ? 'Paused' : slouching ? 'Slouching' : 'Tall';
    if (next !== state) {
      state = next;
      document.title = `${state} · Plumb`;
      $('state').textContent = state;
      $('state').style.color = away ? 'var(--sub)' : slouching ? BRASS : BLUE;
    }
    // The countdown tells the person that the chime is coming, and that sitting up stops it.
    const left = Math.ceil(monitor.delay - (now - monitor.slouchStart));
    $('advice').textContent = away ? whyPaused()
      : slouching ? (monitor.lastNudge === null && $('chime').checked ? `Sit up. Chime in ${Math.max(left, 0)} s.` : 'Lift your head toward the ceiling.')
      : isPhone ? 'Keep this page open.' : 'Keep this tab open and carry on with your work.';
    const score = Math.round(100 * (1 - Math.min(Math.max(monitor.score ?? 0, 0), 1)));
    $('score').textContent = away ? '–' : score;
    $('score').style.color = slouching ? BRASS : BLUE;
    if (!away && now - (moments.at(-1)?.now ?? 0) >= 1) {
      moments.push({ now, score, slouching });
      $('strip').innerHTML = draw.strip(moments.slice(-40), 40);
    }
    $('tall').textContent = clock(monitor.tallTime);
    $('slouched').textContent = clock(monitor.slouchedTime);
    $('nudges').textContent = monitor.nudges;
  };
  camera.watch(update, me.fail);

  const guarded = promise => Promise.race([promise, me.failed]);
  const step = (title, text, status) => screen(`<div class="center"><h1>${title}</h1><p class="s">${text}</p></div><div class="mid"><p class="state">${status}</p></div>`, 'big');

  step('Get in view', 'Your head and both shoulders should be in the picture.', '');
  for (let tries = 0; lastSeen === null; tries++) {
    if (tries > 150) throw new Error('not-enough');
    await guarded(pause(me, 200));
  }
  const hold = async (title, text) => {
    for (let left = 4; left > 0; left--) {
      step(title, text, `Hold in ${left}`);
      await guarded(pause(me, 1000));
    }
    chime(587.3);
    step(title, text, 'Hold still');
    readings = [];
    await guarded(pause(me, 3000));
    chime(587.3);
    const held = readings;
    readings = null;
    return held;
  };
  const tall = await hold('Sit tall', "Ears over shoulders, eyes on what you'll be looking at.");
  const slouched = await hold('Now slouch', 'Sink the way you do at the end of a long day, eyes on the same spot.');
  profile = new PoseProfile(tall, slouched);
  screen(`<div class="mid center"><div>${draw.spine(0)}<h1>Got it. Sit back up.</h1><p class="s">Your session starts in a moment.</p></div></div>`);
  await guarded(pause(me, 3000));

  const start = Date.now();
  screen(`<div class="live"><div><p class="state" id="state"></p><p class="s" id="advice"></p></div><div><b id="score"></b><span class="f">score</span></div></div>
    <div id="strip" class="strip"></div><div class="mid"></div>
    <div class="foot"><div class="st"><span><b id="tall"></b>Tall</span><span><b id="slouched"></b>Slouching</span><span><b id="nudges"></b>Nudges</span></div>
    <button data-pick="end">End session</button></div>`, 'big');
  lastSeen = performance.now() / 1000;
  monitor = new PostureMonitor({ threshold: Number($('sensitivity').value), delay: Number($('delay').value) });
  await guarded(pick());
  camera.close();
  lines.clear();

  const total = monitor.tallTime + monitor.slouchedTime;
  if (total < 10) return closeFlow();
  sessions.push({ start, tall: monitor.tallTime, slouched: monitor.slouchedTime, nudges: monitor.nudges });
  save('plumb-sessions', sessions);
  const share = monitor.tallTime / total;
  const comment = share >= 0.85 ? 'You held it nearly the whole time.' : share >= 0.6 ? 'Mostly tall. An exercise now will help the next session.' : 'Your back got tired. Try shorter sessions with an exercise in between.';
  screen(`<div class="mid center"><div style="width:100%"><div style="width:130px;margin:auto">${draw.spine(1 - share)}</div><h1>${Math.round(share * 100)}% tall</h1><p class="s">${comment}</p></div></div>
    <div class="st"><span><b>${clock(monitor.tallTime)}</b>Tall</span><span><b>${clock(monitor.slouchedTime)}</b>Slouching</span><span><b>${monitor.nudges}</b>Nudges</span></div>
    <div class="strip">${draw.strip(moments, 40)}</div>
    <div class="foot"><button data-pick="card">Share card</button><button class="q" data-pick="done">Done</button></div>`);
  if (await pick() === 'card') {
    await shareCard(`<p>I sat tall for</p><div class="huge">${Math.round(share * 100)}%</div><p>of ${total < 60 ? `${Math.round(total)} seconds` : `${Math.round(total / 60)} minutes`} at my desk</p>
      <div class="strip">${draw.strip(moments, 40)}</div><p>${monitor.nudges} ${monitor.nudges === 1 ? 'nudge' : 'nudges'} to sit up</p>`);
  }
  closeFlow();
}

/** A full-screen card to screenshot, since the page isn't allowed to open the share sheet. */
async function shareCard(html) {
  screen(`<div class="share"><div class="name">Plumb</div>${html}<p class="small">My phone's camera checks my posture</p></div><p class="f center">Take a screenshot to share this.</p><button class="q" data-pick="done">Done</button>`);
  await pick();
}

// ---- Posture check

const QUESTIONS = [
  ['touches', 'Back to the wall', "Stand with your heels 5 to 10 cm from a wall, your bottom and shoulder blades touching it. Look straight ahead and don't push your head back.", 'Does the back of your head touch the wall?',
    [['It touches', true], ["It doesn't touch", false]]],
  ['back', 'Stay at the wall', 'Slide a flat hand between the wall and your lower back.', 'How much room is there?',
    [['My hand only just fits', 0], ['My hand slides easily, with room left', 1], ['My whole fist fits', 2]]],
  ['pencils', 'Two pencils', 'Hold a pencil or pen in each fist and let your arms hang loosely by your sides. Shake them out first.', 'Which way do the pencils point?',
    [['Straight ahead', 0], ['A little toward each other', 1], ['Clearly toward each other', 2]]],
];

async function checkFlow(me) {
  screen(`<h1>Set up the ${isPhone ? 'phone' : 'camera'}</h1><ol class="card">
      <li>Stand it upright at about chest height, screen facing you. If it leans back, your angle reads too high.</li>
      <li>Stand one to two metres away. It only needs to see you from head to hips.</li>
      <li>Wear something close-fitting, and tie long hair back so your ears show.</li>
      <li>Turn the volume up. Plumb tells you what to do.</li>
      <li>Stand the way you normally do and look straight ahead, not at the ${isPhone ? 'phone' : 'screen'}. A tone tells you when to turn.</li>${isPhone && !wakeLock ? '<li>In iPhone Settings, under Display & Brightness, set Auto-Lock to 5 minutes. This browser can\'t stop the screen from locking.</li>' : ''}</ol>
    <p class="f">Pictures are measured as they arrive and never saved. Only a few points are kept, to draw your outline.</p>
    <div class="mid"></div>
    <div class="foot"><button data-pick="camera">Ready</button><button class="q" data-pick="skip">Skip the camera part</button></div>`);
  const check = { date: Date.now(), side: null, front: null, answers: {} };
  if (await pick() === 'camera') {
    say('Starting the camera.');
    await tilt.start();
    if (flow !== me) throw new Closed();
    await openCamera(me);
    check.side = await capture(me, 'side', 'Stand side-on, with your head and hips in view. Look straight ahead.');
    chime(587.3);
    check.front = await capture(me, 'front', 'Got it. Now turn to face the camera.');
    chime(587.3);
    camera.close();
    tilt.stop();
    lines.clear();
    say('All done. Come back for three quick questions.');
  }
  for (const [key, title, setup, question, choices] of QUESTIONS) {
    screen(`<h1>${title}</h1><p>${setup}</p><p><b>${question}</b></p><div class="mid"></div>
      ${choices.map(([label], i) => `<button class="choice" data-pick="${i}">${label}</button>`).join('')}<button class="q" data-pick="skip">Skip</button>`);
    const answer = await pick();
    if (answer !== 'skip') check.answers[key] = choices[answer][1];
  }
  check.date = Date.now();
  if (findings(check).some(f => f.level !== null)) {
    checks.push(check);
    save('plumb-checks', checks);
  }
  screen(`<h1>Your posture</h1>${resultHTML(check)}<div class="foot"><button data-pick="plan">See your exercises</button><button class="q" data-pick="card">Share card</button></div>`);
  if (await pick() === 'card') {
    await shareCard(`<p>My posture check</p><div class="mine">${check.side ? draw.outline(check.side, '#fff') : ''}<ul>${findings(check).filter(f => f.level !== null)
      .map(f => `<li><b>${SIGNS[f.sign].title}</b>${LEVELS[f.level]}</li>`).join('')}</ul></div><p>${plan().length} exercises picked to fit</p>`);
  }
  closeFlow();
  location.hash = 'exercises';
}

/** Talks the person into place and returns the measured view once they hold still, or null if skipped. */
function capture(me, view, opening) {
  const poses = new PoseCapture(view), begin = performance.now() / 1000 + 5;
  let lastSpoken = opening, lastTime = performance.now() / 1000, hintSince = 0, hint = '';
  screen(`<div class="ticks"><span id="head">Head</span><span id="hips">Hips</span><span id="turned">${view === 'side' ? 'Side view' : 'Front view'}</span></div><p class="said" id="said">${opening}</p><div class="bar"><i id="progress"></i></div><button class="q" data-pick="skip">Skip this view</button>`, 'whole');
  say(opening);
  return Promise.race([me.failed, pick().then(() => null), new Promise(done => {
    camera.watch((pose, now) => {
      const seen = pose && (view === 'side' ? sideView(pose) : frontView(pose));
      const label = !seen ? null : view === 'side' ? { text: `${Math.round(Math.max(seen.angle, 0))}°`, at: 'nose' } : { text: `${Math.round(Math.abs(seen.tilt))}°`, at: 'leftShoulder' };
      lines.follow(pose, view === 'side' && seen && headLevel(seen.angle) ? lines.SLOUCH : lines.TALL, label);
      for (const [id, right] of Object.entries(poses.steps(pose))) $(id).className = right ? 'on' : '';
      if (now < begin) return;
      const lean = tilt.advice();
      poses.add(lean ? null : pose, now);
      if (lean) poses.hint = lean;
      else if (!pose && camera.isDark()) poses.hint = "It's too dark to see you. Turn on a light.";
      $('progress').style.width = `${poses.progress * 100}%`;
      const result = poses.result;
      if (result) {
        camera.watch(null, me.fail);
        done(result);
        return;
      }
      $('said').textContent = poses.hint;
      if (poses.hint !== hint) [hint, hintSince] = [poses.hint, now];
      // New advice is spoken soon, but only once it has lasted, because the detector flickers.
      if (now - lastTime > (hint === lastSpoken ? 12 : 3.5) && now - hintSince > 0.8) {
        lastSpoken = poses.hint;
        lastTime = now;
        say(poses.hint);
      }
    }, me.fail);
  })]);
}

// ---- Exercise player

async function playFlow(me, exercises, countsAsPlan) {
  let elapsed = 0, paused = false, last = performance.now(), cue = '';
  $('body').onclick = event => {
    const action = event.target.closest('[data-act]')?.dataset.act;
    if (action === 'pause') paused = !paused;
    if (action === 'next') elapsed += momentAt(exercises, elapsed)?.left ?? 0;
    if (action) show();
  };
  const show = () => {
    const now = momentAt(exercises, elapsed);
    if (!now) return;
    const e = exercises[now.index], next = `${now.index} ${now.leadIn} ${now.otherSide}`;
    if (next !== cue) {
      const isNew = !cue.startsWith(`${now.index} `);
      cue = next;
      if (now.leadIn) say(`${now.index ? 'Next' : 'First'}, ${e.name}. ${e.steps[0]}`);
      else say(now.otherSide ? 'Change sides.' : 'Begin.');
      if (isNew) {
        screen(`<div class="top"><span class="s">${exercises.length > 1 ? `${now.index + 1} of ${exercises.length}` : ''}</span></div><div class="bar"><i id="progress"></i></div>
          <div class="center" style="max-width:170px;width:100%;margin:auto">${draw.exercise(e)}</div><h1 class="center">${e.name}</h1>
          <ol class="card">${e.steps.map(s => `<li>${s}</li>`).join('')}</ol><div class="mid"></div>
          <div class="foot"><p class="center" id="phase"></p><p class="clock" id="clock"></p>
          <div class="two"><button data-act="pause" id="pauseButton"></button><button data-act="next" id="nextButton"></button></div></div>`);
      }
    }
    $('progress').style.width = `${100 * elapsed / duration(exercises)}%`;
    $('phase').textContent = paused ? 'Paused' : now.leadIn ? 'Get ready' : now.otherSide ? 'Other side' : 'Go';
    $('clock').textContent = clock(Math.ceil(now.left));
    $('pauseButton').textContent = paused ? 'Resume' : 'Pause';
    $('nextButton').textContent = now.leadIn ? 'Start now' : 'Skip';
  };
  while (momentAt(exercises, elapsed)) {
    show();
    await pause(me, 200);
    const now = performance.now();
    // A longer step means the page was in the background, which pauses the plan.
    if (!paused) elapsed += Math.min((now - last) / 1000, 1);
    last = now;
  }
  if (countsAsPlan) {
    workouts.push(Date.now());
    save('plumb-workouts', workouts);
  }
  say('All done. Well done.');
  screen(`<div class="mid center"><div>${draw.spine(0)}<h1>Done for today</h1><p class="s">${countsAsPlan ? `That's ${planDays()} of the last 7 days. Aim for three or more.` : ''}</p></div></div><button data-pick="done">Finish</button>`);
  await pick();
  closeFlow();
}

// ---- Start

if (!isPhone) $('startNote').textContent = 'Your webcam watches your head and shoulders, and Plumb chimes when you slouch. It keeps going while you use other windows.';
drawPages();
showPage();
try {
  await camera.loadDetector();
  $('start').textContent = 'Start session';
  $('start').disabled = false;
} catch (error) {
  console.error(error);
  $('start').textContent = "The posture detector couldn't load";
  $('startNote').textContent = 'Reload the page, or try the latest Safari, Chrome or Edge.';
}
