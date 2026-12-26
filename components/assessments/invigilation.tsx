'use client';

import { useEffect, useRef, useState } from 'react';
import { Banner, EmptyState, LoadingState, useLoader } from '@/components/learning/shared';
import { fullName } from '@/lib/learning-api';
import { disqualifySitting, getInvigilation, unlockSitting, type InvigilationDesk } from '@/lib/assessments-api';
import { createIceQueue, wsUrl } from '@/lib/proctoring';
import { getApiBaseUrl, getStoredToken } from '@/lib/api';
import './assessments.css';

function Still({ storageKey }: { storageKey: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    const token = getStoredToken();
    let url = '';
    void fetch(`${getApiBaseUrl()}/api/uploads/${storageKey}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((response) => (response.ok ? response.blob() : null))
      .then((blob) => {
        if (!blob) return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      });
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [storageKey]);
  return src ? <img src={src} alt="" className="aq-invig-still" /> : <span className="aq-invig-still empty" />;
}

type ResolutionOption = '144p' | '240p' | '360p';

const RESOLUTION_HEIGHT: Record<ResolutionOption, number> = {
  '144p': 144,
  '240p': 240,
  '360p': 360,
};

export function LiveInvigilation({ assessmentId }: { assessmentId: string }) {
  const desk = useLoader(() => getInvigilation(assessmentId), [assessmentId]);
  const [focus, setFocus] = useState<string | null>(null);
  const [resolution, setResolution] = useState<ResolutionOption>('240p');
  const [alertMessage, setAlertMessage] = useState<string | null>(null);
  const [endedAttempts, setEndedAttempts] = useState<Set<string>>(new Set());
  const seenFlags = useRef(new Map<string, boolean>());
  const cameraVideos = useRef(new Map<string, HTMLVideoElement | null>());
  const screenVideos = useRef(new Map<string, HTMLVideoElement | null>());
  const cameraStreams = useRef(new Map<string, MediaStream>());
  const screenStreams = useRef(new Map<string, MediaStream>());
  const peers = useRef(new Map<string, RTCPeerConnection>());

  const reloadRef = useRef(desk.reload);
  reloadRef.current = desk.reload;

  function applyResolution(stream: MediaStream, res: ResolutionOption) {
    const height = RESOLUTION_HEIGHT[res];
    for (const track of stream.getVideoTracks()) {
      void track.applyConstraints?.({ height: { ideal: height } }).catch(() => undefined);
    }
  }

  function handleResolutionChange(next: ResolutionOption) {
    setResolution(next);
    for (const stream of cameraStreams.current.values()) applyResolution(stream, next);
    for (const stream of screenStreams.current.values()) applyResolution(stream, next);
  }

  function attach(attemptId: string, kind: 'camera' | 'screen', stream: MediaStream) {
    applyResolution(stream, resolution);
    const streamMap = kind === 'camera' ? cameraStreams.current : screenStreams.current;
    const videoMap = kind === 'camera' ? cameraVideos.current : screenVideos.current;
    streamMap.set(attemptId, stream);
    const video = videoMap.get(attemptId);
    if (video && video.srcObject !== stream) {
      video.srcObject = stream;
      void video.play().catch(() => undefined);
    }
  }

  function playAlertSound() {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(660, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch {
      // Ignore audio errors if blocked by browser autoplay policy.
    }
  }

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      void Notification.requestPermission().catch(() => undefined);
    }
    const timer = window.setInterval(() => {
      void reloadRef.current();
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const sitters = desk.data?.sitters;
    if (!sitters) return;
    for (const row of sitters) {
      const wasFlagged = seenFlags.current.get(row.attemptId);
      if (wasFlagged === false && row.flagged) {
        const msg = `${fullName(row.student.user)}: ${row.flagReason ?? 'Left exam focus'}`;
        setAlertMessage(msg);
        playAlertSound();
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification('Exam focus alert', { body: msg });
          } catch {
            // Ignore notification errors in restricted contexts.
          }
        }
      }
      seenFlags.current.set(row.attemptId, Boolean(row.flagged));
    }
  }, [desk.data?.sitters]);

  function openFullscreen(attemptId: string, kind: 'camera' | 'screen') {
    const video = (kind === 'camera' ? cameraVideos.current : screenVideos.current).get(attemptId);
    if (!video) return;
    void video.requestFullscreen?.().catch(() => undefined);
  }

  useEffect(() => {
    let stopped = false;
    let retry = 0;
    let socket: WebSocket | null = null;
    const iceQueues = new Map<string, ReturnType<typeof createIceQueue>>();
    const connect = () => {
      if (stopped) return;
      socket = new WebSocket(wsUrl());
      socket.addEventListener('message', (event) => {
        const message = JSON.parse(String(event.data)) as {
          type: string;
          attemptId?: string;
          from?: string;
          sdp?: RTCSessionDescriptionInit;
          candidate?: RTCIceCandidateInit;
        };
        if (message.type === 'ready') {
          socket?.send(JSON.stringify({ type: 'watch', assessmentId }));
          return;
        }
        if (message.type === 'publisher-joined' && message.attemptId) {
          setEndedAttempts((current) => {
            if (!current.has(message.attemptId!)) return current;
            const next = new Set(current);
            next.delete(message.attemptId!);
            return next;
          });
          return;
        }
        if (message.type === 'offer' && message.attemptId && message.from && message.sdp) {
          peers.current.get(message.attemptId)?.close();
          const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
          peers.current.set(message.attemptId, pc);
          const queue = createIceQueue(pc);
          iceQueues.set(message.attemptId, queue);
          let trackIndex = 0;
          pc.ontrack = (trackEvent) => {
            const stream = trackEvent.streams[0] ?? new MediaStream([trackEvent.track]);
            const kind: 'camera' | 'screen' = trackEvent.transceiver?.mid === '0' || trackIndex === 0 ? 'camera' : 'screen';
            trackIndex += 1;
            attach(message.attemptId!, kind, stream);
          };
          pc.onicecandidate = (ice) => {
            if (ice.candidate && socket?.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({ type: 'ice', to: message.from, attemptId: message.attemptId, candidate: ice.candidate }));
            }
          };
          void pc.setRemoteDescription(message.sdp).then(async () => {
            await queue.flush();
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            if (socket?.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({ type: 'answer', to: message.from, attemptId: message.attemptId, sdp: answer }));
            }
          });
        }
        if (message.type === 'ice' && message.attemptId && message.candidate) {
          void iceQueues.get(message.attemptId)?.add(message.candidate);
        }
        if (message.type === 'publisher-left' && message.attemptId) {
          setEndedAttempts((current) => new Set(current).add(message.attemptId!));
          peers.current.get(message.attemptId)?.close();
          peers.current.delete(message.attemptId);
          iceQueues.delete(message.attemptId);
          cameraStreams.current.delete(message.attemptId);
          screenStreams.current.delete(message.attemptId);
          const camVideo = cameraVideos.current.get(message.attemptId);
          if (camVideo) camVideo.srcObject = null;
          const scrVideo = screenVideos.current.get(message.attemptId);
          if (scrVideo) scrVideo.srcObject = null;
        }
      });
      socket.addEventListener('close', () => {
        if (!stopped) retry = window.setTimeout(connect, 1500);
      });
    };
    connect();
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      if (socket) {
        if (socket.readyState === WebSocket.OPEN) socket.close();
        else if (socket.readyState === WebSocket.CONNECTING) {
          const s = socket;
          s.addEventListener('open', () => s.close(), { once: true });
        }
      }
      peers.current.forEach((pc) => pc.close());
    };
  }, [assessmentId]);

  if (desk.loading && !desk.data) return <LoadingState label="Opening the invigilation desk…" />;
  if (!desk.data) return <Banner error={desk.error || 'Could not open invigilation.'} />;
  const data: InvigilationDesk = desk.data;
  const sitters = data.sitters.filter((row) => !endedAttempts.has(row.attemptId));
  const focused = sitters.find((row) => row.attemptId === focus) ?? null;

  return (
    <div className="lp-page aq-invigilate">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
        <h1>Live sittings · {data.assessment.title}</h1>
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
          <span>Quality</span>
          <select
            value={resolution}
            onChange={(e) => handleResolutionChange(e.target.value as ResolutionOption)}
            className="lp-outline"
            style={{ padding: '0.25rem 0.5rem' }}
          >
            <option value="144p">144p</option>
            <option value="240p">240p</option>
            <option value="360p">360p</option>
          </select>
        </label>
      </div>
      <p className="lp-muted">Each student card shows their live {resolution} webcam and screen recording side by side. Unlock rebinds the student session and IP. Disqualify ends the sitting.</p>
      {alertMessage && (
        <div
          role="alertdialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 50,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0, 0, 0, 0.45)',
            padding: '1rem',
          }}
        >
          <div
            style={{
              background: '#fff',
              border: '1px solid #fecaca',
              borderRadius: '0.75rem',
              padding: '1.25rem 1.5rem',
              maxWidth: '420px',
              width: '100%',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
            }}
          >
            <strong style={{ color: '#991b1b', fontSize: '1.05rem' }}>Exam Focus Alert</strong>
            <p style={{ margin: 0, color: '#1f2937' }}>{alertMessage}</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="lp-outline" onClick={() => setAlertMessage(null)}>
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}
      {!sitters.length ? (
        <EmptyState title="No one is sitting right now">Students appear here when they start this paper.</EmptyState>
      ) : (
        <div className="aq-invig-grid">
          {sitters.map((row) => (
            <article key={row.attemptId} className={`aq-invig-tile${row.flagged ? ' flagged' : ''}`}>
              <div className="aq-invig-feeds">
                <div className="aq-invig-feed-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <span>Webcam</span>
                    <button
                      type="button"
                      className="lp-outline"
                      style={{ padding: '0.15rem 0.45rem', fontSize: '0.75rem' }}
                      onClick={() => openFullscreen(row.attemptId, 'camera')}
                    >
                      Fullscreen
                    </button>
                  </div>
                  <video
                    ref={(node) => {
                      cameraVideos.current.set(row.attemptId, node);
                      const stream = cameraStreams.current.get(row.attemptId);
                      if (node && stream && node.srcObject !== stream) {
                        node.srcObject = stream;
                        void node.play().catch(() => undefined);
                      }
                    }}
                    autoPlay
                    playsInline
                    muted
                    onClick={() => setFocus(row.attemptId)}
                    onDoubleClick={() => openFullscreen(row.attemptId, 'camera')}
                  />
                </div>
                <div className="aq-invig-feed-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <span>Screen</span>
                    <button
                      type="button"
                      className="lp-outline"
                      style={{ padding: '0.15rem 0.45rem', fontSize: '0.75rem' }}
                      onClick={() => openFullscreen(row.attemptId, 'screen')}
                    >
                      Fullscreen
                    </button>
                  </div>
                  <video
                    ref={(node) => {
                      screenVideos.current.set(row.attemptId, node);
                      const stream = screenStreams.current.get(row.attemptId);
                      if (node && stream && node.srcObject !== stream) {
                        node.srcObject = stream;
                        void node.play().catch(() => undefined);
                      }
                    }}
                    autoPlay
                    playsInline
                    muted
                    onClick={() => setFocus(row.attemptId)}
                    onDoubleClick={() => openFullscreen(row.attemptId, 'screen')}
                  />
                </div>
              </div>
              <strong>{fullName(row.student.user)}</strong>
              <small>
                {row.student.studentNumber ?? 'No student number'} · {row.ipAddress ?? 'IP unknown'}
              </small>
              {row.flagged && <em>{row.flagReason ?? 'Flagged'}</em>}
              <div className="lp-actions">
                <button className="lp-outline" onClick={() => void unlockSitting(assessmentId, row.attemptId).then(() => desk.reload())}>
                  Unlock
                </button>
                <button className="lp-outline" onClick={() => void disqualifySitting(assessmentId, row.attemptId, 'Disqualified by lecturer').then(() => desk.reload())}>
                  Disqualify
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      {focused && (
        <aside className="aq-invig-focus">
          <h2>{fullName(focused.student.user)}</h2>
          {focused.identityStorageKey && <Still storageKey={focused.identityStorageKey} />}
          <ul>
            {focused.events.map((event) => (
              <li key={event.id}>
                {event.type} · {new Date(event.createdAt).toLocaleTimeString()}
              </li>
            ))}
          </ul>
          <button className="lp-outline" onClick={() => setFocus(null)}>
            Close
          </button>
        </aside>
      )}
    </div>
  );
}
