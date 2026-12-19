import type { DialogueTree } from './types'

/** Dialogue trees keyed by NpcDef.dialogueId. Every tree starts at the 'start' node. */
export const dialogues: Record<string, DialogueTree> = {
  'sage-mira': {
    start: {
      speaker: 'Ate Mimi',
      text: 'Uy, bagong kapitbahay! I\'m Ate Mimi. Stay out of trouble... or at least try.',
      choices: [
        { label: 'How do I move around?', next: 'moving' },
        { label: 'How do I enter a room?', next: 'rooms' },
        { label: 'Where am I?', next: 'where' },
        { label: 'Goodbye', next: null },
      ],
    },
    moving: {
      speaker: 'Ate Mimi',
      text: 'Use the arrow keys or WASD to walk. You can also click or tap anywhere on the floor and you will walk there on your own.',
      choices: [
        { label: 'Anything else?', next: 'start' },
        { label: 'Goodbye', next: null },
      ],
    },
    rooms: {
      speaker: 'Ate Mimi',
      text: 'Walk up to a marked exit and a prompt will appear. Press E (or click the prompt) to go through. Every building has an exit back to the kanto.',
      choices: [
        { label: 'Anything else?', next: 'start' },
        { label: 'Goodbye', next: null },
      ],
    },
    where: {
      speaker: 'Ate Mimi',
      text: 'Welcome to the kanto! The school and barangay hall are up the street. Head down to the basketball court for a tambay session, or go east to the UMTC Visayan Campus.',
      choices: [
        { label: 'Anything else?', next: 'start' },
        { label: 'Goodbye', next: null },
      ],
    },
  },
  'umtc-guide': {
    start: {
      speaker: 'Campus Guide',
      text: 'Welcome, Ga! This is Barangay Bizarre’s game version of UMTC Visayan Campus. Come tambay in the commons or head inside for class.',
      choices: [
        { label: 'Where are the classrooms?', next: 'rooms' },
        { label: 'How do I get back?', next: 'kanto' },
        { label: 'See you!', next: null },
      ],
    },
    rooms: {
      speaker: 'Campus Guide',
      text: 'Follow the covered walkway and enter UMTC Landmark. Tambay by the big UMTC sign, then follow the gravel path on the right to the Classrooms door. Press E or tap the prompt to join a live discussion.',
      choices: [{ label: 'Thanks, Ga!', next: null }, { label: 'Anything else?', next: 'start' }],
    },
    kanto: {
      speaker: 'Campus Guide',
      text: 'The path at the bottom of the commons leads back to The Kanto. Bardagulan stays at the basketball court, so there’s no PvP here.',
      choices: [{ label: 'Salamat!', next: null }],
    },
  },
  'umtc-rep': {
    start: {
      speaker: 'Class Rep',
      text: 'Ga, class is about to start! Did you bring your ID and notebook? Check the Campus Rush mission in Objectives.',
      choices: [{ label: 'I’m on it!', next: null }, { label: 'What is Campus Rush?', next: 'rush' }],
    },
    rush: {
      speaker: 'Class Rep',
      text: 'Find your ID near the left benches, pick up your notebook on the other side of the commons, then check in near the covered walkway. No actual attendance is recorded—it’s just for fun.',
      choices: [{ label: 'Let’s go!', next: null }],
    },
  },
  'captain-rowan': {
    start: {
      speaker: 'Kuya Pogi',
      text: 'Tara, tambay! I\'m Kuya Pogi. Welcome to our basketball court. Just don\'t let Aling Belen catch you after curfew!',
      choices: [
        { label: 'What is this place?', next: 'courtyard' },
        { label: 'What should I do here?', next: 'purpose' },
        { label: 'Tell me about the neighborhood.', next: 'castle' },
        { label: 'Goodbye', next: null },
      ],
    },
    courtyard: {
      speaker: 'Kuya Pogi',
      text: 'This is where everyone hangs out after class. Use the gate to return to the kanto.',
      choices: [
        { label: 'What else can I do?', next: 'purpose' },
        { label: 'Goodbye', next: null },
      ],
    },
    purpose: {
      speaker: 'Kuya Pogi',
      text: 'Hang out, chat with friends, or make some very questionable life decisions.',
      choices: [
        { label: 'Tell me about the neighborhood.', next: 'castle' },
        { label: 'Goodbye', next: null },
      ],
    },
    castle: {
      speaker: 'Kuya Pogi',
      text: 'The kanto connects the school, barangay hall, and our court. Keep an eye on the time if you\'re out after dark.',
      choices: [
        { label: 'Back to the beginning.', next: 'start' },
        { label: 'Goodbye', next: null },
      ],
    },
  },
  'courtyard-sign': {
    start: {
      speaker: 'Court Rules',
      text: 'NO LITTERING. SHARE THE COURT. GO HOME BEFORE CURFEW.',
      choices: [{ label: 'Close', next: null }],
    },
  },
  'courtyard-tree': {
    start: {
      speaker: 'Mango Tree',
      text: 'The tree has stood here for many seasons. Its broad branches provide a quiet place to rest.',
      choices: [{ label: 'Close', next: null }],
    },
  },
  'courtyard-chest': {
    start: {
      speaker: 'Lost and Found',
      text: 'Someone left a box of old slippers here. None of them match.',
      choices: [{ label: 'Close', next: null }],
    },
  },
}
