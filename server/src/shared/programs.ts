/**
 * First-run program catalogue.
 *
 * These are the tracks Trajectory actually delivers, written the way a principal or
 * lab coordinator would read them: what is taught, how long it runs and what a
 * participant can do at the end. No invented statistics and no marketing filler.
 *
 * `npm run seed` writes these into MongoDB the first time; after that the records are
 * owned by the editor at /admin and this file is only a fallback for an unconfigured
 * database.
 */

import { site } from './site';
import type { Program } from './types';

const canonical = (path: string) => `${site.url}${path}`;

/** Every seed record is published, so a freshly seeded site is browsable end to end. */
const published = 'published' as const;

export const seedPrograms: Program[] = [
  {
    id: 'seed-program-stem-foundation',
    slug: 'stem-foundation-lab',
    title: 'STEM Foundation Lab',
    track: 'students',
    domain: 'STEM',
    summary:
      'A first build for Grade 4–8 students: read a schematic, wire a working circuit and explain what every component is doing. Science and maths move from the page to the bench.',
    syllabus: [
      {
        title: 'Bench safety and tools',
        body: 'Correct handling of low-voltage kits, meters and hand tools, and the school rule set the class will follow every session.',
        hours: 2,
      },
      {
        title: 'Reading a schematic',
        body: 'Students follow a printed diagram to place components, then trace the path of current through the circuit they just built.',
        hours: 3,
      },
      {
        title: 'Switches, resistors and LEDs',
        body: 'Build a light that behaves predictably. Introduce resistance with a measurement students can see rather than a formula to memorise.',
        hours: 4,
      },
      {
        title: 'First microcontroller sketch',
        body: 'Load a short program that blinks an output on a schedule, then change the timing and predict the result before running it.',
        hours: 3,
      },
    ],
    outcomes: [
      'Build and safely test a simple circuit without supervision',
      'Explain the role of a resistor, switch and LED in their own words',
      'Load and edit a short program and describe what each line does',
    ],
    prerequisites: ['A staff member present for each session', 'A table with a power point per pair of students'],
    durationWeeks: 6,
    contactHours: 12,
    gradeBand: 'Grade 4–8',
    featured: true,
    order: 1,
    status: published,
    seo: {
      title: 'STEM Foundation Lab for Grade 4–8 Students | Trajectory Training & Consultancy',
      metaDescription:
        'A beginner STEM track for Grade 4–8: bench safety, reading schematics, switches and a first microcontroller program. Worksheets in Urdu and English.',
      canonicalUrl: canonical('/programs/stem-foundation-lab'),
      focusKeyword: 'STEM lab for schools',
      secondaryKeywords: ['basic electronics for students', 'STEM curriculum Pakistan'],
      ogImageId: null,
      ogImageAlt: '',
      schemaType: 'Course',
      noindex: false,
    },
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'seed-program-robotics-and-control',
    slug: 'robotics-and-control',
    title: 'Robotics and Control',
    track: 'students',
    domain: 'Robotics',
    summary:
      'Sensors, motor drivers and chassis builds for Grade 6–12. Students work in pairs, keep a build log and are expected to explain a failure before they fix it.',
    syllabus: [
      {
        title: 'Motors and drivers',
        body: 'Drive a DC motor from a microcontroller through a driver board, and understand why the driver exists rather than connecting the motor straight to the pins.',
        hours: 4,
      },
      {
        title: 'Chassis and mechanics',
        body: 'Assemble a rolling chassis, align the wheels and adjust gear ratios for torque against speed.',
        hours: 4,
      },
      {
        title: 'Line following',
        body: 'Use reflected-light sensors to make a robot track a line, then tune the sensitivity until it stops overshooting the turns.',
        hours: 4,
      },
      {
        title: 'Obstacle avoidance',
        body: 'Add distance sensing and write the decision logic that turns a reading into a movement.',
        hours: 4,
      },
    ],
    outcomes: [
      'Build a two-wheeled robot that follows a line on a prepared track',
      'Explain what a motor driver does and why it is required',
      'Keep a build log that records a fault, the fix and the result',
    ],
    prerequisites: ['STEM Foundation Lab, or equivalent bench experience'],
    durationWeeks: 8,
    contactHours: 16,
    gradeBand: 'Grade 6–12',
    featured: true,
    order: 2,
    status: published,
    seo: {
      title: 'Robotics and Control Track for Grade 6–12 | Trajectory Training & Consultancy',
      metaDescription:
        'Robotics track for school students: motor drivers, chassis builds, line following and obstacle avoidance. Spare parts reorderable locally.',
      canonicalUrl: canonical('/programs/robotics-and-control'),
      focusKeyword: 'robotics training for schools',
      secondaryKeywords: ['student robotics course', 'line following robot'],
      ogImageId: null,
      ogImageAlt: '',
      schemaType: 'Course',
      noindex: false,
    },
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'seed-program-iot-connected-sensing',
    slug: 'iot-connected-sensing',
    title: 'IoT and Connected Sensing',
    track: 'students',
    domain: 'IoT',
    summary:
      'Sensor networks that report to a dashboard on school hardware. Grade 8–12 students collect real readings and learn why a noisy sensor is a data problem, not a code problem.',
    syllabus: [
      {
        title: 'Sensors in the physical world',
        body: 'Temperature, humidity and motion sensing. Students note how readings drift and what that means for anything built on top of them.',
        hours: 4,
      },
      {
        title: 'Getting data off the board',
        body: 'Send readings from a microcontroller to a local service over Wi-Fi, and handle the case where the connection drops.',
        hours: 5,
      },
      {
        title: 'A dashboard the school owns',
        body: 'Display readings on a small dashboard running on school hardware, with a chart that updates as values change.',
        hours: 5,
      },
      {
        title: 'Turning readings into action',
        body: 'Set a threshold and trigger an alert — the point where a sensor becomes something a school administrator can use.',
        hours: 4,
      },
    ],
    outcomes: [
      'Build a sensor node and publish readings to a dashboard',
      'Describe what happens to data when the network is unavailable',
      'Set a threshold alert and explain when it should and should not fire',
    ],
    prerequisites: ['Basic microcontroller experience', 'A laptop per pair of students'],
    durationWeeks: 9,
    contactHours: 18,
    gradeBand: 'Grade 8–12',
    featured: false,
    order: 3,
    status: published,
    seo: {
      title: 'IoT and Connected Sensing Track for Schools | Trajectory Training & Consultancy',
      metaDescription:
        'An IoT track for Grade 8–12: sensors, Wi-Fi data reporting and a local dashboard the school owns. No rented cloud required.',
      canonicalUrl: canonical('/programs/iot-connected-sensing'),
      focusKeyword: 'IoT course for schools',
      secondaryKeywords: ['school IoT lab', 'sensor dashboard students'],
      ogImageId: null,
      ogImageAlt: '',
      schemaType: 'Course',
      noindex: false,
    },
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'seed-program-applied-ai',
    slug: 'applied-ai',
    title: 'Applied AI',
    track: 'students',
    domain: 'AI',
    summary:
      'Data collection, labelling and small models students train and explain themselves. Grade 9–12 and college level. No black boxes and no rented API keys required to teach it.',
    syllabus: [
      {
        title: 'Data before models',
        body: 'Collect and label a small dataset with the class — camera images or sensor readings — and discuss what makes a label reliable.',
        hours: 5,
      },
      {
        title: 'Training a small model',
        body: 'Train a classifier on the class dataset using a prepared notebook, then look at where it gets things wrong.',
        hours: 6,
      },
      {
        title: 'Reading the errors',
        body: 'Split data for testing, compare accuracy across classes and explain why a high score can still hide a failure.',
        hours: 4,
      },
      {
        title: 'A project students can defend',
        body: 'Each team presents a question, the data behind it and the limits of their result to the class.',
        hours: 5,
      },
    ],
    outcomes: [
      'Collect and label a small dataset honestly',
      'Train and evaluate a simple classifier',
      'Explain what a model can and cannot be trusted to do',
    ],
    prerequisites: ['Comfort with a laptop and basic algebra'],
    durationWeeks: 10,
    contactHours: 20,
    gradeBand: 'Grade 9–12 and college',
    featured: false,
    order: 4,
    status: published,
    seo: {
      title: 'Applied AI Track for Schools and Colleges | Trajectory Training & Consultancy',
      metaDescription:
        'An applied AI track for Grade 9–12 and college: data collection, labelling, small models and honest evaluation. Runs on school hardware.',
      canonicalUrl: canonical('/programs/applied-ai'),
      focusKeyword: 'AI curriculum Pakistan',
      secondaryKeywords: ['AI course for students', 'machine learning school project'],
      ogImageId: null,
      ogImageAlt: '',
      schemaType: 'Course',
      noindex: false,
    },
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'seed-program-teacher-training-robotics',
    slug: 'teacher-training-robotics',
    title: 'Teacher Training — Robotics and IoT',
    track: 'teachers',
    domain: 'Robotics',
    summary:
      'A five-day workshop that assumes no electronics background. Teachers build the same circuits their students will build, cause the same faults on purpose, and leave with a lesson sequence they can teach the following week.',
    syllabus: [
      {
        title: 'Bench safety, tools and schematics',
        body: 'The same first lesson the students receive, taught at adult pace, including the mistakes worth making safely.',
        hours: 6,
      },
      {
        title: 'Microcontrollers: inputs and outputs',
        body: 'Each teacher wires a circuit and loads a program unaided before moving on.',
        hours: 7,
      },
      {
        title: 'Sensors, motors and a small robot',
        body: 'Build and drive a robot, then diagnose a deliberately introduced fault from the handover script.',
        hours: 8,
      },
      {
        title: 'IoT and reporting',
        body: 'Get a sensor reading onto a dashboard, the step school administrators notice most.',
        hours: 7,
      },
      {
        title: 'Assessment and handover',
        body: 'Agree the term plan, the assessment evidence and the contact route for repairs, and sign the handover file.',
        hours: 7,
      },
    ],
    outcomes: [
      'Run a robotics session unaided using the supplied lesson plans',
      'Diagnose a common wiring or upload fault from the troubleshooting script',
      'Complete a handover file the school can hold on to',
    ],
    prerequisites: ['At least two teachers per school so the lab never depends on one person'],
    durationWeeks: 1,
    contactHours: 35,
    gradeBand: 'Teachers (all subjects)',
    featured: true,
    order: 5,
    status: published,
    seo: {
      title: 'Teacher Training in Robotics and IoT | Trajectory Training & Consultancy',
      metaDescription:
        'A five-day robotics and IoT teacher workshop for schools in Pakistan. No electronics background assumed; printed and Urdu/English lesson plans included.',
      canonicalUrl: canonical('/programs/teacher-training-robotics'),
      focusKeyword: 'teacher training robotics Pakistan',
      secondaryKeywords: ['teacher professional development STEM', 'robotics workshop for teachers'],
      ogImageId: null,
      ogImageAlt: '',
      schemaType: 'Course',
      noindex: false,
    },
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'seed-program-school-lab-consultancy',
    slug: 'school-lab-consultancy',
    title: 'School Lab Setup and Consultancy',
    track: 'schools',
    domain: 'STEM',
    summary:
      'For principals and lab coordinators: an inventory-first lab plan, installation, teacher handover and term-by-term support, quoted item by item so nothing hidden is bundled in.',
    syllabus: [
      {
        title: 'Inventory and scope visit',
        body: 'We list the equipment you already own, what is missing and what is unusable, then scope the kit and timetable around your space and budget.',
        hours: 4,
      },
      {
        title: 'Installation',
        body: 'A standard single-room lab is installed over two days, with bench layout, storage and a spare-parts inventory documented.',
        hours: 14,
      },
      {
        title: 'Teacher handover',
        body: 'The five-day workshop is scheduled for the following week so the lab opens with a trained operator rather than sitting unused.',
        hours: 35,
      },
      {
        title: 'Term support and reporting',
        body: 'Two online clinics in the first term, a repair route on WhatsApp, and a term report covering coverage, faults and student projects.',
        hours: 6,
      },
    ],
    outcomes: [
      'A costed lab plan separated into equipment, installation, training and support',
      'A trained teacher team and a signed handover file',
      'A term report the principal can present to a board or donor',
    ],
    prerequisites: ['A room that can take a bench layout', 'Two or more teachers released for the workshop week'],
    durationWeeks: 8,
    contactHours: 59,
    gradeBand: 'Whole school',
    featured: true,
    order: 6,
    status: published,
    seo: {
      title: 'School STEM and Robotics Lab Setup and Consultancy | Trajectory Training & Consultancy',
      metaDescription:
        'Inventory-first STEM and robotics lab setup for schools and colleges in Pakistan: installation, five-day teacher handover, term support and reporting.',
      canonicalUrl: canonical('/programs/school-lab-consultancy'),
      focusKeyword: 'school robotics lab setup Pakistan',
      secondaryKeywords: ['STEM lab consultancy', 'school lab maintenance'],
      ogImageId: null,
      ogImageAlt: '',
      schemaType: 'Course',
      noindex: false,
    },
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

/** Program slugs the storefront can pre-render before the database exists. */
export const seedProgramSlugs = seedPrograms.map((program) => program.slug);

export function findSeedProgram(slug: string): Program | undefined {
  return seedPrograms.find((program) => program.slug === slug);
}
