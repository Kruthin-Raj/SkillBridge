import { scoreFuzzyMatch } from '../utils/fuzzySearch';

/**
 * Example posts for people who are not signed in. Real posts are only for students
 * of the same college, and the server never sends them to visitors.
 */
const hoursAgo = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const inDays = (d) => new Date(Date.now() + d * 86400e3).toISOString();

const EXAMPLES = [
  { mode: 'freelance', title: 'Design a poster for our cultural fest', description: 'We need an A3 poster and two social media sizes. The theme and text are ready, we need someone with a good eye for colour.', tags: ['Design', 'Poster', 'Canva'], budget: 800, deadline: inDays(6) },
  { mode: 'exchange', title: 'I teach Python, you teach me guitar', description: 'I can take you from zero to writing small scripts. In return I want to learn basic chords, one hour a week each.', tags: ['Tutoring', 'Python'], skill_offered: 'Python', skill_wanted: 'Guitar' },
  { mode: 'team', title: 'Two developers for a 36-hour hackathon', description: 'We have an idea for a mess feedback app and a designer. We are looking for people who know React or Node.', tags: ['Coding', 'Hackathon', 'React'], people_required: 2, deadline: inDays(9) },
  { mode: 'freelance', title: 'Edit a three-minute club aftermovie', description: 'About 40 clips from our tech day. Simple cuts to music, a title and end credits.', tags: ['Video', 'Premiere'], budget: 1200, deadline: inDays(8) },
  { mode: 'freelance', title: 'Build a one-page website for a student club', description: 'Name, events, team photos and a contact form. We have the text and pictures.', tags: ['Coding', 'Website'], budget: 2500, deadline: inDays(14) },
  { mode: 'exchange', title: 'Swap Figma lessons for video editing', description: 'I design app screens in Figma and can show you how. I would like to learn editing for reels.', tags: ['Design', 'Figma'], skill_offered: 'Figma', skill_wanted: 'Video editing' },
  { mode: 'freelance', title: 'Proofread my internship application', description: 'A one-page resume and a short cover letter. Looking for clear feedback on wording and layout.', tags: ['Writing', 'Resume'], budget: 200, deadline: inDays(3) },
  { mode: 'team', title: 'Robotics team needs an electronics person', description: 'We are building a line follower for an inter-college competition and need help with sensors and wiring.', tags: ['Hardware', 'Arduino', 'Robotics'], people_required: 1, deadline: inDays(20) },
  { mode: 'freelance', title: 'Turn my notes into 15 clean slides', description: 'The content is final. I need tidy slides with charts for a seminar.', tags: ['Slides', 'PowerPoint'], budget: 350, deadline: inDays(4) },
  { mode: 'team', title: 'Volunteers for the tech fest stage', description: 'Help with sound, timing and guiding speakers for one day.', tags: ['Events', 'Volunteer'], people_required: 5, deadline: inDays(12) },
];

export const DEMO_POSTS = EXAMPLES.map((post, i) => ({
  ...post,
  id: `example-${i + 1}`,
  demo: true,
  status: 'open',
  created_at: hoursAgo(2 + i * 5),
}));

export const postPath = (post) => (post.demo ? `/examples/${post.id}` : `/listings/${post.id}`);

/** Search for visitors: the same shape as the real search, over the examples. */
export function searchDemoPosts(q) {
  const listings = DEMO_POSTS.map((p) => [p, scoreFuzzyMatch(q, [p.title, p.description, ...p.tags, p.skill_offered, p.skill_wanted].filter(Boolean).join(' '))])
    .filter(([, score]) => score >= 0.55)
    .sort((a, b) => b[1] - a[1])
    .map(([p]) => p);
  return { users: [], listings, total: listings.length };
}
