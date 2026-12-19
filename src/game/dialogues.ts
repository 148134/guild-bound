import type { DialogueTree } from './types'

export const dialogues: Record<string, DialogueTree> = {
  'umtc-guide': {
    start: { speaker: 'Campus Guide', text: 'Welcome, Ga! Explore our campus commons, the UMTC landmark, the canteen and the covered court. Say hi to other cats using proximity voice or an emote.',
      choices: [{ label: 'Where can I go?', next: 'places' }, { label: 'Can I fight?', next: 'arena' }, { label: 'Salamat!', next: null }] },
    places: { speaker: 'Campus Guide', text: 'The covered walkway leads to Landmark Plaza. Head left to the canteen or down to Campus Court. The location selector is a quick way to travel, too.',
      choices: [{ label: 'Thanks, Ga!', next: null }] },
    arena: { speaker: 'Campus Guide', text: 'Bardagulan happens at Campus Court. Join voluntarily to fight other opted-in cats. All other locations are peaceful social spaces.',
      choices: [{ label: 'Got it!', next: null }] },
  },
  'umtc-rep': {
    start: { speaker: 'Class Rep', text: 'Ga, did you bring your ID and notebook? Start Campus Rush in Objectives, or help deliver notes, snacks and lost items.',
      choices: [{ label: 'I’m on it!', next: null }, { label: 'What is Campus Rush?', next: 'rush' }] },
    rush: { speaker: 'Class Rep', text: 'Find your ID by the left benches and notebook on the other side of the commons. Then meet up at the UMTC landmark.',
      choices: [{ label: 'Let’s go!', next: null }] },
  },
  'canteen-ate': {
    start: { speaker: 'Ate Mimi', text: 'Uy, Ga! Tambay muna. Grab a snack, chat with your friends or try the Canteen Rush mission.',
      choices: [{ label: 'Tara, kaon!', next: null }, { label: 'Where do I go?', next: 'where' }] },
    where: { speaker: 'Ate Mimi', text: 'Use the door at the back to get to Campus Commons, or the front exit for Landmark Plaza.',
      choices: [{ label: 'Salamat!', next: null }] },
  },
  'court-captain': {
    start: { speaker: 'Kuya Pogi', text: 'Tara, Ga! Hoops, memes, and friendly bardagulan. Nobody gets hurt unless they join the arena.',
      choices: [{ label: 'How do we fight?', next: 'fight' }, { label: 'See you!', next: null }] },
    fight: { speaker: 'Kuya Pogi', text: 'Tap Join Bardagulan. F is slap, G throws a tsinelas, Q stuns with a meme, R blocks, and Space dodges. Watch your HP and cooldowns!',
      choices: [{ label: 'Game on!', next: null }] },
  },
}
