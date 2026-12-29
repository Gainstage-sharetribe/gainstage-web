jest.mock('../api-util/sdk', () => ({ getSdk: jest.fn(), handleError: jest.fn() }));

const { getSdk, handleError } = require('../api-util/sdk');
const ownListing = require('./ownListing');

const listingId = '6b29ffea-d710-4881-9f5a-3e13e85c8d15';
const res = {};
const listingBy = authorId => ({
  data: { data: { relationships: { author: { data: { id: { uuid: authorId } } } } } },
});

describe('ownListing middleware', () => {
  const show = jest.fn();
  const run = async (body, tokenUserId = 'user-1') => {
    const req = { body, tokenUserId };
    const next = jest.fn();
    await ownListing(req, res, next);
    return { req, next, status: handleError.mock.calls[0]?.[1]?.status };
  };

  beforeEach(() => {
    jest.resetAllMocks();
    getSdk.mockReturnValue({ ownListings: { show } });
  });

  it("lets the listing's author continue", async () => {
    show.mockResolvedValue(listingBy('user-1'));
    const { req, next } = await run({ listingId });
    expect(next).toHaveBeenCalledTimes(1);
    expect(req.ownListingId).toEqual(listingId);
    expect(show.mock.calls[0][0].id.uuid).toEqual(listingId);
  });

  it('stops users who are not the author', async () => {
    show.mockResolvedValue(listingBy('user-2'));
    const { req, next, status } = await run({ listingId });
    expect(next).not.toHaveBeenCalled();
    expect(req.ownListingId).toBeUndefined();
    expect(status).toEqual(403);
  });

  it.each([403, 404])('responds with 403 when Sharetribe responds with %s', async apiStatus => {
    show.mockRejectedValue(Object.assign(new Error('nope'), { status: apiStatus }));
    const { next, status } = await run({ listingId });
    expect(next).not.toHaveBeenCalled();
    expect(status).toEqual(403);
  });

  it.each([undefined, '', 'abc', { uuid: 1 }, ['x']])('refuses listingId %p', async id => {
    const { next, status } = await run({ listingId: id });
    expect(next).not.toHaveBeenCalled();
    expect(status).toEqual(400);
    expect(show).not.toHaveBeenCalled();
  });

  it('stops a request without a current user', async () => {
    show.mockResolvedValue(listingBy(undefined));
    const req = { body: { listingId } };
    const next = jest.fn();
    await ownListing(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(handleError.mock.calls[0][1].status).toEqual(403);
  });
});
