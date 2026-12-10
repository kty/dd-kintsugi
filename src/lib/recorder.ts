// ---------------------------------------------------------------------------
// recorder — offline canvas → video exporter, ported from stanko-universe's
// loopRecorder (its fixed-duration mode). Tool-agnostic: no GUI of its own.
//
// Differences from the original:
//  - No Loop mode. The crack sim is not periodic, so there is nothing to tile;
//    a recording is a planned number of frames rendered one after another.
//  - Each frame is `prepare` (async: e.g. seek a video) then `render` (sync),
//    and the canvas is read in the same task as `render`. A WebGL canvas
//    without preserveDrawingBuffer is cleared once it is composited, so any
//    await between drawing and reading it would capture a blank frame.
//  - The webm fallback (no WebCodecs) runs the same plan in real time.
//
// Export: WebCodecs H.264 → .mp4 (offline: as fast or slow as rendering is),
// otherwise MediaRecorder .webm in real time. A long mp4 is written straight
// to a file the user picked (File System Access, Chrome/Edge) as it renders,
// instead of being assembled in memory.
// ---------------------------------------------------------------------------
import { ArrayBufferTarget, FileSystemWritableFileStreamTarget, Muxer } from 'mp4-muxer';

export const even = (n: number) => Math.max(2, Math.floor(n / 2) * 2);

// Bits per pixel per frame. Thin bright lines on flat porcelain have hard,
// high-frequency edges that H.264 smears, so these run high for video.
export const QUALITY = { Standard: 0.12, High: 0.3, Max: 0.6 } as const;
export type Quality = keyof typeof QUALITY;

// High profile first; the browser takes the first one it supports.
const H264_CANDIDATES = [
  'avc1.640034', // High @ L5.2
  'avc1.640028', // High @ L4.0
  'avc1.4D4034', // Main @ L5.2
  'avc1.42E01F', // Baseline (last resort)
];

export const hasWebCodecs = typeof window !== 'undefined' && 'VideoEncoder' in window && 'VideoFrame' in window;

/** Frame `i` shows the moment `i / fps`; a partial last frame gets one of its own. */
export function frameCount(seconds: number, fps: number): number {
  if (!(seconds > 0) || !Number.isFinite(seconds) || !(fps > 0)) return 0;
  return Math.ceil(seconds * fps - 1e-6);
}

export interface RecordJob {
  /** output size in pixels (rounded down to even) */
  width: number;
  height: number;
  fps: number;
  frames: number;
  quality: Quality;
  /** the canvas to read; asked after `begin`, since that may switch canvases */
  getCanvas: () => HTMLCanvasElement;
  /** switch to the export size, reset to the first frame */
  begin: () => void | Promise<void>;
  /** async work before frame i is drawn (seeking a video) */
  prepare?: (i: number, seconds: number) => Promise<void>;
  /** draw frame i, synchronously */
  render: (i: number, seconds: number) => void;
  /** back to the live view; always called */
  end: () => void;
  onProgress?: (fraction: number) => void;
  /** user asked to stop; checked between frames */
  isCancelled?: () => boolean;
  /** write the mp4 here as it renders, rather than building it in memory */
  file?: FileSystemWritableFileStream;
}

/** The mp4's bitrate for a size, frame rate and quality (bits per second). */
export const bitrateFor = (w: number, h: number, fps: number, quality: Quality) =>
  Math.min(120_000_000, Math.round(w * h * fps * QUALITY[quality]));

/** Whether this browser can write a recording straight to a file on disk. */
export const canStreamToDisk = typeof window !== 'undefined' && 'showSaveFilePicker' in window && hasWebCodecs;

type SaveFilePicker = (o: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) => Promise<FileSystemFileHandle>;

/**
 * Asks where to save a long mp4 and opens it for writing. Must be called
 * straight from the click or key press. Null if the user backs out.
 */
export async function pickVideoFile(name: string): Promise<FileSystemWritableFileStream | null> {
  try {
    const pick = (window as unknown as { showSaveFilePicker: SaveFilePicker }).showSaveFilePicker;
    const handle = await pick({ suggestedName: name, types: [{ description: 'MP4 video', accept: { 'video/mp4': ['.mp4'] } }] });
    return await handle.createWritable();
  } catch (e) {
    if ((e as Error).name === 'AbortError') return null;
    throw e;
  }
}

export class Cancelled extends Error {
  constructor() { super('cancelled'); }
}

type EachFrame = (i: number, canvas: HTMLCanvasElement) => Promise<void> | void;

async function drive(job: RecordJob, each: EachFrame, pace?: (i: number) => Promise<void>) {
  const { frames, fps } = job;
  for (let i = 0; i < frames; i++) {
    if (job.isCancelled?.()) throw new Cancelled();
    const t = i / fps;
    await job.prepare?.(i, t);
    job.render(i, t);
    await each(i, job.getCanvas()); // must read the canvas before its first await
    if (pace) await pace(i);
    else if ((i & 7) === 0) await new Promise((r) => setTimeout(r, 0)); // let the overlay paint
    if ((i & 3) === 0) job.onProgress?.(i / frames);
  }
}

async function recordMp4(job: RecordJob): Promise<Blob | null> {
  const { width: w, height: h, fps } = job;
  const bitrate = bitrateFor(w, h, fps, job.quality);
  let config: VideoEncoderConfig | null = null;
  for (const codec of H264_CANDIDATES) {
    const c: VideoEncoderConfig = {
      codec, width: w, height: h, bitrate, framerate: fps,
      latencyMode: 'quality', bitrateMode: 'variable',
    };
    const sup = await VideoEncoder.isConfigSupported(c).catch(() => null);
    if (sup?.supported) { config = sup.config ?? c; break; }
  }
  if (!config) throw new Error(`no H.264 encoder for ${w}×${h} — try a smaller scale`);

  // on disk the index goes at the end (no second pass over gigabytes)
  const muxer = job.file
    ? new Muxer({ target: new FileSystemWritableFileStreamTarget(job.file), video: { codec: 'avc', width: w, height: h, frameRate: fps }, fastStart: false })
    : new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width: w, height: h, frameRate: fps }, fastStart: 'in-memory' });
  let failure: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => { failure = e as Error; },
  });
  encoder.configure(config);

  const frameDur = 1e6 / fps; // microseconds
  try {
    await job.begin();
    await drive(job, async (i, canvas) => {
      // the frame is taken first (same task as the draw), backpressure after
      const frame = new VideoFrame(canvas, { timestamp: Math.round(i * frameDur), duration: Math.round(frameDur) });
      encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
      frame.close();
      if (failure) throw failure;
      while (encoder.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 0));
    });
    await encoder.flush();
    if (failure) throw failure;
    muxer.finalize();
    if (job.file) { await job.file.close(); return null; }
    return new Blob([(muxer.target as ArrayBufferTarget).buffer], { type: 'video/mp4' });
  } catch (e) {
    // a half-written file is no use: throw it away
    if (job.file) await job.file.abort().catch(() => {});
    throw e;
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
}

async function recordWebm(job: RecordJob): Promise<Blob> {
  await job.begin();
  const stream = job.getCanvas().captureStream(0);
  const track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined;
  if (!track) throw new Error('captureStream produced no video track');
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
  const mr = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: Math.min(40_000_000, Math.round(job.width * job.height * job.fps * QUALITY[job.quality])),
  });
  const chunks: Blob[] = [];
  mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise((res) => (mr.onstop = res));
  mr.start();

  const frameMs = 1000 / job.fps;
  let next = performance.now();
  try {
    await drive(job, () => track.requestFrame(), async () => {
      next += frameMs;
      const wait = next - performance.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    });
  } finally {
    mr.stop();
    await done;
    track.stop();
  }
  return new Blob(chunks, { type: 'video/webm' });
}

/**
 * Records the job; resolves with the file and its extension (no blob when it
 * was written to `job.file`). `end` always runs.
 */
export async function record(job: RecordJob): Promise<{ blob: Blob | null; ext: 'mp4' | 'webm' }> {
  try {
    if (hasWebCodecs) return { blob: await recordMp4(job), ext: 'mp4' };
    return { blob: await recordWebm(job), ext: 'webm' };
  } finally {
    job.end();
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  // revoking synchronously can race the click
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** `20250815-233012` — sortable, filename-safe, local time. */
export function timestampSlug(date: Date = new Date()): string {
  const p = (x: number) => String(x).padStart(2, '0');
  return `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
}
