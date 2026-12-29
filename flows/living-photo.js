// A still photo -> the moment it was taken, moving. Same models as "Photo to video", but nobody has to describe
// the movement: the prompt helper looks at the photo and works out what would happen next.
import { prompts } from '../lib/config.js';
import { clipFromPhoto, lengthField, qualityField, videoNeeds, videoWeights } from '../lib/wan.js';
import { addDetail, detailNeeds } from '../lib/detail.js';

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
    const { p, extra } = addDetail({ ...given, detail: 'on', prompt: `${prompts(`living-photo-${given.mood}`)} ${given.prompt}`.trim() }, n, ['scaled', 0], ['living-photo']);
    return clipFromPhoto(p, n, extra);
  },
};
