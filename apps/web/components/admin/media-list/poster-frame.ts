// Owns: the still picture of an uploaded video, taken in this browser: the first frame around 0.5 to 1 s that is not black.
// Does not own: compressing or storing it (../venue/upload-media.ts). Returns null when the browser cannot read the video: the card then shows its first frame.
const TIMES = [.5, .75, 1, 1.5, 2];
const DARK = 24; // mean brightness (0-255) below which a frame counts as black
const TIMEOUT_MS = 8000;

export function posterFrame(file: Blob, timeoutMs = TIMEOUT_MS): Promise<File | null> {
  return new Promise(resolve => {
    const video = document.createElement('video'); const src = URL.createObjectURL(file);
    let index = 0; let last: HTMLCanvasElement | null = null;
    const done = (canvas: HTMLCanvasElement | null) => {
      clearTimeout(timer); video.onloadedmetadata = video.onseeked = video.onerror = null; video.removeAttribute('src'); URL.revokeObjectURL(src);
      if (!canvas) return resolve(null);
      canvas.toBlob(blob => resolve(blob ? new File([blob], 'poster.png', { type: 'image/png' }) : null), 'image/png');
    };
    const timer = setTimeout(() => done(last), timeoutMs);
    const seek = () => { video.currentTime = Math.min(TIMES[index], Math.max(0, (video.duration || TIMES[index]) * .9)); };
    video.onloadedmetadata = seek; video.onerror = () => done(last);
    video.onseeked = () => {
      const canvas = document.createElement('canvas'); canvas.width = video.videoWidth; canvas.height = video.videoHeight;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context || !canvas.width || !canvas.height) return done(null);
      context.drawImage(video, 0, 0);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height); let sum = 0; let count = 0;
      for (let i = 0; i < data.length; i += 4 * 97) { sum += .299 * data[i] + .587 * data[i + 1] + .114 * data[i + 2]; count++; }
      last = canvas;
      if (sum / count >= DARK || ++index >= TIMES.length) done(canvas); else seek();
    };
    video.preload = 'auto'; video.muted = true; video.playsInline = true; video.src = src;
  });
}
