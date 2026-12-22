import { displayPrice, isPriceVariationsEnabled } from '../../util/configHelpers';
import { formatMoney } from '../../util/currency';
import { richText } from '../../util/richText';
import { isBookingProcessAlias } from '../../transactions/transaction';

import css from './ListingCard.module.css';

const MIN_LENGTH_FOR_LONG_WORDS = 10;
// The server stores the average rating × 100 in listing metadata (4.67 => 467)
const RATING_MULTIPLIER = 100;

/**
 * Average rating of a listing from its reviews, kept in listing metadata by the server
 * (aggregateRating: average × 100, numberOfRatings).
 *
 * @param {Object} listing - API entity: listing or ownListing
 * @returns {{ average: number, count: number } | null} null when the listing has no ratings
 */
export const getListingRating = listing => {
  const { aggregateRating, numberOfRatings } = listing?.attributes?.metadata || {};
  const isValid =
    Number.isInteger(numberOfRatings) &&
    numberOfRatings > 0 &&
    Number.isFinite(aggregateRating) &&
    aggregateRating > 0;
  if (!isValid) {
    return null;
  }
  const average = Math.min(5, Math.max(1, aggregateRating / RATING_MULTIPLIER));
  return { average, count: numberOfRatings };
};

const ratingData = (listing, intl) => {
  const rating = getListingRating(listing);
  if (!rating) {
    return {};
  }
  const { average, count } = rating;
  // One decimal, always shown: 4.0, 4.5
  const ratingAverage = intl.formatNumber(average, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return {
    ratingAverage,
    ratingCount: intl.formatMessage({ id: 'ListingCard.ratingCount' }, { count }),
    ratingLabel: intl.formatMessage(
      { id: 'ListingCard.ratingLabel' },
      { average: ratingAverage, count }
    ),
  };
};

const priceData = (price, currency, intl) => {
  if (price && price.currency === currency) {
    const formattedPrice = formatMoney(intl, price);
    return { formattedPrice, priceTooltip: formattedPrice };
  } else if (price) {
    return {
      formattedPrice: intl.formatMessage(
        { id: 'ListingCard.unsupportedPrice' },
        { currency: price.currency }
      ),
      priceTooltip: intl.formatMessage(
        { id: 'ListingCard.unsupportedPriceTitle' },
        { currency: price.currency }
      ),
    };
  }
  return {};
};

/**
 * Returns all translated and formatted strings for ListingCard so the
 * presentational component can stay simple and aria-labels use the same copy.
 *
 * @param {Object} listing - API entity: listing or ownListing
 * @param {Object} config - app configuration (e.g. from useConfiguration())
 * @param {Object} intl - React Intl instance (e.g. from useIntl())
 * @returns {Object} translations and derived values:
 *   - titlePlain: raw title string (for aria/alt)
 *   - titleFormatted: React nodes from richText(title) for display
 *   - showPrice: whether to show the price block
 *   - priceTooltip: string for the price element's title attribute (tooltip on hover)
 *   - priceMessage: React nodes for the price block content (styled amount + per-unit)
 *   - cardAriaLabel: ready-to-use aria-label for the card link (listing title + plain price line when shown)
 *   - authorName: "ListingCard.author" string containing author's display name
 *   - ratingAverage, ratingCount, ratingLabel: average rating ("4.5"), review count ("(2)")
 *     and its spoken label; undefined when the listing has no ratings
 */
export const getListingCardTranslations = (listing, config, intl) => {
  const { title = '', price, publicData } = listing?.attributes || {};

  const authorDisplayName = listing?.author?.attributes?.profile?.displayName;
  const authorName = intl.formatMessage(
    { id: 'ListingCard.author' },
    { authorName: authorDisplayName }
  );

  const validListingTypes = config.listing.listingTypes || [];
  const { listingType } = publicData || {};
  const listingTypeConfig = validListingTypes.find(conf => conf.listingType === listingType);

  const showPrice = displayPrice(listingTypeConfig);
  const { formattedPrice, priceTooltip } = priceData(price, config.currency, intl);

  const isPriceVariationsInUse = isPriceVariationsEnabled(publicData, listingTypeConfig);
  const hasMultiplePriceVariants = isPriceVariationsInUse && publicData?.priceVariants?.length > 1;
  const isBookable = isBookingProcessAlias(publicData?.transactionProcessAlias);

  const priceMessageId = hasMultiplePriceVariants
    ? 'ListingCard.priceStartingFrom'
    : 'ListingCard.price';

  const perUnitString = isBookable
    ? intl.formatMessage({ id: 'ListingCard.perUnit' }, { unitType: publicData?.unitType })
    : '';

  // Visible price block uses JSX spans for styling; aria-label needs a plain string.
  const priceValue = <span className={css.priceValue}>{formattedPrice}</span>;
  const pricePerUnit = isBookable ? <span className={css.perUnit}>{perUnitString}</span> : '';
  const priceMessage =
    showPrice && formattedPrice != null
      ? intl.formatMessage({ id: priceMessageId }, { priceValue, pricePerUnit })
      : '';

  const priceMessagePlain =
    showPrice && formattedPrice != null
      ? intl.formatMessage(
          { id: priceMessageId },
          { priceValue: formattedPrice, pricePerUnit: perUnitString }
        )
      : '';

  const { ratingAverage, ratingCount, ratingLabel } = ratingData(listing, intl);

  const titleAndPriceLabel =
    priceMessagePlain.length > 0
      ? intl.formatMessage(
          { id: 'ListingCard.screenreader.label' },
          { listingTitle: title, formattedPrice: priceMessagePlain }
        )
      : title;
  // The link's label replaces its content for screen readers, so the rating goes in it too
  const cardAriaLabel = ratingLabel ? `${titleAndPriceLabel}, ${ratingLabel}` : titleAndPriceLabel;

  return {
    titlePlain: title,
    titleFormatted: richText(title, {
      longWordMinLength: MIN_LENGTH_FOR_LONG_WORDS,
      longWordClass: css.longWord,
    }),
    authorName,
    ratingAverage,
    ratingCount,
    ratingLabel,
    showPrice,
    priceTooltip,
    priceMessage,
    cardAriaLabel,
  };
};
