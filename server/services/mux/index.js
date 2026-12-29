/**
 * Wrapper for Mux Video API (https://docs.mux.com/api-reference).
 * Domain services call these functions instead of the Mux SDK.
 */
const Mux = require('@mux/ts');

let client = null;

const isConfigured = () => !!process.env.MUX_TOKEN_ID && !!process.env.MUX_TOKEN_SECRET;

const getClient = () => {
  if (!isConfigured()) {
    const error = new Error('Mux is not configured: set MUX_TOKEN_ID and MUX_TOKEN_SECRET');
    error.status = 503;
    error.statusText = 'Video upload is not available';
    error.data = {};
    throw error;
  }
  if (!client) {
    client = new Mux({
      tokenId: process.env.MUX_TOKEN_ID,
      tokenSecret: process.env.MUX_TOKEN_SECRET,
    });
  }
  return client;
};

// Mux errors in the same format as Sharetribe SDK errors, so that controllers can respond with
// them. Problems between this server and Mux (e.g. wrong keys, rate limits) are a 502.
const STATUS_TEXTS = { 400: 'Bad request', 404: 'Not found', 502: 'Video service error' };
const callMux = async fn => {
  const { video } = getClient();
  try {
    return await fn(video);
  } catch (e) {
    const status = [400, 404].includes(e.status) ? e.status : 502;
    throw Object.assign(new Error(`Mux: ${e.message}`), {
      status,
      statusText: STATUS_TEXTS[status],
      data: {},
    });
  }
};

/**
 * Create a direct upload URL. The browser uploads the file straight to Mux.
 * @param {Object} params see https://docs.mux.com/api-reference#video/operation/create-direct-upload
 */
const createDirectUpload = params => callMux(video => video.uploads.create(params));

const retrieveDirectUpload = uploadId => callMux(video => video.uploads.retrieve(uploadId));

const retrieveAsset = assetId => callMux(video => video.assets.retrieve(assetId));

const deleteAsset = assetId => callMux(video => video.assets.delete(assetId));

module.exports = {
  createDirectUpload,
  retrieveDirectUpload,
  retrieveAsset,
  deleteAsset,
};
