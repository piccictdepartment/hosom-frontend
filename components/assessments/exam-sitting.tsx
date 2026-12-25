'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useRouter } from 'next/navigation';
import { Banner, EmptyState, LoadingState, useNow } from '@/components/learning/shared';
import { errorMessage } from '@/lib/learning-api';
import {
  formatClock,
  getAttempt,
  getMyAssessment,
  heartbeatAttempt,
  marksLabel,
  navigateAttempt,
  recordSittingEvent,
  reviewHref,
  saveAttemptAnswers,
  startAttempt,
  submitAttempt,
  uploadSittingSnapshot,
  type AnswerInput,
  type AttemptView,
  type StudentAssessment,
} from '@/lib/assessments-api';
import { cameraErrorMessage, capSender, captureJpeg, createIceQueue, openExamCamera, openExamScreen, screenErrorMessage, stopStream, wsUrl } from '@/lib/proctoring';
import { KindBadge } from './staff-assessments';
import './assessments.css';

const LETTERS = 'ABCDEFGH';
const BLOCKED = new Set(['Escape', 'F1', 'F3', 'F5', 'F6', 'F7', 'F11', 'F12']);

function needsCamera(_view?: AttemptView | StudentAssessment | null) {
  return true;
}

export function LiveExamSitting({ attemptId, assessmentId }: { attemptId?: string; assessmentId?: string }) {
  const router = useRouter();
  const [view, setView] = useState<AttemptView | null>(null);
  const [paper, setPaper] = useState<StudentAssessment | null>(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [consent, setConsent] = useState(false);
  const [starting, setStarting] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);

  useEffect(() => {
    if (attemptId) {
      void getAttempt(attemptId)
        .then((next) => {
        if (next.attempt.status === 'VOIDED' && next.attempt.voidReason !== 'EXIT') {
          setError('This sitting paused after the connection dropped. Ask your lecturer to unlock, then resume.');
          setView(next);
          return;
        }
        if (next.attempt.status !== 'IN_PROGRESS') router.replace(reviewHref(attemptId));
        else setView(next);
        })
        .catch((err) => setError(errorMessage(err)));
      return;
    }
    if (assessmentId) {
      void getMyAssessment(assessmentId)
        .then((next) => {
          setPaper(next);
          if (next.inProgressAttemptId) router.replace(`/portal/student/quizzes-and-exams/sit/${encodeURIComponent(next.inProgressAttemptId)}`);
        })
        .catch((err) => setError(errorMessage(err)));
    }
  }, [assessmentId, attemptId, router]);

  useEffect(() => {
    if (!view?.attempt.id || consent) return;
    const beat = window.setInterval(() => {
      void heartbeatAttempt(view.attempt.id).catch((err) => setError(errorMessage(err)));
    }, 8000);
    return () => window.clearInterval(beat);
  }, [consent, view?.attempt.id]);

  async function enableCamera() {
    try {
      const stream = await openExamCamera();
      cameraStreamRef.current = stream;
      setCameraStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setReady(true);
      setError('');
    } catch (err) {
      setError(cameraErrorMessage(err));
    }
  }

  async function begin() {
    if (!videoRef.current || !cameraStreamRef.current) return;
    setStarting(true);
    try {
      const screen = await openExamScreen();
      screenStreamRef.current = screen;
      setScreenStream(screen);
      const still = await captureJpeg(videoRef.current);
      let next = view;
      if (!next && assessmentId) next = await startAttempt(assessmentId);
      if (!next) throw new Error('Could not open this sitting');
      await uploadSittingSnapshot(next.attempt.id, still, 'identity');
      await document.documentElement.requestFullscreen?.().catch(() => undefined);
      setView(next);
      setConsent(true);
    } catch (err) {
      stopStream(screenStreamRef.current);
      screenStreamRef.current = null;
      setScreenStream(null);
      const msg = err instanceof Error && err.message.startsWith('SCREEN_') ? screenErrorMessage(err) : errorMessage(err);
      setError(msg);
    } finally {
      setStarting(false);
    }
  }

  useEffect(() => () => {
    stopStream(cameraStreamRef.current);
    stopStream(screenStreamRef.current);
  }, []);

  if (error && !view && !paper) {
    return (
      <div className="lp-page">
        <Banner error={error} />
      </div>
    );
  }
  if (!view && !paper) return <LoadingState label="Opening your sitting…" />;
  if (view && view.attempt.status === 'VOIDED' && view.attempt.voidReason !== 'EXIT') {
    return (
      <div className="aq-lock-gate">
        <h1>Sitting paused</h1>
        <p>Ask your lecturer to unlock this sitting, then resume from Quizzes and Exams.</p>
        <Banner error={error} />
      </div>
    );
  }
  if (view && view.attempt.status !== 'IN_PROGRESS') {
    return <EmptyState title="This sitting has ended">Your review will open next.</EmptyState>;
  }

  const title = view?.assessment.title ?? paper?.title ?? 'Exam sitting';
  const kind = view?.assessment.kind ?? paper?.kind ?? 'EXAM';

  if (!consent) {
    return (
      <div className="aq-lock-gate">
        <KindBadge kind={kind} />
        <h1>{title}</h1>
        <p>Camera and screen sharing are required. Your lecturer receives a live 360p view with your camera and exam screen side by side. Stay in fullscreen until the finish time. There are no keyboard shortcuts.</p>
        <video ref={videoRef} className="aq-cam-preview" muted playsInline autoPlay />
        <Banner error={error} />
        <div className="lp-actions">
          {!ready ? (
            <button className="lp-primary" onClick={() => void enableCamera()}>
              Allow camera
            </button>
          ) : (
            <button className="lp-primary" disabled={starting} onClick={() => void begin()}>
              {starting ? 'Starting…' : 'Share screen and start sitting'}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!view) return <LoadingState label="Opening your sitting…" />;

  return (
    <LockedExamRoom
      view={view}
      cameraStream={cameraStream}
      screenStream={screenStream}
      videoRef={liveVideoRef}
      onCameraStream={(stream) => {
        cameraStreamRef.current = stream;
        setCameraStream(stream);
      }}
      onScreenStream={(stream) => {
        if (screenStreamRef.current !== stream) stopStream(screenStreamRef.current);
        screenStreamRef.current = stream;
        setScreenStream(stream);
      }}
      onView={setView}
      onFinished={(next) => router.replace(reviewHref(next.attempt.id))}
    />
  );
}

function LockedExamRoom({
  view,
  cameraStream,
  screenStream,
  videoRef,
  onCameraStream,
  onScreenStream,
  onView,
  onFinished,
}: {
  view: AttemptView;
  cameraStream: MediaStream | null;
  screenStream: MediaStream | null;
  videoRef: RefObject<HTMLVideoElement | null>;
  onCameraStream: (stream: MediaStream | null) => void;
  onScreenStream: (stream: MediaStream | null) => void;
  onView: (view: AttemptView) => void;
  onFinished: (view: AttemptView) => void;
}) {
  const cameraRequired = needsCamera(view);
  const question = view.questions[0];
  const map = view.sitting?.map ?? view.questions.map((item, index) => ({ id: item.id, number: index + 1, answered: Boolean(item.selectedChoiceId || item.textAnswer) }));
  const index = view.sitting?.currentIndex ?? view.attempt.currentIndex ?? 0;
  const total = view.sitting?.questionCount ?? view.questions.length;
  const [answer, setAnswer] = useState(question?.selectedChoiceId ?? null);
  const [text, setText] = useState(question?.textAnswer ?? '');
  const [saveState, setSaveState] = useState('saved');
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const [locked, setLocked] = useState('');
  const [error, setError] = useState('');
  const [cameraLive, setCameraLive] = useState(Boolean(cameraStream?.getVideoTracks().some((track) => track.readyState === 'live')));
  const [screenLive, setScreenLive] = useState(Boolean(screenStream?.getVideoTracks().some((track) => track.readyState === 'live')));
  const hadFullscreen = useRef(false);
  const doneRef = useRef(false);
  const tick = useNow(1000);
  const offsetRef = useRef<number | null>(null);
  if (offsetRef.current === null) offsetRef.current = new Date(view.attempt.serverNow).getTime() - Date.now();
  const remaining = tick ? new Date(view.attempt.dueAt).getTime() - (tick + offsetRef.current) : null;
  const pcMap = useRef(new Map<string, RTCPeerConnection>());
  const socketRef = useRef<WebSocket | null>(null);
  const answeringLocked = Boolean(locked) || (cameraRequired && (!cameraLive || !screenLive));

  useEffect(() => {
    setAnswer(question?.selectedChoiceId ?? null);
    setText(question?.textAnswer ?? '');
  }, [question?.id, question?.selectedChoiceId, question?.textAnswer]);

  useEffect(() => {
    if (videoRef.current && cameraStream) {
      videoRef.current.srcObject = cameraStream;
      void videoRef.current.play().catch(() => undefined);
    }
    const track = cameraStream?.getVideoTracks()[0];
    const onEnded = () => {
      setCameraLive(false);
      setLocked('Camera stopped. Allow the camera again to keep sitting.');
      void recordSittingEvent(view.attempt.id, 'CAMERA_LOST').catch(() => undefined);
    };
    track?.addEventListener('ended', onEnded);
    return () => track?.removeEventListener('ended', onEnded);
  }, [cameraStream, videoRef, view.attempt.id]);

  useEffect(() => {
    const track = screenStream?.getVideoTracks()[0];
    const onEnded = () => {
      setScreenLive(false);
      setLocked('Screen sharing stopped. Share your screen again to continue.');
      void recordSittingEvent(view.attempt.id, 'SCREEN_LOST').catch(() => undefined);
    };
    track?.addEventListener('ended', onEnded);
    return () => track?.removeEventListener('ended', onEnded);
  }, [screenStream, view.attempt.id]);

  const finish = useCallback(async () => {
    if (doneRef.current) return;
    doneRef.current = true;
    try {
      if (videoRef.current) {
        const still = await captureJpeg(videoRef.current).catch(() => null);
        if (still) await uploadSittingSnapshot(view.attempt.id, still, 'submit').catch(() => undefined);
      }
      const payload: AnswerInput[] = question
        ? [question.type === 'STRUCTURED' ? { questionId: question.id, text } : { questionId: question.id, choiceId: answer }]
        : [];
      onFinished(await submitAttempt(view.attempt.id, payload));
    } catch (err) {
      doneRef.current = false;
      setError(errorMessage(err));
    }
  }, [answer, onFinished, question, text, videoRef, view.attempt.id]);

  useEffect(() => {
    if (remaining !== null && remaining <= 0) void finish();
  }, [finish, remaining]);

  useEffect(() => {
    const root = document.documentElement;
    if (!document.fullscreenElement && document.fullscreenEnabled) {
      setLocked('Enter fullscreen to keep answering.');
    }
    void root.requestFullscreen?.()
      .then(() => {
        hadFullscreen.current = Boolean(document.fullscreenElement);
        if (document.fullscreenElement && cameraLive) setLocked('');
      })
      .catch(() => {
        if (!document.fullscreenElement) setLocked('');
      });
    const onKey = (event: KeyboardEvent) => {
      const combo = event.ctrlKey || event.metaKey;
      if (BLOCKED.has(event.key) || combo || event.altKey || event.key === 'ContextMenu') {
        event.preventDefault();
        event.stopPropagation();
        void recordSittingEvent(view.attempt.id, 'SHORTCUT', { key: event.key }).catch(() => undefined);
      }
    };
    const notifyFocusLoss = (title: string, body: string) => {
      if (typeof window === 'undefined' || !('Notification' in window)) return;
      if (Notification.permission === 'granted') {
        try {
          new Notification(title, { body });
        } catch {
          // Ignore notification errors in restricted contexts.
        }
      }
    };
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      void Notification.requestPermission().catch(() => undefined);
    }
    const onVis = () => {
      if (document.hidden) {
        setLocked('Return to the exam room.');
        notifyFocusLoss('Exam focus lost', 'Return to the exam room immediately.');
        void recordSittingEvent(view.attempt.id, 'LEAVE').catch(() => undefined);
      } else if (cameraLive) {
        setLocked('');
      }
    };
    const onFs = () => {
      if (document.fullscreenElement) {
        hadFullscreen.current = true;
        if (cameraLive) setLocked('');
        return;
      }
      if (!hadFullscreen.current) return;
      setLocked('Stay in fullscreen to keep answering.');
      notifyFocusLoss('Fullscreen exited', 'Stay in fullscreen to keep answering.');
      void recordSittingEvent(view.attempt.id, 'FULLSCREEN_EXIT').catch(() => undefined);
    };
    const onPop = () => {
      history.pushState(null, '', location.href);
      setLocked('Stay in this sitting until the finish time.');
    };
    history.pushState(null, '', location.href);
    const block = (event: Event) => event.preventDefault();
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('visibilitychange', onVis);
    document.addEventListener('fullscreenchange', onFs);
    window.addEventListener('popstate', onPop);
    document.addEventListener('copy', block);
    document.addEventListener('cut', block);
    document.addEventListener('paste', block);
    document.addEventListener('contextmenu', block);
    const beat = window.setInterval(() => {
      void heartbeatAttempt(view.attempt.id)
        .then(() => setError(''))
        .catch((err) => setError(errorMessage(err)));
    }, 8000);
    const snap = window.setInterval(() => {
      if (!videoRef.current) return;
      void captureJpeg(videoRef.current)
        .then((blob) => uploadSittingSnapshot(view.attempt.id, blob, 'periodic'))
        .catch(() => undefined);
    }, 25000);
    const unload = (event: BeforeUnloadEvent) => {
      if (!doneRef.current) {
        event.preventDefault();
        event.returnValue = 'Stay in this sitting until the finish time.';
      }
    };
    window.addEventListener('beforeunload', unload);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('visibilitychange', onVis);
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('popstate', onPop);
      document.removeEventListener('copy', block);
      document.removeEventListener('cut', block);
      document.removeEventListener('paste', block);
      document.removeEventListener('contextmenu', block);
      window.clearInterval(beat);
      window.clearInterval(snap);
      window.removeEventListener('beforeunload', unload);
    };
  }, [cameraLive, videoRef, view.attempt.id]);

  useEffect(() => {
    if (!cameraStream || !screenStream) return;
    let stopped = false;
    let retry = 0;
    const iceQueues = new Map<string, ReturnType<typeof createIceQueue>>();
    const connect = () => {
      if (stopped) return;
      const socket = new WebSocket(wsUrl());
      socketRef.current = socket;
      socket.addEventListener('message', (event) => {
        const message = JSON.parse(String(event.data)) as { type: string; watcherId?: string; sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit; from?: string };
        if (message.type === 'ready') {
          socket.send(JSON.stringify({ type: 'publish', attemptId: view.attempt.id }));
          return;
        }
        if (message.type === 'watcher-joined' && message.watcherId) {
          pcMap.current.get(message.watcherId)?.close();
          const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
          pcMap.current.set(message.watcherId, pc);
          iceQueues.set(message.watcherId, createIceQueue(pc));
          cameraStream.getVideoTracks().forEach((track) => pc.addTrack(track, cameraStream));
          screenStream.getVideoTracks().forEach((track) => pc.addTrack(track, screenStream));
          pc.onicecandidate = (ice) => {
            if (ice.candidate && socket.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({ type: 'ice', to: message.watcherId, attemptId: view.attempt.id, candidate: ice.candidate }));
            }
          };
          void pc.createOffer().then(async (offer) => {
            await pc.setLocalDescription(offer);
            capSender(pc);
            if (socket.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({ type: 'offer', to: message.watcherId, attemptId: view.attempt.id, sdp: offer }));
            }
          });
        }
        if (message.type === 'answer' && message.from && message.sdp) {
          const pc = pcMap.current.get(message.from);
          const queue = iceQueues.get(message.from);
          if (pc) {
            void pc.setRemoteDescription(message.sdp).then(() => queue?.flush());
          }
        }
        if (message.type === 'ice' && message.from && message.candidate) {
          void iceQueues.get(message.from)?.add(message.candidate);
        }
      });
      socket.addEventListener('close', () => {
        if (stopped) return;
        retry = window.setTimeout(connect, 1500);
      });
    };
    connect();
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      socketRef.current?.close();
      pcMap.current.forEach((pc) => pc.close());
      pcMap.current.clear();
    };
  }, [cameraStream, screenStream, view.attempt.id]);

  async function restoreCamera() {
    try {
      const next = await openExamCamera();
      onCameraStream(next);
      setCameraLive(true);
      setLocked('');
      if (videoRef.current) {
        videoRef.current.srcObject = next;
        await videoRef.current.play();
      }
      const still = await captureJpeg(videoRef.current!);
      await uploadSittingSnapshot(view.attempt.id, still, 'leave');
    } catch (err) {
      setLocked(cameraErrorMessage(err));
    }
  }

  async function restoreScreen() {
    try {
      const next = await openExamScreen();
      onScreenStream(next);
      setScreenLive(true);
      setLocked('');
    } catch (err) {
      setLocked(screenErrorMessage(err));
    }
  }

  async function saveCurrent() {
    if (!question || answeringLocked) return;
    setSaveState('saving');
    try {
      await saveAttemptAnswers(view.attempt.id, [question.type === 'STRUCTURED' ? { questionId: question.id, text } : { questionId: question.id, choiceId: answer }]);
      setSaveState('saved');
    } catch (err) {
      setSaveState('retry');
      setError(errorMessage(err));
    }
  }

  async function go(next: number) {
    if (answeringLocked) return;
    await saveCurrent();
    onView(await navigateAttempt(view.attempt.id, next));
  }

  if (!question) return <LoadingState label="Loading question…" />;

  return (
    <div className="aq-room aq-locked" role="dialog" aria-modal="true" aria-label={view.assessment.title}>
      <div className="aq-watermark" aria-hidden="true">
        {view.assessment.course.code} · {view.attempt.id.slice(0, 8)}
      </div>
      <header className="aq-room-bar">
        <div className="aq-room-title">
          <KindBadge kind={view.assessment.kind} />
          <div>
            <strong>{view.assessment.title}</strong>
            <small>
              {view.assessment.course.code} · Attempt {view.attempt.number}
            </small>
          </div>
        </div>
        <video ref={videoRef} className="aq-cam-live" muted playsInline autoPlay />
        <div className={`aq-save ${saveState}`}>{saveState === 'saving' ? 'Saving…' : saveState === 'retry' ? 'Not saved' : 'Saved'}</div>
        <div className="aq-timer" role="timer">
          {remaining === null ? '--:--' : formatClock(Math.max(0, remaining))}
        </div>
        <span className="aq-lock-note">Locked until time ends</span>
      </header>
      <div className="aq-room-progress" aria-hidden="true">
        <i style={{ width: `${(map.filter((item) => item.answered).length / Math.max(1, total)) * 100}%` }} />
      </div>
      {(locked || error) && <Banner error={locked || error} />}
      {!cameraLive && (
        <div className="lp-actions">
          <button className="lp-primary" onClick={() => void restoreCamera()}>
            Restore camera
          </button>
        </div>
      )}
      {!screenLive && (
        <div className="lp-actions">
          <button className="lp-primary" onClick={() => void restoreScreen()}>
            Restore screen sharing
          </button>
        </div>
      )}
      {locked.includes('fullscreen') && (
        <div className="lp-actions">
          <button
            className="lp-primary"
            onClick={() =>
              void document.documentElement.requestFullscreen?.().catch(() => {
                setLocked('');
              })
            }
          >
            Enter fullscreen
          </button>
        </div>
      )}
      <div className={`aq-room-body${answeringLocked ? ' is-locked' : ''}`}>
        <main className="aq-room-question">
          <div className="aq-q-label">
            <span>
              Question {question.number} <small>of {total}</small>
            </span>
            <span>{marksLabel(question.marks)}</span>
          </div>
          <h2>{question.text}</h2>
          {question.type === 'STRUCTURED' ? (
            <textarea
              rows={12}
              value={text}
              maxLength={20000}
              disabled={answeringLocked}
              onChange={(event) => setText(event.target.value)}
              onBlur={() => void saveCurrent()}
              onPaste={(event) => event.preventDefault()}
            />
          ) : (
            <div className="aq-options" role="radiogroup">
              {question.choices.map((choice, choiceIndex) => (
                <button
                  key={choice.id}
                  role="radio"
                  aria-checked={answer === choice.id}
                  disabled={answeringLocked}
                  className={answer === choice.id ? 'selected' : ''}
                  onClick={() => {
                    setAnswer(choice.id);
                    void saveAttemptAnswers(view.attempt.id, [{ questionId: question.id, choiceId: choice.id }]);
                  }}
                >
                  <b>{LETTERS[choiceIndex]}</b>
                  <span>{choice.text}</span>
                </button>
              ))}
            </div>
          )}
          <div className="aq-room-nav">
            <button className="lp-outline" disabled={index === 0 || answeringLocked} onClick={() => void go(index - 1)}>
              Previous
            </button>
            <button
              className={`lp-outline aq-flag${flagged.has(question.id) ? ' on' : ''}`}
              onClick={() =>
                setFlagged((current) => {
                  const next = new Set(current);
                  if (next.has(question.id)) next.delete(question.id);
                  else next.add(question.id);
                  return next;
                })
              }
            >
              {flagged.has(question.id) ? 'Flagged' : 'Flag for review'}
            </button>
            {index >= total - 1 ? (
              <button className="lp-primary" disabled={answeringLocked} onClick={() => void finish()}>
                Finish &amp; Submit
              </button>
            ) : (
              <button className="lp-primary" disabled={answeringLocked} onClick={() => void go(index + 1)}>
                Next
              </button>
            )}
          </div>
        </main>
        <aside className="aq-room-map">
          <strong>
            {map.filter((item) => item.answered).length} of {total} answered
          </strong>
          <div className="aq-map-grid">
            {map.map((item, itemIndex) => (
              <button
                key={item.id}
                disabled={answeringLocked}
                className={[item.answered ? 'done' : '', flagged.has(item.id) ? 'flag' : '', itemIndex === index ? 'current' : ''].join(' ')}
                onClick={() => void go(itemIndex)}
              >
                {item.number}
              </button>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
