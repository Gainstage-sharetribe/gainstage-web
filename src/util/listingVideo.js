/**
 * Listing video is hosted on Mux and saved to listing's public data:
 *
 * publicData.video: {
 *   assetId: 'Mux asset id',
 *   playbackId: 'Mux public playback id',
 *   aspectRatio: '16:9',
 *   duration: 12.3, // seconds
 * }
 *
 * Videos use public playback ids, so the URLs below don't need signing.
 */

const MUX_IMAGE_BASE_URL = 'https://image.mux.com';

// Mux animated GIFs can be at most 640px wide
const MAX_GIF_WIDTH = 640;

// Biggest video file that can be uploaded (bytes)
export const MAX_LISTING_VIDEO_FILE_SIZE = 500 * 1024 * 1024;

/**
 * Get listing's video, if it has a playable one.
 *
 * @param {Object} listing
 * @returns {Object|null} { assetId, playbackId, aspectRatio, duration }
 */
export const getListingVideo = listing => {
  const video = listing?.attributes?.publicData?.video;
  return video?.playbackId ? video : null;
};

/**
 * URL of an animated GIF made from the start of the video.
 *
 * @param {string} playbackId
 * @param {Object} [options]
 * @param {number} [options.width] px, max 640
 * @returns {string} url
 */
export const getMuxAnimatedGifUrl = (playbackId, { width = 320 } = {}) => {
  const w = Math.min(Math.round(width), MAX_GIF_WIDTH);
  return `${MUX_IMAGE_BASE_URL}/${playbackId}/animated.gif?width=${w}`;
};

/**
 * URL of a still image (poster) of the video.
 *
 * @param {string} playbackId
 * @param {Object} [options]
 * @param {number} [options.width] px
 * @returns {string} url
 */
export const getMuxThumbnailUrl = (playbackId, { width } = {}) => {
  const widthMaybe = width ? `?width=${Math.round(width)}` : '';
  return `${MUX_IMAGE_BASE_URL}/${playbackId}/thumbnail.webp${widthMaybe}`;
};

/**
 * Parse Mux aspect ratio string.
 *
 * @param {string} aspectRatio e.g. '16:9'
 * @returns {{ width: number, height: number }|null}
 */
export const parseVideoAspectRatio = aspectRatio => {
  const [width, height] = `${aspectRatio || ''}`.split(':').map(Number);
  return width > 0 && height > 0 ? { width, height } : null;
};

/**
 * Format video duration.
 *
 * @param {number} seconds
 * @returns {string} e.g. '1:05'
 */
export const formatVideoDuration = seconds => {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return '';
  }
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = `${total % 60}`.padStart(2, '0');
  return `${minutes}:${rest}`;
};
