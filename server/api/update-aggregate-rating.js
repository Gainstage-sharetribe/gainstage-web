const log = require('../log');
const { getSdk, handleError } = require('../api-util/sdk');
const { updateAggregateRating } = require('../services/ratings');

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Adds the customer's review rating to the listing's aggregate rating, after the customer has
 * reviewed a transaction. See server/services/ratings.
 *
 * Body: { transactionId }
 * Responds with { aggregateRating, numberOfRatings }, or { status, code } with code
 * 'invalid-request', 'not-allowed', 'already-updated', 'no-review' or 'no-listing'.
 */
module.exports = async (req, res) => {
  const { transactionId } = req.body || {};
  const txId = transactionId?.uuid || transactionId;
  if (typeof txId !== 'string' || !UUID_PATTERN.test(txId)) {
    return res.status(400).json({ status: 400, code: 'invalid-request' });
  }

  try {
    // The logged in user, from the session cookie
    const currentUserResponse = await getSdk(req, res).currentUser.show();
    const userId = currentUserResponse.data.data.id.uuid;

    const result = await updateAggregateRating({ transactionId: txId, userId });
    return res.status(200).json(result);
  } catch (e) {
    if (e.isRatingError) {
      return res.status(e.status).json({ status: e.status, code: e.code });
    }
    log.error(e, 'aggregate-rating-failed', { transactionId: txId });
    return handleError(res, e);
  }
};
