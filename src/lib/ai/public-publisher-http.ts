import { lookup } from 'node:dns/promises';
import type { IncomingMessage } from 'node:http';
import { request } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { normalizePublisherDomain } from '@/lib/source-policy';

const blocked = new BlockList();
const specialIpv4 = [
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
    ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
    ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
    ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const;
for (const [address, prefix] of specialIpv4) blocked.addSubnet(address, prefix, 'ipv4');
for (const [address, prefix] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) {
    blocked.addSubnet(address, prefix, 'ipv6');
}
const globalIpv6 = new BlockList();
globalIpv6.addSubnet('2000::', 3, 'ipv6');

export function isPublicHttpsUrl(url: URL): boolean {
    const host = url.hostname.replace(/\.$/, '');
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
        Boolean(normalizePublisherDomain(host)) && !isIP(host) &&
        !/\.(?:local|localhost|internal|invalid|onion|test|home\.arpa)$/.test(host);
}

const lookupPublicAddress: LookupFunction = (hostname, options, callback) => {
    void lookup(hostname, { all: true }).then(addresses => {
        const allowed = addresses.length > 0 && addresses.every(({ address, family }) => {
            if (family === 4) return !blocked.check(address, 'ipv4');
            return family === 6 && globalIpv6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
        });
        if (!allowed) {
            callback(new Error('Publisher hostname must resolve to public addresses.'), '', 0);
            return;
        }
        // The socket uses this checked answer directly while TLS verifies the publisher hostname.
        if (options.all) {
            callback(null, addresses);
            return;
        }
        const selected = addresses.find(address => address.family === 4) ?? addresses[0];
        callback(null, selected.address, selected.family);
    }, error => callback(error, '', 0));
};

type PublisherResponse = { html: string } | { redirect: string } | null;
const maxHtmlBytes = 768 * 1024;

async function readResponse(response: IncomingMessage): Promise<PublisherResponse> {
    const status = response.statusCode || 0;
    if (status >= 300 && status < 400) {
        response.destroy();
        return response.headers.location ? { redirect: response.headers.location } : null;
    }
    const type = response.headers['content-type'] || '';
    const encoding = response.headers['content-encoding'] || 'identity';
    if (status < 200 || status >= 300 || !/^(?:text\/html|application\/xhtml\+xml)\b/i.test(type) || encoding !== 'identity') {
        response.destroy();
        return null;
    }

    const decoder = new TextDecoder();
    let html = '';
    let bytes = 0;
    for await (const chunk of response as AsyncIterable<Buffer>) {
        const part = chunk.subarray(0, maxHtmlBytes - bytes);
        bytes += part.length;
        html += decoder.decode(part, { stream: true });
        if (bytes >= maxHtmlBytes) break;
    }
    return { html: html + decoder.decode() };
}

export async function requestPublisherPage(url: URL, signal: AbortSignal): Promise<PublisherResponse> {
    if (!isPublicHttpsUrl(url)) return null;
    return new Promise((resolve, reject) => {
        const outgoing = request(url, {
            signal,
            agent: false,
            lookup: lookupPublicAddress,
            headers: {
                Accept: 'text/html, application/xhtml+xml',
                'Accept-Encoding': 'identity',
                'User-Agent': 'Mozilla/5.0 (compatible; BelgaumToday/1.0)',
            },
        }, response => { void readResponse(response).then(resolve, reject); });
        outgoing.once('error', reject);
        outgoing.end();
    });
}
