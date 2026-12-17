const mockSharetribe = {
  showTransaction: jest.fn(),
  updateTransactionMetadata: jest.fn(),
  updateListingMetadata: jest.fn(),
};

jest.mock('../../log', () => ({ error: () => {} }));
jest.mock('../sharetribe', () => mockSharetribe);

const { addRating, getCustomerRating, updateAggregateRating } = require('./index');

const CUSTOMER = 'customer-1';
const PROVIDER = 'provider-1';
const ref = (type, uuid) => ({ data: { id: { uuid }, type } });

const transaction = ({ reviews = [], metadata = {}, listingMetadata = {} } = {}) => ({
  data: {
    id: { uuid: 'tx-1' },
    type: 'transaction',
    attributes: { metadata },
    relationships: {
      customer: ref('user', CUSTOMER),
      listing: ref('listing', 'listing-1'),
      reviews: { data: reviews.map(r => ({ id: { uuid: r.id }, type: 'review' })) },
    },
  },
  included: [
    { id: { uuid: 'listing-1' }, type: 'listing', attributes: { metadata: listingMetadata } },
    ...reviews.map(r => ({
      id: { uuid: r.id },
      type: 'review',
      attributes: { type: r.type, rating: r.rating },
      relationships: { author: ref('user', r.author) },
    })),
  ],
});

const customerReview = { id: 'r1', type: 'ofProvider', rating: 4, author: CUSTOMER };
const providerReview = { id: 'r2', type: 'ofCustomer', rating: 1, author: PROVIDER };

beforeEach(() => {
  jest.resetAllMocks();
  mockSharetribe.updateTransactionMetadata.mockResolvedValue({});
  mockSharetribe.updateListingMetadata.mockResolvedValue({});
});

describe('addRating', () => {
  it('starts the average with the first rating', () => {
    expect(addRating({}, 4)).toEqual({ aggregateRating: 400, numberOfRatings: 1 });
    expect(addRating(undefined, 5)).toEqual({ aggregateRating: 500, numberOfRatings: 1 });
  });

  it('adds a rating to the average, stored × 100 and rounded', () => {
    expect(addRating({ aggregateRating: 450, numberOfRatings: 2 }, 5)).toEqual({
      aggregateRating: 467,
      numberOfRatings: 3,
    });
  });

  it('ignores broken metadata', () => {
    expect(addRating({ aggregateRating: 'x', numberOfRatings: -2 }, 3)).toEqual({
      aggregateRating: 300,
      numberOfRatings: 1,
    });
  });
});

describe('getCustomerRating', () => {
  it("reads only the customer's review of the provider", () => {
    const { data, included } = transaction({ reviews: [providerReview, customerReview] });
    expect(getCustomerRating(data, included)).toEqual(4);
  });

  it('gives null without a valid customer review', () => {
    const only = transaction({ reviews: [providerReview] });
    expect(getCustomerRating(only.data, only.included)).toBeNull();
    const bad = transaction({ reviews: [{ ...customerReview, rating: 9 }] });
    expect(getCustomerRating(bad.data, bad.included)).toBeNull();
  });
});

describe('updateAggregateRating', () => {
  it("adds the customer's rating to the listing and marks the transaction", async () => {
    mockSharetribe.showTransaction.mockResolvedValue(
      transaction({
        reviews: [customerReview],
        listingMetadata: { aggregateRating: 500, numberOfRatings: 1, tier: 'gold' },
      })
    );
    const result = await updateAggregateRating({ transactionId: 'tx-1', userId: CUSTOMER });
    expect(result).toEqual({ aggregateRating: 450, numberOfRatings: 2 });
    expect(mockSharetribe.updateTransactionMetadata).toHaveBeenCalledWith(
      { uuid: 'tx-1' },
      { isAggregatedRatingUpdated: true }
    );
    expect(mockSharetribe.updateListingMetadata).toHaveBeenCalledWith(
      { uuid: 'listing-1' },
      { aggregateRating: 450, numberOfRatings: 2 }
    );
  });

  it('refuses other users', async () => {
    mockSharetribe.showTransaction.mockResolvedValue(transaction({ reviews: [customerReview] }));
    await expect(
      updateAggregateRating({ transactionId: 'tx-1', userId: PROVIDER })
    ).rejects.toMatchObject({ status: 403, code: 'not-allowed' });
    expect(mockSharetribe.updateListingMetadata).not.toHaveBeenCalled();
  });

  it('counts a rating once', async () => {
    mockSharetribe.showTransaction.mockResolvedValue(
      transaction({ reviews: [customerReview], metadata: { isAggregatedRatingUpdated: true } })
    );
    await expect(
      updateAggregateRating({ transactionId: 'tx-1', userId: CUSTOMER })
    ).rejects.toMatchObject({ status: 409, code: 'already-updated' });
    expect(mockSharetribe.updateListingMetadata).not.toHaveBeenCalled();
  });

  it('needs the customer review', async () => {
    mockSharetribe.showTransaction.mockResolvedValue(transaction({ reviews: [providerReview] }));
    await expect(
      updateAggregateRating({ transactionId: 'tx-1', userId: CUSTOMER })
    ).rejects.toMatchObject({ status: 409, code: 'no-review' });
  });

  it('unmarks the transaction when the listing update fails', async () => {
    mockSharetribe.showTransaction.mockResolvedValue(transaction({ reviews: [customerReview] }));
    mockSharetribe.updateListingMetadata.mockRejectedValue(new Error('api down'));
    await expect(
      updateAggregateRating({ transactionId: 'tx-1', userId: CUSTOMER })
    ).rejects.toThrow('api down');
    expect(mockSharetribe.updateTransactionMetadata).toHaveBeenLastCalledWith(
      { uuid: 'tx-1' },
      { isAggregatedRatingUpdated: false }
    );
  });
});
