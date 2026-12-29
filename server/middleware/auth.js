const { createCookieTokenStore, getSdk, handleError } = require('../api-util/sdk');

/**
 * Get the current user with the user's own access token (from cookie).
 * Throws a 401 error if the user is not logged in.
 */
async function authenticateUser(req, res) {
  // Shared with later SDK calls of the same request, in case this call refreshes the token
  req.userTokenStore = createCookieTokenStore(req, res);
  const sdk = getSdk(req, res, req.userTokenStore);
  const userResponse = await sdk.currentUser.show({ 'fields.user': ['state'] });
  const currentUser = userResponse?.data?.data;

  if (!currentUser) {
    const error = new Error('Unauthorized');
    error.status = 401;
    error.statusText = 'Unauthorized';
    error.data = {};
    throw error;
  }

  return {
    currentUser,
    userId: currentUser.id.uuid,
    state: currentUser.attributes?.state,
  };
}

/**
 * Express middleware: only logged in users can continue.
 * Adds req.tokenUserId (uuid string), req.userState and req.userTokenStore.
 */
async function auth(req, res, next) {
  try {
    const { userId, state } = await authenticateUser(req, res);
    req.tokenUserId = userId;
    req.userState = state;
    next();
  } catch (error) {
    // Without a valid session, the SDK fails with 401/403
    if (!error.status || !error.statusText || !error.data) {
      error.status = error.status || 401;
      error.statusText = error.statusText || 'Unauthorized';
      error.data = error.data || {};
    }
    return handleError(res, error, { skipErrorLogging: error.status === 401 });
  }
}

module.exports = auth;
