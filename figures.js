// Drawings. Every value placed in the markup is a number or a constant from this app.

/** A seated back against a plumb line. slouch goes from 0 (tall) to 1. */
export function spine(slouch, color = 'var(--chalk)') {
  const s = Math.min(Math.max(slouch, 0), 1.25), x = v => v * 160, y = v => v * 200;
  return `<svg viewBox="0 0 170 200" aria-hidden="true">
    <path d="M80 0V180" stroke="var(--sub)" stroke-opacity=".6" stroke-width="1.2" stroke-dasharray="2 4"/>
    <path d="M74 180h12v7l-6 13-6-13z" fill="var(--brass)"/>
    <path d="M80 168C${x(.5 - .22 * s)} 136 ${x(.5 - .16 * s)} ${y(.4 + .02 * s)} ${x(.5 + .17 * s)} ${y(.33 + .1 * s)}" fill="none" stroke="${color}" stroke-width="12" stroke-linecap="round"/>
    <circle cx="${x(.5 + .31 * s)}" cy="${y(.17 + .16 * s)}" r="20" fill="${color}"/></svg>`;
}

/** The person's own side view, from the joints the camera measured, with a plumb line through the shoulder. */
export function outline({ outline, angle, facesRight }, color) {
  const [ear, shoulder] = outline, lowest = outline.at(-1);
  // An outline that stops at the hips is drawn smaller, or a head held forward would leave the picture.
  const scale = (outline.length < 4 ? 125 : 168) / Math.max(ear.y - lowest.y, 0.01);
  const at = p => [55 + (p.x - shoulder.x) * scale, 192 - (p.y - lowest.y) * scale];
  const [hx, hy] = at(ear);
  return `<svg viewBox="0 0 110 200" role="img" aria-label="Side view, head ${Math.round(Math.max(angle, 0))} degrees forward">
    <path d="M55 0V200" stroke="var(--sub)" stroke-opacity=".7" stroke-dasharray="2 4"/>
    <polyline points="${outline.map(at).join(' ')}" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="${hx}" cy="${hy}" r="11" fill="${color}"/><circle cx="${hx + (facesRight ? 11.5 : -11.5)}" cy="${hy}" r="3.4" fill="${color}"/></svg>`;
}

export function exercise({ figure: { head: [x, y, r = 10], body, prop, arrow } }) {
  return `<svg class="fig" viewBox="0 0 120 100" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
    ${prop ? `<path d="${prop}" stroke="var(--sub)" stroke-opacity=".55" stroke-width="4"/>` : ''}
    <path d="${body}" stroke="currentColor" stroke-width="7"/><circle cx="${x}" cy="${y}" r="${r}" fill="currentColor"/>
    ${(arrow?.split(/(?=M)/) ?? []).map(d => `<path d="${d}" stroke="var(--brass)" stroke-width="3.5" marker-end="url(#tip)"/>`).join('')}
    <defs><marker id="tip" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M1 1L8 5L1 9" stroke="var(--brass)" stroke-width="2.4" fill="none"/></marker></defs></svg>`;
}

/** A posture score a second, as bars. Longer sessions are averaged down to fit. */
export function strip(moments, bars) {
  const each = Math.max(moments.length / bars, 1);
  const groups = Array.from({ length: Math.min(bars, moments.length) }, (_, i) => moments.slice(Math.floor(i * each), Math.max(Math.floor((i + 1) * each), Math.floor(i * each) + 1)));
  return groups.map(group => {
    const score = group.reduce((sum, m) => sum + m.score, 0) / group.length;
    const slouching = group.filter(m => m.slouching).length * 2 > group.length;
    return `<i class="${slouching ? 'on' : ''}" style="height:${Math.max(score, 12)}%"></i>`;
  }).join('');
}
