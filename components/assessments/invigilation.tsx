'use client';

import { useEffect, useRef, useState } from 'react';
import { Banner, EmptyState, LoadingState, useLoader } from '@/components/learning/shared';
import { fullName } from '@/lib/learning-api';
import { disqualifySitting, getInvigilation, unlockSitting, type InvigilationDesk } from '@/lib/assessments-api';
import { wsUrl } from '@/lib/proctoring';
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

export function LiveInvigilation({ assessmentId }: { assessmentId: string }) {
  const desk = useLoader(() => getInvigilation(assessmentId), [assessmentId]);
  const [focus, setFocus] = useState<string | null>(null);
  const videos = useRef(new Map<string, HTMLVideoElement | null>());
  const streams = useRef(new Map<string, MediaStream>());
  const peers = useRef(new Map<string, RTCPeerConnection>());

  const reloadRef = useRef(desk.reload);
  reloadRef.current = desk.reload;

  function attach(attemptId: string, stream: MediaStream) {
    streams.current.set(attemptId, stream);
    const video = videos.current.get(attemptId);
    if (video) {
      video.srcObject = stream;
      void video.play().catch(() => undefined);
    }
  }

  useEffect(() => {
    let stopped = false;
    let retry = 0;
    let socket: WebSocket | null = null;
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
        if (message.type === 'offer' && message.attemptId && message.from && message.sdp) {
          peers.current.get(message.attemptId)?.close();
          const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
          peers.current.set(message.attemptId, pc);
          pc.ontrack = (trackEvent) => {
            const stream = trackEvent.streams[0] ?? new MediaStream([trackEvent.track]);
            attach(message.attemptId!, stream);
          };
          pc.onicecandidate = (ice) => {
            if (ice.candidate && socket?.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({ type: 'ice', to: message.from, attemptId: message.attemptId, candidate: ice.candidate }));
            }
          };
          void pc.setRemoteDescription(message.sdp).then(async () => {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            socket?.send(JSON.stringify({ type: 'answer', to: message.from, attemptId: message.attemptId, sdp: answer }));
          });
        }
        if (message.type === 'ice' && message.attemptId && message.candidate) {
          void peers.current.get(message.attemptId)?.addIceCandidate(message.candidate);
        }
        if (message.type === 'publisher-left' && message.attemptId) {
          peers.current.get(message.attemptId)?.close();
          peers.current.delete(message.attemptId);
          streams.current.delete(message.attemptId);
        }
      });
      socket.addEventListener('close', () => {
        if (!stopped) retry = window.setTimeout(connect, 1500);
      });
    };
    connect();
    const poll = window.setInterval(() => void reloadRef.current(), 8000);
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      socket?.close();
      peers.current.forEach((pc) => pc.close());
      window.clearInterval(poll);
    };
  }, [assessmentId]);

  if (desk.loading && !desk.data) return <LoadingState label="Opening the invigilation desk…" />;
  if (!desk.data) return <Banner error={desk.error || 'Could not open invigilation.'} />;
  const data: InvigilationDesk = desk.data;
  const focused = data.sitters.find((row) => row.attemptId === focus) ?? null;

  return (
    <div className="lp-page aq-invigilate">
      <h1>Live sittings · {data.assessment.title}</h1>
      <p className="lp-muted">Each tile is a live camera at 360p or lower. Unlock rebinds the student session and IP. Disqualify ends the sitting.</p>
      {!data.sitters.length ? (
        <EmptyState title="No one is sitting right now">Students appear here when they start this paper.</EmptyState>
      ) : (
        <div className="aq-invig-grid">
          {data.sitters.map((row) => (
            <article key={row.attemptId} className={`aq-invig-tile${row.flagged ? ' flagged' : ''}`}>
              <video
                ref={(node) => {
                  videos.current.set(row.attemptId, node);
                  const stream = streams.current.get(row.attemptId);
                  if (node && stream) {
                    node.srcObject = stream;
                    void node.play().catch(() => undefined);
                  }
                }}
                autoPlay
                playsInline
                muted
                onClick={() => setFocus(row.attemptId)}
              />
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
