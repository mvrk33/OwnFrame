// Telugu voice-over: words in English, Telugu or Tinglish -> spoken Telugu on a video. The voice is Maya 2, in voice/.
// It has no ComfyUI graph of its own; lib/queue.js hands it to the voice service. ComfyUI only turns the words into Telugu.
import { need } from '../lib/config.js';
import { teluguHelper, voiceFields } from '../lib/telugu.js';


export default {
  id: 'telugu-voice',
  order: 4.8,
  name: 'Telugu voice-over',
  emoji: '🎙️',
  tagline: 'Type in English, Telugu or Tinglish and hear it in Telugu on your video',
  action: 'Add the voice',
  reuse: 'Add a voice',
  kind: 'video',
  engine: 'voice',
  needs: need('translator'),
  helper: teluguHelper,
  fields: [
    { name: 'video', type: 'video', label: 'Your video', required: true, pick: true, many: true },
    {
      name: 'prompt', type: 'text', label: 'What should the voice say?', required: true, max: 600,
      placeholder: 'hi ra, ela unnav? em chestunnav?',
      ideas: ['Hi ra, ela unnav? Em chestunnav?', 'Hello everyone, welcome to my channel!', 'Ee video nachithe like cheyandi, share cheyandi'],
    },
    ...voiceFields,
    { name: 'sound', type: 'choice', brief: 'Old sound:', label: 'Sound already in the video', default: 'off', options: [{ value: 'off', label: 'Remove' }, { value: 'quiet', label: 'Keep it quietly' }] },
    { name: 'seed', type: 'seed', label: 'Seed', advanced: true },
  ],
};
