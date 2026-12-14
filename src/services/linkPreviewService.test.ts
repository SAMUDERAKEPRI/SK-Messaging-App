import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildFallbackLinkPreview,
  clearLinkPreviewMemoryCacheForTesting,
  extractWordPressSlug,
  extractYouTubeVideoId,
  getCachedLinkPreview,
  isSamuderaKepriHostname,
  normalizePreviewUrlKey,
  parseMicrolinkPreview,
  parseNoembedPreview,
  parseOpenGraphFromHtml,
  parseWordPressPostPreview,
  resolveLinkPreview,
} from './linkPreviewService';

test('normalizePreviewUrlKey memblokir host lokal/privat dan skema non-http', () => {
  assert.equal(normalizePreviewUrlKey('javascript:alert(1)'), null);
  assert.equal(normalizePreviewUrlKey('http://localhost:3000/test'), null);
  assert.equal(normalizePreviewUrlKey('http://192.168.1.1/admin'), null);
  assert.equal(
    normalizePreviewUrlKey('https://samuderakepri.co.id/berita-kepri/#bagian'),
    'https://samuderakepri.co.id/berita-kepri/'
  );
});

test('isSamuderaKepriHostname & extractWordPressSlug mengenali artikel samuderakepri', () => {
  assert.equal(isSamuderaKepriHostname('samuderakepri.co.id'), true);
  assert.equal(isSamuderaKepriHostname('www.samuderakepri.net'), true);
  assert.equal(isSamuderaKepriHostname('example.com'), false);

  assert.equal(
    extractWordPressSlug(
      new URL('https://samuderakepri.co.id/2026/05/pemerintah-kepri-luncurkan-layanan-digital/')
    ),
    'pemerintah-kepri-luncurkan-layanan-digital'
  );
  assert.equal(extractWordPressSlug(new URL('https://samuderakepri.co.id/')), null);
  assert.equal(
    extractWordPressSlug(new URL('https://samuderakepri.co.id/category/berita/')),
    null
  );
});

test('parseWordPressPostPreview mengekstrak judul, ringkasan, dan featured_media', () => {
  const payload = [
    {
      title: { rendered: 'Pelabuhan Batam &#8211; Arus Penumpang Meningkat' },
      excerpt: {
        rendered: '<p>Aktivitas penyeberangan laut di <strong>Kepri</strong> ramai lancar [&hellip;]</p>',
      },
      _embedded: {
        'wp:featuredmedia': [
          {
            source_url: 'https://samuderakepri.co.id/wp-content/uploads/2026/05/pelabuhan.jpg',
            media_details: {
              sizes: {
                large: {
                  source_url: 'https://samuderakepri.co.id/wp-content/uploads/2026/05/pelabuhan-1024x576.jpg',
                },
              },
            },
          },
        ],
      },
    },
  ];

  const preview = parseWordPressPostPreview(
    payload,
    'https://samuderakepri.co.id/pelabuhan-batam-arus-penumpang-meningkat/'
  );
  assert.ok(preview);
  assert.equal(preview.title, 'Pelabuhan Batam – Arus Penumpang Meningkat');
  assert.equal(preview.description, 'Aktivitas penyeberangan laut di Kepri ramai lancar …');
  assert.equal(
    preview.imageUrl,
    'https://samuderakepri.co.id/wp-content/uploads/2026/05/pelabuhan-1024x576.jpg'
  );
  assert.equal(preview.siteName, 'Samudera Kepri');
  assert.equal(preview.status, 'ready');
});

test('parseOpenGraphFromHtml mem-parsing tag og/twitter dan mengubah URL gambar relatif', () => {
  const html = `
    <!doctype html>
    <html>
      <head>
        <title>Judul Cadangan</title>
        <meta content="Berita Laut &amp; Pesisir" property="og:title" />
        <meta name="twitter:description" content="Ringkasan singkat berita maritim." />
        <meta property="og:image" content="/assets/images/kapal.jpg" />
        <meta property="og:site_name" content="Portal Maritim" />
      </head>
      <body>Isi halaman</body>
    </html>
  `;

  const preview = parseOpenGraphFromHtml(html, 'https://example.org/artikel/maritim');
  assert.ok(preview);
  assert.equal(preview.title, 'Berita Laut & Pesisir');
  assert.equal(preview.description, 'Ringkasan singkat berita maritim.');
  assert.equal(preview.imageUrl, 'https://example.org/assets/images/kapal.jpg');
  assert.equal(preview.siteName, 'Portal Maritim');
  assert.equal(preview.status, 'ready');
});

test('extractYouTubeVideoId & parseNoembedPreview membaca metadata YouTube', () => {
  assert.equal(
    extractYouTubeVideoId(new URL('https://www.youtube.com/watch?v=dQw4w9WgXcQ')),
    'dQw4w9WgXcQ'
  );
  assert.equal(
    extractYouTubeVideoId(new URL('https://youtu.be/dQw4w9WgXcQ?si=abc')),
    'dQw4w9WgXcQ'
  );

  const preview = parseNoembedPreview(
    {
      title: 'Video Liputan Khusus Kepri',
      author_name: 'Samudera Kepri TV',
      provider_name: 'YouTube',
      thumbnail_url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    },
    'https://youtu.be/dQw4w9WgXcQ'
  );
  assert.ok(preview);
  assert.equal(preview.title, 'Video Liputan Khusus Kepri');
  assert.equal(preview.description, 'Samudera Kepri TV · YouTube');
  assert.equal(preview.imageUrl, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  assert.equal(preview.status, 'ready');
});

test('parseMicrolinkPreview mengabaikan favicon .ico dan memakai data.image.url', () => {
  const preview = parseMicrolinkPreview(
    {
      status: 'success',
      data: {
        title: 'Artikel Teknologi Terkini',
        description: 'Ulasan perkembangan komunikasi modern.',
        publisher: 'Tech Portal',
        image: { url: 'https://cdn.example.com/hero.webp' },
        logo: { url: 'https://cdn.example.com/favicon.ico' },
      },
    },
    'https://example.com/artikel-tekno'
  );
  assert.ok(preview);
  assert.equal(preview.imageUrl, 'https://cdn.example.com/hero.webp');
  assert.equal(preview.siteName, 'Tech Portal');
  assert.equal(preview.status, 'ready');
});

test('resolveLinkPreview memprioritaskan WP API untuk samuderakepri lalu Microlink & cache', async () => {
  clearLinkPreviewMemoryCacheForTesting();
  const originalFetch = globalThis.fetch;
  const calledUrls: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calledUrls.push(url);
    if (url.includes('/wp-json/wp/v2/posts')) {
      return new Response(
        JSON.stringify([
          {
            title: { rendered: 'Berita Utama Tanjungpinang' },
            excerpt: { rendered: '<p>Cuplikan berita Tanjungpinang.</p>' },
            _embedded: {
              'wp:featuredmedia': [
                {
                  source_url: 'https://samuderakepri.co.id/wp-content/uploads/tanjungpinang.jpg',
                },
              ],
            },
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({
        status: 'success',
        data: {
          title: 'Halaman Publik Microlink',
          description: 'Ringkasan dari Microlink.',
          publisher: 'Contoh Web',
          image: { url: 'https://contoh.id/cover.jpg' },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const wpUrl = 'https://samuderakepri.co.id/berita-utama-tanjungpinang/';
    const wpResult = await resolveLinkPreview(wpUrl);
    assert.ok(wpResult);
    assert.equal(wpResult.status, 'ready');
    assert.equal(wpResult.title, 'Berita Utama Tanjungpinang');
    assert.equal(
      wpResult.imageUrl,
      'https://samuderakepri.co.id/wp-content/uploads/tanjungpinang.jpg'
    );
    assert.equal(getCachedLinkPreview(wpUrl)?.title, 'Berita Utama Tanjungpinang');
    assert.ok(calledUrls.some((u) => u.includes('/wp-json/wp/v2/posts')));

    const webUrl = 'https://contoh.id/artikel';
    const webResult = await resolveLinkPreview(webUrl);
    assert.ok(webResult);
    assert.equal(webResult.status, 'ready');
    assert.equal(webResult.title, 'Halaman Publik Microlink');
    assert.equal(webResult.imageUrl, 'https://contoh.id/cover.jpg');
    assert.ok(calledUrls.some((u) => u.startsWith('https://api.microlink.io/?url=')));

    const fallbackOnly = buildFallbackLinkPreview('https://contoh.id/kabar-harian-kepri');
    assert.ok(fallbackOnly);
    assert.equal(fallbackOnly.status, 'fallback');
    assert.equal(fallbackOnly.title, 'Kabar Harian Kepri');
  } finally {
    globalThis.fetch = originalFetch;
    clearLinkPreviewMemoryCacheForTesting();
  }
});
