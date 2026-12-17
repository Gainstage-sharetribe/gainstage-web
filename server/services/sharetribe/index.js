const sharetribeIntegrationSdk = require('sharetribe-flex-integration-sdk');

/**
 * Wrapper for the Sharetribe Integration API. It acts as the marketplace itself, not as a user,
 * so it can write metadata that users can't edit (e.g. a listing's aggregate rating).
 *
 * Needs SHARETRIBE_INTEGRATION_CLIENT_ID and SHARETRIBE_INTEGRATION_CLIENT_SECRET (an
 * Integration API application in Console > Advanced > Applications).
 */

const { UUID } = sharetribeIntegrationSdk.types;

let instance = null;

const getIntegrationSdk = () => {
  const clientId = process.env.SHARETRIBE_INTEGRATION_CLIENT_ID;
  const clientSecret = process.env.SHARETRIBE_INTEGRATION_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error('Sharetribe Integration API credentials are not set.');
  }
  if (!instance) {
    instance = sharetribeIntegrationSdk.createInstance({
      clientId,
      clientSecret,
      ...(process.env.REACT_APP_SHARETRIBE_SDK_BASE_URL
        ? { baseUrl: process.env.REACT_APP_SHARETRIBE_SDK_BASE_URL }
        : {}),
    });
  }
  return instance;
};

const toUUID = id => (id instanceof UUID ? id : new UUID(id?.uuid || id));

/**
 * A transaction with the given relationships included.
 *
 * @param {string} transactionId
 * @param {Array<string>} include e.g. ['listing', 'reviews', 'reviews.author']
 * @returns {Promise<{ data: Object, included: Array<Object> }>}
 */
const showTransaction = async (transactionId, include = []) => {
  const response = await getIntegrationSdk().transactions.show({
    id: toUUID(transactionId),
    include,
  });
  return { data: response.data.data, included: response.data.included || [] };
};

/**
 * Updates (merges) a transaction's metadata.
 *
 * @param {string} transactionId
 * @param {Object} metadata
 */
const updateTransactionMetadata = (transactionId, metadata) =>
  getIntegrationSdk().transactions.updateMetadata({ id: toUUID(transactionId), metadata });

/**
 * Updates (merges) a listing's metadata.
 *
 * @param {string} listingId
 * @param {Object} metadata
 */
const updateListingMetadata = (listingId, metadata) =>
  getIntegrationSdk().listings.update({ id: toUUID(listingId), metadata });

module.exports = {
  showTransaction,
  updateTransactionMetadata,
  updateListingMetadata,
};
