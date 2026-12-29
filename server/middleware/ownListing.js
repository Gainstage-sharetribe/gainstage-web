const { types } = require('sharetribe-flex-sdk');
const { getSdk, handleError } = require('../api-util/sdk');

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const httpError = (status, statusText) =>
  Object.assign(new Error(statusText), { status, statusText, data: {} });

/**
 * Express middleware: only the author of the listing in req.body.listingId can continue.
 * Use it after the auth middleware. Adds req.ownListingId (uuid string).
 *
 * The listing is fetched with the user's own access token, and its author is compared to
 * the current user. Other users' listings and unknown listings both respond with 403.
 */
async function ownListing(req, res, next) {
  const { listingId } = req.body || {};
  const id = listingId?.uuid || listingId;
  if (typeof id !== 'string' || !UUID_PATTERN.test(id)) {
    return handleError(res, httpError(400, 'Invalid listingId'), { skipErrorLogging: true });
  }

  try {
    const sdk = getSdk(req, res, req.userTokenStore);
    const response = await sdk.ownListings.show({ id: new types.UUID(id), include: ['author'] });
    const authorId = response?.data?.data?.relationships?.author?.data?.id?.uuid;
    if (!req.tokenUserId || authorId !== req.tokenUserId) {
      throw httpError(403, 'Forbidden');
    }
    req.ownListingId = id;
    return next();
  } catch (e) {
    const isNotOwn = [401, 403, 404].includes(e.status);
    return handleError(res, isNotOwn ? httpError(403, 'Forbidden') : e, {
      skipErrorLogging: isNotOwn,
    });
  }
}

module.exports = ownListing;
