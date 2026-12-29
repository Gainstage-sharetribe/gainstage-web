import {
  formatVideoDuration,
  getListingVideo,
  getMuxAnimatedGifUrl,
  getMuxThumbnailUrl,
  parseVideoAspectRatio,
} from './listingVideo';

describe('listingVideo', () => {
  it('getListingVideo()', () => {
    const video = { assetId: 'a1', playbackId: 'p1' };
    expect(getListingVideo({ attributes: { publicData: { video } } })).toEqual(video);
    expect(getListingVideo({ attributes: { publicData: { video: { assetId: 'a1' } } } })).toEqual(
      null
    );
    expect(getListingVideo({ attributes: { publicData: {} } })).toEqual(null);
    expect(getListingVideo(null)).toEqual(null);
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
