import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { FormattedMessage, useIntl } from '../../util/reactIntl';
import { COLLECTIONS_LIMIT, favoritesErrorValues, newCollectionId } from '../../util/favorites';
import { manageDisableScrolling } from '../../ducks/ui.duck';
import { changeFavorites, selectFavorites } from '../../ducks/favorites.duck';

import Modal from '../Modal/Modal';
import CollectionNameForm from '../CollectionNameForm/CollectionNameForm';

import css from './FavoriteButton.module.css';

const IconCheck = () => (
  <svg
    className={css.checkIcon}
    viewBox="0 0 24 24"
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

// Name errors show in the name form; other refused or failed changes show in the modal
const isFormChange = change =>
  change?.type === 'createCollection' || change?.type === 'renameCollection';

/**
 * "Save to collection": shown after the heart is tapped. Lists the user's collections with a
 * checkbox each, creates new ones (at most COLLECTIONS_LIMIT), and removes the listing from
 * favorites.
 *
 * @component
 * @param {Object} props
 * @param {string} props.listingId listing uuid
 * @param {string} props.listingTitle
 * @param {Function} props.onClose
 * @returns {JSX.Element}
 */
const SaveToCollectionModal = props => {
  const { listingId, listingTitle, onClose } = props;
  const intl = useIntl();
  const dispatch = useDispatch();
  const { favorites, collections } = useSelector(selectFavorites);
  const inProgress = useSelector(state => !!state.favorites?.inProgress);
  const error = useSelector(state => state.favorites?.error);
  const [isCreating, setIsCreating] = useState(false);

  const isFavorite = favorites.includes(listingId);
  const canCreate = collections.length < COLLECTIONS_LIMIT;
  const modalId = `SaveToCollectionModal.${listingId}`;
  const shownError = error && !isFormChange(error.change) ? error.code : null;

  const onManageDisableScrolling = (componentId, disableScrolling) =>
    dispatch(manageDisableScrolling(componentId, disableScrolling));

  const handleToggle = (collectionId, isIn) =>
    dispatch(changeFavorites({ type: 'setInCollection', collectionId, listingId, isIn }));

  const handleCreate = name =>
    dispatch(
      changeFavorites({
        type: 'createCollection',
        collectionId: newCollectionId(),
        name,
        listingId,
      })
    ).then(result => {
      if (!result.error) {
        setIsCreating(false);
      }
      return result;
    });

  const handleRemove = () =>
    dispatch(changeFavorites({ type: 'remove', listingId })).then(result => {
      if (!result.error) {
        onClose();
      }
    });

  return (
    <Modal
      id={modalId}
      isOpen
      onClose={onClose}
      onManageDisableScrolling={onManageDisableScrolling}
      usePortal
    >
      <div className={css.modalContent}>
        <h2 className={css.modalTitle}>
          <FormattedMessage id="SaveToCollectionModal.title" />
        </h2>
        <p className={css.listingTitle}>{listingTitle}</p>

        <p className={css.savedStatus} role="status">
          {isFavorite ? (
            <>
              <IconCheck />
              <FormattedMessage id="SaveToCollectionModal.savedToAll" />
            </>
          ) : (
            <FormattedMessage id="SaveToCollectionModal.notSaved" />
          )}
        </p>

        <h3 className={css.sectionTitle}>
          <FormattedMessage id="SaveToCollectionModal.collections" />
        </h3>
        {collections.length > 0 ? (
          <ul className={css.collectionList}>
            {collections.map(collection => {
              const inputId = `${modalId}.${collection.id}`;
              const isIn = collection.listingIds.includes(listingId);
              return (
                <li key={collection.id} className={css.collectionItem}>
                  <input
                    id={inputId}
                    className={css.checkbox}
                    type="checkbox"
                    checked={isIn}
                    disabled={inProgress}
                    onChange={e => handleToggle(collection.id, e.target.checked)}
                  />
                  <label className={css.collectionLabel} htmlFor={inputId}>
                    <span className={css.collectionName}>{collection.name}</span>
                    <span className={css.collectionCount}>
                      <FormattedMessage
                        id="SaveToCollectionModal.count"
                        values={{ count: collection.listingIds.length }}
                      />
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={css.hint}>
            <FormattedMessage id="SaveToCollectionModal.noCollections" />
          </p>
        )}

        {isCreating ? (
          <CollectionNameForm
            id={`${modalId}.new`}
            className={css.newCollectionForm}
            collections={collections}
            submitMessageId="SaveToCollectionModal.create"
            onSubmit={handleCreate}
            onCancel={() => setIsCreating(false)}
            disabled={inProgress}
          />
        ) : canCreate ? (
          <button
            type="button"
            className={css.newCollectionButton}
            onClick={() => setIsCreating(true)}
          >
            <FormattedMessage id="SaveToCollectionModal.newCollection" />
          </button>
        ) : (
          <p className={css.hint}>
            <FormattedMessage
              id="SaveToCollectionModal.limitReached"
              values={favoritesErrorValues}
            />
          </p>
        )}

        {shownError ? (
          <p className={css.modalError} role="alert">
            {intl.formatMessage({ id: `Favorites.error.${shownError}` }, favoritesErrorValues)}
          </p>
        ) : null}

        <div className={css.modalActions}>
          {isFavorite ? (
            <button
              type="button"
              className={css.removeButton}
              onClick={handleRemove}
              disabled={inProgress}
            >
              <FormattedMessage id="SaveToCollectionModal.remove" />
            </button>
          ) : null}
          <button type="button" className={css.doneButton} onClick={onClose}>
            <FormattedMessage id="SaveToCollectionModal.done" />
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default SaveToCollectionModal;
