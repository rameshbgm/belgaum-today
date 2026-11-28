import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Readable } from 'node:stream';
import test from 'node:test';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const now = new Date('2026-11-28T07:00:00Z');
const publishedAt = '2026-11-28T08:25:03+05:30';
const source = 'https://www.researchwire.example/technology/ai-research';
const image = 'https://images.researchwire.example/research.jpg';
const sourcePolicy = load('../src/lib/source-policy.ts');
const utils = load('../src/lib/utils.ts');
const topics = load('../src/lib/ai-news-topics.ts');
const publicHttp = load('../src/lib/ai/public-publisher-http.ts', { '@/lib/source-policy': sourcePolicy });

function load(path, dependencies = {}, fetcher) {
    const code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const loadedModule = { exports: {} };
    new Function('require', 'module', 'exports', 'fetch', code)(
        name => Object.hasOwn(dependencies, name) ? dependencies[name] : require(name),
        loadedModule, loadedModule.exports, fetcher,
    );
    return loadedModule.exports;
}

function articlePage(fields = {}, metadata = '') {
    return `<html><head>${metadata}<script type="application/ld+json">${JSON.stringify({
        '@graph': [{
            '@type': 'NewsArticle',
            headline: 'New AI &amp; robotics research',
            description: 'A description published by the newsroom.',
            datePublished: publishedAt,
            image: [image],
            publisher: { '@type': 'Organization', name: 'Research Wire' },
            ...fields,
        }],
    })}</script></head></html>`;
}

function publisher(requestPublisherPage) {
    return load('../src/lib/ai/publisher-article.ts', {
        '@/lib/source-policy': sourcePolicy,
        '@/lib/utils': utils,
        './public-publisher-http': requestPublisherPage ? { ...publicHttp, requestPublisherPage } : publicHttp,
    });
}

function searchResponse(...urls) {
    return Response.json({ status: 'completed', output: [
        { type: 'web_search_call' },
        { type: 'message', content: [{ annotations: urls.map(url => ({ type: 'url_citation', url })) }] },
    ] });
}

function discovery(fetcher, execute, requestPublisherPage, assertPreviewWritable = () => {}) {
    return load('../src/lib/scheduler/ai-news-discovery.ts', {
        '@/lib/ai/config': { config: { isValid: true, apiKey: 'test-key' } },
        '@/lib/ai/publisher-article': publisher(requestPublisherPage),
        '@/lib/ai-news-topics': topics,
        '@/lib/db': { execute },
        '@/lib/preview': { assertPreviewWritable },
        '@/lib/utils': utils,
    }, fetcher);
}

test('publisher attribution comes from the cited page and timestamps are checked independently', () => {
    const { parsePublisherArticle } = publisher();
    const url = new URL(source);
    const article = parsePublisherArticle(articlePage({}, '<meta property="og:url" content="https://www.theguardian.com/other">'), url, now);
    assert.deepEqual(article, {
        title: 'New AI & robotics research',
        description: 'A description published by the newsroom.',
        image,
        date: new Date('2026-11-28T02:55:03Z'),
        url: source,
        domain: 'researchwire.example',
        publisher: 'Research Wire',
    });
    const nowNearInvalidDate = new Date('2026-03-02T16:00:00Z');
    assert.equal(parsePublisherArticle(articlePage({ datePublished: '2026-02-30' }), url, nowNearInvalidDate), null);
    assert.equal(parsePublisherArticle(articlePage({ datePublished: '2026-11-28T05:30:00' }), url, now), null);
    assert.equal(parsePublisherArticle(articlePage({ datePublished: '2026-11-25T08:00:00Z' }), url, now), null);
    const fallback = parsePublisherArticle(articlePage({ datePublished: 'invalid', image: 'https://127.0.0.1/internal.png' },
        `<meta property="article:published_time" content="${publishedAt}">`), url, now);
    assert.equal(fallback.date.toISOString(), '2026-11-28T02:55:03.000Z');
    assert.equal(fallback.image, null);
    const noPublisher = parsePublisherArticle(articlePage({ publisher: null }, '<meta property="og:site_name" content="The Research Wire">'), url, now);
    assert.equal(noPublisher.publisher, 'The Research Wire');
    assert.equal(parsePublisherArticle(articlePage({ publisher: null }), url, now).publisher, 'researchwire.example');
});

test('search requests public web results and rejects local or invalid citation and redirect URLs', async () => {
    const requests = [];
    const service = discovery(async (url, options) => {
        assert.equal(url, 'https://api.openai.com/v1/responses');
        const request = JSON.parse(options.body);
        assert.equal(request.tool_choice, 'required');
        assert.deepEqual(request.tools, [{ type: 'web_search', external_web_access: true }]);
        return searchResponse(`${source}?utm_source=test#headline`, source,
            'https://www.researchwire.example/', 'http://www.researchwire.example/technology/ai',
            'https://127.0.0.1/ai', 'https://[::ffff:127.0.0.1]/ai', 'https://portal.internal/article');
    }, () => assert.fail('A redirected report reached storage.'), async url => {
        requests.push(url.href);
        return { redirect: 'https://169.254.169.254/article' };
    });

    const result = await service.runAiNewsDiscovery(false, now);
    assert.deepEqual(result, { citations: 1, verified: 0, saved: 0, status: 'draft' });
    assert.deepEqual(requests, [source]);
});

test('discovery saves a new publisher reached by a public redirect as an idempotent AI article', async () => {
    const rows = new Map();
    const publisherHeadline = '新一代人工智能模型发布';
    const service = discovery(async () => searchResponse(
        'https://newspointer.example/story', 'https://www.researchwire.example/technology/older-report',
    ), (sql, params) => {
        assert.match(sql, /'ai'.*'openai_web'/s);
        assert.match(sql, /WHERE NOT EXISTS \(SELECT 1 FROM articles WHERE source_url = \? OR slug = \?\)/);
        const key = params[6];
        if (rows.has(key)) return 0;
        rows.set(key, params);
        return 1;
    }, async url => {
        if (url.hostname === 'newspointer.example') return { redirect: source };
        return { html: articlePage(url.href.endsWith('older-report') ? { datePublished: '2026-11-20' } : { headline: publisherHeadline }) };
    });

    assert.deepEqual(await service.runAiNewsDiscovery(false, now), { citations: 2, verified: 1, saved: 1, status: 'draft' });
    assert.deepEqual(await service.runAiNewsDiscovery(true, now), { citations: 2, verified: 1, saved: 0, status: 'published' });
    const saved = rows.get(source);
    assert.equal(saved[0], publisherHeadline);
    assert.deepEqual(saved.slice(2, 10), [
        'A description published by the newsroom.', 'A description published by the newsroom.',
        image, 'Research Wire', source, 'researchwire.example', 'draft', true,
    ]);
    assert.equal(saved[11].toISOString(), '2026-11-28T02:55:03.000Z');
    assert.equal(saved[13], saved[1]);
});

test('AI topic checks recognize news in several scripts without accepting unrelated local headlines', () => {
    for (const headline of [
        'ＡＩ chip maker expands production',
        'انطلاق مؤتمر الذكاء الاصطناعي',
        'कृत्रिम बुद्धिमत्ता पर नई नीति',
        'एआई शोध पर नई रिपोर्ट',
        'ಕೃತಕ ಬುದ್ಧಿಮತ್ತೆಯ ಕುರಿತ ಹೊಸ ಸಂಶೋಧನೆ',
        '生成式人工智慧的政策變化',
        '인공지능 연구 정책 발표',
        'Новые модели искусственного интеллекта',
    ]) assert.equal(topics.isAiNews(headline), true, headline);
    assert.equal(topics.isAiNews('新一代公共交通线路开通', '本地公交公布新的路线'), false);
});

test('provider authentication failure and read-only mode stop before storage', async () => {
    const rejectWrite = () => assert.fail('A failed discovery reached storage.');
    const rejected = discovery(async () => new Response('Provider details', { status: 401 }), rejectWrite);
    await assert.rejects(rejected.runAiNewsDiscovery(false, now), /OpenAI rejected the configured API key/);
    const readOnly = discovery(() => assert.fail('Preview sent an OpenAI request.'), rejectWrite, undefined, () => {
        throw new Error('Read-only preview');
    });
    await assert.rejects(readOnly.runAiNewsDiscovery(false, now), /Read-only preview/);
});

test('publisher transport passes the checked DNS answer to the socket and refuses private resolutions', async () => {
    const signal = new AbortController().signal;
    const publicAddress = { address: '8.8.8.8', family: 4 };
    const attempts = [];
    let addresses = [publicAddress];
    const transport = load('../src/lib/ai/public-publisher-http.ts', {
        '@/lib/source-policy': sourcePolicy,
        'node:dns/promises': { lookup: async () => addresses },
        'node:https': { request(url, options, receive) {
            assert.equal(options.agent, false);
            const outgoing = new EventEmitter();
            outgoing.end = () => options.lookup(url.hostname, { all: true }, (error, addresses) => {
                if (error) {
                    outgoing.emit('error', error);
                    return;
                }
                attempts.push(...addresses);
                const response = Readable.from([Buffer.from(articlePage())]);
                response.statusCode = 200;
                response.headers = { 'content-type': 'text/html' };
                receive(response);
            });
            return outgoing;
        } },
    });

    assert.match((await transport.requestPublisherPage(new URL(source), signal)).html, /Research Wire/);
    for (const address of [
        { address: '192.168.1.5', family: 4 }, { address: '100.100.100.100', family: 4 },
        { address: 'fd00::1', family: 6 }, { address: '::ffff:127.0.0.1', family: 6 },
    ]) {
        addresses = [publicAddress, address];
        await assert.rejects(transport.requestPublisherPage(new URL(source), signal), /public addresses/);
    }
    assert.deepEqual(attempts, [publicAddress]);
});
