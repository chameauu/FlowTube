'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const core = require('../../feed-core.js');

function makeLockup({
  id = 'dQw4w9WgXcQ',
  title = 'A native card title',
  channel = 'A Channel',
  stats = ['1.2M views', '2d ago'],
  duration = '3:33',
  progress,
  thumbnails = [{ url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, width: 336, height: 188 }],
} = {}) {
  const overlays = [];
  if (typeof progress === 'number') {
    overlays.push({
      thumbnailBottomOverlayViewModel: {
        progressBar: {
          thumbnailOverlayProgressBarViewModel: { startPercent: progress },
        },
      },
    });
  }
  if (duration) {
    overlays.push({
      thumbnailBottomOverlayViewModel: {
        badges: [
          {
            thumbnailBadgeViewModel: {
              text: duration,
              badgeStyle: 'THUMBNAIL_OVERLAY_BADGE_STYLE_DEFAULT',
            },
          },
        ],
      },
    });
  }

  return {
    lockupViewModel: {
      contentImage: {
        thumbnailViewModel: {
          image: { sources: thumbnails },
          overlays,
        },
      },
      metadata: {
        lockupMetadataViewModel: {
          title: { content: title },
          metadata: {
            contentMetadataViewModel: {
              metadataRows: [
                { metadataParts: [{ text: { content: channel } }] },
                { metadataParts: stats.map((text) => ({ text: { content: text } })) },
              ],
              delimiter: ' ',
            },
          },
        },
      },
      contentId: id,
      contentType: 'LOCKUP_CONTENT_TYPE_VIDEO',
      rendererContext: {
        accessibilityContext: { label: title },
        commandContext: {
          onTap: {
            innertubeCommand: {
              commandMetadata: {
                webCommandMetadata: {
                  url: `/watch?v=${id}`,
                  webPageType: 'WEB_PAGE_TYPE_WATCH',
                  rootVe: 3832,
                },
              },
              watchEndpoint: { videoId: id },
            },
          },
        },
      },
    },
  };
}

function makePlaylistVideo({
  videoId = 'legacy12345',
  title = 'Legacy title',
  channel = 'Old Channel',
  views = '12K views',
  age = '3y ago',
  length = '10:01',
  progress = 35,
} = {}) {
  return {
    playlistVideoRenderer: {
      videoId,
      title: { runs: [{ text: title }] },
      thumbnail: {
        thumbnails: [
          {
            url: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            width: 168,
            height: 94,
          },
        ],
      },
      lengthText: { simpleText: length },
      shortBylineText: { runs: [{ text: channel }] },
      videoInfo: { runs: [{ text: views }] },
      publishedTimeText: { simpleText: age },
      thumbnailOverlays: [
        {
          thumbnailOverlayResumePlaybackRenderer: {
            percentDurationWatched: progress,
          },
        },
      ],
    },
  };
}

test('extracts current lockup playlist response and its playlist continuation token', () => {
  const first = makeLockup({
    id: 'aaaaaaaaaaa',
    title: 'First Watch Later video',
    channel: 'Channel One',
    stats: ['1.2M views', '2d ago'],
    duration: '4:13',
    progress: 42,
  });
  const second = makeLockup({
    id: 'bbbbbbbbbbb',
    title: 'Second Watch Later video',
    channel: 'Channel Two',
    stats: ['10K views', '5h ago'],
    duration: '12:00',
  });
  const response = {
    contents: {
      twoColumnBrowseResultsRenderer: {
        tabs: [
          {
            tabRenderer: {
              content: {
                sectionListRenderer: {
                  contents: [
                    {
                      itemSectionRenderer: {
                        contents: [
                          first,
                          second,
                          {
                            continuationItemViewModel: {
                              continuationCommand: {
                                innertubeCommand: {
                                  continuationCommand: { token: 'playlist-continuation' },
                                },
                              },
                            },
                          },
                        ],
                      },
                    },
                    {
                      continuationItemViewModel: {
                        continuationCommand: {
                          innertubeCommand: {
                            continuationCommand: { token: 'other-section-continuation' },
                          },
                        },
                      },
                    },
                  ],
                },
              },
            },
          },
        ],
      },
    },
  };

  const page = core.extractWatchLaterPage(response);

  assert.equal(page.error, false);
  assert.equal(page.continuation, 'playlist-continuation');
  assert.equal(page.videos.length, 2);
  assert.deepEqual(page.videos[0], {
    id: 'aaaaaaaaaaa',
    title: 'First Watch Later video',
    thumbnails: [
      { url: 'https://i.ytimg.com/vi/aaaaaaaaaaa/hqdefault.jpg', width: 336, height: 188 },
    ],
    durationText: '4:13',
    channelName: 'Channel One',
    statsParts: ['1.2M views', '2d ago'],
    progressPercent: 42,
  });
  assert.equal(page.videos[1].durationText, '12:00');
  assert.equal(page.videos[1].progressPercent, null);
});

test('extracts legacy playlistVideoRenderer items and continuationItemRenderer token', () => {
  const response = {
    contents: {
      twoColumnBrowseResultsRenderer: {
        tabs: [
          {
            tabRenderer: {
              content: {
                sectionListRenderer: {
                  contents: [
                    {
                      playlistVideoListRenderer: {
                        contents: [
                          makePlaylistVideo(),
                          {
                            continuationItemRenderer: {
                              continuationEndpoint: {
                                continuationCommand: { token: 'legacy-continuation' },
                              },
                            },
                          },
                        ],
                      },
                    },
                  ],
                },
              },
            },
          },
        ],
      },
    },
  };

  const page = core.extractWatchLaterPage(response);

  assert.equal(page.error, false);
  assert.equal(page.continuation, 'legacy-continuation');
  assert.equal(page.videos.length, 1);
  assert.deepEqual(page.videos[0], {
    id: 'legacy12345',
    title: 'Legacy title',
    thumbnails: [
      { url: 'https://i.ytimg.com/vi/legacy12345/hqdefault.jpg', width: 168, height: 94 },
    ],
    durationText: '10:01',
    channelName: 'Old Channel',
    statsParts: ['12K views', '3y ago'],
    progressPercent: 35,
  });
});

test('extracts continuation response from appendContinuationItemsAction', () => {
  const response = {
    onResponseReceivedActions: [
      {
        appendContinuationItemsAction: {
          targetId: 'WL',
          continuationItems: [
            makeLockup({ id: 'ccccccccccc', title: 'Page two video' }),
            makeLockup({ id: 'ddddddddddd', title: 'Another page two video' }),
            {
              continuationItemViewModel: {
                continuationCommand: {
                  innertubeCommand: {
                    continuationCommand: { token: 'page-three-token' },
                  },
                },
              },
            },
          ],
        },
      },
    ],
  };

  const page = core.extractWatchLaterPage(response);

  assert.equal(page.error, false);
  assert.equal(page.continuation, 'page-three-token');
  assert.deepEqual(
    page.videos.map((video) => video.id),
    ['ccccccccccc', 'ddddddddddd'],
  );
});

test('detects YouTube error alerts and ignores incomplete items', () => {
  const errorPage = core.extractWatchLaterPage({
    alerts: [{ alertRenderer: { type: 'ERROR', text: { simpleText: 'The playlist does not exist.' } } }],
  });
  assert.equal(errorPage.error, true);
  assert.deepEqual(errorPage.videos, []);
  assert.equal(errorPage.continuation, null);

  const invalidPage = core.extractWatchLaterPage({
    contents: {
      twoColumnBrowseResultsRenderer: {
        tabs: [
          {
            tabRenderer: {
              content: {
                sectionListRenderer: {
                  contents: [
                    {
                      itemSectionRenderer: {
                        contents: [
                          { lockupViewModel: { contentId: 'not-an-id', contentType: 'LOCKUP_CONTENT_TYPE_VIDEO' } },
                          { playlistVideoRenderer: { videoId: 'short' } },
                          makeLockup({ id: 'eeeeeeeeeee', title: 'Valid video' }),
                        ],
                      },
                    },
                  ],
                },
              },
            },
          },
        ],
      },
    },
  });
  assert.equal(invalidPage.error, false);
  assert.deepEqual(
    invalidPage.videos.map((video) => video.id),
    ['eeeeeeeeeee'],
  );
});

test('returns an empty non-error page for a response with no videos', () => {
  const page = core.extractWatchLaterPage({ contents: {} });
  assert.deepEqual(page, { videos: [], continuation: null, error: false });
});

test('mergeVideos keeps first occurrence order and appends new videos across pages', () => {
  const first = [
    { id: 'aaaaaaaaaaa', title: 'One' },
    { id: 'bbbbbbbbbbb', title: 'Two' },
  ];
  const second = [
    { id: 'bbbbbbbbbbb', title: 'Two again' },
    { id: 'ccccccccccc', title: 'Three' },
  ];

  const merged = core.mergeVideos(first, second);

  assert.deepEqual(
    merged.map((video) => video.id),
    ['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc'],
  );
  assert.equal(merged[1].title, 'Two');
  assert.equal(first.length, 2);
});

test('buildFeedItems builds native richItemRenderer lockup cards from videos', () => {
  const video = {
    id: 'dQw4w9WgXcQ',
    title: 'Never Gonna Give You Up',
    thumbnails: [
      { url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg', width: 336, height: 188 },
    ],
    durationText: '3:33',
    channelName: 'Rick Astley',
    statsParts: ['1.5B views', '15y ago'],
    progressPercent: 25,
  };

  const items = core.buildFeedItems([video]);
  assert.equal(items.length, 1);
  const lockup = items[0].richItemRenderer.content.lockupViewModel;

  assert.equal(lockup.contentId, 'dQw4w9WgXcQ');
  assert.equal(lockup.contentType, 'LOCKUP_CONTENT_TYPE_VIDEO');
  assert.deepEqual(lockup.contentImage.thumbnailViewModel.image.sources, video.thumbnails);

  const overlays = lockup.contentImage.thumbnailViewModel.overlays;
  assert.deepEqual(
    overlays.find((overlay) => overlay.thumbnailBottomOverlayViewModel.progressBar)
      .thumbnailBottomOverlayViewModel.progressBar.thumbnailOverlayProgressBarViewModel,
    { startPercent: 25 },
  );
  const badge = overlays
    .flatMap((overlay) => overlay.thumbnailBottomOverlayViewModel.badges || [])
    .map((entry) => entry.thumbnailBadgeViewModel)[0];
  assert.equal(badge.text, '3:33');
  assert.equal(badge.badgeStyle, 'THUMBNAIL_OVERLAY_BADGE_STYLE_DEFAULT');

  const metadata = lockup.metadata.lockupMetadataViewModel;
  assert.equal(metadata.title.content, 'Never Gonna Give You Up');
  const rows = metadata.metadata.contentMetadataViewModel.metadataRows;
  assert.deepEqual(rows[0].metadataParts.map((part) => part.text.content), ['Rick Astley']);
  assert.deepEqual(
    rows[1].metadataParts.map((part) => part.text.content),
    ['1.5B views', '15y ago'],
  );

  const onTap =
    lockup.rendererContext.commandContext.onTap.innertubeCommand;
  assert.equal(onTap.watchEndpoint.videoId, 'dQw4w9WgXcQ');
  assert.deepEqual(onTap.commandMetadata.webCommandMetadata, {
    url: '/watch?v=dQw4w9WgXcQ',
    webPageType: 'WEB_PAGE_TYPE_WATCH',
    rootVe: 3832,
  });
  assert.match(lockup.rendererContext.accessibilityContext.label, /Never Gonna Give You Up/);
});

test('buildFeedItems keeps progress and duration in one bottom overlay and omits empty overlays', () => {
  const withProgress = core.buildFeedItems([
    {
      id: 'dQw4w9WgXcQ',
      title: 'Never Gonna Give You Up',
      thumbnails: [],
      durationText: '3:33',
      channelName: 'Rick Astley',
      statsParts: [],
      progressPercent: 25,
    },
  ]);
  const overlays = withProgress[0].richItemRenderer.content.lockupViewModel
    .contentImage.thumbnailViewModel.overlays;
  const bottoms = overlays.map((overlay) => overlay.thumbnailBottomOverlayViewModel);
  assert.equal(bottoms.length, 1);
  assert.deepEqual(
    bottoms[0].progressBar.thumbnailOverlayProgressBarViewModel,
    { startPercent: 25 },
  );
  assert.equal(bottoms[0].badges[0].thumbnailBadgeViewModel.text, '3:33');

  const durationOnly = core.buildFeedItems([
    {
      id: 'dQw4w9WgXcQ',
      title: 'No progress',
      thumbnails: [],
      durationText: '3:33',
      channelName: '',
      statsParts: [],
      progressPercent: null,
    },
  ]);
  const onlyBottom = durationOnly[0].richItemRenderer.content.lockupViewModel
    .contentImage.thumbnailViewModel.overlays;
  assert.equal(onlyBottom.length, 1);
  assert.equal(onlyBottom[0].thumbnailBottomOverlayViewModel.progressBar, undefined);
  assert.equal(onlyBottom[0].thumbnailBottomOverlayViewModel.badges.length, 1);
});

test('buildFeedItems adds a thumbnail fallback and omits optional overlays and rows', () => {
  const items = core.buildFeedItems([
    {
      id: 'abcdefghijk',
      title: 'No thumbnail yet',
      thumbnails: [],
      durationText: '',
      channelName: '',
      statsParts: [],
      progressPercent: null,
    },
  ]);

  const lockup = items[0].richItemRenderer.content.lockupViewModel;
  assert.deepEqual(lockup.contentImage.thumbnailViewModel.image.sources, [
    { url: 'https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg', width: 480, height: 360 },
  ]);
  assert.deepEqual(lockup.contentImage.thumbnailViewModel.overlays, []);
  assert.equal(
    lockup.metadata.lockupMetadataViewModel.metadata,
    undefined,
  );
});

test('replaceHomeFeed replaces contents in place inside richGridRenderer', () => {
  const grid = {
    contents: [{ richSectionRenderer: { content: { feedNudgeRenderer: {} } } }],
    trackingParams: 'keep-me',
  };
  const data = {
    contents: {
      twoColumnBrowseResultsRenderer: {
        tabs: [
          {
            tabRenderer: {
              content: { richGridRenderer: grid },
            },
          },
        ],
      },
    },
  };
  const videos = [
    {
      id: 'dQw4w9WgXcQ',
      title: 'Never Gonna Give You Up',
      thumbnails: [],
      durationText: '3:33',
      channelName: 'Rick Astley',
      statsParts: [],
      progressPercent: null,
    },
  ];

  assert.equal(core.replaceHomeFeed(data, videos), true);
  assert.equal(grid.trackingParams, 'keep-me');
  assert.equal(grid.contents.length, 1);
  assert.equal(
    grid.contents[0].richItemRenderer.content.lockupViewModel.contentId,
    'dQw4w9WgXcQ',
  );
  assert.equal(core.replaceHomeFeed({ contents: {} }, videos), false);
  assert.equal(core.replaceHomeFeed(null, videos), false);
});

test('hashVideos ignores watch progress but detects content changes', () => {
  const base = {
    id: 'dQw4w9WgXcQ',
    title: 'Never Gonna Give You Up',
    thumbnails: [{ url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg', width: 336, height: 188 }],
    durationText: '3:33',
    channelName: 'Rick Astley',
    statsParts: ['1.5B views', '15y ago'],
    progressPercent: 10,
  };
  const otherProgress = { ...base, progressPercent: 80 };
  const otherTitle = { ...base, title: 'Different title' };
  const otherId = { ...base, id: 'aaaaaaaaaaa' };

  const hash = core.hashVideos([base]);
  assert.equal(hash, core.hashVideos([otherProgress]));
  assert.notEqual(hash, core.hashVideos([otherTitle]));
  assert.notEqual(hash, core.hashVideos([otherId]));
  assert.notEqual(hash, core.hashVideos([base, base]));
});

test('sessionIdentity reads the signed-in account index and delegated channel id', () => {
  assert.deepEqual(core.sessionIdentity({ sessionIndex: 1 }), {
    index: 1,
    delegated: '',
    key: 'u1',
  });
  assert.deepEqual(core.sessionIdentity({ sessionIndex: '2' }), {
    index: 2,
    delegated: '',
    key: 'u2',
  });
  assert.deepEqual(
    core.sessionIdentity({ sessionIndex: '3', delegatedSessionId: 'UCbrandchannel1' }),
    { index: 3, delegated: 'UCbrandchannel1', key: 'u3:UCbrandchannel1' },
  );
  for (const bad of [undefined, null, '', 'abc', -1, 1.5, NaN, {}]) {
    assert.equal(core.sessionIdentity({ sessionIndex: bad }).index, 0);
  }
  assert.equal(core.sessionIdentity(null).key, 'u0');
  assert.equal(core.sessionIdentity({ delegatedSessionId: '   ' }).delegated, '');
});

test('browseHeaders mirrors SESSION_INDEX and DELEGATED_SESSION_ID like YouTube itself', () => {
  const base = {
    visitorData: 'visitor-1',
    clientName: 1,
    clientVersion: '2.20260101.00.00',
  };
  const single = core.browseHeaders(
    { ...base, sessionIndex: 0 },
    'SAPISIDHASH 1_abc',
  );
  assert.equal(single.Authorization, 'SAPISIDHASH 1_abc');
  assert.equal(single['X-Goog-AuthUser'], '0');
  assert.equal(single['X-Origin'], 'https://www.youtube.com');
  assert.equal(single['X-Goog-PageId'], undefined);
  assert.equal(single['X-Goog-Visitor-Id'], 'visitor-1');
  assert.equal(single['X-Youtube-Client-Name'], '1');
  assert.equal(single['X-Youtube-Client-Version'], '2.20260101.00.00');

  const second = core.browseHeaders(
    { ...base, sessionIndex: '1' },
    'SAPISIDHASH 1_abc',
  );
  assert.equal(second['X-Goog-AuthUser'], '1');

  const brand = core.browseHeaders(
    { ...base, sessionIndex: 1, delegatedSessionId: 'UCbrandchannel1' },
    'SAPISIDHASH 1_abc',
  );
  assert.equal(brand['X-Goog-AuthUser'], '1');
  assert.equal(brand['X-Goog-PageId'], 'UCbrandchannel1');
});

test('browseContext adds onBehalfOfUser for a delegated channel without mutating config', () => {
  const context = { client: { clientName: 'WEB', clientVersion: '1' } };
  assert.equal(core.browseContext({ context }), context);

  const brandConfig = {
    context,
    sessionIndex: 2,
    delegatedSessionId: 'UCbrandchannel1',
  };
  const patched = core.browseContext(brandConfig);
  assert.deepEqual(patched, {
    client: { clientName: 'WEB', clientVersion: '1' },
    user: { onBehalfOfUser: 'UCbrandchannel1' },
  });
  assert.deepEqual(context, { client: { clientName: 'WEB', clientVersion: '1' } });
});

function makeCacheVideo(id, title = 'Cached title') {
  return {
    id,
    title,
    thumbnails: [{ url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, width: 336, height: 188 }],
    durationText: '3:33',
    channelName: 'A Channel',
    statsParts: ['1.2M views'],
    progressPercent: 10,
  };
}

test('parseCache rejects legacy single-account payloads and wrong versions', () => {
  const videos = [makeCacheVideo('dQw4w9WgXcQ')];
  const legacy = JSON.stringify({ version: 1, videos });
  assert.equal(core.parseCache(legacy), null);
  assert.equal(core.parseCache('not json'), null);
  assert.equal(core.parseCache(JSON.stringify({ version: 999, accounts: {} })), null);
  assert.equal(
    core.parseCache(JSON.stringify({ version: core.CACHE_VERSION, accounts: 'nope' })),
    null,
  );
  assert.deepEqual(core.parseCache(core.serializeCache(null)), {
    last: null,
    accounts: {},
  });
});

test('putCachedVideos scopes videos per account and cacheVideosFor never leaks another account', () => {
  const videos = [makeCacheVideo('dQw4w9WgXcQ')];
  let state = core.serializeCache ? core.parseCache(core.serializeCache(null)) : null;

  state = core.putCachedVideos(state, 'u0', videos);
  state = core.putCachedVideos(state, 'u1', [makeCacheVideo('aaaaaaaaaaa', 'Second account')]);

  const restored = core.parseCache(core.serializeCache(state));
  assert.deepEqual(core.cacheVideosFor(restored, 'u0'), videos);
  assert.equal(core.cacheVideosFor(restored, 'u1')[0].title, 'Second account');
  assert.equal(core.cacheVideosFor(restored, 'u2'), null);
  assert.equal(core.cacheVideosFor(restored, 'u1:UCbrandchannel1'), null);
  assert.equal(restored.last, 'u1');

  // Unknown identity (ytcfg not ready yet) may use the most recently saved account.
  assert.equal(core.cacheVideosFor(restored, null)[0].title, 'Second account');
  assert.equal(core.cacheVideosFor(restored, ''), null);
  assert.equal(core.cacheVideosFor(null, 'u0'), null);
});

test('putCachedVideos keeps at most MAX_CACHE_ACCOUNTS entries and preserves the newest', () => {
  let state = null;
  for (let index = 0; index < core.MAX_CACHE_ACCOUNTS + 2; index += 1) {
    state = core.putCachedVideos(state, `u${index}`, [
      makeCacheVideo('dQw4w9WgXcQ', `Account ${index}`),
    ]);
  }
  const restored = core.parseCache(core.serializeCache(state));
  assert.equal(Object.keys(restored.accounts).length, core.MAX_CACHE_ACCOUNTS);
  assert.equal(restored.last, `u${core.MAX_CACHE_ACCOUNTS + 1}`);
  assert.ok(restored.accounts[`u${core.MAX_CACHE_ACCOUNTS + 1}`]);
  assert.equal(restored.accounts.u0, undefined);
  assert.equal(core.cacheVideosFor(restored, 'u0'), null);
});
