/**
 * The "of the day" prompts behind the pills under the room. Each list gives one item a day, the same on every
 * device (picked by date), and changes at midnight.
 */
import { hash } from "@/lib/dates";

export const JOURNAL_PROMPTS: Record<string, string[]> = {
  "Random & fun": ["If today had a soundtrack, what would be on it?", "What would you do with a free, empty Saturday?", "Describe your perfect cup of tea or coffee.", "What’s a small thing you’d like to get better at?", "Which room in a house is the best room, and why?", "What did you notice today that nobody else did?", "If you could learn any skill overnight, what would it be?"],
  Gratitude: ["Who made your day easier recently?", "What’s something you use every day that you’re thankful for?", "What went better than expected this week?", "Write about a place that feels like home.", "What’s a kindness you received that you still remember?", "What made you smile today?"],
  "Self-reflection": ["What’s taking up most of your head space right now?", "What did you learn about yourself this month?", "When did you feel most like yourself this week?", "What are you avoiding, and why?", "What would you tell yourself a year ago?", "What does a good day look like for you?"],
  Deen: ["Which ayah or hadith stayed with you this week?", "What’s one sunnah you’d like to bring into your days?", "How did your salah feel today?", "What dua have you been making lately?", "Where did you see Allah’s mercy today?", "What’s one habit that brings you closer to Allah?"],
  "Creative & work": ["What’s a project you’d start if nothing could go wrong?", "Which piece of your work are you proudest of, and why?", "What inspired you today?", "What’s a problem at work you keep thinking about?", "Describe your ideal workday from start to finish.", "What did you make or ship this week?"],
};

/** Classic practice problems, titles only: solve them in any language. */
export const CODING_PROBLEMS = [
  "Reverse a string without using a built-in reverse", "Find two numbers in an array that add up to a target", "Check if a string is a palindrome",
  "Reverse a linked list", "Merge two sorted arrays", "Find the first non-repeating character in a string", "FizzBuzz, then make it configurable",
  "Check if two strings are anagrams", "Find the missing number in 1…n", "Detect a cycle in a linked list", "Valid parentheses: check brackets are balanced",
  "Binary search in a sorted array", "Remove duplicates from a sorted array in place", "Rotate an array by k steps", "Maximum subarray sum (Kadane’s algorithm)",
  "Count the vowels in a sentence", "Flatten a nested array", "Find the longest word in a sentence", "Implement a simple debounce function",
  "Group words that are anagrams of each other", "Climbing stairs: how many ways to reach step n?", "Merge overlapping intervals", "Find the majority element",
  "Move all zeros to the end of an array", "Implement a stack with a min() in O(1)", "Breadth-first search on a grid", "Depth of a binary tree",
  "Check if a binary tree is balanced", "Longest substring without repeating characters", "Implement an LRU cache", "Spiral order of a matrix",
  "Count islands in a grid", "Product of an array except itself", "Convert a Roman numeral to a number", "Find the kth largest element",
  "Implement a tiny event emitter", "Write a function that deep-clones an object", "Format seconds as h:mm:ss", "Build a to-do list with add, done and delete",
  "Fetch data from a public API and show it in a list",
];

/** Things to write, for the Writer’s nook. */
export const WRITING_PROMPTS = [
  "Write about a door you’ve never opened.", "A letter to yourself ten years from now.", "Describe a city using only sounds.", "The last message on an old phone.",
  "A conversation between two people who both want to leave.", "Write the first line of a story, then the last.", "A recipe that is really a memory.",
  "Something you lost, and where it might be now.", "Rewrite a fairy tale from the villain’s side.", "A day told in seven sentences, one per hour.",
  "What the rain says to the window.", "A small act of kindness from a stranger.", "Describe your grandmother’s hands.", "A map of a place that doesn’t exist.",
  "The first time you felt brave.", "An object in your room, and its life story.", "A sunrise from the point of view of a cat.", "Write a scene with no dialogue.",
  "A list of things that are quietly beautiful.", "The smell of a place you miss.", "A secret kept for twenty years.", "Write about a promise.",
  "A journey by train, at night.", "Two strangers share an umbrella.", "A shop that sells only one thing.", "Describe a colour to someone who can’t see.",
  "What your handwriting says about you.", "A goodbye that wasn’t sad.", "The view from the highest place you’ve stood.", "Write about waiting.",
];

/** Starter ideas for the idea jar, while you haven't dropped any of your own in. */
export const BORED_IDEAS = [
  "Take a 20-minute walk without your phone", "Cook something you’ve never made before", "Sketch the view from your window",
  "Write a letter to yourself a year from now", "Rearrange one shelf so it makes you happy", "Learn three words in a new language",
  "Call someone you haven’t spoken to in a while", "Make a playlist for a rainy afternoon", "Try a 10-minute stretch routine",
  "Photograph five things that are orange", "Bake something small to share", "Read one chapter of a book you started and stopped",
  "Plant a seed or repot a plant", "Write down ten things you’re good at", "Doodle your dream room", "Make a paper origami crane",
  "Clear out your camera roll from last month", "Try a new tea or coffee and rate it", "Write a short poem about today", "Fix one small thing that’s broken",
];

/** Post ideas, for the Content Studio. */
export const CONTENT_IDEAS = [
  "A lesson from your most recent project", "Before and after: one design you improved", "Three tools you use every day, and why", "A mistake you made early on",
  "How you plan a week of work", "A behind-the-scenes look at your process", "One question clients always ask", "A book that changed how you work",
  "What you’d tell yourself on day one", "A small win from this week", "A myth in your field you disagree with", "Your favourite tip in one sentence",
  "A day in your life, honestly", "How you get unstuck", "A project you’re proud of, and what nobody saw", "Three things you learned this month",
  "The worst feedback you got, and what it taught you", "A checklist you use before shipping", "What you’re learning right now", "How you price your work",
  "A trend you’re watching", "How you balance work and rest", "Your setup or desk tour", "One habit that made you better at your job",
  "A thank-you to someone who helped you", "Answer a question from your audience", "A tiny tutorial in three steps", "What you’d do differently on a past project",
  "A quote that keeps you going", "Where you find inspiration",
];

/** Quick design challenges, for the Design Studio. */
export const DESIGN_CHALLENGES = [
  "Redesign a cereal box in 30 minutes", "A weather app screen with only three colours", "A logo for a bakery called Noor", "A poster for a book you love",
  "An empty state for a to-do app", "A sign-up screen with one field", "Icons for the four seasons", "A business card that folds",
  "A mobile settings page that feels calm", "A ticket for a train that doesn’t exist", "A colour palette from your breakfast", "A 404 page that makes people smile",
  "A notification that isn’t annoying", "Pick a typeface pair for a cozy café", "A pricing table with three plans", "A loading animation in five frames",
  "A badge for finishing a habit streak", "Redraw an app icon you use every day", "A dashboard for a plant’s health", "A recipe card for a phone screen",
  "A label for a jar of honey", "A map of your neighbourhood in shapes", "A book cover using only type", "An onboarding screen in two words",
  "A sticker set of five emotions", "A calendar for one month, one colour", "A form that asks one question at a time", "A wayfinding sign for a library",
  "Turn a long paragraph into a diagram", "A greeting card for Eid",
];

/** One item of a list for a day (yyyy-mm-dd): random, but the same all day on every device. */
export function ofTheDay<T>(list: T[], key: string, day: string): T {
  return list[hash(`${key}:${day}`) % list.length];
}
/** Today’s journal prompt, from any of the kinds (Deen prompts only for people who use Deen). */
export const journalPromptFor = (day: string, withDeen = true) =>
  ofTheDay(Object.entries(JOURNAL_PROMPTS).filter(([k]) => withDeen || k !== "Deen").flatMap(([, v]) => v), "journal", day);
