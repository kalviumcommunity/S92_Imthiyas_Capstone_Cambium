import { BadRequestException } from '@nestjs/common';
import * as dns from 'dns/promises';
import * as net from 'net';

const PRIVATE_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.goog',
  '169.254.169.254',
]);

export type SafeUrlLookupFn = (hostname: string) => Promise<Array<{ address: string }>>;

function isPrivateIpv4(clean: string): boolean {
  const octets = clean.split('.').map(Number);
  if (
    octets.length !== 4 ||
    octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)
  ) {
    return true;
  }
  const [a, b] = octets;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 0) return true; // 192.0.0.0/24 & 192.0.2.0/24
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
  if (a >= 224) return true; // multicast / reserved
  return false;
}

/**
 * Checks whether an IPv4 or IPv6 address belongs to loopback, link-local,
 * cloud metadata, multicast, NAT64, IPv4-mapped private ranges, or RFC1918/RFC4193 private space.
 */
export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = String(ip || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .split('%')[0];
  const version = net.isIP(clean);
  if (!version) return true;

  if (version === 4) {
    return isPrivateIpv4(clean);
  }

  // IPv6 checks
  if (clean === '::1' || clean === '::') return true;

  // IPv4-mapped IPv6 dotted form: ::ffff:127.0.0.1
  const dottedMatch = clean.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (dottedMatch) {
    return isPrivateIpv4(dottedMatch[1]);
  }

  // IPv4-mapped IPv6 hex form: ::ffff:7f00:1 or 0:0:0:0:0:ffff:7f00:1
  const hexMatch = clean.match(/^(?:::ffff:|0:0:0:0:0:ffff:)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hexMatch) {
    const hi = parseInt(hexMatch[1], 16);
    const lo = parseInt(hexMatch[2], 16);
    const v4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
    return isPrivateIpv4(v4);
  }

  // NAT64 well-known prefix (64:ff9b::/96) and local-use translation (64:ff9b:1::/48)
  if (/^(?:0{0,3})64:(?:0{0,3})ff9b:/.test(clean)) return true;

  if (/^(fc|fd)[0-9a-f]{0,2}:/.test(clean)) return true; // fc00::/7 ULA
  if (/^fe[89ab][0-9a-f]?:/.test(clean)) return true; // fe80::/10 link-local
  if (/^ff[0-9a-f]{0,2}:/.test(clean)) return true; // ff00::/8 multicast
  return false;
}

/**
 * Normalizes a hostname for SSRF comparison (strips brackets and trailing DNS dot).
 */
export function normalizeHostnameForSsrf(rawHostname: string): string {
  return String(rawHostname || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.+$/, '');
}

/**
 * Returns true if the hostname is a known local, loopback, or cloud metadata name.
 */
export function isBlockedInternalHostname(rawHostname: string): boolean {
  const hostname = normalizeHostnameForSsrf(rawHostname);
  return (
    !hostname ||
    PRIVATE_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  );
}

/**
 * Validates that an external URL is strictly HTTP(S), not targeting private/internal/metadata/NAT64
 * network space, and resolves DNS to public IP addresses before outbound fetch.
 */
export async function validateSafeExternalUrl(
  rawUrl: string,
  options: { allowHttp?: boolean; resolveDns?: boolean; lookup?: SafeUrlLookupFn } = {},
): Promise<URL> {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.length > 2048) {
    throw new BadRequestException('Invalid external URL');
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new BadRequestException('Malformed external URL');
  }

  const allowedProtocols = options.allowHttp ? ['https:', 'http:'] : ['https:'];
  if (!allowedProtocols.includes(parsed.protocol)) {
    throw new BadRequestException(`Disallowed URL protocol: ${parsed.protocol}`);
  }

  if (parsed.username || parsed.password) {
    throw new BadRequestException('Embedded URL credentials are not permitted');
  }

  const hostname = normalizeHostnameForSsrf(parsed.hostname);
  if (isBlockedInternalHostname(hostname)) {
    throw new BadRequestException('Blocked internal or reserved hostname target (SSRF protection)');
  }

  if (net.isIP(hostname) && isPrivateOrReservedIp(hostname)) {
    throw new BadRequestException('Blocked private/loopback/metadata IP target (SSRF protection)');
  }

  if (options.resolveDns !== false) {
    const lookupFn: SafeUrlLookupFn =
      options.lookup ?? ((host) => dns.lookup(host, { all: true }));
    try {
      const addresses = await lookupFn(hostname);
      if (!addresses || addresses.length === 0) {
        throw new BadRequestException('Target hostname could not be resolved safely');
      }
      for (const addr of addresses) {
        if (isPrivateOrReservedIp(addr.address)) {
          throw new BadRequestException(
            'Resolved destination IP lies in blocked private/metadata range (SSRF protection)',
          );
        }
      }
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      throw new BadRequestException('Unable to safely verify destination DNS resolution');
    }
  }

  return parsed;
}
