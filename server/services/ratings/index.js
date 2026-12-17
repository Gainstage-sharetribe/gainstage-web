const log = require('../../log');
const sharetribe = require('../sharetribe');

/**
 * Aggregate ratings of listings, used to sort search results by rating.
 *
 * When a customer has reviewed a transaction, their rating is added to the listing's metadata:
 *   { aggregateRating: average rating × 100 (e.g. 4.67 => 467), numberOfRatings }
 * aggregateRating is the "Average rating" listing field in Console (metadata, number, search
 * enabled, sorting "High to low"), so the search page sorts by it (sort=meta_aggregateRating).
 *
 * The rating is read from the customer's review saved on the transaction (never from the
 * browser), and the transaction is marked (metadata.isAggregatedRatingUpdated) so that a rating
 * is counted once.
 */

const RATING_MULTIPLIER = 100;
const MIN_RATING = 1;
const MAX_RATING = 5;

const ratingError = (status, code) => {
  const error = new Error(code);
  error.status = status;
  error.code = code;
  error.isRatingError = true;
  return error;
};

const findIncluded = (included, type, id) =>
  included.find(i => i.type === type && i.id?.uuid === id?.uuid) || null;

/**
 * The rating of the customer's review of the provider in a transaction, or null.
 *
 * @param {Object} tx Transaction entity
 * @param {Array<Object>} included
 * @returns {number|null} 1 to 5
 */
const getCustomerRating = (tx, included) => {
  const customerId = tx.relationships?.customer?.data?.id?.uuid;
  const reviewRefs = tx.relationships?.reviews?.data || [];
  const review = reviewRefs
    .map(r => findIncluded(included, 'review', r.id))
    .find(
      r =>
        r?.attributes?.type === 'ofProvider' &&
        r?.relationships?.author?.data?.id?.uuid === customerId
    );
  const rating = review?.attributes?.rating;
  return Number.isInteger(rating) && rating >= MIN_RATING && rating <= MAX_RATING ? rating : null;
};

/**
 * The new aggregate rating of a listing with one more rating.
 *
 * @param {Object} metadata Listing metadata
 * @param {number} rating 1 to 5
 * @returns {{ aggregateRating: number, numberOfRatings: number }}
 */
const addRating = (metadata, rating) => {
  const { aggregateRating, numberOfRatings } = metadata || {};
  const count = Number.isInteger(numberOfRatings) && numberOfRatings > 0 ? numberOfRatings : 0;
  const stored = Number.isFinite(aggregateRating) ? aggregateRating : 0;
  const average = count > 0 ? stored / RATING_MULTIPLIER : 0;
  const newAverage = (average * count + rating) / (count + 1);
  return {
    aggregateRating: Math.round(newAverage * RATING_MULTIPLIER),
    numberOfRatings: count + 1,
  };
};

/**
 * Adds the customer's review rating of a transaction to the listing's aggregate rating.
 *
 * @param {Object} params
 * @param {string} params.transactionId
 * @param {string} params.userId The logged in user: must be the transaction's customer
 * @returns {Promise<{ aggregateRating: number, numberOfRatings: number }>}
 */
const updateAggregateRating = async ({ transactionId, userId }) => {
  const { data: tx, included } = await sharetribe.showTransaction(transactionId, [
    'listing',
    'customer',
    'reviews',
    'reviews.author',
  ]);

  if (!userId || tx.relationships?.customer?.data?.id?.uuid !== userId) {
    throw ratingError(403, 'not-allowed');
  }
  if (tx.attributes?.metadata?.isAggregatedRatingUpdated) {
    throw ratingError(409, 'already-updated');
  }
  const rating = getCustomerRating(tx, included);
  if (!rating) {
    throw ratingError(409, 'no-review');
  }
  const listing = findIncluded(included, 'listing', tx.relationships?.listing?.data?.id);
  if (!listing) {
    throw ratingError(409, 'no-listing');
  }

  // Marked first, so that a repeated request can't count the rating twice
  await sharetribe.updateTransactionMetadata(tx.id, { isAggregatedRatingUpdated: true });

  const updated = addRating(listing.attributes?.metadata, rating);
  try {
    await sharetribe.updateListingMetadata(listing.id, updated);
  } catch (e) {
    // Not counted: let a later request try again
    await sharetribe
      .updateTransactionMetadata(tx.id, { isAggregatedRatingUpdated: false })
      .catch(e2 => log.error(e2, 'aggregate-rating-unmark-failed', { transactionId }));
    throw e;
  }
  return updated;
};

module.exports = {
  RATING_MULTIPLIER,
  addRating,
  getCustomerRating,
  updateAggregateRating,
};
