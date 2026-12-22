// ⚠️ If you modify the styling of this component and you're using the SectionListings component in your marketplace (featured listings)
// please reflect those changes in the calculateCarouselHeight function in SectionListing.js to avoid layout issues
import React, { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import classNames from 'classnames';

import { useConfiguration } from '../../context/configurationContext';

import { useIntl } from '../../util/reactIntl';
import { requireListingImage } from '../../util/configHelpers';
import { lazyLoadWithDimensions } from '../../util/uiHelpers';
import { createSlug } from '../../util/urlHelpers';

import {
  AspectRatioWrapper,
  NamedLink,
  ResponsiveImage,
  ListingCardThumbnail,
} from '../../components';

import FavoriteButton from '../FavoriteButton/FavoriteButton';
import IconReviewStar from '../IconReviewStar/IconReviewStar';

import { getListingCardTranslations } from './ListingCard.helpers';

import css from './ListingCard.module.css';

const LazyImage = lazyLoadWithDimensions(ResponsiveImage, { nearViewportMargin: 600 });

/**
 * Average rating and review count, e.g. "★ 4.5 (2)". Screen readers get it from the card
 * link's label, so this is hidden from them.
 *
 * @param {Object} props
 * @param {string} props.average formatted average, e.g. "4.5"
 * @param {string} props.count formatted review count, e.g. "(2)"
 * @param {string} props.label e.g. "Rated 4.5 out of 5 from 2 reviews" (tooltip)
 * @returns {JSX.Element}
 */
const ListingCardRating = ({ average, count, label }) => (
  <span className={css.rating} title={label} aria-hidden="true">
    <IconReviewStar className={css.ratingStar} isFilled />
    <span className={css.ratingAverage}>{average}</span>
    <span className={css.ratingCount}>{count}</span>
  </span>
);

/**
 * The line under the title: author name and average rating. Nothing when neither is shown.
 *
 * @param {Object} props
 * @param {string?} props.authorName
 * @param {string?} props.ratingAverage
 * @param {string?} props.ratingCount
 * @param {string?} props.ratingLabel
 * @param {boolean?} props.darkMode
 * @returns {JSX.Element|null}
 */
const ListingCardAuthorRow = props => {
  const { authorName, ratingAverage, ratingCount, ratingLabel, darkMode } = props;
  if (!authorName && !ratingAverage) {
    return null;
  }
  return (
    <div className={classNames(css.authorInfo, { [css.lightText]: darkMode })}>
      {authorName ? <span className={css.authorName}>{authorName}</span> : null}
      {ratingAverage ? (
        <ListingCardRating average={ratingAverage} count={ratingCount} label={ratingLabel} />
      ) : null}
    </div>
  );
};

/**
 * Whether the card shows the heart (top right, over the photo or the thumbnail): never on the
 * current user's own listings. Pages are rendered on the server without the current user, so
 * own listings are checked once mounted, to match the server's markup when hydrating.
 *
 * @param {Object} listing
 * @param {boolean} isWanted showFavorite
 * @returns {boolean}
 */
const useHasFavorite = (listing, isWanted) => {
  const currentUserId = useSelector(state => state.user?.currentUser?.id?.uuid);
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
  }, []);
  const listingId = listing?.id?.uuid;
  const isOwnListing = isMounted && !!currentUserId && listing?.author?.id?.uuid === currentUserId;
  return isWanted && !!listingId && !isOwnListing;
};

/**
 * ListingCardImage
 * Component responsible for rendering the image part of the listing card.
 * It either renders the first image from the listing's images array with lazy loading,
 * or a stylized placeholder if images are disabled for the listing type.
 * Also wraps the image in a fixed aspect ratio container for consistent layout.
 * @component
 * @param {Object} props
 * @param {Object} props.listing listing entity with image data
 * @param {Function?} props.setActivePropsMaybe mouse enter/leave handlers for map highlighting
 * @param {string} props.title listing title for alt text
 * @param {string} props.renderSizes img/srcset size rules
 * @param {number} props.aspectWidth aspect ratio width
 * @param {number} props.aspectHeight aspect ratio height
 * @param {string} props.variantPrefix image variant prefix (e.g. "listing-card")
 * @param {boolean} props.showListingImage whether to show actual listing image or not
 * @param {Object?} props.style the background color for the listing card with no image
 * @returns {JSX.Element} listing image with fixed aspect ratio or fallback preview
 */
const ListingCardImage = props => {
  const {
    listing,
    setActivePropsMaybe,
    title,
    renderSizes,
    aspectWidth,
    aspectHeight,
    variantPrefix,
    aspectRatioClassName,
    lazyLoadImage,
  } = props;

  const firstImage = listing?.images?.[0] || null;
  const variants = firstImage
    ? Object.keys(firstImage?.attributes?.variants).filter(k => k.startsWith(variantPrefix))
    : [];

  const aspectRatioClass = aspectRatioClassName || css.aspectRatioWrapper;
  const ImageComponent = lazyLoadImage ? LazyImage : ResponsiveImage;

  return (
    <AspectRatioWrapper
      className={aspectRatioClass}
      width={aspectWidth}
      height={aspectHeight}
      {...setActivePropsMaybe}
    >
      <ImageComponent
        rootClassName={css.rootForImage}
        alt={title}
        image={firstImage}
        variants={variants}
        sizes={renderSizes}
      />
    </AspectRatioWrapper>
  );
};

/**
 * ListingCard
 *
 * @component
 * @param {Object} props
 * @param {string?} props.className add more style rules in addition to component's own css.root
 * @param {string?} props.rootClassName overwrite components own css.root
 * @param {string?} props.aspectRatioClassName custom className for AspectRatioWrapper component
 * @param {Object} props.listing API entity: listing or ownListing
 * @param {string?} props.renderSizes for img/srcset
 * @param {Function?} props.setActiveListing
 * @param {boolean?} props.showAuthorInfo
 * @param {boolean?} props.showFavorite show the heart over the image (default true; never on
 *   the current user's own listings)
 * @returns {JSX.Element} listing card to be used in search result panel etc.
 */
export const ListingCard = props => {
  const config = useConfiguration();
  const intl = props.intl || useIntl();

  const {
    className,
    rootClassName,
    aspectRatioClassName,
    darkMode,
    listing,
    renderSizes,
    setActiveListing,
    showAuthorInfo = true,
    lazyLoadImage = true,
    showFavorite = true,
  } = props;

  const translations = getListingCardTranslations(listing, config, intl);
  const {
    titlePlain,
    titleFormatted,
    cardAriaLabel,
    showPrice,
    priceTooltip,
    priceMessage,
    authorName,
    ratingAverage,
    ratingCount,
    ratingLabel,
  } = translations;

  const classes = classNames(rootClassName || css.root, className);

  const id = listing?.id?.uuid;
  const { title = '', publicData } = listing?.attributes || {};
  const slug = createSlug(title);

  const { listingType, cardStyle } = publicData || {};
  const validListingTypes = config.listing.listingTypes || [];
  const foundListingTypeConfig = validListingTypes.find(conf => conf.listingType === listingType);
  // Render the listing image only if listing images are enabled in the listing type
  const showListingImage = requireListingImage(foundListingTypeConfig);

  const {
    aspectWidth = 1,
    aspectHeight = 1,
    variantPrefix = 'listing-card',
  } = config.layout.listingImage;

  // Sets the listing as active in the search map when hovered (if the search map is enabled)
  const setActivePropsMaybe = setActiveListing
    ? {
        onMouseEnter: () => setActiveListing(listing?.id),
        onMouseLeave: () => setActiveListing(null),
      }
    : null;

  const hasFavorite = useHasFavorite(listing, showFavorite);

  const link = (
    <NamedLink
      className={hasFavorite ? css.linkWithFavorite : classes}
      name="ListingPage"
      params={{ id, slug }}
      ariaLabel={cardAriaLabel}
    >
      {showListingImage ? (
        <ListingCardImage
          renderSizes={renderSizes}
          title={titlePlain}
          listing={listing}
          setActivePropsMaybe={setActivePropsMaybe}
          aspectWidth={aspectWidth}
          aspectHeight={aspectHeight}
          variantPrefix={variantPrefix}
          aspectRatioClassName={aspectRatioClassName}
          lazyLoadImage={lazyLoadImage}
        />
      ) : (
        <ListingCardThumbnail
          style={cardStyle}
          listingTitle={title}
          className={aspectRatioClassName}
          width={aspectWidth}
          height={aspectHeight}
          setActivePropsMaybe={setActivePropsMaybe}
        />
      )}
      <div className={css.info}>
        {showPrice ? (
          <div className={css.price} title={priceTooltip}>
            {priceMessage}
          </div>
        ) : null}
        <div className={css.mainInfo}>
          {showListingImage && (
            <div className={classNames(css.title, { [css.lightText]: darkMode })}>
              {titleFormatted}
            </div>
          )}
          <ListingCardAuthorRow
            authorName={showAuthorInfo ? authorName : null}
            ratingAverage={ratingAverage}
            ratingCount={ratingCount}
            ratingLabel={ratingLabel}
            darkMode={darkMode}
          />
        </div>
      </div>
    </NamedLink>
  );

  // The heart sits next to the link, not inside it: a click on it never opens the listing
  return hasFavorite ? (
    <div className={classNames(classes, css.favoriteWrapper)}>
      {link}
      <FavoriteButton
        className={css.favorite}
        listingId={id}
        listingTitle={titlePlain}
        variant="icon"
      />
    </div>
  ) : (
    link
  );
};

export default ListingCard;
