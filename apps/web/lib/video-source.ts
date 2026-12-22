// Owns: which file of a video this device plays: the newer-codec copy (AV1 or VP9) when the device decodes it smoothly (and, on a phone, with the
// hardware, so the battery is not spent), else the H.264 file. Browser only.
// Tests: tests/unit/video-source.test.ts
'use client';
import { useEffect, useState } from 'react';
import type { VideoSource } from '@wayfinding/map-engine';

/** What the device is asked about: the largest the CMS stores (the files do not carry their own numbers). */
const SHAPE = { width: 1920, height: 1080, bitrate: 5_000_000, framerate: 30 };
export type Decodes = { supported: boolean; smooth: boolean; powerEfficient: boolean };
type Probe = (type: string) => Promise<Decodes>;

export const playsWell = (answer: Decodes, phone: boolean) => answer.supported && answer.smooth && (answer.powerEfficient || !phone);

function isPhone() {
  const hint = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile;
  return hint ?? !!window.matchMedia?.('(max-width: 800px) and (pointer: coarse), (max-height: 500px) and (pointer: coarse)').matches;
}
const answers = new Map<string, Promise<Decodes>>();
const no: Decodes = { supported: false, smooth: false, powerEfficient: false };
const ask: Probe = type => {
  let answer = answers.get(type);
  if (!answer) {
    answer = navigator.mediaCapabilities?.decodingInfo({ type: 'file', video: { contentType: type, ...SHAPE } }).catch(() => no) ?? Promise.resolve(no);
    answers.set(type, answer);
  }
  return answer;
};

export async function pickVideo(url: string, sources: readonly VideoSource[] | undefined, probe: Probe = ask, phone?: boolean): Promise<string> {
  for (const source of sources ?? []) if (playsWell(await probe(source.type), phone ?? isPhone())) return source.url;
  return url;
}
/** The address to play: `url` at once when there is nothing to choose, else undefined for the instant it takes to ask, so the video is loaded only once. */
export function useVideoSource(url: string | undefined, sources: readonly VideoSource[] | undefined): string | undefined {
  const [picked, setPicked] = useState<{ url: string; src: string } | null>(null);
  const choose = !!url && !!sources?.length;
  const key = sources?.map(source => source.url).join() ?? '';
  useEffect(() => {
    if (!choose) return;
    let current = true;
    void pickVideo(url!, sources).then(src => { if (current) setPicked({ url: url!, src }); });
    return () => { current = false; };
  }, [url, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return choose ? (picked?.url === url ? picked.src : undefined) : url;
}
