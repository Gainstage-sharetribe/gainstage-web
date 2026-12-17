import configureStore from '../store';
import { changeFavorites, selectFavorites } from './favorites.duck';

const userEntity = privateData => ({
  id: { uuid: 'user-1' },
  type: 'currentUser',
  attributes: { profile: { privateData } },
});

// sdk.currentUser.show / updateProfile responses in the SDK's shape
const response = privateData => ({
  data: {
    data: {
      id: { uuid: 'user-1' },
      type: 'currentUser',
      attributes: { profile: { privateData } },
    },
    included: [],
  },
});

const setup = ({ local, latest, failSave = false }) => {
  let saved = null;
  const sdk = {
    currentUser: {
      show: jest.fn(() => Promise.resolve(response(latest))),
      updateProfile: jest.fn(({ privateData }) => {
        if (failSave) {
          return Promise.reject(new Error('network'));
        }
        saved = { ...latest, ...privateData };
        return Promise.resolve(response(saved));
      }),
    },
  };
  const store = configureStore({
    initialState: { user: { currentUser: userEntity(local) } },
    sdk,
  });
  return { store, sdk, getSaved: () => saved };
};

describe('changeFavorites', () => {
  it('applies the change to the latest data, so another tab is not overwritten', async () => {
    const { store, sdk, getSaved } = setup({
      local: { favorites: ['a'] },
      latest: { favorites: ['a', 'b'], favoriteCollections: [] },
    });

    const result = await store.dispatch(changeFavorites({ type: 'add', listingId: 'c' }));

    expect(result).toEqual({});
    expect(sdk.currentUser.updateProfile).toHaveBeenCalledTimes(1);
    expect(getSaved().favorites).toEqual(['a', 'b', 'c']);
    expect(selectFavorites(store.getState()).favorites).toEqual(['a', 'b', 'c']);
  });

  it('shows the change at once and goes back when saving fails', async () => {
    const { store } = setup({
      local: { favorites: [] },
      latest: { favorites: [] },
      failSave: true,
    });

    const promise = store.dispatch(changeFavorites({ type: 'add', listingId: 'a' }));
    expect(selectFavorites(store.getState()).favorites).toEqual(['a']);

    expect(await promise).toEqual({ error: 'save-failed' });
    expect(selectFavorites(store.getState()).favorites).toEqual([]);
    expect(store.getState().favorites.error.code).toBe('save-failed');
  });

  it('refuses a collection deleted in another tab and shows the latest data', async () => {
    const collection = { id: 'c1', name: 'One', listingIds: [] };
    const { store, sdk } = setup({
      local: { favorites: ['a'], favoriteCollections: [collection] },
      latest: { favorites: ['a'], favoriteCollections: [] },
    });

    const result = await store.dispatch(
      changeFavorites({ type: 'setInCollection', collectionId: 'c1', listingId: 'a', isIn: true })
    );

    expect(result).toEqual({ error: 'collection-missing' });
    expect(sdk.currentUser.updateProfile).not.toHaveBeenCalled();
    expect(selectFavorites(store.getState()).collections).toEqual([]);
  });

  it('refuses a change over the limits without calling the API', async () => {
    const collections = Array.from({ length: 5 }, (_, i) => ({
      id: `c${i}`,
      name: `List ${i}`,
      listingIds: [],
    }));
    const { store, sdk } = setup({
      local: { favorites: [], favoriteCollections: collections },
      latest: { favorites: [], favoriteCollections: collections },
    });

    const result = await store.dispatch(
      changeFavorites({ type: 'createCollection', collectionId: 'new', name: 'Another' })
    );

    expect(result).toEqual({ error: 'collections-limit' });
    expect(sdk.currentUser.show).not.toHaveBeenCalled();
  });
});
