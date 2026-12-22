import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';

import { storableError } from '../../util/errors';
import { FAVORITES_LIMIT, readFavorites } from '../../util/favorites';
import { createImageVariantConfig } from '../../util/sdkLoader';
import { addMarketplaceEntities } from '../../ducks/marketplaceData.duck';
import { fetchCurrentUser } from '../../ducks/user.duck';

// Listing card data, the same fields as the search page
const listingCardQueryParams = config => {
  const {
    aspectWidth = 1,
    aspectHeight = 1,
    variantPrefix = 'listing-card',
  } = config.layout.listingImage;
  const aspectRatio = aspectHeight / aspectWidth;

  return {
    include: ['author', 'images'],
    'fields.listing': [
      'title',
      'price',
      'deleted',
      'state',
      'publicData.listingType',
      'publicData.transactionProcessAlias',
      'publicData.unitType',
      'publicData.cardStyle',
      'publicData.pickupEnabled',
      'publicData.shippingEnabled',
      'publicData.priceVariationsEnabled',
      'publicData.priceVariants',
      // Average rating on listing cards (kept up to date by the server from reviews)
      'metadata.aggregateRating',
      'metadata.numberOfRatings',
    ],
    'fields.user': ['profile.displayName', 'profile.abbreviatedName'],
    'fields.image': [
      'variants.scaled-small',
      'variants.scaled-medium',
      `variants.${variantPrefix}`,
      `variants.${variantPrefix}-2x`,
    ],
    ...createImageVariantConfig(`${variantPrefix}`, 400, aspectRatio),
    ...createImageVariantConfig(`${variantPrefix}-2x`, 800, aspectRatio),
    'limit.images': 1,
  };
};

// ================ Thunks ================ //

/**
 * Loads every favorite listing with one sdk.listings.query({ ids }) (at most FAVORITES_LIMIT,
 * which is the most one query returns). The page picks each collection's listings from these.
 * Only published listings come back, so closed and deleted ones drop out by themselves.
 */
const queryFavoritesPayloadCreator = (
  { config },
  { dispatch, getState, rejectWithValue, extra: sdk }
) => {
  const ids = readFavorites(getState().user?.currentUser).favorites;
  if (ids.length === 0) {
    return Promise.resolve({ listingIds: [] });
  }
  return sdk.listings
    .query({ ids, perPage: FAVORITES_LIMIT, ...listingCardQueryParams(config) })
    .then(response => {
      dispatch(addMarketplaceEntities(response));
      return { listingIds: response.data.data.map(l => l.id.uuid) };
    })
    .catch(e => rejectWithValue(storableError(e)));
};

export const queryFavoritesThunk = createAsyncThunk(
  'FavoritesPage/queryFavorites',
  queryFavoritesPayloadCreator
);

// ================ Slice ================ //

const favoritesPageSlice = createSlice({
  name: 'FavoritesPage',
  initialState: {
    // uuids of the favorite listings that are published
    listingIds: [],
    queryInProgress: false,
    queryError: null,
    loaded: false,
  },
  reducers: {},
  extraReducers: builder => {
    builder
      .addCase(queryFavoritesThunk.pending, state => {
        state.queryInProgress = true;
        state.queryError = null;
      })
      .addCase(queryFavoritesThunk.fulfilled, (state, action) => {
        state.listingIds = action.payload.listingIds;
        state.queryInProgress = false;
        state.loaded = true;
      })
      .addCase(queryFavoritesThunk.rejected, (state, action) => {
        state.queryInProgress = false;
        state.queryError = action.payload;
      });
  },
});

export default favoritesPageSlice.reducer;

// ================ Load data ================ //

/**
 * The favorites are in the current user's private data: the latest is fetched each time the
 * page opens (another tab or device may have changed them), then their listings.
 */
export const loadData = (params, search, config) => dispatch =>
  dispatch(fetchCurrentUser({ updateHasListings: false, updateNotifications: false })).then(() =>
    dispatch(queryFavoritesThunk({ config }))
  );
