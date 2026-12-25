import {
  buildSeedPage,
  findSeedProgram,
  publicPageBlueprints,
  sectionCatalog,
  seedPrograms,
  site,
  type BacklinkInput,
  type BacklinkRecord,
  type BacklinkSummary,
  type BlockSeo,
  type DirectoryCitation,
  type DirectoryCitationInput,
  type IndexationNote,
  type IndexationNoteInput,
  type OffPageOverview,
  type PageSeo,
  type Program,
  type PublishStatus,
  type SectionBlock,
  type SectionType,
  type SeoAnalysis,
  type SeoIssue,
  type SeoKeywordStat,
  type SeoLengthCheck,
  type SeoPageDetail,
  type SeoPageListItem,
  type SeoPageUpdateInput,
  type SeoSectionAnalysis,
} from '@trajectory/shared';
import { ensureDB, isDatabaseConfigured } from '../db/connect';
import {
  BacklinkModel,
  DirectoryCitationModel,
  IndexationNoteModel,
} from '../models/identity';
import { PageModel, ProgramModel, SeoAuditModel } from '../models/content';
import { AppError } from '../utils/errors';
import { logger } from '../config/logger';
import { triggerRevalidate } from './socialService';

/**
 * Deep SEO service (Phase 6).
 *
 * The analyzer is a pure function of the stored content: it never calls an external
 * API and never invents a number, so the same page always scores the same. Everything
 * here is separated from the public read path because admins score the *draft*, while
 * visitors only ever see the published snapshot.
 */

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------

const SITE_HOST = (() => {
  try {
    return new URL(site.url).host;
  } catch {
    return 'trajectorytraining.org';
  }
})();

const TITLE_TARGET = { min: 30, max: 60 } as const;
const DESC_TARGET = { min: 70, max: 155 } as const;

function asStr(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asArr<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function asObj(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function words(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+(?:'[a-z]+)?/g) ?? [];
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Whole-word (or whole-phrase) count, so "AI" does not match inside "said". */
function countOccurrences(haystack: string, keyword: string): number {
  const needle = keyword.trim().toLowerCase();
  if (!needle) return 0;
  const pattern = new RegExp(`(?<![a-z0-9])${escapeRegex(needle)}(?![a-z0-9])`, 'g');
  return (haystack.toLowerCase().match(pattern) ?? []).length;
}

function containsPhrase(haystack: string, keyword: string): boolean {
  return countOccurrences(haystack, keyword) > 0;
}

function isInternalLink(href: string): boolean {
  if (!href) return false;
  if (href.startsWith('/') || href.startsWith('#')) return true;
  if (/^(mailto:|tel:)/i.test(href)) return false;
  try {
    return new URL(href).host === SITE_HOST;
  } catch {
    return false;
  }
}

function countSyllables(word: string): number {
  const value = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!value) return 0;
  if (value.length <= 3) return 1;
  const groups = value.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').match(/[aeiouy]{1,2}/g);
  return groups ? groups.length : 1;
}

/** Flesch reading ease, clamped to 0–100. Deterministic and dependency-free. */
function fleschReadingEase(text: string, tokens: string[]): number {
  if (tokens.length === 0) return 0;
  const sentences = Math.max(1, text.split(/[.!?]+/).filter((part) => part.trim().length > 0).length);
  const syllables = tokens.reduce((sum, token) => sum + countSyllables(token), 0);
  const score = 206.835 - 1.015 * (tokens.length / sentences) - 84.6 * (syllables / tokens.length);
  return Math.round(Math.min(100, Math.max(0, score)));
}

// ---------------------------------------------------------------------------
// Section extraction
// ---------------------------------------------------------------------------

interface Extracted {
  heading: string;
  headingLevel: 1 | 2 | 3 | null;
  subheadings: string[];
  bodyParts: string[];
  links: string[];
  /** One entry per rendered image; the value is the alt text (may be empty). */
  imageAlts: string[];
}

function extractSection(type: SectionType, raw: unknown): Extracted {
  const data = asObj(raw);
  const out: Extracted = {
    heading: '',
    headingLevel: null,
    subheadings: [],
    bodyParts: [],
    links: [],
    imageAlts: [],
  };

  const text = (value: unknown) => {
    const value2 = asStr(value);
    if (value2) out.bodyParts.push(value2);
  };
  const link = (value: unknown) => {
    const href = asStr(asObj(value).href);
    if (href) out.links.push(href);
  };
  const image = (mediaId: unknown, alt: unknown) => {
    if (asStr(mediaId)) out.imageAlts.push(asStr(alt));
  };

  switch (type) {
    case 'hero': {
      out.heading = asStr(data.heading);
      out.headingLevel = 1;
      text(data.eyebrow);
      text(data.subheading);
      for (const stat of asArr<Record<string, unknown>>(data.stats)) {
        text(stat.value);
        text(stat.label);
      }
      link(data.primaryCta);
      link(data.secondaryCta);
      image(data.mediaId, out.heading);
      break;
    }
    case 'mission': {
      out.heading = asStr(data.heading);
      out.headingLevel = 2;
      text(data.body);
      for (const point of asArr<unknown>(data.points)) text(point);
      image(data.imageId, out.heading);
      break;
    }
    case 'teacher_training': {
      out.heading = asStr(data.heading);
      out.headingLevel = 2;
      text(data.body);
      for (const bullet of asArr<unknown>(data.bullets)) text(bullet);
      for (const fact of asArr<Record<string, unknown>>(data.facts)) {
        text(fact.label);
        text(fact.value);
      }
      link(data.cta);
      image(data.imageId, out.heading);
      break;
    }
    case 'student_tracks': {
      out.heading = asStr(data.heading);
      out.headingLevel = 2;
      text(data.subheading);
      for (const track of asArr<Record<string, unknown>>(data.tracks)) {
        const title = asStr(track.title);
        if (title) out.subheadings.push(title);
        text(track.body);
        for (const item of asArr<unknown>(track.items)) text(item);
        link(track.cta);
      }
      break;
    }
    case 'iot_robotics_labs': {
      out.heading = asStr(data.heading);
      out.headingLevel = 2;
      text(data.subheading);
      for (const item of asArr<Record<string, unknown>>(data.items)) {
        const title = asStr(item.title);
        if (title) out.subheadings.push(title);
        text(item.body);
        text(item.grades);
        for (const equipment of asArr<unknown>(item.equipment)) text(equipment);
      }
      image(data.imageId, out.heading);
      break;
    }
    case 'social_showcase': {
      out.heading = asStr(data.heading);
      out.headingLevel = 2;
      text(data.subheading);
      for (const item of asArr<Record<string, unknown>>(data.items)) text(item.caption);
      link(data.followCta);
      break;
    }
    case 'testimonials': {
      out.heading = asStr(data.heading);
      out.headingLevel = 2;
      text(data.subheading);
      for (const item of asArr<Record<string, unknown>>(data.items)) {
        text(item.quote);
        text(item.author);
        text(item.role);
        text(item.institution);
        text(item.city);
      }
      break;
    }
    case 'faq': {
      out.heading = asStr(data.heading);
      out.headingLevel = 2;
      text(data.subheading);
      for (const item of asArr<Record<string, unknown>>(data.items)) {
        const question = asStr(item.question);
        if (question) out.subheadings.push(question);
        text(item.answer);
      }
      break;
    }
    case 'cta_contact': {
      out.heading = asStr(data.heading);
      out.headingLevel = 2;
      text(data.body);
      for (const point of asArr<unknown>(data.points)) text(point);
      break;
    }
    default:
      break;
  }

  return out;
}

/** Apply an admin heading override so the score reflects what will actually ship. */
function sectionHeading(block: SectionBlock, extracted: Extracted): string {
  return asStr(block.blockSeo?.heading) || extracted.heading;
}

function lengthCheck(value: string, target: { min: number; max: number }): SeoLengthCheck {
  const length = value.length;
  const status: SeoLengthCheck['status'] =
    length === 0 ? 'short' : length < target.min ? 'short' : length > target.max ? 'long' : 'ok';
  return { value, length, target, status };
}

// ---------------------------------------------------------------------------
// Analysis
// ---------------------------------------------------------------------------

export interface AnalyzeInput {
  entityType: 'page' | 'program';
  entityId: string;
  path: string;
  sections: SectionBlock[];
  seo: PageSeo;
  targetKeywords: string[];
}

export function analyzeContent(input: AnalyzeInput): SeoAnalysis {
  const sections = [...input.sections].sort((a, b) => a.order - b.order);

  const sectionResults: SeoSectionAnalysis[] = [];
  const headingOutline: Array<{ level: number; text: string }> = [];
  const bodyParts: string[] = [];

  let imageCount = 0;
  let imagesWithAlt = 0;
  let internalLinkCount = 0;
  let externalLinkCount = 0;
  let h1Count = 0;

  for (const block of sections) {
    const extracted = extractSection(block.type, block.data);
    const heading = sectionHeading(block, extracted);

    const sectionText = [heading, ...extracted.subheadings, ...extracted.bodyParts].join(' ');
    const tokens = words(sectionText);
    const wordCount = tokens.length;

    let sectionInternal = 0;
    let sectionExternal = 0;
    for (const href of extracted.links) {
      if (isInternalLink(href)) sectionInternal += 1;
      else sectionExternal += 1;
    }

    if (extracted.headingLevel && heading) {
      if (extracted.headingLevel === 1) h1Count += 1;
      headingOutline.push({ level: extracted.headingLevel, text: heading });
    }
    for (const sub of extracted.subheadings) headingOutline.push({ level: 3, text: sub });

    let sectionAlt = 0;
    for (const alt of extracted.imageAlts) if (alt.trim().length > 0) sectionAlt += 1;

    const keywordHits = input.targetKeywords.reduce(
      (sum, keyword) => sum + countOccurrences(sectionText, keyword),
      0,
    );

    const sectionIssues: SeoIssue[] = [];
    if (!heading && block.visible) {
      sectionIssues.push({
        severity: 'notice',
        field: `section.${block.id}.heading`,
        message: 'This section has no heading, so it gives search engines nothing to index for it.',
      });
    }
    if (extracted.imageAlts.length > 0 && sectionAlt < extracted.imageAlts.length) {
      sectionIssues.push({
        severity: 'warning',
        field: `section.${block.id}.alt`,
        message: `${extracted.imageAlts.length - sectionAlt} image(s) in this section have no alt text.`,
      });
    }
    if (block.visible && wordCount > 0 && keywordHits === 0 && input.targetKeywords.length > 0) {
      sectionIssues.push({
        severity: 'notice',
        field: `section.${block.id}.keywords`,
        message: 'None of the target keywords appear in this section.',
      });
    }

    imageCount += extracted.imageAlts.length;
    imagesWithAlt += sectionAlt;
    internalLinkCount += sectionInternal;
    externalLinkCount += sectionExternal;
    bodyParts.push(...extracted.bodyParts, heading, ...extracted.subheadings);

    sectionResults.push({
      id: block.id,
      type: block.type,
      label: sectionCatalog[block.type]?.label ?? block.type,
      visible: block.visible !== false,
      heading,
      headingLevel: extracted.headingLevel,
      wordCount,
      imageCount: extracted.imageAlts.length,
      imagesWithAlt: sectionAlt,
      internalLinkCount: sectionInternal,
      externalLinkCount: sectionExternal,
      keywordHits,
      blockSeo: block.blockSeo,
      issues: sectionIssues,
    });
  }

  const text = bodyParts.join(' ');
  const tokens = words(text);
  const wordCount = tokens.length;
  const readability = fleschReadingEase(text, tokens);

  const headingText = headingOutline.map((entry) => entry.text).join(' ');
  const firstParagraph = sections
    .map((block) => extractSection(block.type, block.data))
    .flatMap((extracted) => extracted.bodyParts)
    .find((part) => part.trim().length > 0) ?? '';

  const keywordStats: SeoKeywordStat[] = input.targetKeywords.map((keyword, index) => {
    const count = countOccurrences(text, keyword);
    return {
      keyword,
      role: index === 0 ? 'primary' : 'secondary',
      count,
      density: wordCount > 0 ? Math.round((count / wordCount) * 10000) / 100 : 0,
      inTitle: containsPhrase(input.seo.title, keyword),
      inDescription: containsPhrase(input.seo.metaDescription, keyword),
      inHeadings: containsPhrase(headingText, keyword),
      inFirstParagraph: containsPhrase(firstParagraph, keyword),
    };
  });

  const metaTitle = lengthCheck(input.seo.title, TITLE_TARGET);
  const metaDescription = lengthCheck(input.seo.metaDescription, DESC_TARGET);
  const imageAltCoverage = imageCount === 0 ? 100 : Math.round((imagesWithAlt / imageCount) * 100);

  const primaryStat = keywordStats[0];
  const issues: SeoIssue[] = [];

  if (metaTitle.status !== 'ok') {
    issues.push({
      severity: metaTitle.status === 'long' ? 'warning' : 'notice',
      field: 'seo.title',
      message: `The meta title is ${metaTitle.length} characters; aim for ${TITLE_TARGET.min}–${TITLE_TARGET.max}.`,
    });
  }
  if (metaDescription.status !== 'ok') {
    issues.push({
      severity: metaDescription.status === 'short' ? 'warning' : 'notice',
      field: 'seo.metaDescription',
      message: `The meta description is ${metaDescription.length} characters; aim for ${DESC_TARGET.min}–${DESC_TARGET.max}.`,
    });
  }
  if (h1Count === 0) {
    issues.push({ severity: 'error', field: 'headings.h1', message: 'The page has no H1 heading.' });
  } else if (h1Count > 1) {
    issues.push({
      severity: 'warning',
      field: 'headings.h1',
      message: `The page has ${h1Count} H1 headings; there should be exactly one.`,
    });
  }
  if (input.targetKeywords.length === 0) {
    issues.push({
      severity: 'notice',
      field: 'keywords',
      message: 'No target keywords are set, so density cannot be measured.',
    });
  }
  if (primaryStat) {
    if (!primaryStat.inTitle) {
      issues.push({
        severity: 'warning',
        field: 'keywords.title',
        message: `The primary keyword "${primaryStat.keyword}" is missing from the meta title.`,
      });
    }
    if (!primaryStat.inFirstParagraph) {
      issues.push({
        severity: 'notice',
        field: 'keywords.intro',
        message: `The primary keyword "${primaryStat.keyword}" is missing from the opening paragraph.`,
      });
    }
    if (primaryStat.count === 0) {
      issues.push({
        severity: 'error',
        field: 'keywords.density',
        message: `The primary keyword "${primaryStat.keyword}" does not appear in the page content.`,
      });
    } else if (primaryStat.density > 3) {
      issues.push({
        severity: 'warning',
        field: 'keywords.density',
        message: `The primary keyword density is ${primaryStat.density}%, which reads as keyword stuffing.`,
      });
    }
  }
  if (wordCount < 300) {
    issues.push({
      severity: 'notice',
      field: 'content.length',
      message: `The page carries ${wordCount} words; competition pages usually need at least 300.`,
    });
  }
  if (imagesWithAlt < imageCount) {
    issues.push({
      severity: 'error',
      field: 'images.alt',
      message: `${imageCount - imagesWithAlt} of ${imageCount} images are missing alt text.`,
    });
  }
  if (internalLinkCount === 0) {
    issues.push({
      severity: 'notice',
      field: 'links.internal',
      message: 'The page contains no internal links to other pages on the site.',
    });
  }
  if (readability > 0 && readability < 40) {
    issues.push({
      severity: 'notice',
      field: 'content.readability',
      message: `Reading ease is ${readability}; long sentences are making this hard to skim.`,
    });
  }

  const score = computeScore({
    metaTitle,
    metaDescription,
    h1Count,
    wordCount,
    imageAltCoverage,
    internalLinkCount,
    readability,
    primaryStat,
  });

  return {
    entityType: input.entityType,
    entityId: input.entityId,
    path: input.path,
    wordCount,
    readability,
    keywordStats,
    headingOutline,
    h1Count,
    imageCount,
    imageAltCoverage,
    internalLinkCount,
    externalLinkCount,
    metaTitle,
    metaDescription,
    sections: sectionResults,
    issues,
    score,
  };
}

interface ScoreInput {
  metaTitle: SeoLengthCheck;
  metaDescription: SeoLengthCheck;
  h1Count: number;
  wordCount: number;
  imageAltCoverage: number;
  internalLinkCount: number;
  readability: number;
  primaryStat?: SeoKeywordStat;
}

/** Weighted 0–100. Every weight is stated so the number is explainable, not magic. */
function computeScore(input: ScoreInput): number {
  let score = 0;

  score += input.metaTitle.status === 'ok' ? 12 : 4;
  score += input.metaDescription.status === 'ok' ? 12 : 4;
  score += input.h1Count === 1 ? 8 : input.h1Count === 0 ? 0 : 4;
  score += input.wordCount >= 300 ? 8 : input.wordCount >= 150 ? 4 : 0;

  const primary = input.primaryStat;
  if (primary) {
    score += primary.inTitle ? 10 : 0;
    score += primary.inDescription ? 6 : 0;
    score += primary.inFirstParagraph ? 6 : 0;
    score += primary.inHeadings ? 6 : 0;
    if (primary.density >= 0.5 && primary.density <= 2.5) score += 12;
    else if (primary.density > 0 && primary.density < 4) score += 6;
  }

  score += Math.round((input.imageAltCoverage / 100) * 10);
  score += input.internalLinkCount >= 2 ? 6 : input.internalLinkCount === 1 ? 3 : 0;
  score += input.readability >= 50 ? 4 : input.readability >= 40 ? 2 : 0;

  return Math.min(100, Math.max(0, score));
}

// ---------------------------------------------------------------------------
// Page / program scoring reads
// ---------------------------------------------------------------------------

function pathForSlug(slug: string): string {
  return publicPageBlueprints[slug]?.path ?? (slug === 'home' ? '/' : `/${slug}`);
}

function defaultKeywords(seo: PageSeo): string[] {
  const list = [asStr(seo.focusKeyword), ...asArr<string>(seo.secondaryKeywords)];
  return list.map((entry) => entry.trim()).filter(Boolean).slice(0, 12);
}

/** Synthesise section blocks from a stored program so it scores through the same pipeline. */
function programSections(program: Program): SectionBlock[] {
  const syllabus = program.syllabus.map((unit) => ({ track: 'students' as const, title: unit.title, body: unit.body }));
  return [
    {
      id: `${program.slug}-hero`,
      type: 'hero',
      order: 0,
      visible: true,
      data: { heading: program.title, subheading: program.summary },
    },
    {
      id: `${program.slug}-syllabus`,
      type: 'student_tracks',
      order: 1,
      visible: true,
      data: { heading: 'What the track covers', tracks: syllabus },
    },
    {
      id: `${program.slug}-outcomes`,
      type: 'mission',
      order: 2,
      visible: true,
      data: { heading: 'By the end, a participant can', body: program.outcomes.join(' '), points: program.outcomes },
    },
  ];
}

export async function getSeoPageDetail(
  slug: string,
  entityType: 'page' | 'program' = 'page',
): Promise<SeoPageDetail> {
  const key = slug.toLowerCase();

  if (entityType === 'program') {
    const program = await loadProgram(key);
    if (!program) throw AppError.notFound(`No program is stored under the slug "${slug}"`);
    const path = `/programs/${program.slug}`;
    const targetKeywords = defaultKeywords(program.seo);
    const analysis = analyzeContent({
      entityType: 'program',
      entityId: key,
      path,
      sections: programSections(program),
      seo: program.seo,
      targetKeywords,
    });
    return {
      slug: key,
      path,
      title: program.title,
      status: program.status,
      revision: 0,
      updatedAt: program.updatedAt,
      targetKeywords,
      seo: program.seo,
      analysis,
    };
  }

  let page: {
    slug: string;
    title: string;
    status: PublishStatus;
    revision: number;
    sections: SectionBlock[];
    seo: PageSeo;
    updatedAt: string;
  } | null = null;
  let savedKeywords: string[] = [];

  if (isDatabaseConfigured()) {
    await ensureDB();
    const doc = await PageModel.findOne({ slug: key }).lean<{
      slug: string;
      title: string;
      status: string;
      revision: number;
      sections?: SectionBlock[];
      seo: PageSeo;
      updatedAt?: Date;
    } | null>();
    if (doc) {
      page = {
        slug: doc.slug,
        title: doc.title,
        status: doc.status as PublishStatus,
        revision: doc.revision,
        sections: doc.sections ?? [],
        seo: doc.seo,
        updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : '',
      };
    }
    const audit = await SeoAuditModel.findOne({ entityType: 'page', entityId: key }).lean<{
      targetKeywords?: string[];
    } | null>();
    savedKeywords = asArr<string>(audit?.targetKeywords);
  }

  if (!page) {
    const seed = buildSeedPage(key);
    if (!seed) throw AppError.notFound(`No page is stored under the slug "${slug}"`);
    page = {
      slug: seed.slug,
      title: seed.title,
      status: 'published',
      revision: 0,
      sections: seed.sections,
      seo: seed.seo,
      updatedAt: '',
    };
  }

  const targetKeywords = savedKeywords.length > 0 ? savedKeywords : defaultKeywords(page.seo);
  const path = pathForSlug(key);
  const analysis = analyzeContent({
    entityType: 'page',
    entityId: key,
    path,
    sections: page.sections,
    seo: page.seo,
    targetKeywords,
  });

  return {
    slug: page.slug,
    path,
    title: page.title,
    status: page.status,
    revision: page.revision,
    updatedAt: page.updatedAt,
    targetKeywords,
    seo: page.seo,
    analysis,
  };
}

/** Picker list for /admin/seo: every public page plus every stored program. */
export async function listSeoPages(): Promise<SeoPageListItem[]> {
  let pageDocs: Array<{ slug: string; title: string; status: string }> = [];
  let programDocs: Array<{ slug: string; title: string; status: string }> = [];

  if (isDatabaseConfigured()) {
    await ensureDB();
    [pageDocs, programDocs] = await Promise.all([
      PageModel.find()
        .select('slug title status')
        .sort({ slug: 1 })
        .lean<Array<{ slug: string; title: string; status: string }>>(),
      ProgramModel.find()
        .select('slug title status')
        .sort({ order: 1, title: 1 })
        .lean<Array<{ slug: string; title: string; status: string }>>(),
    ]);
  }

  if (pageDocs.length === 0) {
    pageDocs = Object.values(publicPageBlueprints).map((blueprint) => ({
      slug: blueprint.slug,
      title: blueprint.title,
      status: 'published',
    }));
  }
  if (programDocs.length === 0) {
    programDocs = seedPrograms.map((program) => ({
      slug: program.slug,
      title: program.title,
      status: program.status,
    }));
  }

  return [
    ...pageDocs.map((doc) => ({
      entityType: 'page' as const,
      slug: doc.slug,
      path: pathForSlug(doc.slug),
      title: doc.title,
      status: doc.status as PublishStatus,
    })),
    ...programDocs.map((doc) => ({
      entityType: 'program' as const,
      slug: doc.slug,
      path: `/programs/${doc.slug}`,
      title: doc.title,
      status: doc.status as PublishStatus,
    })),
  ];
}

async function loadProgram(slug: string): Promise<Program | null> {
  if (!isDatabaseConfigured()) return findSeedProgram(slug) ?? null;
  await ensureDB();
  const doc = await ProgramModel.findOne({ slug }).lean<{
    _id: unknown;
    slug: string;
    title: string;
    track: string;
    domain: string;
    summary: string;
    syllabus?: Array<{ title: string; body: string; hours?: number }>;
    outcomes?: string[];
    prerequisites?: string[];
    durationWeeks?: number;
    contactHours?: number;
    gradeBand?: string;
    featured?: boolean;
    order?: number;
    status: string;
    seo: Program['seo'];
    updatedAt?: Date;
  } | null>();
  if (!doc) return findSeedProgram(slug) ?? null;
  return {
    id: String(doc._id),
    slug: doc.slug,
    title: doc.title,
    track: doc.track as Program['track'],
    domain: doc.domain as Program['domain'],
    summary: doc.summary,
    syllabus: doc.syllabus ?? [],
    outcomes: doc.outcomes ?? [],
    prerequisites: doc.prerequisites ?? [],
    durationWeeks: doc.durationWeeks,
    contactHours: doc.contactHours,
    gradeBand: doc.gradeBand || undefined,
    featured: doc.featured ?? false,
    order: doc.order ?? 0,
    status: doc.status as PublishStatus,
    seo: doc.seo,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : '',
  };
}

async function persistAudit(analysis: SeoAnalysis, targetKeywords: string[]): Promise<void> {
  await SeoAuditModel.findOneAndUpdate(
    { entityType: analysis.entityType, entityId: analysis.entityId },
    {
      entityType: analysis.entityType,
      entityId: analysis.entityId,
      targetKeywords,
      wordCount: analysis.wordCount,
      densityMap: Object.fromEntries(analysis.keywordStats.map((stat) => [stat.keyword, stat.density])),
      headingOutline: analysis.headingOutline,
      imageAltCoverage: analysis.imageAltCoverage,
      internalLinkCount: analysis.internalLinkCount,
      readability: analysis.readability,
      issues: analysis.issues,
      score: analysis.score,
    },
    { upsert: true, setDefaultsOnInsert: true },
  );
}

/** Apply the on-page save. Meta, target keywords and section overrides in one revision. */
export async function updateSeoPage(
  slug: string,
  patch: SeoPageUpdateInput,
  actor: string,
): Promise<SeoPageDetail> {
  await ensureDB();
  const key = slug.toLowerCase();
  const doc = await PageModel.findOne({ slug: key });
  if (!doc) throw AppError.notFound(`No page is stored under the slug "${slug}"`);

  if (typeof patch.revision === 'number' && patch.revision !== doc.revision) {
    throw AppError.conflict(
      'This page was changed in another tab or by another editor. Reload before saving.',
    );
  }

  if (patch.seo !== undefined) {
    doc.set('seo', { ...(doc.toObject().seo as PageSeo), ...patch.seo });
  }

  if (patch.sections !== undefined) {
    const overrides = new Map(patch.sections.map((entry) => [entry.id, entry.blockSeo]));
    const next = (doc.toObject().sections as SectionBlock[]).map((section) => {
      if (!overrides.has(section.id)) return section;
      const blockSeo = overrides.get(section.id) as BlockSeo | undefined;
      if (blockSeo && Object.keys(blockSeo).length > 0) return { ...section, blockSeo };
      const { blockSeo: _removed, ...rest } = section;
      return rest as SectionBlock;
    });
    doc.set('sections', next);
  }

  doc.revision = doc.revision + 1;
  await doc.save();

  const detail = await getSeoPageDetail(key, 'page');
  const targetKeywords = patch.targetKeywords ?? detail.targetKeywords;
  if (patch.targetKeywords) {
    detail.targetKeywords = targetKeywords;
    detail.analysis = analyzeContent({
      entityType: 'page',
      entityId: key,
      path: detail.path,
      sections: (doc.toObject().sections as SectionBlock[]) ?? [],
      seo: doc.toObject().seo as PageSeo,
      targetKeywords,
    });
  }
  await persistAudit(detail.analysis, targetKeywords);
  logger.info({ slug: key, actor, score: detail.analysis.score }, 'SEO page saved');
  return detail;
}

// ---------------------------------------------------------------------------
// On-demand revalidation
// ---------------------------------------------------------------------------

export async function revalidatePaths(
  paths: string[],
): Promise<{ paths: string[]; triggered: boolean }> {
  // Reuse the same hook the social publisher uses, so both paths behave identically.
  await triggerRevalidate(paths);
  return { paths, triggered: true };
}

// ---------------------------------------------------------------------------
// Off-page authority: backlinks, directory citations, indexation notes
// ---------------------------------------------------------------------------

function domainOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

interface LeanBacklink {
  _id: unknown;
  targetUrl: string;
  sourceUrl: string;
  sourceDomain: string;
  anchorText?: string;
  rel?: string;
  status?: string;
  outreachStatus?: string;
  notes?: string;
  outreachDate?: Date | null;
  discoveredAt?: Date;
  lastCheckedAt?: Date | null;
}

function toBacklink(doc: LeanBacklink): BacklinkRecord {
  return {
    id: String(doc._id),
    targetUrl: doc.targetUrl,
    sourceUrl: doc.sourceUrl,
    sourceDomain: doc.sourceDomain,
    anchorText: doc.anchorText || undefined,
    rel: doc.rel ?? 'unknown',
    status: (doc.status as BacklinkRecord['status']) ?? 'pending',
    outreachStatus: (doc.outreachStatus as BacklinkRecord['outreachStatus']) ?? 'not_started',
    outreachDate: doc.outreachDate ? new Date(doc.outreachDate).toISOString().slice(0, 10) : null,
    notes: doc.notes || undefined,
    discoveredAt: doc.discoveredAt ? new Date(doc.discoveredAt).toISOString() : new Date().toISOString(),
    lastCheckedAt: doc.lastCheckedAt ? new Date(doc.lastCheckedAt).toISOString() : null,
  };
}

export async function listBacklinks(): Promise<BacklinkRecord[]> {
  await ensureDB();
  const docs = await BacklinkModel.find().sort({ discoveredAt: -1 }).lean<LeanBacklink[]>();
  return docs.map(toBacklink);
}

export async function createBacklink(input: BacklinkInput): Promise<BacklinkRecord> {
  await ensureDB();
  const doc = await BacklinkModel.create({
    targetUrl: input.targetUrl,
    sourceUrl: input.sourceUrl,
    sourceDomain: domainOf(input.sourceUrl),
    anchorText: input.anchorText ?? '',
    rel: input.rel ?? 'unknown',
    status: input.status ?? 'pending',
    outreachStatus: input.outreachStatus ?? 'not_started',
    notes: input.notes ?? '',
    outreachDate: input.outreachDate ? new Date(input.outreachDate) : null,
    discoveredAt: new Date(),
    lastCheckedAt: null,
  });
  return toBacklink(doc.toObject() as LeanBacklink);
}

export async function updateBacklink(
  id: string,
  patch: Partial<BacklinkInput>,
): Promise<BacklinkRecord> {
  await ensureDB();
  const doc = await BacklinkModel.findById(id);
  if (!doc) throw AppError.notFound('That backlink is not in the register');

  if (patch.targetUrl !== undefined) doc.targetUrl = patch.targetUrl;
  if (patch.sourceUrl !== undefined) {
    doc.sourceUrl = patch.sourceUrl;
    doc.sourceDomain = domainOf(patch.sourceUrl);
  }
  if (patch.anchorText !== undefined) doc.anchorText = patch.anchorText;
  if (patch.rel !== undefined) doc.rel = patch.rel;
  if (patch.status !== undefined) doc.status = patch.status;
  if (patch.outreachStatus !== undefined) doc.outreachStatus = patch.outreachStatus;
  if (patch.notes !== undefined) doc.notes = patch.notes;
  if (patch.outreachDate !== undefined) {
    doc.outreachDate = patch.outreachDate ? new Date(patch.outreachDate) : null;
  }
  doc.lastCheckedAt = new Date();

  await doc.save();
  return toBacklink(doc.toObject() as LeanBacklink);
}

export async function deleteBacklink(id: string): Promise<{ id: string }> {
  await ensureDB();
  const result = await BacklinkModel.findByIdAndDelete(id);
  if (!result) throw AppError.notFound('That backlink is not in the register');
  return { id };
}

interface LeanCitation {
  _id: unknown;
  name: string;
  url: string;
  category: DirectoryCitation['category'];
  status?: string;
  notes?: string;
  updatedAt?: Date;
}

function toCitation(doc: LeanCitation): DirectoryCitation {
  return {
    id: String(doc._id),
    name: doc.name,
    url: doc.url,
    category: doc.category,
    status: (doc.status as DirectoryCitation['status']) ?? 'not_listed',
    notes: doc.notes || undefined,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

export async function listCitations(): Promise<DirectoryCitation[]> {
  await ensureDB();
  const docs = await DirectoryCitationModel.find().sort({ category: 1, name: 1 }).lean<LeanCitation[]>();
  return docs.map(toCitation);
}

export async function createCitation(input: DirectoryCitationInput): Promise<DirectoryCitation> {
  await ensureDB();
  const doc = await DirectoryCitationModel.create({
    name: input.name,
    url: input.url,
    category: input.category,
    status: input.status ?? 'not_listed',
    notes: input.notes ?? '',
  });
  return toCitation(doc.toObject() as LeanCitation);
}

export async function updateCitation(
  id: string,
  patch: Partial<DirectoryCitationInput>,
): Promise<DirectoryCitation> {
  await ensureDB();
  const doc = await DirectoryCitationModel.findById(id);
  if (!doc) throw AppError.notFound('That citation is not in the checklist');
  if (patch.name !== undefined) doc.name = patch.name;
  if (patch.url !== undefined) doc.url = patch.url;
  if (patch.category !== undefined) doc.category = patch.category;
  if (patch.status !== undefined) doc.status = patch.status;
  if (patch.notes !== undefined) doc.notes = patch.notes;
  await doc.save();
  return toCitation(doc.toObject() as LeanCitation);
}

export async function deleteCitation(id: string): Promise<{ id: string }> {
  await ensureDB();
  const result = await DirectoryCitationModel.findByIdAndDelete(id);
  if (!result) throw AppError.notFound('That citation is not in the checklist');
  return { id };
}

interface LeanNote {
  _id: unknown;
  label: string;
  channel: IndexationNote['channel'];
  status: IndexationNote['status'];
  detail: string;
  updatedAt?: Date;
}

function toNote(doc: LeanNote): IndexationNote {
  return {
    id: String(doc._id),
    label: doc.label,
    channel: doc.channel,
    status: doc.status,
    detail: doc.detail,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

export async function listIndexationNotes(): Promise<IndexationNote[]> {
  await ensureDB();
  const docs = await IndexationNoteModel.find().sort({ channel: 1, label: 1 }).lean<LeanNote[]>();
  return docs.map(toNote);
}

export async function createIndexationNote(input: IndexationNoteInput): Promise<IndexationNote> {
  await ensureDB();
  const doc = await IndexationNoteModel.create({
    label: input.label,
    channel: input.channel,
    status: input.status,
    detail: input.detail,
  });
  return toNote(doc.toObject() as LeanNote);
}

export async function updateIndexationNote(
  id: string,
  patch: Partial<IndexationNoteInput>,
): Promise<IndexationNote> {
  await ensureDB();
  const doc = await IndexationNoteModel.findById(id);
  if (!doc) throw AppError.notFound('That indexation note does not exist');
  if (patch.label !== undefined) doc.label = patch.label;
  if (patch.channel !== undefined) doc.channel = patch.channel;
  if (patch.status !== undefined) doc.status = patch.status;
  if (patch.detail !== undefined) doc.detail = patch.detail;
  await doc.save();
  return toNote(doc.toObject() as LeanNote);
}

export async function deleteIndexationNote(id: string): Promise<{ id: string }> {
  await ensureDB();
  const result = await IndexationNoteModel.findByIdAndDelete(id);
  if (!result) throw AppError.notFound('That indexation note does not exist');
  return { id };
}

function summarise(backlinks: BacklinkRecord[]): BacklinkSummary {
  const domains = new Set(backlinks.map((entry) => entry.sourceDomain).filter(Boolean));
  return {
    total: backlinks.length,
    live: backlinks.filter((entry) => entry.status === 'live').length,
    pending: backlinks.filter((entry) => entry.status === 'pending').length,
    lost: backlinks.filter((entry) => entry.status === 'lost').length,
    broken: backlinks.filter((entry) => entry.status === 'broken').length,
    dofollow: backlinks.filter((entry) => entry.rel === 'dofollow').length,
    domains: domains.size,
  };
}

export async function getOffPageOverview(): Promise<OffPageOverview> {
  await ensureDB();
  const [backlinks, citations, indexation] = await Promise.all([
    listBacklinks(),
    listCitations(),
    listIndexationNotes(),
  ]);
  return { backlinks, backlinkSummary: summarise(backlinks), citations, indexation };
}
