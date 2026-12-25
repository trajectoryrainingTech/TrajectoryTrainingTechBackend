/**
 * Brand-level constants: identity, contact channels and verified social profiles.
 * Anything here is safe to render on the client.
 */

export const site = {
  name: 'Trajectory Training and Consultancy',
  shortName: 'Trajectory Training & Consultancy',
  tagline: 'Transforming Education Through AI, STEM & Emerging Technologies.',
  description:
    'Trajectory Training and Consultancy is transforming education through AI, STEM and emerging technologies. We design STEM, robotics, IoT and AI programmes, train the teachers who run them, and support schools, colleges and universities term after term.',
  url: process.env.PUBLIC_SITE_URL ?? 'https://trajectorytraining.org',
  locale: 'en_PK',
  country: 'PK',
  city: 'Karachi',
  region: 'Sindh',
  foundingYear: 2019,
  email: 'info@trajectorytraining.org',
} as const;

/** Leadership shown on the About page, in the footer and in organisation schema. */
export const founder = {
  name: 'Afroz Anees',
  role: 'Founder & CEO',
} as const;

/**
 * Verified, substantiated proof points. These two figures are the only numbers the
 * organisation has asked to be stated as fact — do not add more without confirmation.
 */
export const proofPoints = [
  { value: '8,000+', label: 'Educators trained' },
  { value: '18+', label: 'Years in education' },
] as const;

/** Flagship initiative. Aligned to SDG 5 and used as the hero's editorial panel. */
export const flagship = {
  name: 'Girls in Tech: InnovateHER 2027',
  sdg: 'SDG 5 — Gender Equality',
  blurb:
    'Robotics, AI and workshop-led programmes that bring more girls into technology classrooms, run with partner schools across Pakistan.',
} as const;

export const contact = {
  /** Single WhatsApp-capable number — displayed as written, dialled as-is. */
  phoneDisplay: '+92 336 2246010',
  phoneE164: '+923362246010',
  whatsappE164: '923362246010',
  whatsappLink: 'https://wa.me/923362246010',
} as const;

export type SocialChannel = {
  key: 'facebook_page' | 'facebook_group' | 'linkedin' | 'whatsapp_group' | 'instagram';
  label: string;
  handle: string;
  url: string;
  /** Whether the Phase 4 importer can pre-fill posts from a bulk export. */
  importable: boolean;
  note: string;
};

export const socialChannels: SocialChannel[] = [
  {
    key: 'facebook_page',
    label: 'Facebook Page',
    handle: 'Trajectory Training & Consultancy',
    url: 'https://www.facebook.com/share/18uLBSyN3T/',
    importable: true,
    note: 'Use Meta Business Suite → Content → Export for the bulk file.',
  },
  {
    key: 'facebook_group',
    label: 'Facebook Group',
    handle: 'Trajectory STEM Community',
    url: 'https://www.facebook.com/share/g/18soV5mCTu/',
    importable: true,
    note: 'Group posts must be exported while logged in; API posting is not permitted for this group.',
  },
  {
    key: 'linkedin',
    label: 'LinkedIn',
    handle: 'Afroz Anees',
    url: 'https://www.linkedin.com/in/afroz-anees-984323385',
    importable: true,
    note: 'Export via LinkedIn Settings → Data privacy → Get a copy of your data.',
  },
  {
    key: 'whatsapp_group',
    label: 'WhatsApp Group',
    handle: 'Trajectory Announcements',
    url: 'https://chat.whatsapp.com/JagTLSKa1JAKfvRu67bYDW',
    importable: false,
    note: 'Announcements are entered manually; WhatsApp offers no export API.',
  },
  {
    key: 'instagram',
    label: 'Instagram',
    handle: '@trajectorytraining_',
    url: 'https://www.instagram.com/trajectorytraining_/',
    importable: true,
    note: 'Export via Accounts Centre → Your information → Download your information (JSON).',
  },
];

export const socialByKey = Object.fromEntries(socialChannels.map((c) => [c.key, c])) as Record<
  SocialChannel['key'],
  SocialChannel
>;

/** Audience tracks used across programs, filters and SEO copy. */
export const audiences = [
  {
    key: 'teachers' as const,
    label: 'Teachers',
    blurb: 'Subject teachers and lab coordinators who will run the equipment day to day.',
  },
  {
    key: 'students' as const,
    label: 'Students',
    blurb: 'Grade 4 to Grade 12 learners, grouped by level rather than by age alone.',
  },
  {
    key: 'schools' as const,
    label: 'Schools',
    blurb: 'Principals and administrators planning a lab, a timetable or a competition team.',
  },
];

export const domains = [
  { key: 'STEM' as const, label: 'STEM', blurb: 'Science and maths taught through a build.' },
  { key: 'Robotics' as const, label: 'Robotics', blurb: 'Mechanisms, motors, control and competition prep.' },
  { key: 'IoT' as const, label: 'IoT', blurb: 'Sensors, microcontrollers and connected reporting.' },
  { key: 'AI' as const, label: 'AI', blurb: 'Data, simple models and applied student projects.' },
];
