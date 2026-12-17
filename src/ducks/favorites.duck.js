import { createAsyncThunk, createSelector, createSlice } from '@reduxjs/toolkit';

import { denormalisedResponseEntities } from '../util/data';
import {
  FAVORITES_ERROR_CODES,
  applyFavoritesChange,
  readFavorites,
  toPrivateData,
} from '../util/favorites';
import { setCurrentUser } from './user.duck';

/**
 * Favorites and favorite collections of the current user (the heart on listings).
 * The data and its rules are in util/favorites.js.
 *
 * - A change shows at once (optimistic) and goes back if saving fails.
 * - Before saving, the latest data is fetched and the change is applied to it, so a change made
 *   in another tab is not overwritten.
 * - One change is saved at a time: the controls are disabled while saving.
 */

const selectCurrentUser = state => state.user?.currentUser;
const selectOptimistic = state => state.favorites?.optimistic;
const selectSavedFavorites = createSelector(
  [selectCurrentUser],
  readFavorites
);

/**
 * { favorites, collections } of the current user: the change being saved, else the saved data.
 *
 * @param {Object} state Redux state
 * @returns {Object}
 */
export const selectFavorites = createSelector(
  [selectSavedFavorites, selectOptimistic],
  (saved, optimistic) => optimistic || saved
);

/**
 * Whether the listing is in All favorites.
 *
 * @param {Object} state Redux state
 * @param {string} listingId listing uuid
 * @returns {boolean}
 */
export const isFavoriteSelector = (state, listingId) =>
  selectFavorites(state).favorites.includes(listingId);

// ================ Thunks ================ //

const saveFavoritesPayloadCreator = ({ change }, { dispatch, rejectWithValue, extra: sdk }) =>
  sdk.currentUser
    .show()
    .then(response => {
      const latestUser = denormalisedResponseEntities(response)[0];
      let next;
      try {
        next = applyFavoritesChange(readFavorites(latestUser), change);
      } catch (e) {
        // E.g. the collection was deleted in another tab: show the latest data
        dispatch(setCurrentUser(latestUser));
        throw e;
      }
      return sdk.currentUser.updateProfile({ privateData: toPrivateData(next) }, { expand: true });
    })
    .then(response => {
      dispatch(setCurrentUser(denormalisedResponseEntities(response)[0]));
      return change;
    })
    .catch(e => rejectWithValue({ code: e.code || FAVORITES_ERROR_CODES.saveFailed }));

export const saveFavoritesThunk = createAsyncThunk('favorites/save', saveFavoritesPayloadCreator);

/**
 * Changes the current user's favorites (see applyFavoritesChange in util/favorites.js for the
 * changes). Resolves to { error: code } when the change is refused or saving fails.
 *
 * @param {Object} change
 * @returns {Function} thunk
 */
export const changeFavorites = change => (dispatch, getState) => {
  const { inProgress } = getState().favorites || {};
  if (inProgress) {
    return Promise.resolve({ error: null });
  }
  let optimistic;
  try {
    optimistic = applyFavoritesChange(selectFavorites(getState()), change);
  } catch (e) {
    dispatch(setFavoritesError({ code: e.code, change }));
    return Promise.resolve({ error: e.code });
  }
  return dispatch(saveFavoritesThunk({ change, optimistic })).then(action =>
    action.error ? { error: action.payload?.code || FAVORITES_ERROR_CODES.saveFailed } : {}
  );
};

// ================ Slice ================ //

const favoritesSlice = createSlice({
  name: 'favorites',
  initialState: {
    // { favorites, collections } shown while a change is saved
    optimistic: null,
    inProgress: false,
    // { code, change } of the last refused or failed change
    error: null,
  },
  reducers: {
    setFavoritesError: (state, action) => {
      state.error = action.payload;
    },
    clearFavoritesError: state => {
      state.error = null;
    },
  },
  extraReducers: builder => {
    builder
      .addCase(saveFavoritesThunk.pending, (state, action) => {
        state.optimistic = action.meta.arg.optimistic;
        state.inProgress = true;
        state.error = null;
      })
      .addCase(saveFavoritesThunk.fulfilled, state => {
        state.optimistic = null;
        state.inProgress = false;
      })
      .addCase(saveFavoritesThunk.rejected, (state, action) => {
        state.optimistic = null;
        state.inProgress = false;
        state.error = { code: action.payload?.code, change: action.meta.arg.change };
      });
  },
});

export const { setFavoritesError, clearFavoritesError } = favoritesSlice.actions;

export default favoritesSlice.reducer;
