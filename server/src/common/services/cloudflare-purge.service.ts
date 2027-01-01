import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class CloudflarePurgeService {
  private readonly logger = new Logger(CloudflarePurgeService.name);
  private readonly zoneId = process.env.CLOUDFLARE_ZONE_ID;
  private readonly apiToken = process.env.CLOUDFLARE_API_TOKEN;

  /**
   * Purge Cloudflare Edge Cache by Cache-Tags (Enterprise feature)
   */
  async purgeTags(tags: string[]): Promise<boolean> {
    if (!this.zoneId || !this.apiToken) {
      if (process.env.NODE_ENV === 'production') {
        this.logger.warn(
          'Cloudflare cache tag purge requested in production without CLOUDFLARE_ZONE_ID/CLOUDFLARE_API_TOKEN; failing closed.',
        );
        return false;
      }
      this.logger.debug(
        `[Local/Dev Mode] Simulated Cloudflare Edge Cache purge for tags: [${tags.join(', ')}]`,
      );
      return true;
    }

    try {
      const url = `https://api.cloudflare.com/client/v4/zones/${this.zoneId}/purge_cache`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ tags }),
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        const errorText = await response.text();
        this.logger.warn(`Cloudflare tag purge failed (${response.status}): ${errorText}`);
        return false;
      }

      this.logger.log(` Successfully purged Cloudflare Edge Cache for tags: [${tags.join(', ')}]`);
      return true;
    } catch (err: any) {
      this.logger.error(`Error requesting Cloudflare cache purge: ${err?.message || err}`);
      return false;
    }
  }

  /**
   * Purge Cloudflare Edge Cache by specific URLs
   */
  async purgeUrls(urls: string[]): Promise<boolean> {
    if (!this.zoneId || !this.apiToken) {
      if (process.env.NODE_ENV === 'production') {
        this.logger.warn(
          'Cloudflare cache URL purge requested in production without CLOUDFLARE_ZONE_ID/CLOUDFLARE_API_TOKEN; failing closed.',
        );
        return false;
      }
      this.logger.debug(
        `[Local/Dev Mode] Simulated Cloudflare Edge Cache purge for URLs: [${urls.join(', ')}]`,
      );
      return true;
    }

    try {
      const url = `https://api.cloudflare.com/client/v4/zones/${this.zoneId}/purge_cache`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ files: urls }),
        signal: AbortSignal.timeout(8000),
      });

      return response.ok;
    } catch (err: any) {
      this.logger.error(`Error requesting Cloudflare URL purge: ${err?.message || err}`);
      return false;
    }
  }
}
