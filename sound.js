let audio, utterance, spoke = false;

/** Call from a tap: iPhones allow sound and speech only after one. */
export function unlock() {
  try {
    // Without this, the iPhone's ring switch mutes the chime.
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    audio ??= new AudioContext();
    audio.resume();
    // iPhones let a page speak later only if it first spoke during a tap.
    if (!spoke && 'speechSynthesis' in window) {
      spoke = true;
      speechSynthesis.speak(new SpeechSynthesisUtterance(' '));
    }
  } catch (error) { console.error(error); }
}

export function chime(...notes) {
  unlock();
  if (!audio) return;
  notes.forEach((pitch, i) => {
    const at = audio.currentTime + 0.05 + i * 0.22;
    const tone = audio.createOscillator(), volume = audio.createGain();
    tone.frequency.value = pitch;
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(0.35, at + 0.01);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.9);
    tone.connect(volume).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 1);
  });
}

export function say(text) {
  if (!('speechSynthesis' in window)) return;
  if (speechSynthesis.speaking) speechSynthesis.cancel();
  // Kept in a variable, because Safari can drop speech whose object is thrown away.
  utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = navigator.language.startsWith('en') ? navigator.language : 'en-US';
  speechSynthesis.speak(utterance);
}

export function hush() {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}
