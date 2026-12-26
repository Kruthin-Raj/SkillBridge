import { BookOpen, Camera, Code2, Megaphone, Palette, PenLine, Presentation, Wrench } from 'lucide-react';

/**
 * Categories are worked out from a post's tags, title and skills, so older posts have one too.
 * Picking a category when posting simply adds its name as a tag.
 */
export const CATEGORIES = [
  { key: 'design', label: 'Design', icon: Palette, words: ['design', 'poster', 'logo', 'figma', 'canva', 'illustration', 'ui', 'ux', 'photoshop', 'branding'] },
  { key: 'coding', label: 'Coding', icon: Code2, words: ['coding', 'code', 'web', 'website', 'app', 'python', 'java', 'javascript', 'react', 'css', 'html', 'script', 'programming', 'developer', 'developers', 'hackathon', 'data', 'ml', 'ai'] },
  { key: 'writing', label: 'Writing', icon: PenLine, words: ['writing', 'content', 'blog', 'proofread', 'editing', 'resume', 'translation', 'copywriting', 'essay'] },
  { key: 'video', label: 'Video & photo', icon: Camera, words: ['video', 'photo', 'photography', 'reel', 'reels', 'premiere', 'animation', 'film', 'camera'] },
  { key: 'tutoring', label: 'Tutoring', icon: BookOpen, words: ['tutoring', 'teach', 'tutor', 'maths', 'math', 'physics', 'chemistry', 'exam', 'lessons', 'language', 'guitar', 'music'] },
  { key: 'slides', label: 'Slides & docs', icon: Presentation, words: ['slides', 'ppt', 'powerpoint', 'presentation', 'excel', 'typing', 'documentation', 'notes'] },
  { key: 'events', label: 'Events & promo', icon: Megaphone, words: ['events', 'event', 'fest', 'promotion', 'marketing', 'social', 'anchor', 'volunteer', 'club'] },
  { key: 'hardware', label: 'Hardware & repair', icon: Wrench, words: ['hardware', 'arduino', 'robotics', 'repair', 'electronics', 'circuit', 'iot', 'cad', '3d'] },
];

const wordsIn = (text) => String(text || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/** The category keys a post belongs to. Tags decide; the title is used only when tags say nothing. */
export function categoriesOf(listing) {
  const match = (words) => CATEGORIES.filter((c) => words.some((w) => c.key === w || c.words.includes(w))).map((c) => c.key);
  const fromTags = match(wordsIn([...(listing.tags ?? []), listing.skill_offered, listing.skill_wanted].join(' ')));
  return fromTags.length ? fromTags : match(wordsIn(listing.title));
}
