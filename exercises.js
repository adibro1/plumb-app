// The same exercises and plan rules as the iPhone app (Plumb/Core/Exercises.swift).
// `figure` is a drawing in a 120 x 100 box: strokes, a head [x, y], and props (wall, floor, chair).

export const EXERCISES = [
  { id: 'chin-tuck', name: 'Chin tuck', purpose: 'Strengthens the front of the neck', seconds: 40, helps: ['head'],
    steps: ['Sit or stand tall and look straight ahead.', 'Slide your chin straight back, as if making a double chin.', 'Hold for 5 seconds, let go, and repeat.'],
    figure: { head: [58, 34, 17], body: 'M54 51V66M28 94Q30 68 54 66Q78 68 80 94', arrow: 'M104 34H84' } },
  { id: 'wall-angel', name: 'Wall angel', purpose: 'Strengthens the upper back', seconds: 45, helps: ['shoulders', 'head'],
    steps: ['Stand with your back and head against a wall, arms bent like a goalpost.', 'Slide your arms up the wall slowly, then back down.', 'Go only as high as you can with your lower back still.'],
    figure: { head: [60, 18], body: 'M60 30V62M60 62L51 94M60 62L69 94M60 36L40 40L36 18M60 36L80 40L84 18', arrow: 'M24 30V10M96 30V10' } },
  { id: 'doorway', name: 'Doorway chest stretch', purpose: 'Loosens a tight chest', seconds: 40, helps: ['shoulders'],
    steps: ['Rest your forearms on both sides of a door frame, elbows at shoulder height.', 'Step one foot through until you feel a gentle stretch.', 'Breathe slowly and keep your ribs down.'],
    figure: { prop: 'M28 4V96M92 4V96', head: [60, 24], body: 'M60 36V64M60 64L50 94M60 64L72 92M60 40L32 42L32 20M60 40L88 42L88 20' } },
  { id: 'blade-squeeze', name: 'Shoulder blade squeeze', purpose: 'Wakes up the muscles between your shoulder blades', seconds: 40, helps: ['shoulders', 'uneven', 'head'],
    steps: ['Let your arms hang by your sides.', 'Draw your shoulder blades together and down, both sides evenly.', 'Hold for 5 seconds, let go, and repeat.'],
    figure: { head: [60, 18], body: 'M60 30V62M60 62L51 94M60 62L69 94M60 34L42 38L38 62M60 34L78 38L82 62', arrow: 'M22 46H36M98 46H84' } },
  { id: 'back-extension', name: 'Seated back extension', purpose: 'Loosens a stiff upper back', seconds: 30, helps: ['shoulders'],
    steps: ['Sit with your upper back against the top of a steady chair.', 'Support your head with your hands.', 'Lean back gently over the chair, then return. Repeat slowly.'],
    figure: { prop: 'M44 40V96M44 70H78V96', head: [30, 24], body: 'M40 33Q50 46 52 66H82V94M42 36L52 18L34 14' } },
  { id: 'hip-flexor', name: 'Kneeling hip stretch', purpose: 'Loosens the front of the hips, tight from sitting', seconds: 60, sides: true, helps: ['back'],
    steps: ['Kneel on one knee with the other foot in front.', 'Tuck your tailbone under and squeeze the buttock of the kneeling leg.', 'Shift forward a little until the front of that hip stretches. Change sides halfway through.'],
    figure: { prop: 'M8 95H112', head: [58, 14], body: 'M58 26V56M58 56L82 62V93M58 56L42 91H18M58 32L64 52', arrow: 'M92 46H108' } },
  { id: 'bridge', name: 'Glute bridge', purpose: 'Strengthens the buttocks', seconds: 45, helps: ['back'],
    steps: ['Lie on your back with your knees bent and feet flat.', 'Squeeze your buttocks and lift your hips into a straight line.', 'Pause at the top, lower slowly, and repeat.'],
    figure: { prop: 'M8 95H112', head: [16, 82], body: 'M28 84L62 60L88 46V92M30 88H56', arrow: 'M62 44V24' } },
  { id: 'pelvic-tilt', name: 'Pelvic tilt', purpose: 'Teaches your stomach muscles to level your hips', seconds: 45, helps: ['back'],
    steps: ['Lie on your back with your knees bent and feet flat.', 'Tighten your stomach and press your lower back into the floor.', 'Hold for 5 seconds, let go, and repeat.'],
    figure: { prop: 'M8 95H112', head: [16, 82], body: 'M28 86H66L86 56L98 91', arrow: 'M54 54V74' } },
  { id: 'plank', name: 'Plank', purpose: 'Strengthens your middle', seconds: 30, helps: ['back'],
    steps: ['Rest on your forearms and toes, or on your knees to make it easier.', 'Keep a straight line from head to heels, stomach tight.', 'Stop when your lower back starts to sag.'],
    figure: { prop: 'M8 95H112', head: [18, 54], body: 'M30 60L104 84L106 91M34 62V90H18' } },
  { id: 'neck-side', name: 'Neck side stretch', purpose: 'Loosens the muscles that lift your shoulders', seconds: 40, sides: true, helps: ['uneven', 'head'],
    steps: ['Lower one ear toward the shoulder on that side.', 'Keep the other shoulder heavy.', 'Change sides halfway through.'],
    figure: { head: [74, 35, 16], body: 'M63 49L56 66M28 94Q30 68 56 66Q80 68 82 94', arrow: 'M80 10Q100 18 102 38' } },
  { id: 'side-bend', name: 'Standing side bend', purpose: 'Loosens your sides', seconds: 40, sides: true, helps: ['uneven'],
    steps: ['Stand with your feet hip-width apart and reach one arm overhead.', 'Bend gently to the other side without leaning forward.', 'Change sides halfway through.'],
    figure: { head: [72, 22], body: 'M66 33Q56 46 56 62M56 62L47 94M56 62L65 94M64 38Q50 14 82 6M64 38L78 54L72 68', arrow: 'M94 14Q106 24 106 38' } },
];

const PLAN_SIZE = 6;
const GENERAL = ['chin-tuck', 'wall-angel', 'doorway', 'hip-flexor', 'bridge'];

/** Up to six exercises. Signs take turns choosing, clearest first. */
export function planFor(findings) {
  const signs = findings.filter(f => f.level > 0).sort((a, b) => b.level - a.level).map(f => f.sign);
  if (!signs.length) return EXERCISES.filter(e => GENERAL.includes(e.id));
  const plan = [];
  for (let more = true; more && plan.length < PLAN_SIZE;) {
    more = false;
    for (const sign of signs) {
      const next = plan.length < PLAN_SIZE && EXERCISES.find(e => e.helps.includes(sign) && !plan.includes(e));
      if (next) {
        plan.push(next);
        more = true;
      }
    }
  }
  return plan;
}

const LEAD_IN = 12;
export const duration = plan => plan.reduce((sum, e) => sum + LEAD_IN + e.seconds, 0);

/** Where a running plan stands: a short lead-in, then the exercise, for each in turn. Null when done. */
export function momentAt(plan, elapsed) {
  let start = 0;
  for (const [index, exercise] of plan.entries()) {
    const begin = start + LEAD_IN, end = begin + exercise.seconds;
    if (elapsed < begin) return { index, leadIn: true, left: begin - elapsed };
    if (elapsed < end) return { index, leadIn: false, left: end - elapsed, otherSide: !!exercise.sides && elapsed >= (begin + end) / 2 };
    start = end;
  }
  return null;
}
