// Owns: compressing one video with WebCodecs through mediabunny, inside the worker: keep the picture data at once when it already plays everywhere at a
// modest bitrate (and afterwards when re-encoding it would not save 15%), else find
// for this video the lowest bitrate that reaches the quality target (short samples, SSIM against the source frames, matched by frame index, never by
// timestamp: WebM rounds those), encode all of it, check other places in the result, and step up once if they miss. An H.264 MP4 always, and an AV1
// (else VP9) copy when it is at least 15% smaller. Decisions are in video-plan.ts, numbers in constants.ts.
// Checked in a real browser only (tests/e2e/video-compress.qa.spec.ts).
import type { Input, VideoCodec, VideoSample } from 'mediabunny';
import { AUDIO_BITRATE, VIDEO_BOX, VIDEO_BOX_SMALL, VIDEO_CHECK_AT, VIDEO_FRAME_CACHE_BYTES, VIDEO_FRAMES_PER_SAMPLE, VIDEO_KEYFRAME_SECONDS, VIDEO_MAX_BYTES, VIDEO_MODERN_SAVING, VIDEO_MODERN_START, VIDEO_PARALLEL_SAMPLES, VIDEO_REENCODE_SAVING, VIDEO_SAMPLE_SECONDS, VIDEO_SEARCH_AT, VIDEO_SIZE_MARGIN, VIDEO_SCORE_NOISE, VIDEO_STEP_UP, VIDEO_TARGET, VIDEO_WARMUP_SECONDS } from './constants';
import { bitrateFitting, fitBox, keepsOriginal, outputFrameRate, pickedFrames, playsEverywhere, predictedBytes, reaches, sampleStarts, scoreOf, searchBitrate, startBitrate, worthReencoding, type Found, type Score, type VideoCodecName } from './video-plan';
import { lumaSimilarity } from './ssim';
import type { Size } from './plan';
import type { EncodedVideo, VideoBoxName, VideoPhase, VideoResult } from './video-types';

type Report = (phase: VideoPhase, percent: number) => void;
type Mb = typeof import('mediabunny');
type Frames = { times: number[]; bytes: number[] };
const LABEL: Record<VideoCodecName, string> = { avc: 'H.264', av1: 'AV1', vp9: 'VP9' };

/** The presentation times of every frame in order, and each one's size in the file. */
async function framesOf(mb: Mb, track: import('mediabunny').InputVideoTrack): Promise<Frames> {
  const list: [number, number][] = [];
  for await (const packet of new mb.EncodedPacketSink(track).packets(undefined, undefined, { metadataOnly: true })) list.push([packet.timestamp, packet.byteLength]);
  list.sort((a, b) => a[0] - b[0]);
  return { times: list.map(item => item[0]), bytes: list.map(item => item[1]) };
}

/** Luma of a frame drawn at the stored size. */
function lumaReader(size: Size) {
  const canvas = new OffscreenCanvas(size.width, size.height);
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.imageSmoothingQuality = 'high';
  return {
    canvas,
    draw(sample: VideoSample) { sample.draw(context, 0, 0, size.width, size.height); },
    luma(): Uint8Array {
      const { data } = context.getImageData(0, 0, size.width, size.height); const out = new Uint8Array(size.width * size.height);
      for (let i = 0; i < out.length; i++) out[i] = (data[i * 4]! * 54 + data[i * 4 + 1]! * 183 + data[i * 4 + 2]! * 19) >> 8;
      return out;
    },
  };
}

/** A stretch of the source: which frames to score, and their pictures at the stored size. */
type Sample = { start: number; length: number; picked: number[]; reference: Uint8Array[] };

export async function compressVideoFile(file: File, boxName: VideoBoxName, report: Report): Promise<VideoResult> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoDecoder === 'undefined') return { kind: 'original', notes: ['this browser has no WebCodecs video support'] };
  const mb = await import('mediabunny');
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  try { return await run(mb, input, file, boxName, report); }
  finally { input.dispose(); }
}

async function run(mb: Mb, input: Input, file: File, boxName: VideoBoxName, report: Report): Promise<VideoResult> {
  report('analysing', 0);
  const track = await input.getPrimaryVideoTrack();
  if (!track) return { kind: 'original', notes: ['the file has no video track'] };
  const width = await track.getDisplayWidth(); const height = await track.getDisplayHeight();
  // Every packet: the average bitrate of the whole film decides whether it is searched.
  const stats = await track.computePacketStats().catch(() => null);
  const audio = await input.getPrimaryAudioTrack();
  const container = (await input.getMimeType()).startsWith('video/mp4') ? 'mp4' : 'other';
  const videoCodec = await track.getCodec(); const codecString = await track.getCodecParameterString();
  let box: { long: number; short: number } = boxName === 'sign' ? VIDEO_BOX_SMALL : VIDEO_BOX;
  const facts = { container, videoCodec, codecString, width, height, fps: stats?.averagePacketRate ?? null, audioCodec: audio ? await audio.getCodec() : null, bytes: file.size, videoBitrate: stats?.averageBitrate ?? null };

  /** The source's own picture and sound, with the index moved to the front. */
  const remux = async (): Promise<EncodedVideo | null> => {
    const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new mb.BufferTarget() });
    const conversion = await mb.Conversion.init({ input, output, showWarnings: false, tracks: 'primary' });
    if (!conversion.isValid) return null;
    await conversion.execute();
    return { buffer: output.target.buffer!, type: 'video/mp4', codecs: codecString!, label: LABEL.avc, score: { mean: 1, p5: 1 } };
  };
  if (keepsOriginal(facts, box, VIDEO_MAX_BYTES)) {
    const main = await remux();
    if (main) return { kind: 'encoded', kept: true, width, height, notes: [`already small (${(facts.videoBitrate! / 1e6).toFixed(1)} Mbps): the picture data is unchanged`], reduced: null, modern: null, main };
  }
  // Plays everywhere but large: the original stays the H.264 file unless a new one is clearly smaller.
  const original = playsEverywhere(facts, box, VIDEO_MAX_BYTES);
  if (!await track.canDecode()) return { kind: 'original', notes: [`this browser cannot decode the video (${codecString ?? videoCodec ?? 'unknown codec'})`], width, height };

  const notes: string[] = [];
  const source = await framesOf(mb, track);
  if (!source.times.length) return { kind: 'original', notes: ['the video has no frames'] };
  const frameDuration = source.times.length > 1 ? (source.times.at(-1)! - source.times[0]!) / (source.times.length - 1) : 1 / 30;
  const seconds = frameDuration * source.times.length;
  const sourceFps = 1 / frameDuration;
  const fps = outputFrameRate(sourceFps);
  const warmup = Math.round(VIDEO_WARMUP_SECONDS * sourceFps);
  const perSample = Math.max(1, Math.min(source.times.length, warmup + Math.round(VIDEO_SAMPLE_SECONDS * sourceFps)));

  // Sound: AAC beside H.264, Opus beside AV1 and VP9 in WebM.
  let audioShape: { numberOfChannels: number; sampleRate: number } | null = null;
  if (audio) audioShape = { numberOfChannels: Math.min(2, await audio.getNumberOfChannels()), sampleRate: await audio.getSampleRate() };
  const audioFor = async (mp4: boolean) => {
    if (!audioShape) return null;
    return mb.getFirstEncodableAudioCodec(mp4 ? ['aac', 'opus'] : ['opus'], { ...audioShape, bitrate: AUDIO_BITRATE });
  };
  const audioBits = audio ? AUDIO_BITRATE : 0;
  // AAC sound of an AAC film is copied into the MP4 as it is: nothing lost, and no AAC encoder needed (Chromium on Linux has none).
  const copiesSound = !!audioShape && facts.audioCodec === 'aac' && (await audio!.getNumberOfChannels()) <= 2;

  // The source pictures of a place are read once and shared by every try of both codecs.
  const loaded = new Map<string, Promise<Sample>>();
  const lanes = Math.max(1, Math.min(VIDEO_PARALLEL_SAMPLES, Math.floor((navigator.hardwareConcurrency || 2) / 2)));
  /** `work` over every item, at most `lanes` at a time, the answers in the items' order. */
  const inTurns = async <T, R>(items: readonly T[], work: (item: T) => Promise<R>) => {
    const out: R[] = []; let next = 0;
    await Promise.all(Array.from({ length: Math.min(lanes, items.length) }, async () => { while (next < items.length) { const at = next++; out[at] = await work(items[at]!); } }));
    return out;
  };
  const loadSample = (start: number, size: Size) => {
    const key = `${start}:${size.width}x${size.height}`; let sample = loaded.get(key);
    if (!sample) loaded.set(key, sample = readSample(start, size));
    return sample;
  };
  const readSample = async (start: number, size: Size): Promise<Sample> => {
    const picked = pickedFrames(perSample, VIDEO_FRAMES_PER_SAMPLE, warmup); const reader = lumaReader(size); const reference: Uint8Array[] = [];
    for await (const frame of new mb.VideoSampleSink(track).samplesAtTimestamps(picked.map(i => source.times[start + i]!))) {
      if (!frame) throw new Error('a source frame could not be read');
      reader.draw(frame); reference.push(reader.luma()); frame.close();
    }
    return { start, length: perSample, picked, reference };
  };
  /** Scores `decoded` frames (given in the order of `picked`) against the sample's pictures. */
  const score = async (sample: Sample, decoded: AsyncGenerator<VideoSample | null>, size: Size, into: number[]) => {
    const reader = lumaReader(size); let i = 0;
    for await (const frame of decoded) {
      if (!frame) throw new Error('an encoded frame could not be read');
      reader.draw(frame); frame.close();
      into.push(lumaSimilarity(sample.reference[i++]!, reader.luma(), size.width, size.height));
    }
  };
  const pictures = new Map<string, ImageBitmap>(); let cached = 0;
  // A computer with little memory keeps half as much.
  const cacheBytes = VIDEO_FRAME_CACHE_BYTES / (((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) < 8 ? 2 : 1);
  const forgetPictures = () => { for (const picture of pictures.values()) picture.close(); pictures.clear(); cached = 0; };
  /** Encodes one sample at `bitrate` from exactly the frames that are scored, and scores them by their index. */
  const trySample = async (sample: Sample, codec: VideoCodecName, bitrate: number, size: Size, into: number[]) => {
    const output = new mb.Output({ format: codec === 'avc' ? new mb.Mp4OutputFormat({ fastStart: 'in-memory' }) : new mb.WebMOutputFormat(), target: new mb.BufferTarget() });
    const encoder = new mb.VideoSampleSource({ codec, bitrate, keyFrameInterval: VIDEO_KEYFRAME_SECONDS });
    output.addVideoTrack(encoder, { frameRate: fps });
    await output.start();
    const step = Math.max(1, sourceFps / fps); const wanted: number[] = [];
    const indexes = Array.from({ length: Math.floor(sample.length / step) }, (_, i) => sample.start + Math.round(i * step));
    let index = 0;
    const give = async (picture: CanvasImageSource) => {
      const next = new mb.VideoSample(picture, { timestamp: index / fps, duration: 1 / fps });
      await encoder.add(next); next.close(); index += 1;
    };
    // The pictures a try feeds the encoder are the same every time: they are decoded and resized once while they fit the memory bound.
    const keys = indexes.map(frame => `${frame}:${size.width}x${size.height}`);
    if (keys.every(key => pictures.has(key))) for (const key of keys) await give(pictures.get(key)!);
    else {
      const reader = lumaReader(size);
      for await (const frame of new mb.VideoSampleSink(track).samplesAtTimestamps(indexes.map(i => source.times[i]!))) {
        if (!frame) throw new Error('a source frame could not be read');
        reader.draw(frame); frame.close();
        const key = keys[index]!; const bytes = size.width * size.height * 4;
        if (!pictures.has(key) && cached + bytes <= cacheBytes) { cached += bytes; pictures.set(key, await createImageBitmap(reader.canvas)); }
        await give(reader.canvas);
      }
    }
    await output.finalize();
    for (const at of sample.picked) wanted.push(Math.min(index - 1, Math.round(at / step)));
    const made = new mb.Input({ source: new mb.BufferSource(output.target.buffer!), formats: mb.ALL_FORMATS });
    try {
      const result = (await made.getPrimaryVideoTrack())!; const frames = await framesOf(mb, result);
      await score(sample, new mb.VideoSampleSink(result).samplesAtTimestamps(wanted.map(i => frames.times[i]!)), size, into);
    } finally { made.dispose(); }
  };

  const convert = async (codec: VideoCodecName, bitrate: number, size: Size, onProgress: (part: number) => void) => {
    const mp4 = codec === 'avc';
    const output = new mb.Output({ format: mp4 ? new mb.Mp4OutputFormat({ fastStart: 'in-memory' }) : new mb.WebMOutputFormat(), target: new mb.BufferTarget() });
    const copy = mp4 && copiesSound;
    const audioCodec = copy ? 'aac' : await audioFor(mp4);
    if (mp4 && audioCodec === 'opus') { const note = 'sound stored as Opus (this browser has no AAC encoder): some iPhones may play it silently'; if (!notes.includes(note)) notes.push(note); }
    const conversion = await mb.Conversion.init({
      input, output, showWarnings: false, tracks: 'primary',
      video: { width: size.width, height: size.height, fit: 'fill', ...(sourceFps > fps + .5 ? { frameRate: fps } : {}), codec: codec as VideoCodec, bitrate, keyFrameInterval: VIDEO_KEYFRAME_SECONDS, forceTranscode: true },
      audio: copy ? {} : audioCodec ? { codec: audioCodec, numberOfChannels: audioShape!.numberOfChannels, bitrate: AUDIO_BITRATE, forceTranscode: true } : { discard: true },
    });
    if (!conversion.isValid) throw new Error(`re-encode is not possible (${conversion.discardedTracks.map(item => item.reason).join(', ') || 'no usable tracks'})`);
    if (audio && (!audioCodec || conversion.discardedTracks.some(item => item.track.isAudioTrack()))) { const note = 'audio dropped: it could not be decoded or encoded'; if (!notes.includes(note)) notes.push(note); }
    conversion.onProgress = onProgress;
    await conversion.execute();
    return output.target.buffer!;
  };

  /** The finished file at the places the search did not look. */
  const check = async (buffer: ArrayBuffer, samples: Sample[], size: Size): Promise<Score> => {
    const made = new mb.Input({ source: new mb.BufferSource(buffer), formats: mb.ALL_FORMATS }); const values: number[] = [];
    try {
      const result = (await made.getPrimaryVideoTrack())!; const frames = await framesOf(mb, result);
      const ratio = frames.times.length / source.times.length;
      for (const sample of samples) await score(sample, new mb.VideoSampleSink(result).samplesAtTimestamps(sample.picked.map(i => frames.times[Math.min(frames.times.length - 1, Math.round((sample.start + i) * ratio))]!)), size, values);
    } finally { made.dispose(); }
    return scoreOf(values);
  };

  const encodable = async (codec: VideoCodecName, size: Size) => !!await mb.getFirstEncodableVideoCodec([codec], { width: size.width, height: size.height, bitrate: startBitrate(codec, size, fps), frameRate: fps });

  type Made = EncodedVideo & { size: Size; reduced: string | null; /** The bitrate the search chose: where the next codec starts. */ bitrate: number | null; kept: boolean };
  /**
   * The search and the whole encode in one codec. The progress runs from `from` to `to` percent. `instead` is the original H.264: the search stops
   * at 15% under its bitrate, and it is returned when a new file would not be that much smaller.
   */
  async function produce(codec: VideoCodecName, from: number, to: number, startAt: number | null, instead: EncodedVideo | null = null): Promise<Made | null> {
    const span = to - from; const at = (share: number, phase: VideoPhase) => report(phase, from + span * share);
    let size = fitBox(width, height, box);
    if (!await encodable(codec, size)) return null;
    const keepInstead = (bitrate: number | null): Made => {
      notes.push(`re-encoding as H.264 would not have saved ${VIDEO_REENCODE_SAVING * 100}%: the original picture is kept`);
      at(1, 'encoding');
      return { ...instead!, size: { width, height }, reduced: null, bitrate, kept: true };
    };
    const ceiling = instead ? facts.videoBitrate! * (1 - VIDEO_REENCODE_SAVING) : Infinity;
    at(.02, 'analysing');
    const search = async (): Promise<Found> => {
      const starts = sampleStarts(source.bytes, perSample, VIDEO_SEARCH_AT, true);
      const samples = await inTurns(starts, start => loadSample(start, size));
      let step = 0;
      return searchBitrate(async bitrate => {
        // The samples are tried side by side: each has its own decoder and encoder, and they are independent.
        const values = (await inTurns(samples, async sample => { const own: number[] = []; await trySample(sample, codec, bitrate, size, own); return own; })).flat();
        at(Math.min(.45, ++step * .08), 'analysing');
        return scoreOf(values);
      }, Math.min(startAt ?? startBitrate(codec, size, fps), ceiling), ceiling);
    };
    const limit = VIDEO_MAX_BYTES * VIDEO_SIZE_MARGIN;
    let found = await search(); let reduced: string | null = null;
    if (instead && !found.reached) return keepInstead(found.bitrate);
    // Too big for the server at the target: the same target at 720p, then the best that fits.
    if (predictedBytes(found.bitrate, audioBits, seconds) > limit && Math.min(size.width, size.height) > VIDEO_BOX_SMALL.short) {
      box = VIDEO_BOX_SMALL; size = fitBox(width, height, box); found = await search();
      reduced = `stored at ${size.width}×${size.height} to stay under ${VIDEO_MAX_BYTES / 1024 / 1024} MB`;
    }
    let bitrate = found.bitrate;
    const fits = bitrateFitting(limit, audioBits, seconds);
    if (bitrate > fits) {
      if (fits < 100_000) throw new Error(`This video is too long to fit in ${VIDEO_MAX_BYTES / 1024 / 1024} MB. Shorten it.`);
      bitrate = fits; reduced = `QUALITY REDUCED to stay under ${VIDEO_MAX_BYTES / 1024 / 1024} MB${reduced ? ` (${size.width}×${size.height})` : ''}`;
    }

    const checks: Sample[] = [];
    for (const start of sampleStarts(source.bytes, perSample, VIDEO_CHECK_AT, false)) checks.push(await loadSample(start, size));
    at(.5, 'encoding');
    let buffer = await convert(codec, bitrate, size, part => at(.5 + part * .4, 'encoding'));
    let measured = await check(buffer, checks, size);
    if (!reaches(measured) && bitrate * VIDEO_STEP_UP <= fits) {
      bitrate = Math.round(bitrate * VIDEO_STEP_UP);
      buffer = await convert(codec, bitrate, size, () => at(.92, 'encoding'));
      measured = await check(buffer, checks, size);
    }
    // A bitrate is a target: an encoder that overshot the limit is asked for less.
    for (let tries = 0; buffer.byteLength > VIDEO_MAX_BYTES && tries < 2; tries++) {
      bitrate = Math.floor(bitrate * VIDEO_MAX_BYTES * VIDEO_SIZE_MARGIN / buffer.byteLength);
      buffer = await convert(codec, bitrate, size, () => at(.95, 'encoding'));
      measured = await check(buffer, checks, size); reduced = `QUALITY REDUCED to stay under ${VIDEO_MAX_BYTES / 1024 / 1024} MB`;
    }
    if (buffer.byteLength > VIDEO_MAX_BYTES) throw new Error(`This video does not fit in ${VIDEO_MAX_BYTES / 1024 / 1024} MB. Shorten it.`);
    if (instead && !worthReencoding(buffer.byteLength, instead.buffer.byteLength)) return keepInstead(bitrate);
    // Only the finished file says whether the target was missed; a thousandth is the noise of measuring it.
    if (!reaches({ mean: measured.mean + VIDEO_SCORE_NOISE, p5: measured.p5 + VIDEO_SCORE_NOISE }) && !reduced) reduced = `quality measured a little under the target (SSIM ${measured.mean.toFixed(3)}, worst ${measured.p5.toFixed(3)}; target ${VIDEO_TARGET.mean})`;
    const made = new mb.Input({ source: new mb.BufferSource(buffer), formats: mb.ALL_FORMATS });
    const codecs = await (await made.getPrimaryVideoTrack())!.getCodecParameterString(); made.dispose();
    at(1, 'encoding');
    return { buffer, type: codec === 'avc' ? 'video/mp4' : 'video/webm', codecs: codecs!, label: LABEL[codec], score: measured, size, reduced, bitrate, kept: false };
  }

  const source264 = original ? await remux() : null;
  // With no H.264 encoder an original that plays everywhere still serves as the H.264 file.
  const h264: Made | null = await produce('avc', 0, 50, null, source264) ?? (source264 && { ...source264, size: { width, height }, reduced: null, bitrate: null, kept: true });
  const startBox = fitBox(width, height, box);
  const modernCodec: VideoCodecName | null = await encodable('av1', startBox) ? 'av1' : await encodable('vp9', startBox) ? 'vp9' : null;
  const modern = modernCodec ? await produce(modernCodec, h264 ? 50 : 0, 100, h264?.bitrate ? Math.round(h264.bitrate * VIDEO_MODERN_START[modernCodec as 'av1' | 'vp9']) : null) : null;
  if (!h264) notes.push('this computer cannot encode H.264: older players may not play this video');
  if (!modern) notes.push('this computer cannot encode AV1 or VP9: only H.264 is stored');
  const main = h264 ?? modern;
  if (!main) return { kind: 'original', notes: ['this browser cannot encode H.264, AV1 or VP9 video'], width, height };
  let second = h264 ? modern : null;
  if (second && second.buffer.byteLength > main.buffer.byteLength * (1 - VIDEO_MODERN_SAVING)) { notes.push(`${second.label} was not at least ${VIDEO_MODERN_SAVING * 100}% smaller: only H.264 is stored`); second = null; }
  forgetPictures();
  const strip = ({ size: _size, reduced: _reduced, bitrate: _bitrate, kept: _kept, ...video }: Made): EncodedVideo => video;
  return { kind: 'encoded', kept: main.kept, width: main.size.width, height: main.size.height, notes, reduced: main.reduced ?? second?.reduced ?? null, main: strip(main), modern: second ? strip(second) : null };
}
