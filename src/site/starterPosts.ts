export type PostCategory =
  | 'Essay Tips'
  | 'QuestBridge'
  | 'Common App'
  | 'Personal Reflections'
  | 'First-Gen Guides';

export interface StarterPostSeed {
  title: string;
  slug: string;
  excerpt: string;
  category: PostCategory;
  tags: string[];
  seoTitle: string;
  seoDescription: string;
  content: string;
}

export const STARTER_POSTS: StarterPostSeed[] = [
  {
    title: 'How to Write a Personal Statement Beyond a Hardship Essay',
    slug: 'personal-statement-beyond-hardship',
    excerpt:
      'Why first-generation and low-income students do not need to write a "sob story" to stand out — and a simple 70/30 structure that keeps the spotlight on your voice.',
    category: 'Essay Tips',
    tags: ['personal statement', 'first-gen', 'common app', 'essay tips'],
    seoTitle: 'Personal Statement Beyond Hardship Essays | Aldrich Magpali',
    seoDescription:
      'Learn how to write an authentic Common App or QuestBridge personal statement focused on agency and voice instead of just hardship.',
    content: `One of the most common misconceptions in college admissions is that low-income or first-generation students have to turn their personal statement into a list of hardships to be taken seriously.

Admissions readers are not grading who had the hardest life. They are trying to understand how you think, what you care about, and how you will show up in a classroom and community.

## The 70/30 Rule for Balance

A practical rule I share with students during revision is **70/30**:

- Spend roughly **25–30%** of your essay establishing the context or challenge clearly and honestly.
- Spend the remaining **70–75%** on how you responded, what changed in your thinking, and what you built, questioned, or learned.

> Your background gives the essay gravity. Your decisions and curiosity make it memorable.

## A Simple Three-Part Flow

1. **The context (short and grounded):** Give the reader just enough concrete detail to understand the world you were navigating.
2. **The pivot (the heart of the draft):** Show the moment you tried something, changed your mind, or solved a problem in your own way.
3. **Where it leads:** Connect that mindset naturally to the person you are becoming today — without forcing a dramatic closing moral.

## Keep Your Own Voice

Avoid replacing normal words with thesaurus vocabulary just to sound "college-ready." Clear, specific sentences that sound like a real 17-year-old almost always read stronger than stiff, over-polished prose.

Read your draft out loud. Any sentence you would never say to a teacher or friend is usually the first sentence worth tightening.`,
  },
  {
    title: 'The December 1st Moment: What Matching to Williams Taught Me',
    slug: 'december-1st-williams-match-reflection',
    excerpt:
      'Looking back at opening the QuestBridge portal with my parents on Match Day — the self-doubt before 4:00 PM, the relief after, and what came next.',
    category: 'Personal Reflections',
    tags: ['questbridge', 'williams college', 'match day', 'first-gen'],
    seoTitle: 'QuestBridge Match Day to Williams College | Aldrich Magpali',
    seoDescription:
      'A personal reflection on matching to Williams College through QuestBridge and navigating self-doubt as a first-generation student.',
    content: `On December 1st at 4:00 PM, I sat beside my parents refreshing the QuestBridge portal with shaking hands.

In the two weeks leading up to Match Day, I had re-read my personal statement more times than I could count — noticing tiny phrasing choices I wished I had phrased differently and wondering if my story was enough.

## What No One Tells You About Waiting

When you are the first person in your family applying to selective colleges, every deadline feels heavier because there is no built-in roadmap at home. It is easy to assume everyone else knows some secret rule you missed.

Here is the honest truth I wish I had heard sooner:

- There is no single "correct" essay topic.
- Admissions readers know what high school writing looks like — and they prefer honest specifics over glossy perfection.
- Feeling uncertain before submitting does not mean your draft is weak.

## Looking Back on My Draft

When the congratulatory banner appeared confirming my match to Williams College, what struck me most wasn't just the scholarship. It was realizing that the essays I stayed up second-guessing were strong precisely because they sounded like *me*.

If you are deep in drafting right now, focus less on impressing an imagined stranger and more on writing clearly about what genuinely matters to you.`,
  },
  {
    title: 'A Practical Personal Statement Checklist for First-Gen Seniors',
    slug: 'first-gen-personal-statement-checklist',
    excerpt:
      'Before hitting submit on Common App or QuestBridge, walk through this straightforward checklist to catch vague openings, weak transitions, and voice drift.',
    category: 'First-Gen Guides',
    tags: ['checklist', 'common app', 'questbridge', 'revision'],
    seoTitle: 'First-Gen Personal Statement Checklist | Aldrich Magpali',
    seoDescription:
      'Use this practical revision checklist before submitting your Common App or QuestBridge personal statement.',
    content: `When you do not have a private counselor sitting beside you, revision can feel like guesswork. Here is a practical checklist you can run through on your own draft before submitting.

## 1. The First Paragraph Test

- Does your opening put the reader inside a specific moment, question, or detail — rather than a broad statement like *"Since I was young..."*?
- Would a stranger want to keep reading after the first three sentences?

## 2. Specificity Over Resume Listing

- Highlight any sentence that sounds like a bullet point from your activities list.
- Replace general claims (*"I learned teamwork and leadership"*) with one concrete scene showing what you actually did.

## 3. Voice & Clarity Check

- Read the entire essay aloud from start to finish.
- Mark places where you ran out of breath (likely a sentence worth splitting) or stumbled over wording that does not sound like you.

## 4. Word Count & Focus

- Common App caps the personal statement at **650 words**; QuestBridge has its own prompt word limits — double-check the exact limit for the cycle you are submitting.
- Cut tangents that pull attention away from your main thread, even if the sentence sounds clever on its own.

If you want an honest second pair of eyes on clarity, structure, and voice before you submit, you can always reach out or compare the Basic, Revision, and Complete tiers on the homepage.`,
  },
];
