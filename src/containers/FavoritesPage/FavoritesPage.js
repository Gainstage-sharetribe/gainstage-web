import React, { useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useHistory, useParams } from 'react-router-dom';
import classNames from 'classnames';

import { useConfiguration } from '../../context/configurationContext';
import { useRouteConfiguration } from '../../context/routeConfigurationContext';
import { FormattedMessage, useIntl } from '../../util/reactIntl';
import { pathByRouteName } from '../../util/routes';
import { showFavoritesForUser } from '../../util/userHelpers';
import { COLLECTIONS_LIMIT, favoritesErrorValues, newCollectionId } from '../../util/favorites';
import { makeGetListingsByIdSelector } from '../../ducks/marketplaceData.duck';
import { isScrollingDisabled, manageDisableScrolling } from '../../ducks/ui.duck';
import { changeFavorites, selectFavorites } from '../../ducks/favorites.duck';
import {
  CollectionNameForm,
  LayoutSingleColumn,
  ListingCard,
  Modal,
  NamedLink,
  NamedRedirect,
  Page,
  ResponsiveImage,
} from '../../components';

import TopbarContainer from '../TopbarContainer/TopbarContainer';
import FooterContainer from '../FooterContainer/FooterContainer';

import css from './FavoritesPage.module.css';

const renderSizes = ['(max-width: 549px) 100vw', '(max-width: 1023px) 50vw', '33vw'].join(', ');

// Name errors show in the name forms; other refused or failed changes show on the page
const isFormChange = change =>
  change?.type === 'createCollection' || change?.type === 'renameCollection';

const IconHeart = () => (
  <svg
    viewBox="0 0 24 24"
    width="28"
    height="28"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
  </svg>
);

/**
 * One collection tile: cover (the latest saved listing's photo), name and count.
 */
const CollectionTile = props => {
  const { name, listings, linkProps, isActive, variantPrefix } = props;
  const cover = listings.find(l => l.images?.length > 0)?.images[0];
  return (
    <li className={css.tileItem}>
      <NamedLink
        {...linkProps}
        className={classNames(css.tile, { [css.tileActive]: isActive })}
        aria-current={isActive ? 'page' : undefined}
      >
        <span className={css.tileCover}>
          {cover ? (
            <ResponsiveImage
              rootClassName={css.tileImage}
              alt=""
              image={cover}
              variants={[variantPrefix, `${variantPrefix}-2x`]}
              sizes="160px"
            />
          ) : (
            <span className={css.tilePlaceholder}>
              <IconHeart />
            </span>
          )}
        </span>
        <span className={css.tileName}>{name}</span>
        <span className={css.tileCount}>
          <FormattedMessage id="FavoritesPage.count" values={{ count: listings.length }} />
        </span>
      </NamedLink>
    </li>
  );
};

/**
 * The tiles row: All favorites, the collections, and "New collection" (until the limit).
 */
const CollectionTiles = props => {
  const { tiles, collections, inProgress, variantPrefix } = props;
  const intl = useIntl();
  const dispatch = useDispatch();
  const history = useHistory();
  const routeConfiguration = useRouteConfiguration();
  const [isCreating, setIsCreating] = useState(false);
  const canCreate = collections.length < COLLECTIONS_LIMIT;

  const handleCreate = name => {
    const collectionId = newCollectionId();
    return dispatch(changeFavorites({ type: 'createCollection', collectionId, name })).then(
      result => {
        if (!result.error) {
          setIsCreating(false);
          history.push(
            pathByRouteName('FavoritesCollectionPage', routeConfiguration, { collectionId })
          );
        }
        return result;
      }
    );
  };

  return (
    <>
      <nav aria-label={intl.formatMessage({ id: 'FavoritesPage.collectionsLabel' })}>
        <ul className={css.tiles}>
          {tiles.map(({ key, ...tile }) => (
            <CollectionTile key={key} {...tile} variantPrefix={variantPrefix} />
          ))}
          {canCreate && !isCreating ? (
            <li className={css.tileItem}>
              <button type="button" className={css.newTile} onClick={() => setIsCreating(true)}>
                <span className={css.newTilePlus} aria-hidden="true">
                  +
                </span>
                <FormattedMessage id="FavoritesPage.newCollection" />
              </button>
            </li>
          ) : null}
        </ul>
      </nav>
      {isCreating ? (
        <CollectionNameForm
          id="FavoritesPage.new"
          className={css.nameForm}
          collections={collections}
          submitMessageId="FavoritesPage.create"
          onSubmit={handleCreate}
          onCancel={() => setIsCreating(false)}
          disabled={inProgress}
        />
      ) : null}
      {canCreate ? null : (
        <p className={css.hint}>
          <FormattedMessage id="FavoritesPage.limitReached" values={favoritesErrorValues} />
        </p>
      )}
    </>
  );
};

/**
 * Confirmation before a collection is deleted.
 */
const DeleteCollectionModal = props => {
  const { collection, isOpen, onClose, onDelete, inProgress } = props;
  const dispatch = useDispatch();
  const onManageDisableScrolling = (componentId, disableScrolling) =>
    dispatch(manageDisableScrolling(componentId, disableScrolling));

  return (
    <Modal
      id="FavoritesPage.deleteCollection"
      isOpen={isOpen}
      onClose={onClose}
      onManageDisableScrolling={onManageDisableScrolling}
      usePortal
    >
      <h2 className={css.modalTitle}>
        <FormattedMessage id="FavoritesPage.deleteTitle" values={{ name: collection.name }} />
      </h2>
      <p className={css.modalText}>
        <FormattedMessage id="FavoritesPage.deleteText" />
      </p>
      <div className={css.modalActions}>
        <button type="button" className={css.cancelButton} onClick={onClose}>
          <FormattedMessage id="FavoritesPage.cancel" />
        </button>
        <button type="button" className={css.deleteButton} onClick={onDelete} disabled={inProgress}>
          <FormattedMessage id="FavoritesPage.deleteConfirm" />
        </button>
      </div>
    </Modal>
  );
};

/**
 * Heading of the selected collection, with Rename and Delete.
 */
const CollectionHeader = props => {
  const { collection, collections, inProgress } = props;
  const dispatch = useDispatch();
  const history = useHistory();
  const routeConfiguration = useRouteConfiguration();
  const [isRenaming, setIsRenaming] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const handleRename = name =>
    dispatch(changeFavorites({ type: 'renameCollection', collectionId: collection.id, name })).then(
      result => {
        if (!result.error) {
          setIsRenaming(false);
        }
        return result;
      }
    );

  const handleDelete = () =>
    dispatch(changeFavorites({ type: 'deleteCollection', collectionId: collection.id })).then(
      result => {
        if (!result.error) {
          setIsDeleteOpen(false);
          history.push(pathByRouteName('FavoritesPage', routeConfiguration));
        }
      }
    );

  return (
    <>
      <div className={css.collectionHeader}>
        <h2 className={css.collectionName}>{collection.name}</h2>
        {isRenaming ? null : (
          <div className={css.collectionActions}>
            <button type="button" className={css.textButton} onClick={() => setIsRenaming(true)}>
              <FormattedMessage id="FavoritesPage.rename" />
            </button>
            <button
              type="button"
              className={classNames(css.textButton, css.dangerButton)}
              onClick={() => setIsDeleteOpen(true)}
            >
              <FormattedMessage id="FavoritesPage.delete" />
            </button>
          </div>
        )}
      </div>
      {isRenaming ? (
        <CollectionNameForm
          id={`FavoritesPage.rename.${collection.id}`}
          className={css.nameForm}
          initialName={collection.name}
          collections={collections}
          exceptId={collection.id}
          submitMessageId="FavoritesPage.save"
          onSubmit={handleRename}
          onCancel={() => setIsRenaming(false)}
          disabled={inProgress}
        />
      ) : null}
      <DeleteCollectionModal
        collection={collection}
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onDelete={handleDelete}
        inProgress={inProgress}
      />
    </>
  );
};

/**
 * The listings of the selected collection (or All favorites), with loading, error and empty
 * states. In a collection, each card can be taken out of it.
 */
const FavoriteListings = props => {
  const { collection, listings, isLoading, isLoaded, queryError, inProgress } = props;
  const dispatch = useDispatch();

  const handleRemoveFromCollection = listingId =>
    dispatch(
      changeFavorites({
        type: 'setInCollection',
        collectionId: collection.id,
        listingId,
        isIn: false,
      })
    );

  const emptyKey = collection ? 'emptyCollection' : 'empty';

  return (
    <>
      {isLoading ? (
        <p className={css.status} role="status">
          <FormattedMessage id="FavoritesPage.loading" />
        </p>
      ) : null}
      {queryError ? (
        <p className={css.error} role="alert">
          <FormattedMessage id="FavoritesPage.queryError" />
        </p>
      ) : null}

      {isLoaded && listings.length === 0 ? (
        <div className={css.empty}>
          <p className={css.emptyTitle}>
            <FormattedMessage id={`FavoritesPage.${emptyKey}Title`} />
          </p>
          <p className={css.emptyText}>
            <FormattedMessage id={`FavoritesPage.${emptyKey}Text`} />
          </p>
          <NamedLink name="SearchPage" className={css.browseLink}>
            <FormattedMessage id="FavoritesPage.browse" />
          </NamedLink>
        </div>
      ) : null}

      {listings.length > 0 ? (
        <ul className={css.cards}>
          {listings.map(listing => (
            <li key={listing.id.uuid} className={css.card}>
              <ListingCard listing={listing} renderSizes={renderSizes} />
              {collection ? (
                <button
                  type="button"
                  className={css.removeFromCollection}
                  onClick={() => handleRemoveFromCollection(listing.id.uuid)}
                  disabled={inProgress}
                >
                  <FormattedMessage id="FavoritesPage.removeFromCollection" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
};

/**
 * What the page shows: the selected collection (null for All favorites), the tiles and the
 * selected listings. Newest saved first; closed and deleted listings were not loaded, so they
 * drop out.
 */
const favoritesView = ({
  favorites,
  collections,
  collectionId,
  listingsById,
  allFavoritesName,
}) => {
  const pick = ids =>
    [...ids]
      .reverse()
      .map(id => listingsById.get(id))
      .filter(Boolean);
  const collection = collectionId ? collections.find(c => c.id === collectionId) || null : null;
  const tiles = [
    {
      key: 'all',
      name: allFavoritesName,
      listings: pick(favorites),
      linkProps: { name: 'FavoritesPage' },
      isActive: !collectionId,
    },
    ...collections.map(c => ({
      key: c.id,
      name: c.name,
      listings: pick(c.listingIds),
      linkProps: { name: 'FavoritesCollectionPage', params: { collectionId: c.id } },
      isActive: c.id === collectionId,
    })),
  ];
  const listings = collection ? pick(collection.listingIds) : collectionId ? [] : pick(favorites);
  return { collection, tiles, listings };
};

// Name errors show in the name forms; other refused or failed changes show on the page
const pageErrorCode = error => (error && !isFormChange(error.change) ? error.code : null);

/**
 * Favorites: All favorites plus the user's collections (at most COLLECTIONS_LIMIT), as tiles.
 * /favorites shows All favorites, /favorites/:collectionId one collection, which can be renamed
 * or deleted (its listings stay in All favorites). Logged-in users only (route auth), hidden
 * from search engines.
 *
 * @component
 * @returns {JSX.Element}
 */
const FavoritesPageContent = () => {
  const intl = useIntl();
  const config = useConfiguration();
  const { collectionId } = useParams();

  const scrollingDisabled = useSelector(isScrollingDisabled);
  const { favorites, collections } = useSelector(selectFavorites);
  const inProgress = useSelector(state => !!state.favorites?.inProgress);
  const favoritesError = useSelector(state => state.favorites?.error);
  const { listingIds, queryInProgress, queryError, loaded } = useSelector(
    state => state.FavoritesPage
  );
  const getListingsById = useMemo(makeGetListingsByIdSelector, []);
  const listingRefs = useMemo(() => listingIds.map(uuid => ({ uuid })), [listingIds]);
  const loadedListings = useSelector(state => getListingsById(state, listingRefs));
  const listingsById = useMemo(() => new Map(loadedListings.map(l => [l.id.uuid, l])), [
    loadedListings,
  ]);

  const allFavoritesName = intl.formatMessage({ id: 'FavoritesPage.allFavorites' });
  const { collection, tiles, listings } = favoritesView({
    favorites,
    collections,
    collectionId,
    listingsById,
    allFavoritesName,
  });
  if (collectionId && !collection && loaded) {
    // Unknown or deleted collection
    return <NamedRedirect name="FavoritesPage" />;
  }
  // Opened straight from a link: the collections come with the current user
  const isWaitingForCollection = !!collectionId && !collection;
  const shownError = pageErrorCode(favoritesError);
  const title = collection
    ? intl.formatMessage({ id: 'FavoritesPage.collectionTitle' }, { name: collection.name })
    : intl.formatMessage({ id: 'FavoritesPage.title' });

  return (
    <Page title={title} scrollingDisabled={scrollingDisabled} noIndex>
      <LayoutSingleColumn
        topbar={<TopbarContainer currentPage="FavoritesPage" />}
        footer={<FooterContainer />}
      >
        <div className={css.root}>
          <h1 className={css.heading}>
            <FormattedMessage id="FavoritesPage.heading" />
          </h1>

          <CollectionTiles
            tiles={tiles}
            collections={collections}
            inProgress={inProgress}
            variantPrefix={config.layout.listingImage.variantPrefix || 'listing-card'}
          />

          <section className={css.collection}>
            {collection ? (
              <CollectionHeader
                key={collection.id}
                collection={collection}
                collections={collections}
                inProgress={inProgress}
              />
            ) : (
              <h2 className={css.collectionName}>
                {isWaitingForCollection ? null : allFavoritesName}
              </h2>
            )}

            {shownError ? (
              <p className={css.error} role="alert">
                <FormattedMessage
                  id={`Favorites.error.${shownError}`}
                  values={favoritesErrorValues}
                />
              </p>
            ) : null}

            <FavoriteListings
              collection={collection}
              listings={listings}
              isLoading={(queryInProgress && !loaded) || isWaitingForCollection}
              isLoaded={loaded && !isWaitingForCollection}
              queryError={queryError}
              inProgress={inProgress}
            />
          </section>
        </div>
      </LayoutSingleColumn>
    </Page>
  );
};

/**
 * Favorites are for customers: other user types (providers) opening the link go to the
 * landing page.
 *
 * @returns {JSX.Element}
 */
const FavoritesPage = () => {
  const config = useConfiguration();
  const isAllowed = useSelector(state => showFavoritesForUser(config, state.user?.currentUser));
  return isAllowed ? <FavoritesPageContent /> : <NamedRedirect name="LandingPage" />;
};

export default FavoritesPage;
