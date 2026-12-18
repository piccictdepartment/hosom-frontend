import { describe, expect, it } from 'vitest';
import {
  looksLikeYouTubeUrl,
  parseYouTubeVideoId,
  YOUTUBE_EMBED_SANDBOX,
  youtubeEmbedUrl,
  youtubeThumbnailUrl,
  youtubeWatchUrl,
} from '@/lib/youtube';

describe('YouTube lesson links', () => {
  it('reads watch, share, embed, shorts and privacy-enhanced URLs', () => {
    expect(parseYouTubeVideoId('https://www.youtube.com/watch?v=jNQXAC9IVRw')).toBe('jNQXAC9IVRw');
    expect(parseYouTubeVideoId('https://youtu.be/jNQXAC9IVRw')).toBe('jNQXAC9IVRw');
    expect(parseYouTubeVideoId('https://www.youtube.com/embed/jNQXAC9IVRw')).toBe('jNQXAC9IVRw');
    expect(parseYouTubeVideoId('https://www.youtube.com/shorts/jNQXAC9IVRw')).toBe('jNQXAC9IVRw');
    expect(parseYouTubeVideoId('https://www.youtube-nocookie.com/embed/jNQXAC9IVRw')).toBe('jNQXAC9IVRw');
    expect(parseYouTubeVideoId('  https://m.youtube.com/watch?v=jNQXAC9IVRw&t=4s  ')).toBe('jNQXAC9IVRw');
  });

  it('rejects incomplete, foreign and unsafe links', () => {
    expect(parseYouTubeVideoId('https://www.youtube.com/watch')).toBeNull();
    expect(parseYouTubeVideoId('https://vimeo.com/123')).toBeNull();
    expect(parseYouTubeVideoId('javascript:alert(1)')).toBeNull();
    expect(parseYouTubeVideoId('not a url')).toBeNull();
    expect(parseYouTubeVideoId('')).toBeNull();
    expect(looksLikeYouTubeUrl('https://www.youtube.com/watch')).toBe(true);
    expect(looksLikeYouTubeUrl('https://example.com/watch?v=jNQXAC9IVRw')).toBe(false);
  });

  it('builds in-app embed, watch and thumbnail URLs for the player', () => {
    expect(youtubeWatchUrl('jNQXAC9IVRw')).toBe('https://www.youtube.com/watch?v=jNQXAC9IVRw');
    expect(youtubeThumbnailUrl('jNQXAC9IVRw')).toBe('https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg');

    const embed = youtubeEmbedUrl('jNQXAC9IVRw', { start: 8.9, origin: 'http://localhost:3000' });
    expect(embed.startsWith('https://www.youtube-nocookie.com/embed/jNQXAC9IVRw?')).toBe(true);
    expect(embed).toContain('enablejsapi=1');
    expect(embed).toContain('playsinline=1');
    expect(embed).toContain('start=8');
    expect(embed).toContain('origin=http%3A%2F%2Flocalhost%3A3000');
    expect(embed).toContain('rel=0');
    expect(embed).toContain('fs=0');
    expect(YOUTUBE_EMBED_SANDBOX).not.toContain('allow-popups');
    expect(YOUTUBE_EMBED_SANDBOX).not.toContain('allow-top-navigation');

    const studentEmbed = youtubeEmbedUrl('jNQXAC9IVRw', { controls: false, origin: 'http://localhost:3000' });
    expect(studentEmbed).toContain('controls=0');
  });
});
