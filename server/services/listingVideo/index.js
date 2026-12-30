/**
 * Listing videos, hosted on Mux. Each video of a listing goes through this flow on its own.
 *
 * Flow:
 * 1. createUpload: the server creates a Mux direct upload. The browser uploads the file to Mux.
 * 2. getUploadStatus: the browser polls until the asset is ready and gets its playback id.
 * 3. The listing is saved with { assetId, playbackId, aspectRatio, duration } in
 *    publicData.listingVideos (see src/util/listingVideo.js).
 * 4. deleteVideo: removed or replaced videos are deleted from Mux.
 *
 * Videos are public: the playback id is enough to watch them, no signed URLs.
 * The uploader's user id and the listing's id are saved to the Mux video (passthrough) when the
 * upload URL is created. Only the uploader can read the upload status, and only the uploader can
 * delete the video, through the listing it was uploaded for.
 */
const mux = require('../mux');

// Upload URL is valid for 1 hour
const UPLOAD_TIMEOUT_SECONDS = 60 * 60;

const forbidden = () => {
  const error = new Error('Forbidden');
  error.status = 403;
  error.statusText = 'Forbidden';
  error.data = {};
  return error;
};

const isNotFound = e => e?.status === 404;

// Owner of a video, saved to Mux with the video. Mux passes it on from the upload to the asset.
const writeOwner = ({ userId, listingId }) => JSON.stringify({ userId, listingId });
const readOwner = passthrough => {
  try {
    const { userId, listingId } = JSON.parse(passthrough);
    return { userId, listingId };
  } catch (e) {
    return {};
  }
};

const getPublicPlaybackId = asset =>
  (asset?.playback_ids || []).find(p => p.policy === 'public')?.id || null;

/**
 * Create a direct upload to Mux.
 *
 * @param {Object} params
 * @param {string} params.userId uuid of the uploader
 * @param {string} params.listingId uuid of the uploader's own listing
 * @param {string} params.corsOrigin origin of the page that uploads the file
 * @returns {Promise<{ uploadId: string, uploadUrl: string }>}
 */
const createUpload = async ({ userId, listingId, corsOrigin }) => {
  if (!userId || !listingId) {
    throw forbidden();
  }
  const upload = await mux.createDirectUpload({
    cors_origin: corsOrigin,
    timeout: UPLOAD_TIMEOUT_SECONDS,
    new_asset_settings: {
      playback_policies: ['public'],
      passthrough: writeOwner({ userId, listingId }),
      video_quality: 'basic',
      max_resolution_tier: '1080p',
    },
  });
  return { uploadId: upload.id, uploadUrl: upload.url };
};

/**
 * Status of an upload and the asset it created.
 *
 * @param {Object} params
 * @param {string} params.userId uuid of the current user
 * @param {string} params.uploadId Mux direct upload id
 * @returns {Promise<Object>} { status: 'uploading'|'processing'|'ready'|'errored', ...video }
 */
const getUploadStatus = async ({ userId, uploadId }) => {
  const upload = await mux.retrieveDirectUpload(uploadId);
  const owner = readOwner(upload?.new_asset_settings?.passthrough);
  if (!userId || owner.userId !== userId) {
    throw forbidden();
  }

  if (['errored', 'cancelled', 'timed_out'].includes(upload.status)) {
    return { status: 'errored', message: upload.error?.message || upload.status };
  }
  if (upload.status !== 'asset_created' || !upload.asset_id) {
    return { status: 'uploading' };
  }

  const asset = await mux.retrieveAsset(upload.asset_id);
  if (asset.status === 'errored') {
    const message = asset.errors?.messages?.join(' ') || asset.errors?.type || 'errored';
    return { status: 'errored', assetId: asset.id, message };
  }

  const playbackId = getPublicPlaybackId(asset);
  const isReady = asset.status === 'ready' && !!playbackId;
  return {
    status: isReady ? 'ready' : 'processing',
    assetId: asset.id,
    playbackId,
    aspectRatio: asset.aspect_ratio || null,
    duration: typeof asset.duration === 'number' ? asset.duration : null,
  };
};

/**
 * Delete a video from Mux. Only the uploader can delete it, with the listing it was uploaded for.
 * A video that is already gone counts as deleted.
 *
 * @param {Object} params
 * @param {string} params.userId uuid of the current user
 * @param {string} params.listingId uuid of the current user's own listing
 * @param {string} params.assetId Mux asset id
 * @returns {Promise<{ deleted: boolean }>}
 */
const deleteVideo = async ({ userId, listingId, assetId }) => {
  if (!userId || !listingId) {
    throw forbidden();
  }
  let asset;
  try {
    asset = await mux.retrieveAsset(assetId);
  } catch (e) {
    if (isNotFound(e)) {
      return { deleted: true };
    }
    throw e;
  }

  const owner = readOwner(asset?.passthrough);
  if (owner.userId !== userId || owner.listingId !== listingId) {
    throw forbidden();
  }

  try {
    await mux.deleteAsset(assetId);
  } catch (e) {
    if (!isNotFound(e)) {
      throw e;
    }
  }
  return { deleted: true };
};

module.exports = {
  createUpload,
  getUploadStatus,
  deleteVideo,
};
