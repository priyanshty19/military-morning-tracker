// Keep a single permission grant for a voice interaction. The audio track is
// disabled between clips, including while Goku is reading back the draft.
const entryLimit = 30;
const poll = 40;

export async function openMicrophone(signal) {
  const mimeType = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']
    .find(type => window.MediaRecorder?.isTypeSupported(type));
  if (!mimeType || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Recording is unavailable here. Type your entry instead.');
  }
  let stream, context, source, analyser, delay, destination;
  let disposed = false;
  const mute = value => stream?.getAudioTracks().forEach(track => { track.enabled = !value; });
  function release() {
    if (disposed) return;
    disposed = true;
    signal.removeEventListener('abort', release);
    stream?.getTracks().forEach(track => track.stop());
    destination?.stream.getTracks().forEach(track => track.stop());
    source?.disconnect();
    delay?.disconnect();
    analyser?.disconnect();
    context?.close().catch(() => {});
  }
  signal.addEventListener('abort', release, { once: true });
  // Start Web Audio in the tap handler, before awaiting the permission prompt.
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    context = new Audio();
    context.resume().catch(() => {});
  } catch { /* Manual Stop is still usable. */ }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (error) {
    release();
    if (signal.aborted) return;
    throw new Error(error.name === 'NotAllowedError'
      ? 'Microphone access was denied. Allow it in your browser settings or type below.'
      : 'Couldn’t start the microphone. Try again or type below.');
  }
  if (signal.aborted) {
    stream.getTracks().forEach(track => track.stop());
    return;
  }
  if (context) {
    try {
      source = context.createMediaStreamSource(stream);
      analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
    } catch { analyser = null; }
  }
  const automatic = () => Boolean(analyser && context.state === 'running');
  const canRepeat = () => Boolean(automatic() && context.createDelay && context.createMediaStreamDestination);
  const frame = analyser && new Float32Array(analyser.fftSize);
  function volume() {
    analyser.getFloatTimeDomainData(frame);
    let power = 0;
    for (const sample of frame) power += sample * sample;
    return Math.sqrt(power / frame.length);
  }

  // In repeat mode, detect sound locally during the rest period. A short
  // delay retains the first syllable without recording the rest period.
  function delayedStream() {
    if (!destination) {
      delay = context.createDelay(1);
      delay.delayTime.value = .35;
      destination = context.createMediaStreamDestination();
      source.connect(delay);
      delay.connect(destination);
    }
    return destination.stream;
  }

  async function capture({ kind = 'entry', onStart, onSpeech } = {}) {
    const answer = kind === 'answer';
    const repeat = kind === 'next';
    if (disposed || signal.aborted) return;
    if ((answer || repeat) && !automatic()) throw new Error('Voice detection is unavailable. Use the on-screen controls.');
    let recorder, timer, interval, abort, stopped = false;
    const chunks = [];
    mute(false);
    try {
      const clip = await new Promise((resolve, reject) => {
        let noise = .004, streak = 0, speechStart = 0, lastVoice = 0;
        const input = repeat ? delayedStream() : stream;
        abort = () => resolve();
        signal.addEventListener('abort', abort, { once: true });
        function end(reason) {
          if (stopped) return;
          stopped = true;
          if (reason) { reject(new Error(reason)); return; }
          if (!recorder || recorder.state !== 'recording') return reject(new Error('Recording was interrupted.'));
          recorder.stop();
        }
        function start() {
          clearTimeout(timer);
          recorder = new MediaRecorder(input, { mimeType, audioBitsPerSecond: 64000 });
          recorder.addEventListener('dataavailable', event => { if (event.data.size) chunks.push(event.data); });
          recorder.addEventListener('error', () => reject(new Error('Recording was interrupted.')), { once: true });
          recorder.addEventListener('stop', () => {
            if (!stopped) return reject(new Error('Recording was interrupted.'));
            resolve(new Blob(chunks, { type: recorder.mimeType || mimeType }));
          }, { once: true });
          recorder.start();
          timer = setTimeout(() => {
            if (answer) return end('No clear reply. Nothing saved.');
            end(automatic() && !speechStart ? 'No speech detected. Try again or type below.' : '');
          }, answer ? 8000 : entryLimit * 1000);
          onStart?.(() => end(), automatic());
        }
        if (repeat) timer = setTimeout(() => end('Listening ended after three minutes. Tap Goku to resume.'), 180000);
        else start();

        if (!analyser) return;
        interval = setInterval(() => {
          if (signal.aborted || stopped) return;
          if (!automatic()) {
            if (answer || repeat) end('Microphone paused. Use the on-screen controls.');
            return;
          }
          try {
            const rms = volume();
            const now = performance.now();
            const threshold = Math.max(.011, noise * (speechStart ? 1.8 : 2.6));
            if (rms >= threshold) {
              streak++;
              if (!speechStart && streak >= (answer ? 3 : 4)) {
                speechStart = now - (streak - 1) * poll;
                if (repeat) start();
                onSpeech?.();
              }
              if (speechStart && streak >= 2) lastVoice = now;
            } else {
              streak = 0;
              if (!speechStart) noise = noise * .9 + rms * .1;
            }
            if (!speechStart) return;
            if (answer && lastVoice - speechStart > 1800) return end('Use a single word to confirm. Nothing saved.');
            if (now - lastVoice >= (answer ? 850 : 1350)) end();
          } catch {
            end('Voice detection stopped. Try again or type below.');
          }
        }, poll);
      });
      if (signal.aborted) return;
      if (!clip?.size || clip.size > 2_500_000) throw new Error('The recording could not be read. Try a shorter message.');
      return clip;
    } finally {
      clearTimeout(timer);
      clearInterval(interval);
      if (abort) signal.removeEventListener('abort', abort);
      mute(true);
      if (recorder?.state === 'recording') recorder.stop();
    }
  }

  return { capture, release, automatic, canRepeat };
}

// The regular chat composer returns an editable transcript, never a save.
export async function recordNote(signal, onStart) {
  const mic = await openMicrophone(signal);
  try { return await mic?.capture({ onStart }); }
  finally { mic?.release(); }
}
