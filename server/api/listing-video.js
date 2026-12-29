/**
 * Controllers for listing video uploads (Mux).
 * Routes are behind middleware.auth: req.tokenUserId is the current user (from the session).
 * Upload and delete are also behind middleware.ownListing: req.ownListingId is a listing of
 * the current user.
 */
const { handleError } = require('../api-util/sdk');
const listingVideo = require('../services/listingVideo');

// Mux ids are url-safe strings
const MUX_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

const badRequest = (res, message) =>
  res
    .status(400)
    .json({ name: 'LocalAPIError', message, status: 400, statusText: message })
    .end();

const getCorsOrigin = () => {
  const rootUrl = process.env.REACT_APP_MARKETPLACE_ROOT_URL || '';
  try {
    return new URL(rootUrl).origin;
  } catch (e) {
    return '*';
  }
};

const createUpload = async (req, res) => {
  try {
    const result = await listingVideo.createUpload({
      userId: req.tokenUserId,
      listingId: req.ownListingId,
      corsOrigin: getCorsOrigin(),
    });
    res.status(200).json(result);
  } catch (e) {
    handleError(res, e);
  }
};

const getUploadStatus = async (req, res) => {
  const { uploadId } = req.query || {};
  if (!MUX_ID_PATTERN.test(uploadId || '')) {
    return badRequest(res, 'Invalid uploadId');
  }
  try {
    const result = await listingVideo.getUploadStatus({ userId: req.tokenUserId, uploadId });
    res.status(200).json(result);
  } catch (e) {
    handleError(res, e);
  }
};

const deleteVideo = async (req, res) => {
  const { assetId } = req.body || {};
  if (!MUX_ID_PATTERN.test(assetId || '')) {
    return badRequest(res, 'Invalid assetId');
  }
  try {
    const result = await listingVideo.deleteVideo({
      userId: req.tokenUserId,
      listingId: req.ownListingId,
      assetId,
    });
    res.status(200).json(result);
  } catch (e) {
    handleError(res, e);
  }
};

module.exports = { createUpload, getUploadStatus, deleteVideo };
