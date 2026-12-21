// Owns: browser video re-encode for the CMS sign-language upload, with WebCodecs through mediabunny: at most 720p (1280x720 box), at most
// 30 fps, about 1.2 Mbps video, about 64 kbps audio when an encoder exists. MP4 (H.264) when the browser can encode it, else WebM (VP9/VP8).
// Falls back to the original file (reason in `notes`) when WebCodecs or the encoder is missing, the re-encode fails, or it is not smaller.
// Lazy loaded by index.ts; mediabunny is imported only when a video is chosen.
import { AUDIO_BITRATE, VIDEO_BITRATE } from './constants';
import { fitVideoSize, keepCompressed, outputFrameRate, type CompressionOutcome } from './plan';

const safeBaseName = (name: string) => name.replace(/\.[^.]*$/, '').replace(/[\\/\0-\x1f\x7f]/g, '_').slice(0, 120) || 'video';
const label = (type: string) => (type === 'video/mp4' ? 'MP4' : type === 'video/webm' ? 'WebM' : type);

export async function compressVideo(file: File, onProgress: (percent: number) => void = () => {}): Promise<CompressionOutcome> {
  const started = performance.now();
  const keep = (notes: string[], width?: number, height?: number): CompressionOutcome => ({ file, compressed: false, originalBytes: file.size, outputBytes: file.size, format: label(file.type), width, height, notes, durationMs: Math.round(performance.now() - started) });
  if (typeof VideoEncoder === 'undefined' || typeof VideoDecoder === 'undefined') return keep(['this browser has no WebCodecs video support']);
  onProgress(0);
  let input: import('mediabunny').Input | null = null;
  try {
    const mb = await import('mediabunny');
    input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
    const track = await input.getPrimaryVideoTrack();
    if (!track) return keep(['the file has no video track']);
    const sourceWidth = await track.getDisplayWidth(); const sourceHeight = await track.getDisplayHeight();
    const stats = await track.computePacketStats(150).catch(() => null);
    const frameRate = outputFrameRate(stats?.averagePacketRate);
    const size = fitVideoSize(sourceWidth, sourceHeight);
    const encodeProbe = { width: size.width, height: size.height, bitrate: VIDEO_BITRATE, frameRate };
    const mp4Codec = await mb.getFirstEncodableVideoCodec(['avc'], encodeProbe);
    const webmCodec = mp4Codec ? null : await mb.getFirstEncodableVideoCodec(['vp9', 'vp8'], encodeProbe);
    const videoCodec = mp4Codec || webmCodec;
    if (!videoCodec) return keep(['this browser cannot encode H.264, VP9 or VP8 video'], sourceWidth, sourceHeight);
    const toMp4 = Boolean(mp4Codec);
    const notes: string[] = [];

    const audioTrack = await input.getPrimaryAudioTrack();
    let audioOptions: import('mediabunny').ConversionAudioOptions = { discard: true };
    if (audioTrack) {
      const channels = Math.min(2, await audioTrack.getNumberOfChannels());
      const sampleRate = await audioTrack.getSampleRate();
      const audioCodec = await mb.getFirstEncodableAudioCodec(toMp4 ? ['aac', 'opus'] : ['opus', 'vorbis'], { numberOfChannels: channels, sampleRate, bitrate: AUDIO_BITRATE });
      if (audioCodec) audioOptions = { codec: audioCodec, numberOfChannels: channels, bitrate: AUDIO_BITRATE, forceTranscode: true };
      else { notes.push('audio dropped: no AAC/Opus encoder in this browser'); console.warn('[media-compress] audio dropped: no AAC/Opus encoder in this browser'); }
    }

    const output = new mb.Output({ format: toMp4 ? new mb.Mp4OutputFormat({ fastStart: 'in-memory' }) : new mb.WebMOutputFormat(), target: new mb.BufferTarget() });
    const conversion = await mb.Conversion.init({
      input, output, showWarnings: false,
      video: { width: size.width, height: size.height, fit: 'fill', frameRate, codec: videoCodec, bitrate: VIDEO_BITRATE, forceTranscode: true },
      audio: audioOptions,
    });
    if (!conversion.isValid) return keep([`re-encode is not possible (${conversion.discardedTracks.map(item => item.reason).join(', ') || 'no usable tracks'})`], sourceWidth, sourceHeight);
    if (audioTrack && conversion.discardedTracks.some(item => item.track.isAudioTrack())) notes.push('audio dropped: it could not be decoded or encoded');
    conversion.onProgress = progress => onProgress(Math.min(99, progress * 100));
    await conversion.execute();
    const buffer = output.target.buffer;
    if (!buffer) return keep([...notes, 're-encode produced no data'], sourceWidth, sourceHeight);
    if (!keepCompressed(file.size, buffer.byteLength)) return keep([...notes, `re-encoded result (${buffer.byteLength} B) is not smaller`], sourceWidth, sourceHeight);
    onProgress(100);
    const type = toMp4 ? 'video/mp4' : 'video/webm';
    return {
      file: new File([buffer], `${safeBaseName(file.name)}${toMp4 ? '.mp4' : '.webm'}`, { type }),
      compressed: true, originalBytes: file.size, outputBytes: buffer.byteLength, format: `${label(type)} ${videoCodec === 'avc' ? 'H.264' : videoCodec.toUpperCase()}`,
      width: size.width, height: size.height, notes, durationMs: Math.round(performance.now() - started),
    };
  } catch (reason) {
    return keep([`re-encode failed (${reason instanceof Error ? reason.message : String(reason)})`]);
  } finally { input?.dispose(); }
}
