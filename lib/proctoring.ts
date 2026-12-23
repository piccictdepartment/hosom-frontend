import { getApiBaseUrl, getStoredToken } from './api';

export const CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  audio: false,
  video: {
    width: { ideal: 640, max: 640 },
    height: { ideal: 360, max: 360 },
    frameRate: { ideal: 15, max: 15 },
    facingMode: 'user',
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
