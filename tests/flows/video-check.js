// Test only: makes a tiny clip without any AI model, to prove video results work end to end.
export default {
  id: 'video-check', order: 90, name: 'Video check', emoji: '🎬', tagline: 'Test clip', action: 'Make clip', kind: 'video',
  needs: [], fields: [{ name: 'prompt', type: 'text', label: 'Note', default: 'test' }],
  build: (p, n) => ({
    img: n('EmptyImage', { width: 320, height: 240, batch_size: 24, color: 16743820 }),
    vid: n('CreateVideo', { images: ['img', 0], fps: 12 }),
    out: n('SaveVideo', { video: ['vid', 0], filename_prefix: 'pip_video_check', format: 'auto', 'format.codec': 'auto' }),
  }),
};
