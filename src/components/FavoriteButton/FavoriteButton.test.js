import React from 'react';
import '@testing-library/jest-dom';
import { Route } from 'react-router-dom';

import {
  getHostedConfiguration,
  renderWithProviders as render,
  testingLibrary,
} from '../../util/testHelpers';
import { changeFavorites } from '../../ducks/favorites.duck';

import FavoriteButton from './FavoriteButton';

const { screen, userEvent } = testingLibrary;

jest.mock('../../ducks/favorites.duck', () => {
  const actual = jest.requireActual('../../ducks/favorites.duck');
  return {
    ...actual,
    changeFavorites: jest.fn(),
  };
});

const userState = privateData => ({
  user: {
    currentUser: {
      id: { uuid: 'user-1' },
      type: 'currentUser',
      attributes: { profile: { privateData } },
    },
  },
});

const collections = count =>
  Array.from({ length: count }, (_, i) => ({ id: `c${i}`, name: `List ${i}`, listingIds: [] }));

// Shows where a click on the heart led (the login page gets the page to come back to)
const LoginRoute = () => (
  <Route path="/login" render={({ location }) => <p>login, back to {location.state?.from}</p>} />
);

describe('FavoriteButton', () => {
  beforeEach(() => {
    // Mock implementations are reset before each test (Jest resetMocks)
    changeFavorites.mockImplementation(() => () => Promise.resolve({}));
  });

  it('sends a logged-out visitor to log in without saving', async () => {
    const user = userEvent.setup();
    render(
      <>
        <FavoriteButton listingId="l1" listingTitle="Mixing" />
        <LoginRoute />
      </>,
      { withPortals: true }
    );

    await user.click(screen.getByRole('button', { name: 'FavoriteButton.save' }));

    expect(screen.getByText('login, back to /')).toBeInTheDocument();
    expect(changeFavorites).not.toHaveBeenCalled();
    expect(screen.queryByText('SaveToCollectionModal.title')).not.toBeInTheDocument();
  });

  it('saves to All favorites and opens Save to collection', async () => {
    const user = userEvent.setup();
    render(<FavoriteButton listingId="l1" listingTitle="Mixing" />, {
      withPortals: true,
      initialState: userState({ favorites: [], favoriteCollections: collections(2) }),
    });

    await user.click(screen.getByRole('button', { name: 'FavoriteButton.save' }));

    expect(changeFavorites).toHaveBeenCalledWith({ type: 'add', listingId: 'l1' });
    expect(screen.getByText('SaveToCollectionModal.title')).toBeInTheDocument();
    expect(screen.getByLabelText(/List 0/)).not.toBeChecked();
    expect(screen.getByLabelText(/List 1/)).not.toBeChecked();
  });

  it('a saved listing opens the modal without saving again, and changes collections', async () => {
    const user = userEvent.setup();
    const saved = collections(2);
    saved[1].listingIds = ['l1'];
    render(<FavoriteButton listingId="l1" listingTitle="Mixing" />, {
      withPortals: true,
      initialState: userState({ favorites: ['l1'], favoriteCollections: saved }),
    });

    await user.click(screen.getByRole('button', { name: 'FavoriteButton.edit' }));
    expect(changeFavorites).not.toHaveBeenCalled();
    expect(screen.getByText('SaveToCollectionModal.savedToAll')).toBeInTheDocument();
    expect(screen.getByLabelText(/List 1/)).toBeChecked();

    await user.click(screen.getByLabelText(/List 0/));
    expect(changeFavorites).toHaveBeenLastCalledWith({
      type: 'setInCollection',
      collectionId: 'c0',
      listingId: 'l1',
      isIn: true,
    });

    await user.click(screen.getByRole('button', { name: 'SaveToCollectionModal.remove' }));
    expect(changeFavorites).toHaveBeenLastCalledWith({ type: 'remove', listingId: 'l1' });
  });

  it('checks a new collection name before creating it', async () => {
    const user = userEvent.setup();
    render(<FavoriteButton listingId="l1" listingTitle="Mixing" />, {
      withPortals: true,
      initialState: userState({ favorites: ['l1'], favoriteCollections: collections(1) }),
    });

    await user.click(screen.getByRole('button', { name: 'FavoriteButton.edit' }));
    await user.click(screen.getByRole('button', { name: 'SaveToCollectionModal.newCollection' }));
    const input = screen.getByLabelText('CollectionNameForm.label');

    await user.type(input, 'list 0');
    await user.click(screen.getByRole('button', { name: 'SaveToCollectionModal.create' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Favorites.error.name-taken');
    expect(changeFavorites).not.toHaveBeenCalled();

    await user.clear(input);
    await user.type(input, '  Venues ');
    await user.click(screen.getByRole('button', { name: 'SaveToCollectionModal.create' }));
    expect(changeFavorites).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'createCollection', name: 'Venues', listingId: 'l1' })
    );
  });

  it('offers no new collection at the limit of 5', async () => {
    const user = userEvent.setup();
    render(<FavoriteButton listingId="l1" listingTitle="Mixing" />, {
      withPortals: true,
      initialState: userState({ favorites: ['l1'], favoriteCollections: collections(5) }),
    });

    await user.click(screen.getByRole('button', { name: 'FavoriteButton.edit' }));
    expect(
      screen.queryByRole('button', { name: 'SaveToCollectionModal.newCollection' })
    ).not.toBeInTheDocument();
    expect(screen.getByText('SaveToCollectionModal.limitReached')).toBeInTheDocument();
  });

  it('is not shown to providers', () => {
    const state = userState({ favorites: ['l1'] });
    state.user.currentUser.attributes.profile.publicData = { userType: 'provider' };
    const config = {
      ...getHostedConfiguration(),
      userTypes: {
        userTypes: [
          { id: 'provider', label: 'Provider', roles: { customer: false, provider: true } },
        ],
      },
    };
    render(<FavoriteButton listingId="l1" listingTitle="Mixing" />, {
      initialState: state,
      config,
    });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
