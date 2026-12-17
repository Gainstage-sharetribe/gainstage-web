import {
  COLLECTIONS_LIMIT,
  FAVORITES_LIMIT,
  applyFavoritesChange,
  normalizeCollectionName,
  readFavorites,
  toPrivateData,
  validateCollectionName,
} from './favorites';

const userWith = privateData => ({ attributes: { profile: { privateData } } });

const codeOf = fn => {
  try {
    fn();
  } catch (e) {
    return e.code;
  }
  return null;
};

const data = (favorites = [], collections = []) => ({ favorites, collections });
const collection = (id, name, listingIds = []) => ({ id, name, listingIds });

describe('readFavorites', () => {
  it('returns empty data for a user without favorites', () => {
    expect(readFavorites(null)).toEqual(data());
    expect(readFavorites(userWith({}))).toEqual(data());
  });

  it('drops duplicates, unknown values and collection listings that are not favorites', () => {
    const user = userWith({
      favorites: ['a', 'a', 'b', null, 3],
      favoriteCollections: [
        { id: 'c1', name: 'Mixing', listingIds: ['a', 'x', 'a'] },
        { id: '', name: 'Broken' },
        null,
      ],
    });
    expect(readFavorites(user)).toEqual(data(['a', 'b'], [collection('c1', 'Mixing', ['a'])]));
  });

  it('round trips through toPrivateData', () => {
    const d = data(['a'], [collection('c1', 'Mixing', ['a'])]);
    expect(readFavorites(userWith(toPrivateData(d)))).toEqual(d);
  });
});

describe('validateCollectionName', () => {
  const collections = [collection('c1', 'Mixing engineers')];

  it('accepts a new name and normalizes spaces', () => {
    expect(validateCollectionName('  Mastering ', collections)).toBeNull();
    expect(normalizeCollectionName('  Mixing   and  mastering ')).toBe('Mixing and mastering');
  });

  it('refuses empty, too long, reserved and taken names', () => {
    expect(validateCollectionName('   ', collections)).toBe('name-required');
    expect(validateCollectionName('x'.repeat(41), collections)).toBe('name-too-long');
    expect(validateCollectionName('All Favorites', collections)).toBe('name-reserved');
    expect(validateCollectionName('mixing ENGINEERS', collections)).toBe('name-taken');
  });

  it('lets a collection keep its own name when renamed', () => {
    expect(validateCollectionName('Mixing Engineers', collections, 'c1')).toBeNull();
  });
});

describe('applyFavoritesChange', () => {
  it('adds a favorite once', () => {
    const added = applyFavoritesChange(data(['a']), { type: 'add', listingId: 'b' });
    expect(added.favorites).toEqual(['a', 'b']);
    expect(applyFavoritesChange(added, { type: 'add', listingId: 'b' })).toBe(added);
  });

  it('refuses a favorite over the limit', () => {
    const full = data(Array.from({ length: FAVORITES_LIMIT }, (_, i) => `l${i}`));
    expect(codeOf(() => applyFavoritesChange(full, { type: 'add', listingId: 'new' }))).toBe(
      'favorites-limit'
    );
  });

  it('removing a favorite removes it from every collection', () => {
    const before = data(
      ['a', 'b'],
      [collection('c1', 'One', ['a', 'b']), collection('c2', 'Two', ['a'])]
    );
    expect(applyFavoritesChange(before, { type: 'remove', listingId: 'a' })).toEqual(
      data(['b'], [collection('c1', 'One', ['b']), collection('c2', 'Two', [])])
    );
  });

  it('adding to a collection also adds to All favorites', () => {
    const before = data([], [collection('c1', 'One')]);
    const change = { type: 'setInCollection', collectionId: 'c1', listingId: 'a', isIn: true };
    expect(applyFavoritesChange(before, change)).toEqual(
      data(['a'], [collection('c1', 'One', ['a'])])
    );
  });

  it('removing from a collection keeps the favorite', () => {
    const before = data(['a'], [collection('c1', 'One', ['a'])]);
    const change = { type: 'setInCollection', collectionId: 'c1', listingId: 'a', isIn: false };
    expect(applyFavoritesChange(before, change)).toEqual(data(['a'], [collection('c1', 'One')]));
  });

  it('refuses a collection that no longer exists', () => {
    const change = { type: 'setInCollection', collectionId: 'gone', listingId: 'a', isIn: true };
    expect(codeOf(() => applyFavoritesChange(data(), change))).toBe('collection-missing');
    const rename = { type: 'renameCollection', collectionId: 'gone', name: 'New' };
    expect(codeOf(() => applyFavoritesChange(data(), rename))).toBe('collection-missing');
  });

  it('creates a collection with the listing in it', () => {
    const change = {
      type: 'createCollection',
      collectionId: 'c1',
      name: ' Venues ',
      listingId: 'a',
    };
    expect(applyFavoritesChange(data(), change)).toEqual(
      data(['a'], [collection('c1', 'Venues', ['a'])])
    );
  });

  it('creates an empty collection without a listing', () => {
    const change = { type: 'createCollection', collectionId: 'c1', name: 'Venues' };
    expect(applyFavoritesChange(data(['a']), change)).toEqual(
      data(['a'], [collection('c1', 'Venues')])
    );
  });

  it('refuses a collection over the limit or with a bad name', () => {
    const full = data(
      [],
      Array.from({ length: COLLECTIONS_LIMIT }, (_, i) => collection(`c${i}`, `List ${i}`))
    );
    const create = { type: 'createCollection', collectionId: 'new', name: 'Another' };
    expect(codeOf(() => applyFavoritesChange(full, create))).toBe('collections-limit');

    const taken = { type: 'createCollection', collectionId: 'new', name: 'list 1' };
    const fewer = data([], full.collections.slice(0, 2));
    expect(codeOf(() => applyFavoritesChange(fewer, taken))).toBe('name-taken');
  });

  it('renames and deletes a collection, keeping its listings in All favorites', () => {
    const before = data(['a'], [collection('c1', 'One', ['a'])]);
    const renamed = applyFavoritesChange(before, {
      type: 'renameCollection',
      collectionId: 'c1',
      name: 'Studios',
    });
    expect(renamed.collections[0].name).toBe('Studios');
    expect(applyFavoritesChange(renamed, { type: 'deleteCollection', collectionId: 'c1' })).toEqual(
      data(['a'])
    );
  });
});
