// Continues a finished video: its last frame starts the next clip, then both are joined.
import { fpsOf, lengthField, makeFrames, saveVideo, speedField, videoNeeds, videoWeights } from '../lib/wan.js';
import { addDetail, detailField, detailNeeds } from '../lib/detail.js';

export default {
  id: 'extend-video',
  order: 5,
  name: 'Extend a video',
  emoji: '➕',
  listed: false, // opened from a finished video, not from Home
  tagline: 'Say what happens next. It carries on from the last moment.',
  action: 'Extend my video',
  reuse: 'Extend it', // button shown on finished videos
  maxSeconds: 15, // no Extend button on videos this long
  kind: 'video',
  timeoutMin: 60,
  weights: videoWeights,
  needs: [...videoNeeds, ...detailNeeds],
  helper: { guide: ['photo-to-video'], field: 'video', last: true }, // the "Improve my words" button
  fields: [
    { name: 'video', type: 'video', label: 'Your video', required: true },
    {
      name: 'prompt', type: 'text', label: 'What happens next?', required: true, max: 3000,
      placeholder: 'The camera keeps moving closer and a light turns on in the window.',
      ideas: ['The camera keeps moving closer', 'The camera slowly pans to the right', 'The wind picks up'],
    },
    detailField,
    { ...lengthField, label: 'Add' },
    speedField,
    { name: 'seed', type: 'seed', label: 'Seed', advanced: true },
  ],
  build: (given, n) => {
    const { p, extra } = addDetail(given, n, ['last', 0], ['photo-to-video']);
    return {
      old: n('LoadVideo', { file: p.video }),
      // Only the last moment is decoded; the rest of the old video is copied as it is.
      tail: n('Video Slice', { video: ['old', 0], start_time: -0.25, duration: 0, strict_duration: false }),
      tailFrames: n('GetVideoComponents', { video: ['tail', 0] }),
      last: n('ImageFromBatch', { image: ['tailFrames', 0], batch_index: 4095, length: 1 }), // past the end means the last one
      ...extra,
      ...makeFrames(p, n, ['last', 0]),
      fresh: n('ImageFromBatch', { image: ['decoded', 0], batch_index: 1, length: 4096 }), // the first frame repeats the old last one
      // Joining keeps each part at its own speed, even when their frame rates differ.
      clipOut: n('CreateVideo', { images: ['fresh', 0], fps: fpsOf(p) }),
      joined: n('ConcatenateVideo', { 'videos.video0': ['old', 0], 'videos.video1': ['clipOut', 0], codec: 'auto' }),
      out: saveVideo(n, ['joined', 0]),
    };
  },
};
