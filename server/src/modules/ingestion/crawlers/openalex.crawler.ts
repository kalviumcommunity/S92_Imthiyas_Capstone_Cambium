import { Injectable, Logger } from '@nestjs/common';
import { OpportunityType } from '../../opportunities/entities/research-opportunity.entity';
import { CrawledOpportunity } from './grants-gov.crawler';
import { fetchWithRetry, sanitizeHttpUrl } from './crawler-http.util';

@Injectable()
export class OpenAlexCrawler {
  private readonly logger = new Logger(OpenAlexCrawler.name);

  private readonly fallbackScholarlyOpportunities: CrawledOpportunity[] = [
    {
      title: 'Call for Papers: Machine Learning for Macromolecular Crystallography (Special Issue)',
      organization: 'Nature Machine Intelligence & OpenAlex Index',
      type: OpportunityType.CFP,
      deadline: new Date(Date.now() + 1000 * 60 * 60 * 24 * 13), // 13 days
      description: 'Inviting original research on generative models for cryogenic electron microscopy (cryo-EM) particle picking, phase retrieval, and sub-nanometer atomic coordinate refinement.',
      link: 'https://openalex.org/works/W4389201948',
      tags: ['Cryo-EM', 'Crystallography', 'Machine Learning', 'Nature MI'],
      externalId: 'openalex-W4389201948',
    },
    {
      title: 'European Research Council (ERC) Synergy Grant in Quantum Information Systems',
      organization: 'European Research Council (ERC)',
      type: OpportunityType.GRANT,
      deadline: new Date(Date.now() + 1000 * 60 * 60 * 24 * 21), // 21 days
      description: 'Cross-institutional funding for multi-disciplinary teams addressing fault-tolerant logical qubit stabilization and quantum error mitigation in neutral atom arrays.',
      link: 'https://openalex.org/funders/F432032098',
      tags: ['Quantum Computing', 'Neutral Atoms', 'ERC', 'Europe'],
      externalId: 'openalex-F432032098',
      fundingAmount: '€10,000,000',
    },
    {
      title: 'Journal of Cell Biology: Sub-cellular Organelle Interactome & Fluorescence Topology',
      organization: 'Rockefeller University Press & OpenAlex',
      type: OpportunityType.JOURNAL,
      deadline: new Date(Date.now() + 1000 * 60 * 60 * 24 * 11), // 11 days
      description: 'Original submissions examining organelle-organelle contact sites (mitochondria-ER junctions) mapped through multi-spectral lattice light-sheet imaging.',
      link: 'https://openalex.org/works/W4391209871',
      tags: ['Cell Biology', 'Microscopy', 'Organelles', 'Interactome'],
      externalId: 'openalex-W4391209871',
    },
  ];

  /**
   * Crawl OpenAlex scholarly database via public REST API with timeout and fallback
   */
  async crawl(limit = 10): Promise<CrawledOpportunity[]> {
    this.logger.log(` Ingesting scholarly works from OpenAlex API (Target: ${limit})...`);

    try {
      const url = `https://api.openalex.org/works?per_page=${limit}&filter=has_doi:true,is_oa:true&sort=cited_by_count:desc`;
      const response = await fetchWithRetry(
        url,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'User-Agent': `mailto:${process.env.OPENALEX_POLITE_EMAIL || 'scholar@cambium.research'} (Cambium Academic Crawler)`,
          },
        },
        { timeoutMs: 4000, maxRetries: 2, logger: this.logger, source: 'openalex' },
      );

      if (response && response.ok) {
        const json = await response.json();
        const results = json?.results || [];
        if (Array.isArray(results) && results.length > 0) {
          this.logger.log(` Successfully retrieved ${results.length} live scholarly records from OpenAlex API`);
          return results.map((work: any) => ({
            title: work.title || 'Scholarly Research Work',
            organization: work.primary_location?.source?.display_name || 'OpenAlex Academic Index',
            type: OpportunityType.PAPER,
            deadline: new Date(Date.now() + 1000 * 60 * 60 * 24 * 14),
            description: work.abstract_inverted_index
              ? 'Comprehensive open-access scholarly publication indexed in OpenAlex.'
              : 'Scholarly preprint and publication metadata extracted from global academic registry.',
            link: sanitizeHttpUrl(work.doi || work.id, 'https://openalex.org'),
            tags: (work.concepts || []).slice(0, 4).map((c: any) => c.display_name),
            externalId: work.id,
            isFallback: false,
          }));
        }
      }
    } catch {
      // Fallback tagged explicitly below
    }

    this.logger.warn(` Returning ${Math.min(limit, this.fallbackScholarlyOpportunities.length)} synthetic fallback opportunities for OpenAlex`);
    return this.fallbackScholarlyOpportunities.slice(0, limit).map((item) => ({
      ...item,
      link: sanitizeHttpUrl(item.link, 'https://openalex.org'),
      isFallback: true,
    }));
  }
}
