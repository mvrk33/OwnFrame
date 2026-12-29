// Photo + words -> short video.
import { clipFromPhoto, lengthField, qualityField, videoNeeds, videoWeights } from '../lib/wan.js';
import { addDetail, detailField, detailNeeds } from '../lib/detail.js';

export default {
  id: 'photo-to-video',
  order: 4,
  name: 'Photo to video',
  emoji: '🎬',
  tagline: 'Pick a photo and say how it should move. This one takes a while.',
  action: 'Make my video',
  reuse: 'Make it move', // button shown on finished pictures
  kind: 'video',
  timeoutMin: 60,
  weights: videoWeights,
  needs: [...videoNeeds, ...detailNeeds],
  helper: { guide: ['photo-to-video'], field: 'image' }, // the "Improve my words" button
  fields: [
    { name: 'image', type: 'image', label: 'Your photo', required: true, many: true },
    {
      name: 'prompt', type: 'text', label: 'What should happen?', required: true, max: 3000,
      placeholder: 'Snow falls gently and the water ripples. The camera slowly moves closer.',
      ideas: ['The camera slowly moves closer', 'Leaves sway in a gentle breeze', 'Clouds drift by and the water ripples', 'Snow falls gently'],
    },
    detailField,
    lengthField,
    // No sharper Best: 5 seconds of it needs close to half an hour on an 8 GB graphics card.
    qualityField,
    { name: 'seed', type: 'seed', label: 'Seed', advanced: true },
  ],
  build: (given, n) => {
    const { p, extra } = addDetail(given, n, ['scaled', 0], ['photo-to-video']);
    return clipFromPhoto(p, n, extra);
  },
};
