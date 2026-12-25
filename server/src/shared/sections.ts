/**
 * Section catalog + first-run content seed.
 *
 * Copy rules for this file (and anything seeded from it):
 *  - Write for a principal, a head of department or a programme lead — not for a search engine.
 *  - No "unlock", "seamless", "revolutionise", "game-changing", "future-ready" language.
 *  - Only claim what the organisation can actually deliver.
 *  - The only verified figures are 8,000+ educators trained and 18+ years in education
 *    (see `proofPoints` in ./site). Do not introduce other numbers here.
 */

import { contact, site, socialByKey } from './site';
import type {
  CtaContactData,
  FaqData,
  HeroData,
  LabsData,
  MissionData,
  PageSeo,
  SectionBlock,
  SectionType,
  SocialShowcaseData,
  TestimonialsData,
  TracksData,
  TrainingData,
} from './types';

export type SectionGroup = 'hero' | 'story' | 'programs' | 'proof' | 'conversion';

export interface SectionCatalogEntry {
  label: string;
  description: string;
  group: SectionGroup;
  /** Only one instance of this section type may exist on a page. */
  singleton: boolean;
  supportsMedia: boolean;
  /** Fields the inline editor should expose, as a flat path list. */
  editableFields: string[];
}

export const sectionCatalog: Record<SectionType, SectionCatalogEntry> = {
  hero: {
    label: 'Hero',
    description: 'Opening statement, two calls to action and optional proof badges.',
    group: 'hero',
    singleton: true,
    supportsMedia: true,
    editableFields: ['eyebrow', 'heading', 'subheading', 'primaryCta.label', 'primaryCta.href', 'secondaryCta.label', 'secondaryCta.href'],
  },
  mission: {
    label: 'Mission',
    description: 'Why the organisation exists, plus the concrete commitments it makes.',
    group: 'story',
    singleton: true,
    supportsMedia: true,
    editableFields: ['heading', 'body', 'points[]'],
  },
  teacher_training: {
    label: 'Projects & innovation',
    description: 'One featured case study (problem → hardware and stack → outcome) with compact secondary projects.',
    group: 'programs',
    singleton: true,
    supportsMedia: true,
    editableFields: ['heading', 'body', 'bullets[]', 'facts[].label', 'facts[].value', 'cta.label', 'cta.href'],
  },
  student_tracks: {
    label: 'Who we work with',
    description: 'The four audiences — schools, colleges, universities and organisations — and the scope of a first engagement.',
    group: 'programs',
    singleton: true,
    supportsMedia: false,
    editableFields: ['heading', 'subheading', 'tracks[].title', 'tracks[].body', 'tracks[].items[]'],
  },
  iot_robotics_labs: {
    label: 'Expertise',
    description: 'Numbered expertise rows: deliverables, audience and the programme each one feeds into.',
    group: 'programs',
    singleton: true,
    supportsMedia: true,
    editableFields: ['heading', 'subheading', 'items[].title', 'items[].body', 'items[].grades'],
  },
  social_showcase: {
    label: 'Social showcase',
    description: 'Approved social posts. Leave items empty to pull the latest approved batch.',
    group: 'proof',
    singleton: true,
    supportsMedia: false,
    editableFields: ['heading', 'subheading', 'followCta.label', 'followCta.href'],
  },
  testimonials: {
    label: 'Testimonials',
    description: 'Quotes from principals, teachers and parents. Leave items empty to pull featured records.',
    group: 'proof',
    singleton: true,
    supportsMedia: false,
    editableFields: ['heading', 'subheading'],
  },
  faq: {
    label: 'FAQ',
    description: 'Real questions asked on calls, with direct answers. Also emitted as FAQPage schema.',
    group: 'proof',
    singleton: true,
    supportsMedia: false,
    editableFields: ['heading', 'subheading', 'items[].question', 'items[].answer'],
  },
  cta_contact: {
    label: 'Contact / inquiry',
    description: 'Closing block with the inquiry form and a direct WhatsApp action.',
    group: 'conversion',
    singleton: true,
    supportsMedia: false,
    editableFields: ['heading', 'body', 'points[]', 'showForm'],
  },
};

const hero: HeroData = {
  eyebrow: 'Transforming Education Through AI, STEM & Emerging Technologies.',
  heading: 'We design STEM, robotics and AI programmes that schools can actually run',
  subheading:
    'Trajectory works with schools, colleges and universities to write the curriculum, train the teachers and set up the lab — then stays on for support. Founded and led by Afroz Anees.',
  primaryCta: { label: 'Partner with us', href: '/contact' },
  secondaryCta: { label: 'See how we work', href: '/work' },
  // One verified stat only. The second proof point (18+ years) lives in the sections below.
  stats: [{ value: '8,000+', label: 'Educators trained' }],
  mediaId: null,
};

const mission: MissionData = {
  heading: 'Eighteen years in classrooms, not in slide decks',
  body: 'Most STEM investments fail for the same three reasons: the equipment arrives before anyone is trained to run it, the curriculum assumes hardware the school does not own, and nobody owns repairs once the boxes are unpacked. We define the programme, install the kit, train the teachers and stay on for maintenance and term-by-term support.',
  points: [
    'Curriculum mapped to the national syllabus, not a standalone after-school club',
    'Five-day teacher workshop, with worksheets in Urdu and English',
    'Equipment scoped against what the institution already owns — no duplicate procurement',
    'Named contacts on both sides for repairs and spare parts after handover',
    'A term report for leadership covering coverage, faults and student projects',
  ],
  imageId: null,
};

const teacherTraining: TrainingData = {
  // Rendered as the featured case study under the "Projects & innovation" heading.
  heading: "Robotics and AI lab at a girls' secondary school, Karachi",
  body: 'A government girls’ secondary school had a spare room and a one-year budget, but no trained teacher and no timetable. The lab was installed, staffed and running inside a single term.',
  bullets: [
    'Robotics lab refresh — boys’ higher secondary school, Karachi',
    'IoT and weather-station build — college science wing, Karachi',
    'Teacher cohort of 15 across three schools — district cluster, Karachi',
    'Applied AI project week — Grades 9–12, private school, Karachi',
  ],
  facts: [
    {
      label: 'Problem',
      value: 'Equipment was arriving before anyone was trained to run it, so the room sat idle after the launch photo.',
    },
    {
      label: 'Hardware and stack',
      value: 'Arduino and ESP32 boards, sensor and motor kits, chassis sets, and a dashboard running on the school’s own hardware.',
    },
    {
      label: 'Outcome',
      value: 'Two teachers certified to run the lab, a timetable mapped to the syllabus, and a competition team entered in the same year.',
    },
  ],
  cta: { label: 'See more projects', href: '/work' },
  imageId: null,
};

const studentTracks: TracksData = {
  heading: 'Who we work with',
  subheading:
    'Four kinds of institution, four different jobs to be done. This is what a first engagement usually covers.',
  tracks: [
    {
      track: 'schools',
      title: 'Schools',
      body: 'Government and private schools setting up a first lab, or formalising a programme that has grown informally.',
      items: [
        'Lab scoping, procurement and installation',
        'Five-day teacher handover workshop',
        'Grade 4–12 student tracks, placed by skill',
        'Term report for leadership',
      ],
      cta: { label: 'Partner with us', href: '/contact' },
    },
    {
      track: 'schools',
      title: 'Colleges',
      body: 'Intermediate and A-level colleges adding robotics, IoT and applied AI to an existing science offer.',
      items: [
        'Subject electives and short courses',
        'Robotics and IoT lab equipment',
        'Competition coaching and preparation',
        'Teacher professional development',
      ],
      cta: { label: 'Partner with us', href: '/contact' },
    },
    {
      track: 'schools',
      title: 'Universities',
      body: 'Faculties of education and engineering building outreach, pre-service teacher training or community STEM programmes.',
      items: [
        'Pre-service teacher training',
        'Curriculum co-design with faculty',
        'Research and outreach programmes',
        'Train-the-trainer cohorts',
      ],
      cta: { label: 'Partner with us', href: '/contact' },
    },
    {
      track: 'schools',
      title: 'Organisations',
      body: 'NGOs, TVET institutes and government bodies running STEM access or girls-in-tech programmes at scale.',
      items: [
        'Girls in Tech: InnovateHER 2027',
        'Programme design and delivery',
        'Trainer certification and quality assurance',
        'Monitoring and reporting',
      ],
      cta: { label: 'Partner with us', href: '/contact' },
    },
  ],
};

const labs: LabsData = {
  // Rendered as the numbered "Expertise" rows.
  heading: 'Six areas of expertise, one team',
  subheading:
    'Each row lists what you get, who it is for and the programme it feeds into. Scope is agreed per institution — nothing is bundled in silently.',
  items: [
    {
      domain: 'AI',
      title: 'AI in education',
      body: 'AI literacy taught through small, explainable projects — data collection, labelling and simple models students can defend.',
      grades: 'Colleges · Universities',
      equipment: [
        'AI literacy curriculum',
        'Applied student projects',
        'Teacher briefing pack',
        'Age-appropriate datasets',
      ],
    },
    {
      domain: 'Robotics',
      title: 'STEM & robotics (Arduino, ESP32)',
      body: 'Science and maths taught through a physical build, from the first circuit to a programmed robot using parts that can be reordered locally.',
      grades: 'Schools · Colleges',
      equipment: [
        'Arduino and ESP32 kits',
        'Sensor and motor sets',
        'Lesson plans and worksheets',
        'Competition mentoring',
      ],
    },
    {
      domain: 'IoT',
      title: 'IoT & emerging technologies',
      body: 'Sensor networks that report to a dashboard, producing data the institution can actually act on.',
      grades: 'Colleges · Universities',
      equipment: [
        'ESP32 sensor nodes',
        'Local dashboard setup',
        'Data and reporting projects',
        'Maintenance guide',
      ],
    },
    {
      domain: 'STEM',
      title: 'Professional development',
      body: 'Teacher training that starts from the assumption of no electronics background and ends with a lesson sequence they can teach next week.',
      grades: 'Teachers · Lab coordinators',
      equipment: [
        'Five-day teacher workshops',
        'Train-the-trainer cohorts',
        'Classroom observation',
        'Follow-up clinics',
      ],
    },
    {
      domain: 'STEM',
      title: 'Curriculum development',
      body: 'Scheme-of-work design that maps the programme to the national syllabus and to the equipment the institution actually owns.',
      grades: 'Schools · Colleges · Universities',
      equipment: [
        'Curriculum mapping',
        'Scheme of work',
        'Assessment design',
        'Urdu and English worksheets',
      ],
    },
    {
      domain: 'AI',
      title: 'EdTech & digital learning',
      body: 'Practical digital-learning set-up for institutions moving lessons online, including staff onboarding and device planning.',
      grades: 'Schools · Organisations',
      equipment: [
        'LMS and digital lesson setup',
        'Blended-learning planning',
        'Staff onboarding',
        'Device and access planning',
      ],
    },
  ],
  imageId: null,
};

const socialShowcase: SocialShowcaseData = {
  heading: 'From our community',
  subheading: 'Workshop photos, competition runs and teacher notes — published only after our team reviews them in the admin queue.',
  items: [],
  followCta: { label: 'Follow on Instagram', href: socialByKey.instagram.url, external: true },
};

const testimonials: TestimonialsData = {
  heading: 'What schools, teachers and parents say',
  // Empty on purpose: the renderer pulls featured testimonials from the database.
  // Publishing invented quotes would damage the one thing a consultancy sells — credibility.
  items: [],
};

const faq: FaqData = {
  heading: 'Questions we get on almost every call',
  subheading: 'If your question is not here, send it and we will answer it directly.',
  items: [
    {
      question: 'We already own some kits. Do we have to buy everything again?',
      answer:
        'No. The first visit is an inventory check — we list what you own, what is missing and what is unusable. Anything that still works is written into the curriculum; you only purchase gaps.',
    },
    {
      question: 'How many teachers should attend the workshop?',
      answer:
        'At least two per school, so the lab is never dependent on one person. A cohort is capped at 15 teachers so everyone gets bench time. If you send more than 15, we split it into two cohorts.',
    },
    {
      question: 'Which grades is this suitable for?',
      answer:
        'Grade 4 upwards. Foundation tracks suit Grades 4–8, robotics and IoT suit Grades 6–12, and applied AI suits Grades 9–12 plus college level. Students are placed by skill on the first session, not only by grade.',
    },
    {
      question: 'Are the student materials in Urdu or English?',
      answer:
        'Both. Worksheets are printed in Urdu and English, and trainers teach in whichever language the class is comfortable with. Assessment documentation is kept in English for school records.',
    },
    {
      question: 'What happens when a component breaks mid-term?',
      answer:
        'The handover file lists every consumable and its local supplier, plus our direct contact. Schools on a support agreement send a photo on WhatsApp and we replace or repair within the agreed window.',
    },
    {
      question: 'Do you help with robotics competitions?',
      answer:
        'Yes. Competition preparation is a separate track because it needs a fixed brief, an iteration calendar and an engineering notebook for judges. Tell us the event and deadline and we scope the track to it.',
    },
    {
      question: 'How long does a lab setup take?',
      answer:
        'A standard single-room lab is installed over two days. Teacher training takes five days and is usually scheduled in the following week, so the lab opens with a trained operator rather than sitting unused.',
    },
    {
      question: 'Do you work outside Karachi or outside Pakistan?',
      answer:
        'On-site work is currently concentrated in Karachi, with travel arranged for other provinces. Teacher training and curriculum support can also run remotely for schools that already have equipment in place.',
    },
    {
      question: 'What does pricing include?',
      answer:
        'Quotes show equipment, installation, teacher training, student materials and support separately. Mandatory items are labelled as included, so you can compare our quote against any other without guessing what was left out.',
    },
  ],
};

const ctaContact: CtaContactData = {
  heading: 'Partner with us',
  body: 'Tell us the institution, the grades or programmes you run, and what is already in place. You will get a scoped plan and a costed proposal — not a generic brochure.',
  showForm: true,
  points: [
    `Reply within two working days`,
    `WhatsApp ${contact.phoneDisplay} for quick questions`,
    'Site visits available across Karachi, travel arranged for other provinces',
  ],
};

export const defaultSectionData: Record<SectionType, unknown> = {
  hero,
  mission,
  teacher_training: teacherTraining,
  student_tracks: studentTracks,
  iot_robotics_labs: labs,
  social_showcase: socialShowcase,
  testimonials,
  faq,
  cta_contact: ctaContact,
};

/** Hard-coded meta and section seed for the `/` page, used by `npm run seed`. */
export const homeSeoSeed = {
  title: 'STEM, Robotics and AI Programmes | Trajectory Training & Consultancy',
  metaDescription:
    'Trajectory designs STEM, robotics, IoT and AI programmes for schools, colleges and universities, and trains the teachers who run them.',
  focusKeyword: 'STEM and robotics consultancy Pakistan',
  secondaryKeywords: [
    'teacher training Pakistan',
    'AI in education',
    'school lab setup',
    'curriculum development',
  ],
  schemaType: 'EducationalOrganization' as const,
};

export const staticPagesSeed = [
  { slug: 'home', title: 'Home', path: '/' },
  { slug: 'programs', title: 'Programs', path: '/programs' },
  { slug: 'schools-consultancy', title: 'Services', path: '/schools-consultancy' },
  { slug: 'work', title: 'Work & Projects', path: '/work' },
  { slug: 'insights', title: 'Insights', path: '/insights' },
  { slug: 'community', title: 'Community', path: '/community' },
  { slug: 'contact', title: 'Contact', path: '/contact' },
  { slug: 'about', title: 'About', path: '/about' },
];

/**
 * Every public route, its section composition and its meta.
 *
 * One definition serves three callers: the `npm run seed` script, the Express public
 * read that answers before MongoDB is attached, and the Next.js renderer's fallback.
 * Inner pages deliberately open with an honest hero only — the detailed sections are
 * added from /admin once real program and testimonial records exist.
 */
export interface PublicPageBlueprint {
  slug: string;
  path: string;
  title: string;
  /** Section types in render order. `hero` is always first. */
  sectionTypes: SectionType[];
  /** Overrides the default hero copy on inner pages. */
  hero?: HeroData;
  seo: PageSeo;
  /** Whether the seed script writes this page as published. */
  publish: boolean;
}

const homeSeo: PageSeo = {
  title: homeSeoSeed.title,
  metaDescription: homeSeoSeed.metaDescription,
  canonicalUrl: `${site.url}/`,
  focusKeyword: homeSeoSeed.focusKeyword,
  secondaryKeywords: homeSeoSeed.secondaryKeywords,
  ogImageId: null,
  ogImageAlt: '',
  schemaType: homeSeoSeed.schemaType,
  noindex: false,
};

/** Shared defaults for the four required meta fields, so each page only states what differs. */
const seoDefaults = { ogImageId: null, ogImageAlt: '', noindex: false } as const;

export const publicPageBlueprints: Record<string, PublicPageBlueprint> = {
  home: {
    slug: 'home',
    path: '/',
    title: 'Home',
    // Editorial running order: statement → why → expertise → audiences → projects → proof → FAQ → contact.
    sectionTypes: [
      'hero',
      'mission',
      'iot_robotics_labs',
      'student_tracks',
      'teacher_training',
      'social_showcase',
      'testimonials',
      'faq',
      'cta_contact',
    ],
    seo: homeSeo,
    publish: true,
  },
  programs: {
    slug: 'programs',
    path: '/programs',
    title: 'Programs',
    sectionTypes: ['hero'],
    hero: {
      eyebrow: 'Teachers · Students · Schools',
      heading: 'Training tracks for teachers, students and whole school labs',
      subheading:
        'Every track lists what is taught, how long it runs and what a participant can do at the end. Filter by audience or by domain — STEM, Robotics, IoT or AI.',
      primaryCta: { label: 'Talk to us about a track', href: '/contact' },
    },
    seo: {
      ...seoDefaults,
      title: 'Robotics, IoT, AI and STEM Programs in Pakistan | Trajectory Training & Consultancy',
      metaDescription:
        'Teacher training, student tracks and school lab programs across STEM, Robotics, IoT and AI. Compare durations, grade bands and outcomes before you book.',
      canonicalUrl: `${site.url}/programs`,
      focusKeyword: 'robotics and STEM programs Pakistan',
      secondaryKeywords: ['teacher training program', 'student robotics course', 'IoT course for schools'],
      schemaType: 'WebPage',
    },
    publish: true,
  },
  'schools-consultancy': {
    slug: 'schools-consultancy',
    path: '/schools-consultancy',
    title: 'Services',
    sectionTypes: ['hero'],
    hero: {
      eyebrow: 'Services',
      heading: 'Programme design, lab setup, teacher training and support',
      subheading:
        'We start with an inventory of what the institution already owns, then scope the curriculum, equipment, timetable and training to fit the space and budget you actually have.',
      primaryCta: { label: 'Book a consultation', href: '/contact' },
    },
    seo: {
      ...seoDefaults,
      title: 'School STEM & Robotics Lab Setup and Consultancy | Trajectory Training & Consultancy',
      metaDescription:
        'Lab setup, teacher professional development and maintenance support for schools and colleges across Pakistan. Inventory-first scoping, honest quotes, term reports.',
      canonicalUrl: `${site.url}/schools-consultancy`,
      focusKeyword: 'school robotics lab setup Pakistan',
      secondaryKeywords: ['teacher professional development', 'STEM lab consultancy', 'school lab maintenance'],
      schemaType: 'EducationalOrganization',
    },
    publish: true,
  },
  community: {
    slug: 'community',
    path: '/community',
    title: 'Community',
    sectionTypes: ['hero'],
    hero: {
      eyebrow: 'Facebook · Instagram · LinkedIn · WhatsApp',
      heading: 'Workshop photos, competition runs and teacher notes',
      subheading:
        'Updates from our Facebook page and group, Instagram, LinkedIn and the WhatsApp announcement group — reviewed by our team before they appear here.',
      primaryCta: {
        label: 'Join the WhatsApp group',
        href: socialByKey.whatsapp_group.url,
        external: true,
      },
    },
    seo: {
      ...seoDefaults,
      title: 'STEM Community, Workshops and Competition Updates | Trajectory Training & Consultancy',
      metaDescription:
        'Photos and notes from teacher workshops, robotics competitions and IoT builds across Pakistan. Follow Trajectory on Facebook, Instagram, LinkedIn or WhatsApp.',
      canonicalUrl: `${site.url}/community`,
      focusKeyword: 'STEM community Pakistan',
      secondaryKeywords: ['robotics competition Pakistan', 'teacher workshop photos'],
      schemaType: 'WebPage',
    },
    publish: true,
  },
  contact: {
    slug: 'contact',
    path: '/contact',
    title: 'Contact',
    sectionTypes: ['hero'],
    hero: {
      eyebrow: 'Reply within two working days',
      heading: 'Tell us about your school, your space and your grades',
      subheading:
        'Send the details and you will get a lab plan and a costed proposal. For quick questions, WhatsApp is the fastest route.',
      primaryCta: { label: 'WhatsApp now', href: contact.whatsappLink, external: true },
    },
    seo: {
      ...seoDefaults,
      title: 'Contact Trajectory Training and Consultancy',
      metaDescription:
        'Request a STEM, Robotics, IoT or AI lab plan for your school. Send your grades, space and existing equipment for a costed proposal.',
      canonicalUrl: `${site.url}/contact`,
      focusKeyword: 'contact STEM lab provider Pakistan',
      secondaryKeywords: ['school lab proposal', 'robotics training inquiry'],
      schemaType: 'WebPage',
    },
    publish: true,
  },
  about: {
    slug: 'about',
    path: '/about',
    title: 'About',
    sectionTypes: ['hero'],
    hero: {
      eyebrow: 'About',
      heading: 'Founded by an educator, run as a consultancy',
      subheading:
        'Trajectory Training and Consultancy is led by founder and CEO Afroz Anees, with eighteen years in education. We work with schools, colleges, universities and organisations, and we keep supporting a programme long after handover.',
      primaryCta: { label: 'Partner with us', href: '/contact' },
      secondaryCta: { label: 'See our work', href: '/work' },
    },
    seo: {
      ...seoDefaults,
      title: 'About Trajectory Training and Consultancy',
      metaDescription:
        'Led by founder and CEO Afroz Anees, Trajectory designs STEM, robotics, IoT and AI programmes and trains the teachers who run them.',
      canonicalUrl: `${site.url}/about`,
      focusKeyword: 'STEM consultancy Pakistan',
      secondaryKeywords: ['education technology consultancy', 'teacher training company Pakistan'],
      schemaType: 'EducationalOrganization',
    },
    publish: true,
  },
  work: {
    slug: 'work',
    path: '/work',
    title: 'Work & Projects',
    sectionTypes: ['hero', 'teacher_training', 'student_tracks', 'cta_contact'],
    hero: {
      eyebrow: 'Work & projects',
      heading: 'Programmes we have designed, and labs we have made run',
      subheading:
        'Selected engagements with schools, colleges and organisations — what the problem was, what we installed and what changed on the ground.',
      primaryCta: { label: 'Start a project', href: '/contact' },
    },
    seo: {
      ...seoDefaults,
      title: 'STEM and Robotics Projects in Schools | Trajectory Training & Consultancy',
      metaDescription:
        'Case studies from Trajectory: robotics and AI labs, teacher training cohorts and curriculum projects delivered with schools, colleges and organisations.',
      canonicalUrl: `${site.url}/work`,
      focusKeyword: 'STEM projects in schools Pakistan',
      secondaryKeywords: ['robotics lab case study', 'teacher training project', 'curriculum development project'],
      schemaType: 'WebPage',
    },
    publish: true,
  },
  insights: {
    slug: 'insights',
    path: '/insights',
    title: 'Insights',
    sectionTypes: ['hero', 'social_showcase', 'faq', 'cta_contact'],
    hero: {
      eyebrow: 'Insights',
      heading: 'Notes from the classroom, the lab and the staffroom',
      subheading:
        'Updates and answers to the questions we are asked most often — what works in a Pakistani school lab, what fails, and how to plan for the term after handover.',
      primaryCta: { label: 'Ask us a question', href: '/contact' },
    },
    seo: {
      ...seoDefaults,
      title: 'Insights on STEM and Robotics Education | Trajectory Training & Consultancy',
      metaDescription:
        'Practical notes for school leaders on STEM, robotics, IoT and AI programmes — what works, what fails, and how to plan a lab that keeps running after handover.',
      canonicalUrl: `${site.url}/insights`,
      focusKeyword: 'STEM education insights Pakistan',
      secondaryKeywords: ['robotics education advice', 'school lab planning', 'teacher training notes'],
      schemaType: 'WebPage',
    },
    publish: true,
  },
};

/** Build one section block from the shared defaults, honouring a page-level hero override. */
export function buildSectionBlock(slug: string, type: SectionType, order: number): SectionBlock {
  const blueprint = publicPageBlueprints[slug];
  const data =
    type === 'hero' && blueprint?.hero
      ? blueprint.hero
      : (defaultSectionData[type] as SectionBlock['data']);
  return { id: `${slug}-${type}`, type, order, visible: true, data };
}

/** The seed composition for a page, in order. */
export function buildSeedSections(slug: string): SectionBlock[] {
  const blueprint = publicPageBlueprints[slug];
  if (!blueprint) return [];
  return blueprint.sectionTypes.map((type, index) => buildSectionBlock(slug, type, index));
}

export interface SeedPublicPage {
  slug: string;
  title: string;
  sections: SectionBlock[];
  seo: PageSeo;
}

/** A fully-formed page for the given slug, or null when the slug is not a public route. */
export function buildSeedPage(slug: string): SeedPublicPage | null {
  const blueprint = publicPageBlueprints[slug];
  if (!blueprint) return null;
  return {
    slug: blueprint.slug,
    title: blueprint.title,
    sections: buildSeedSections(blueprint.slug),
    seo: blueprint.seo,
  };
}
