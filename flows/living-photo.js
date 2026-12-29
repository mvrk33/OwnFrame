// A still photo -> the moment it was taken, moving. Same models as "Photo to video", but nobody has to describe
// the movement: the prompt helper looks at the photo and works out what would happen next.
import { clipFromPhoto, lengthField, qualityField, videoNeeds, videoWeights } from '../lib/wan.js';
import { addDetail, detailNeeds } from '../lib/detail.js';

const MOODS = {
  auto: 'Bring this photo to life. If something is happening, carry it on; if people are posing, keep the pose with natural breathing, blinking and tiny movements.',
  smile: 'The person looks into the camera, blinks naturally and slowly breaks into a warm, genuine smile. The pose stays the same.',
  action: 'Carry on the action in this photo at full, natural speed, with realistic body mechanics.',
};

export default {
  id: 'living-photo',
  order: 4.2,
  name: 'Bring a photo to life',
  emoji: '✨',
  tagline: 'Blinks, smiles, or a runner who keeps running. Clear photos where faces are not tiny work best.',
  action: 'Bring it to life',
  reuse: 'Bring it to life',
  kind: 'video',
  timeoutMin: 60,
  weights: videoWeights,
  needs: [...videoNeeds, ...detailNeeds],
  fields: [
    { name: 'image', type: 'image', label: 'Your photo', required: true, many: true },
    {
      name: 'mood', type: 'choice', main: true, label: 'What should happen?', default: 'auto',
      options: [{ value: 'auto', label: 'Natural' }, { value: 'smile', label: 'Smile' }, { value: 'action', label: 'Keep moving' }],
    },
    {
      name: 'prompt', type: 'text', label: 'Anything else? (optional)', max: 1000,
      placeholder: 'She turns her head to the left and laughs',
      ideas: ['Hair moves in a light breeze', 'They look at each other', 'The camera slowly moves closer'],
    },
    lengthField,
    { ...qualityField, default: 'best' }, // the bigger model moves people far more believably
    { name: 'seed', type: 'seed', label: 'Seed', advanced: true },
  ],
  build: (given, n) => {
    const { p, extra } = addDetail({ ...given, detail: 'on', prompt: `${MOODS[given.mood]} ${given.prompt}`.trim() }, n, ['scaled', 0], ['living-photo']);
    return clipFromPhoto(p, n, extra);
  },
};
