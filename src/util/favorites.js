/**
 * Favorites and favorite collections (the heart on listings).
 *
 * Kept in the current user's private data, which only the user can see:
 * - privateData.favorites: listing ids in "All favorites", oldest first
 * - privateData.favoriteCollections: [{ id, name, listingIds }], at most COLLECTIONS_LIMIT
 *
 * Every listing in a collection is also in All favorites: the changes below keep it that way,
 * so removing a favorite removes it from every collection too.
 *
 * All functions are pure: they take the current data and return new data, or throw an error
 * with a `code` (see FAVORITES_ERROR_CODES) that the UI turns into a message.
 */

// FavoritesPage loads every favorite with one sdk.listings.query({ ids }), which takes 100 ids
export const FAVORITES_LIMIT = 100;
export const COLLECTIONS_LIMIT = 5;
export const COLLECTION_NAME_MAX_LENGTH = 40;

export const FAVORITES_ERROR_CODES = {
  favoritesLimit: 'favorites-limit',
  collectionsLimit: 'collections-limit',
  collectionMissing: 'collection-missing',
  nameRequired: 'name-required',
  nameTooLong: 'name-too-long',
  nameReserved: 'name-reserved',
  nameTaken: 'name-taken',
  saveFailed: 'save-failed',
};

// "All favorites" is the default list, so a collection can't take its name
const RESERVED_NAMES = ['all favorites', 'all favourites'];

const fail = code => {
  const e = new Error(code);
  e.code = code;
  throw e;
};

const isId = value => typeof value === 'string' && value.length > 0;
const unique = list => [...new Set(list)];

/**
 * The favorites of the current user, cleaned up: duplicates and unknown values are dropped, and
 * collections only keep listings that are in All favorites.
 *
 * @param {Object} currentUser current user entity
 * @returns {{ favorites: Array<string>, collections: Array<{ id: string, name: string, listingIds: Array<string> }> }}
 */
export const readFavorites = currentUser => {
  const privateData = currentUser?.attributes?.profile?.privateData || {};
  const favorites = Array.isArray(privateData.favorites)
    ? unique(privateData.favorites.filter(isId))
    : [];
  const favoriteSet = new Set(favorites);
  const collections = Array.isArray(privateData.favoriteCollections)
    ? privateData.favoriteCollections
        .filter(c => c && isId(c.id) && isId(c.name))
        .map(c => ({
          id: c.id,
          name: c.name,
          listingIds: unique(
            (Array.isArray(c.listingIds) ? c.listingIds : []).filter(id => favoriteSet.has(id))
          ),
        }))
    : [];
  return { favorites, collections };
};

/**
 * The private data to save.
 *
 * @param {Object} data { favorites, collections }
 * @returns {Object} privateData keys
 */
export const toPrivateData = ({ favorites, collections }) => ({
  favorites,
  favoriteCollections: collections,
});

/**
 * A new collection id, made before saving so the change being saved and the result match.
 *
 * @returns {string}
 */
export const newCollectionId = () =>
  `c${Date.now().toString(36)}${Math.random()
    .toString(36)
    .slice(2, 6)}`;

/**
 * Collection names: spaces collapsed and trimmed.
 *
 * @param {string} name
 * @returns {string}
 */
export const normalizeCollectionName = name => (name || '').replace(/\s+/g, ' ').trim();

/**
 * Checks a collection name.
 *
 * @param {string} name name as typed
 * @param {Array<Object>} collections the user's collections
 * @param {string?} exceptId the collection being renamed (its own name is allowed)
 * @returns {string|null} an error code, or null when the name is fine
 */
export const validateCollectionName = (name, collections = [], exceptId = null) => {
  const normalized = normalizeCollectionName(name);
  const lower = normalized.toLowerCase();
  if (!normalized) {
    return FAVORITES_ERROR_CODES.nameRequired;
  }
  if (normalized.length > COLLECTION_NAME_MAX_LENGTH) {
    return FAVORITES_ERROR_CODES.nameTooLong;
  }
  if (RESERVED_NAMES.includes(lower)) {
    return FAVORITES_ERROR_CODES.nameReserved;
  }
  const taken = collections.some(c => c.id !== exceptId && c.name.toLowerCase() === lower);
  return taken ? FAVORITES_ERROR_CODES.nameTaken : null;
};

const findCollection = (data, collectionId) => {
  const collection = data.collections.find(c => c.id === collectionId);
  return collection || fail(FAVORITES_ERROR_CODES.collectionMissing);
};

const updateCollection = (data, collectionId, update) => ({
  ...data,
  collections: data.collections.map(c => (c.id === collectionId ? update(c) : c)),
});

const addFavorite = (data, listingId) => {
  if (data.favorites.includes(listingId)) {
    return data;
  }
  if (data.favorites.length >= FAVORITES_LIMIT) {
    fail(FAVORITES_ERROR_CODES.favoritesLimit);
  }
  return { ...data, favorites: [...data.favorites, listingId] };
};

const removeFavorite = (data, listingId) => ({
  favorites: data.favorites.filter(id => id !== listingId),
  collections: data.collections.map(c => ({
    ...c,
    listingIds: c.listingIds.filter(id => id !== listingId),
  })),
});

const setInCollection = (data, { collectionId, listingId, isIn }) => {
  findCollection(data, collectionId);
  if (!isIn) {
    return updateCollection(data, collectionId, c => ({
      ...c,
      listingIds: c.listingIds.filter(id => id !== listingId),
    }));
  }
  // Adding to a collection also saves it to All favorites
  const withFavorite = addFavorite(data, listingId);
  return updateCollection(withFavorite, collectionId, c =>
    c.listingIds.includes(listingId) ? c : { ...c, listingIds: [...c.listingIds, listingId] }
  );
};

const createCollection = (data, { collectionId, name, listingId }) => {
  if (data.collections.length >= COLLECTIONS_LIMIT) {
    fail(FAVORITES_ERROR_CODES.collectionsLimit);
  }
  const nameError = validateCollectionName(name, data.collections);
  if (nameError) {
    fail(nameError);
  }
  const collection = { id: collectionId, name: normalizeCollectionName(name), listingIds: [] };
  const withCollection = { ...data, collections: [...data.collections, collection] };
  return listingId
    ? setInCollection(withCollection, { collectionId, listingId, isIn: true })
    : withCollection;
};

const renameCollection = (data, { collectionId, name }) => {
  findCollection(data, collectionId);
  const nameError = validateCollectionName(name, data.collections, collectionId);
  if (nameError) {
    fail(nameError);
  }
  return updateCollection(data, collectionId, c => ({
    ...c,
    name: normalizeCollectionName(name),
  }));
};

// The listings stay in All favorites
const deleteCollection = (data, { collectionId }) => ({
  ...data,
  collections: data.collections.filter(c => c.id !== collectionId),
});

/**
 * Applies one change to the favorites.
 *
 * Changes:
 * - { type: 'add', listingId }: save to All favorites
 * - { type: 'remove', listingId }: remove from All favorites and every collection
 * - { type: 'setInCollection', collectionId, listingId, isIn }: add to (and to All favorites)
 *   or remove from one collection
 * - { type: 'createCollection', collectionId, name, listingId? }: new collection, with the
 *   listing in it if given
 * - { type: 'renameCollection', collectionId, name }
 * - { type: 'deleteCollection', collectionId }: its listings stay in All favorites
 *
 * @param {Object} data { favorites, collections }
 * @param {Object} change
 * @returns {Object} new data
 * @throws {Error} with a `code` from FAVORITES_ERROR_CODES
 */
export const applyFavoritesChange = (data, change) => {
  switch (change.type) {
    case 'add':
      return addFavorite(data, change.listingId);
    case 'remove':
      return removeFavorite(data, change.listingId);
    case 'setInCollection':
      return setInCollection(data, change);
    case 'createCollection':
      return createCollection(data, change);
    case 'renameCollection':
      return renameCollection(data, change);
    case 'deleteCollection':
      return deleteCollection(data, change);
    default:
      throw new Error(`Unknown favorites change: ${change.type}`);
  }
};

/**
 * Values for the favorites error messages (translations Favorites.error.<code>).
 */
export const favoritesErrorValues = {
  favoritesLimit: FAVORITES_LIMIT,
  collectionsLimit: COLLECTIONS_LIMIT,
  maxLength: COLLECTION_NAME_MAX_LENGTH,
};
