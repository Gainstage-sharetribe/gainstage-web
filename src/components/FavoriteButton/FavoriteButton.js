import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useHistory, useLocation } from 'react-router-dom';
import classNames from 'classnames';

import { useConfiguration } from '../../context/configurationContext';
import { useRouteConfiguration } from '../../context/routeConfigurationContext';
import { FormattedMessage, useIntl } from '../../util/reactIntl';
import { pathByRouteName } from '../../util/routes';
import { showFavoritesForUser } from '../../util/userHelpers';
import {
  changeFavorites,
  clearFavoritesError,
  isFavoriteSelector,
} from '../../ducks/favorites.duck';

import SaveToCollectionModal from './SaveToCollectionModal';
import css from './FavoriteButton.module.css';

const IconHeart = ({ filled }) => (
  <svg
    className={css.icon}
    viewBox="0 0 24 24"
    width="20"
    height="20"
    fill={filled ? 'currentColor' : 'none'}
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
  </svg>
);

/**
 * The heart on listings (Instagram-style saving).
 *
 * - Logged out: goes to log in, and back to this page afterwards. Nothing is saved: the visitor
 *   taps the heart again.
 * - Empty heart: saves the listing to All favorites at once and opens "Save to collection", where
 *   it can also go into collections.
 * - Filled heart: opens "Save to collection" (change collections, or remove from favorites).
 *
 * Not shown to user types without the customer role (providers).
 *
 * The button sits outside the listing card's link, so clicking it never opens the listing.
 *
 * @component
 * @param {Object} props
 * @param {string} props.listingId listing uuid
 * @param {string} props.listingTitle for the button's label
 * @param {'icon'|'pill'} [props.variant] icon: round button over a card photo; pill: listing page
 * @param {string?} props.className
 * @returns {JSX.Element|null}
 */
const FavoriteButton = props => {
  const { listingId, listingTitle, variant = 'icon', className } = props;
  const intl = useIntl();
  const dispatch = useDispatch();
  const history = useHistory();
  const location = useLocation();
  const config = useConfiguration();
  const routeConfiguration = useRouteConfiguration();
  const isLoggedIn = useSelector(state => !!state.user?.currentUser?.id);
  const isAllowed = useSelector(state => showFavoritesForUser(config, state.user?.currentUser));
  const isSaved = useSelector(state => isFavoriteSelector(state, listingId));
  const [isOpen, setIsOpen] = useState(false);

  // Pages are rendered on the server without the current user, so every heart starts empty.
  // Hydration keeps the server's attributes, so the saved state is shown once mounted.
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
  }, []);
  const isFavorite = isMounted && isSaved;

  if (isMounted && !isAllowed) {
    return null;
  }

  const handleClick = e => {
    e.preventDefault();
    e.stopPropagation();
    if (!isLoggedIn) {
      const from = `${location.pathname}${location.search}${location.hash}`;
      history.push(pathByRouteName('LoginPage', routeConfiguration), { from });
      return;
    }
    dispatch(clearFavoritesError());
    if (!isFavorite) {
      dispatch(changeFavorites({ type: 'add', listingId }));
    }
    setIsOpen(true);
  };

  const isIcon = variant === 'icon';
  const label = intl.formatMessage(
    { id: isFavorite ? 'FavoriteButton.edit' : 'FavoriteButton.save' },
    { title: listingTitle }
  );

  return (
    // Clicks inside the modal (rendered in a portal) bubble through React to the heart's
    // parents, e.g. the listing photo that opens the image carousel: they stop here
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <span className={classNames(css.root, className)} onClick={e => e.stopPropagation()}>
      <button
        type="button"
        className={classNames(isIcon ? css.iconButton : css.pill, { [css.active]: isFavorite })}
        onClick={handleClick}
        aria-label={isIcon ? label : undefined}
        aria-haspopup="dialog"
        title={isIcon ? label : undefined}
      >
        <IconHeart filled={isFavorite} />
        {isIcon ? null : (
          <FormattedMessage id={isFavorite ? 'FavoriteButton.saved' : 'FavoriteButton.savePill'} />
        )}
      </button>
      {isOpen ? (
        <SaveToCollectionModal
          listingId={listingId}
          listingTitle={listingTitle}
          onClose={() => setIsOpen(false)}
        />
      ) : null}
    </span>
  );
};

export default FavoriteButton;
