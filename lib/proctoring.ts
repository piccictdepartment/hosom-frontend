import { getApiBaseUrl, getStoredToken } from './api';

export const CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  audio: false,
  video: {
    width: { ideal: 320, max: 320 },
    height: { ideal: 240, max: 240 },
    frameRate: { ideal: 15, max: 15 },
    facingMode: 'user',
  },
};

/** Kept deliberately small (240p) for reliable live proctoring. */
export const SCREEN_CONSTRAINTS: DisplayMediaStreamOptions = {
  audio: false,
  video: {
    width: { ideal: 320, max: 320 },
    height: { ideal: 240, max: 240 },
    frameRate: { ideal: 15, max: 15 },
  },
};

export const LOCAL_HTTPS_PORT = 3443;

export function wsUrl() {
  const base = getApiBaseUrl().replace(/^http/, 'ws');
  const token = getStoredToken();
  return `${base}/api/proctoring/ws?token=${encodeURIComponent(token ?? '')}`;
}

function insecureCameraPage() {
  if (typeof window === 'undefined' || window.isSecureContext) return false;
  const host = window.location.hostname;
  return host !== 'localhost' && host !== '127.0.0.1' && host !== '::1';
}

export function cameraErrorMessage(error: unknown) {
  const name = error instanceof DOMException ? error.name : error instanceof Error ? error.message : '';
  if (name === 'INSECURE_CONTEXT' || insecureCameraPage()) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
    return `Camera needs a secure page. Open https://${host}:${LOCAL_HTTPS_PORT} and start the quiz again.`;
  }
  if (name === 'CAMERA_UNAVAILABLE' || (typeof navigator !== 'undefined' && !navigator.mediaDevices?.getUserMedia && !name)) {
    return 'This browser cannot open the camera on this page. Use HTTPS or localhost, then try again.';
  }
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Camera permission was blocked. Allow the camera for this site in the browser, then try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera was found. Connect a camera, then try again.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'The camera is already in use by another app. Close that app, then try again.';
  }
  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return 'This camera cannot start the required video mode. Try another camera, then try again.';
  }
  return 'Camera is required to sit this paper. Allow the camera and try again.';
}

export async function openExamCamera() {
  if (insecureCameraPage()) {
    throw new Error('INSECURE_CONTEXT');
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('CAMERA_UNAVAILABLE');
  }
  try {
    return await navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS);
  } catch (error) {
    if (error instanceof DOMException && (error.name === 'OverconstrainedError' || error.name === 'ConstraintNotSatisfiedError')) {
      return navigator.mediaDevices.getUserMedia({ audio: false, video: true });
    }
    throw error;
  }
}

export async function openExamScreen() {
  if (insecureCameraPage()) throw new Error('INSECURE_CONTEXT');
  if (!navigator.mediaDevices?.getDisplayMedia) throw new Error('SCREEN_UNAVAILABLE');
  try {
    return await navigator.mediaDevices.getDisplayMedia(SCREEN_CONSTRAINTS);
  } catch (error) {
    if (error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'AbortError')) throw new Error('SCREEN_PERMISSION_DENIED');
    throw error;
  }
}

export function screenErrorMessage(error: unknown) {
  const name = error instanceof Error ? error.message : error instanceof DOMException ? error.name : '';
  if (name === 'INSECURE_CONTEXT') return 'Screen sharing needs a secure HTTPS page. Open the secure exam link and try again.';
  if (name === 'SCREEN_UNAVAILABLE') return 'This browser cannot share your screen. Use a current browser over HTTPS and try again.';
  if (name === 'SCREEN_PERMISSION_DENIED' || name === 'NotAllowedError' || name === 'AbortError') return 'Screen sharing is required. Choose the screen or browser tab containing this exam, then select Share.';
  return 'Could not start screen sharing. Please try again.';
}

export type CompositeStream = { stream: MediaStream; stop: () => void };

/** Produces one 640×360 stream: webcam left, shared screen right. */
export async function createProctoringComposite(camera: MediaStream, screen: MediaStream): Promise<CompositeStream> {
  const makeVideo = (stream: MediaStream) => {
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    return video;
  };
  const cameraVideo = makeVideo(camera);
  const screenVideo = makeVideo(screen);
  await Promise.all([cameraVideo.play(), screenVideo.play()]);
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not prepare the proctoring video');
  let timer = 0;
  let stopped = false;
  const drawCover = (video: HTMLVideoElement, x: number) => {
    const sourceWidth = video.videoWidth || 320;
    const sourceHeight = video.videoHeight || 360;
    const scale = Math.max(320 / sourceWidth, 360 / sourceHeight);
    const width = sourceWidth * scale;
    const height = sourceHeight * scale;
    context.drawImage(video, x + (320 - width) / 2, (360 - height) / 2, width, height);
  };
  const render = () => {
    if (stopped) return;
    context.fillStyle = '#020617';
    context.fillRect(0, 0, 640, 360);
    drawCover(cameraVideo, 0);
    drawCover(screenVideo, 320);
    context.fillStyle = 'rgba(2, 6, 23, .72)';
    context.fillRect(0, 0, 320, 22);
    context.fillRect(320, 0, 320, 22);
    context.fillStyle = '#fff';
    context.font = '11px sans-serif';
    context.fillText('CAMERA', 8, 15);
    context.fillText('SCREEN', 328, 15);
  };
  render();
  timer = window.setInterval(render, 1000 / 15);
  const stream = canvas.captureStream(15);
  return { stream, stop: () => { stopped = true; window.clearInterval(timer); stream.getTracks().forEach((track) => track.stop()); cameraVideo.srcObject = null; screenVideo.srcObject = null; } };
}

export function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

export async function captureJpeg(video: HTMLVideoElement, quality = 0.6) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(640, video.videoWidth || 640);
  canvas.height = Math.min(360, video.videoHeight || 360);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not capture camera still');
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (!blob) throw new Error('Could not capture camera still');
  return blob;
}

export function capSender(pc: RTCPeerConnection) {
  for (const sender of pc.getSenders()) {
    if (sender.track?.kind !== 'video') continue;
    const params = sender.getParameters();
    params.encodings = [{ maxBitrate: 250_000, maxFramerate: 15, scaleResolutionDownBy: 1 }];
    void sender.setParameters(params).catch(() => undefined);
  }
}

/** Buffers ICE candidates until remoteDescription is set so early candidates are never dropped. */
export function createIceQueue(pc: RTCPeerConnection) {
  const pending: RTCIceCandidateInit[] = [];
  let ready = false;
  return {
    add(candidate: RTCIceCandidateInit) {
      if (ready) return pc.addIceCandidate(candidate).catch(() => undefined);
      pending.push(candidate);
      return Promise.resolve();
    },
    async flush() {
      ready = true;
      while (pending.length) {
        const next = pending.shift()!;
        await pc.addIceCandidate(next).catch(() => undefined);
      }
    },
  };
}
