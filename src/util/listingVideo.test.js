import {
  formatVideoDuration,
  getListingVideos,
  getMuxAnimatedGifUrl,
  getMuxThumbnailUrl,
  parseVideoAspectRatio,
} from './listingVideo';

describe('listingVideo', () => {
  it('getListingVideos()', () => {
    const [v1, v2, v3, v4] = [1, 2, 3, 4].map(n => ({ assetId: `a${n}`, playbackId: `p${n}` }));
    const videosOf = publicData => getListingVideos({ attributes: { publicData } });

    expect(videosOf({ listingVideos: [v2, v1] })).toEqual([v2, v1]);
    expect(videosOf({ listingVideos: [v1, { assetId: 'a5' }, null] })).toEqual([v1]);
    expect(videosOf({ listingVideos: [v1, v2, v3, v4] })).toEqual([v1, v2, v3]);
    expect(videosOf({})).toEqual([]);
    expect(getListingVideos(null)).toEqual([]);
  });

  it('getListingVideos() reads listings saved with a single video', () => {
    const video = { assetId: 'a1', playbackId: 'p1' };
    const videosOf = publicData => getListingVideos({ attributes: { publicData } });

    expect(videosOf({ video })).toEqual([video]);
    expect(videosOf({ video: { assetId: 'a1' } })).toEqual([]);
    expect(videosOf({ video, listingVideos: [] })).toEqual([]);
    // The YouTube listing field isn't a list of Mux videos
    expect(videosOf({ videos: 'https://www.youtube.com/watch?v=abc' })).toEqual([]);
  });

  it('Mux image URLs', () => {
    expect(getMuxAnimatedGifUrl('p1')).toEqual('https://image.mux.com/p1/animated.gif?width=320');
    expect(getMuxAnimatedGifUrl('p1', { width: 1000 })).toEqual(
      'https://image.mux.com/p1/animated.gif?width=640'
    );
    expect(getMuxThumbnailUrl('p1')).toEqual('https://image.mux.com/p1/thumbnail.webp');
    expect(getMuxThumbnailUrl('p1', { width: 800 })).toEqual(
      'https://image.mux.com/p1/thumbnail.webp?width=800'
    );
  });

  it('parseVideoAspectRatio()', () => {
    expect(parseVideoAspectRatio('16:9')).toEqual({ width: 16, height: 9 });
    expect(parseVideoAspectRatio('9:16')).toEqual({ width: 9, height: 16 });
    expect(parseVideoAspectRatio('')).toEqual(null);
    expect(parseVideoAspectRatio(undefined)).toEqual(null);
  });

  it('formatVideoDuration()', () => {
    expect(formatVideoDuration(5.4)).toEqual('0:05');
    expect(formatVideoDuration(65)).toEqual('1:05');
    expect(formatVideoDuration(null)).toEqual('');
  });
});
