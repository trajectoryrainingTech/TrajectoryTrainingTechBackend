import { describe, expect, it } from 'vitest';
import { buildSeedPage, type PageSeo, type SectionBlock } from '@trajectory/shared';
import { analyzeContent, type AnalyzeInput } from '../src/services/seoService';

/**
 * The analyzer is the scoring engine behind /admin/seo. It must be a pure function of
 * the stored content: the same draft has to return the same number every time, and the
 * checks have to fire on the problems an editor can actually fix.
 */

function pageSeo(overrides: Partial<PageSeo> = {}): PageSeo {
  return {
    title: 'Robotics and coding classes for Pakistani school students',
    metaDescription:
      'A hands-on course that shows a teacher how to wire a microcontroller, run a robotics club and coach a student team through its first competition season.',
    canonicalUrl: 'https://trajectorytraining.org/programs/demo',
    focusKeyword: 'robotics course',
    secondaryKeywords: ['microcontroller basics'],
    ogImageId: null,
    ogImageAlt: '',
    schemaType: 'Course',
    noindex: false,
    ...overrides,
  };
}

function seedInput(): AnalyzeInput {
  const page = buildSeedPage('home');
  if (!page) throw new Error('the home blueprint is missing');
  return {
    entityType: 'page',
    entityId: 'home',
    path: '/',
    sections: page.sections,
    seo: page.seo,
    targetKeywords: [page.seo.focusKeyword ?? '', ...(page.seo.secondaryKeywords ?? [])].filter(Boolean),
  };
}

describe('deterministic SEO analyzer', () => {
  it('returns an identical result for identical input', () => {
    const input = seedInput();
    const first = analyzeContent(input);
    const second = analyzeContent(input);

    expect(second).toEqual(first);
    expect(first.score).toBeGreaterThanOrEqual(0);
    expect(first.score).toBeLessThanOrEqual(100);
  });

  it('scores the seeded home page as a single-H1 page with a primary keyword', () => {
    const input = seedInput();
    const analysis = analyzeContent(input);

    expect(analysis.h1Count).toBe(1);
    expect(analysis.sections).toHaveLength(input.sections.length);
    expect(analysis.keywordStats[0]?.role).toBe('primary');
    expect(analysis.keywordStats[0]?.keyword).toBe(input.seo.focusKeyword);
  });

  it('flags a page with no H1 and a meta title that is too short', () => {
    const sections: SectionBlock[] = [
      {
        id: 'demo-mission',
        type: 'mission',
        order: 0,
        visible: true,
        data: {
          heading: 'Why the lab keeps running',
          body: 'We install the equipment, train the teacher and stay on for maintenance so the room is still in use next term.',
        },
      },
    ];

    const analysis = analyzeContent({
      entityType: 'page',
      entityId: 'demo',
      path: '/demo',
      sections,
      seo: pageSeo({ title: 'Short' }),
      targetKeywords: ['maintenance'],
    });

    expect(analysis.h1Count).toBe(0);
    expect(analysis.metaTitle.status).toBe('short');
    expect(
      analysis.issues.some((issue) => issue.field === 'headings.h1' && issue.severity === 'error'),
    ).toBe(true);
  });

  it('reports images that carry no alt text', () => {
    const sections: SectionBlock[] = [
      {
        id: 'demo-hero',
        type: 'hero',
        order: 0,
        visible: true,
        data: { heading: '', subheading: 'A caption with no image description.', mediaId: 'asset-1' },
      },
    ];

    const analysis = analyzeContent({
      entityType: 'page',
      entityId: 'demo',
      path: '/demo',
      sections,
      seo: pageSeo(),
      targetKeywords: ['robotics'],
    });

    expect(analysis.imageCount).toBe(1);
    expect(analysis.imageAltCoverage).toBe(0);
    expect(
      analysis.issues.some((issue) => issue.field === 'images.alt' && issue.severity === 'error'),
    ).toBe(true);
  });

  it('counts whole words only, so a short keyword never matches inside a longer word', () => {
    const sections: SectionBlock[] = [
      {
        id: 'demo-hero',
        type: 'hero',
        order: 0,
        visible: true,
        data: {
          heading: 'AI in the classroom',
          subheading: 'The said robot sails; AI is covered here.',
        },
      },
    ];

    const analysis = analyzeContent({
      entityType: 'page',
      entityId: 'demo',
      path: '/demo',
      sections,
      seo: pageSeo({ focusKeyword: 'AI' }),
      targetKeywords: ['AI'],
    });

    // "AI" appears once in the heading and once in the subheading; not inside "said"/"sails".
    expect(analysis.keywordStats[0]?.count).toBe(2);
    expect(analysis.keywordStats[0]?.inTitle).toBe(false);
  });
});
