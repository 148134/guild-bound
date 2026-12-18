import type { DialogueTree } from './types'

/** Dialogue trees keyed by NpcDef.dialogueId. Every tree starts at the 'start' node. */
export const dialogues: Record<string, DialogueTree> = {
  'sage-mira': {
    start: {
      speaker: 'Sage Mira',
      text: 'Welcome, defender! I am Sage Mira, keeper of the Great Hall. What can I help you with?',
      choices: [
        { label: 'How do I move around?', next: 'moving' },
        { label: 'How do I enter a room?', next: 'rooms' },
        { label: 'Where am I?', next: 'where' },
        { label: 'Goodbye', next: null },
      ],
    },
    moving: {
      speaker: 'Sage Mira',
      text: 'Use the arrow keys or WASD to walk. You can also click or tap anywhere on the floor and you will walk there on your own.',
      choices: [
        { label: 'Anything else?', next: 'start' },
        { label: 'Goodbye', next: null },
      ],
    },
    rooms: {
      speaker: 'Sage Mira',
      text: 'Walk up to a door and a prompt will appear. Press E (or click the prompt) to go through. Every chamber has a door that leads back here.',
      choices: [
        { label: 'Anything else?', next: 'start' },
        { label: 'Goodbye', next: null },
      ],
    },
    where: {
      speaker: 'Sage Mira',
      text: 'This is the Great Hall, the entrance to the castle. You arrived on the glowing pad near the south end. The West and East Chambers lie behind the two doors on the north wall.',
      choices: [
        { label: 'Anything else?', next: 'start' },
        { label: 'Goodbye', next: null },
      ],
    },
  },
  'captain-rowan': {
    start: {
      speaker: 'Captain Rowan',
      text: 'Halt, defender! I am Captain Rowan, keeper of the castle grounds. The courtyard is open to all members of the Agency Risk Defenders.',
      choices: [
        { label: 'What is this place?', next: 'courtyard' },
        { label: 'What should I do here?', next: 'purpose' },
        { label: 'Tell me about the castle.', next: 'castle' },
        { label: 'Goodbye', next: null },
      ],
    },
    courtyard: {
      speaker: 'Captain Rowan',
      text: 'This courtyard connects the Great Hall to the grounds outside. Follow the stone paths to explore, and use the entrance behind you to return to the castle.',
      choices: [
        { label: 'What else can I do?', next: 'purpose' },
        { label: 'Goodbye', next: null },
      ],
    },
    purpose: {
      speaker: 'Captain Rowan',
      text: 'For now, this is a place to explore. As the kingdom grows, new activities and destinations may become available here.',
      choices: [
        { label: 'Tell me about the castle.', next: 'castle' },
        { label: 'Goodbye', next: null },
      ],
    },
    castle: {
      speaker: 'Captain Rowan',
      text: 'The Great Hall is our central gathering place. The chambers branch off from it, and the courtyard gives us room to expand beyond the castle walls.',
      choices: [
        { label: 'Back to the beginning.', next: 'start' },
        { label: 'Goodbye', next: null },
      ],
    },
  },
  'courtyard-sign': {
    start: {
      speaker: 'Courtyard Sign',
      text: 'WELCOME TO THE CASTLE COURTYARD. Follow the stone paths, speak with Captain Rowan, and use the Castle Gate to return to the Great Hall.',
      choices: [{ label: 'Close', next: null }],
    },
  },
  'courtyard-tree': {
    start: {
      speaker: 'Old Courtyard Tree',
      text: 'The tree has stood here for many seasons. Its broad branches provide a quiet place to rest.',
      choices: [{ label: 'Close', next: null }],
    },
  },
  'courtyard-chest': {
    start: {
      speaker: 'Old Treasure Chest',
      text: 'The chest is firmly locked. It looks decorative for now, but perhaps it will have a purpose someday.',
      choices: [{ label: 'Close', next: null }],
    },
  },
}
