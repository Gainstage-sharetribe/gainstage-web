import React from 'react';
import '@testing-library/jest-dom';

import { getHostedConfiguration, renderWithProviders as render } from '../../util/testHelpers';
import { createUser, createListing, fakeIntl } from '../../util/testData';

import { ListingCard } from './ListingCard';
import { getListingRating } from './ListingCard.helpers';

const getConfig = () => {
  const hostedConfig = getHostedConfiguration();
  return {
    ...hostedConfig,
    listingTypes: {
      listingTypes: [
        {
          id: 'free-inquiry',
          label: 'Free inquiry',
          transactionProcess: {
            name: 'default-inquiry',
            alias: 'default-inquiry/release-1',
          },
          unitType: 'inquiry',
          defaultListingFields: {
            price: false,
          },
        },
      ],
    },
  };
};

describe('ListingCard', () => {
  it('matches snapshot', () => {
    // This is quite small component what comes to rendered HTML
    // For now, we rely on snapshot-testing.
    const listing = createListing('listing1', {}, { author: createUser('user1') });
    const tree = render(<ListingCard listing={listing} intl={fakeIntl} />);
    expect(tree.asFragment().firstChild).toMatchSnapshot();
  });

  it('matches snapshot without price', () => {
    const config = getConfig();
    const listing = createListing(
      'listing1',
      { publicData: { listingType: 'free-inquiry' } },
      { author: createUser('user1') }
    );
    const tree = render(<ListingCard listing={listing} intl={fakeIntl} />, { config });
    expect(tree.asFragment().firstChild).toMatchSnapshot();
  });

  it('shows the average rating and review count', () => {
    const listing = createListing(
      'listing1',
      { metadata: { aggregateRating: 450, numberOfRatings: 2 } },
      { author: createUser('user1') }
    );
    const { container, getByRole } = render(<ListingCard listing={listing} intl={fakeIntl} />);
    const rating = container.querySelector('[title="ListingCard.ratingLabel"]');
    expect(rating).toHaveTextContent('4.5');
    expect(rating).toHaveTextContent('ListingCard.ratingCount');
    expect(getByRole('link').getAttribute('aria-label')).toContain('ListingCard.ratingLabel');
  });

  it('shows no rating without reviews', () => {
    const listing = createListing('listing1', {}, { author: createUser('user1') });
    const { container, getByRole } = render(<ListingCard listing={listing} intl={fakeIntl} />);
    expect(container.querySelector('[title="ListingCard.ratingLabel"]')).toBeNull();
    expect(getByRole('link').getAttribute('aria-label')).not.toContain('ListingCard.ratingLabel');
  });
});

describe('getListingRating', () => {
  const withMetadata = metadata => ({ attributes: { metadata } });

  it('reads the stored average (× 100) and count', () => {
    expect(getListingRating(withMetadata({ aggregateRating: 467, numberOfRatings: 3 }))).toEqual({
      average: 4.67,
      count: 3,
    });
  });

  it('returns null without ratings or with invalid data', () => {
    expect(getListingRating(withMetadata({}))).toBeNull();
    expect(getListingRating(withMetadata({ aggregateRating: 0, numberOfRatings: 0 }))).toBeNull();
    expect(getListingRating(withMetadata({ aggregateRating: 450, numberOfRatings: 0 }))).toBeNull();
    expect(
      getListingRating(withMetadata({ aggregateRating: '450', numberOfRatings: 2 }))
    ).toBeNull();
    expect(getListingRating(null)).toBeNull();
  });

  it('keeps the average between 1 and 5', () => {
    expect(
      getListingRating(withMetadata({ aggregateRating: 900, numberOfRatings: 1 })).average
    ).toBe(5);
  });
});
