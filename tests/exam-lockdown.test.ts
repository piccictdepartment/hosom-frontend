import { describe, expect, it } from 'vitest';
import { CAMERA_CONSTRAINTS, SCREEN_CONSTRAINTS, cameraErrorMessage } from '@/lib/proctoring';
import { beginSitHref, invigilateHref, sitHref } from '@/lib/assessments-api';

describe('exam camera capture', () => {
  it('caps live video at 360p or lower', () => {
    const video = CAMERA_CONSTRAINTS.video as MediaTrackConstraints;
    expect(video.height).toMatchObject({ max: 360 });
    expect(CAMERA_CONSTRAINTS.audio).toBe(false);
  });

  it('caps the shared-screen feed at 360p or lower', () => {
    const video = SCREEN_CONSTRAINTS.video as MediaTrackConstraints;
    expect(video.width).toMatchObject({ max: 640 });
    expect(video.height).toMatchObject({ max: 360 });
    expect(SCREEN_CONSTRAINTS.audio).toBe(false);
  });

  it('explains a blocked camera permission', () => {
    expect(cameraErrorMessage(new DOMException('denied', 'NotAllowedError'))).toContain('Camera permission was blocked');
  });
});

describe('exam sitting routes', () => {
  it('keeps quiz and exam sittings on dedicated camera routes', () => {
    expect(beginSitHref('paper-1')).toContain('/quizzes-and-exams/begin/');
    expect(sitHref('attempt-1')).toContain('/quizzes-and-exams/sit/');
    expect(invigilateHref('paper-1')).toContain('/invigilate/');
    expect(invigilateHref('paper-1', 'head-of-programs')).toContain('/head-of-programs/');
  });
});
