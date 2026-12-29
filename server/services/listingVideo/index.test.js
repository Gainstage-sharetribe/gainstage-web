jest.mock('../mux', () => ({
  createDirectUpload: jest.fn(),
  retrieveDirectUpload: jest.fn(),
  retrieveAsset: jest.fn(),
  deleteAsset: jest.fn(),
}));

const mux = require('../mux');
const { createUpload, getUploadStatus, deleteVideo } = require('./index');

const userId = 'user-1';
const listingId = 'listing-1';
const owner = JSON.stringify({ userId, listingId });
const notFound = () => Object.assign(new Error('Not found'), { status: 404 });

describe('listingVideo service', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('createUpload() creates a public upload owned by the user', async () => {
    mux.createDirectUpload.mockResolvedValue({ id: 'up1', url: 'https://upload' });
    const result = await createUpload({
      userId,
      listingId,
      corsOrigin: 'https://example.com',
    });
    expect(result).toEqual({ uploadId: 'up1', uploadUrl: 'https://upload' });
    const params = mux.createDirectUpload.mock.calls[0][0];
    expect(params.cors_origin).toEqual('https://example.com');
    expect(params.new_asset_settings.playback_policies).toEqual(['public']);
    expect(JSON.parse(params.new_asset_settings.passthrough)).toEqual({ userId, listingId });
    // Mux allows 255 characters
    const uuid = '6b29ffea-d710-4881-9f5a-3e13e85c8d15';
    await createUpload({ userId: uuid, listingId: uuid, corsOrigin: '*' });
    expect(
      mux.createDirectUpload.mock.calls[1][0].new_asset_settings.passthrough.length
    ).toBeLessThan(255);
  });

  it("getUploadStatus() refuses another user's upload", async () => {
    mux.retrieveDirectUpload.mockResolvedValue({
      status: 'waiting',
      new_asset_settings: { passthrough: JSON.stringify({ userId: 'user-2', listingId }) },
    });
    await expect(getUploadStatus({ userId, uploadId: 'up1' })).rejects.toMatchObject({
      status: 403,
    });
  });

  it('getUploadStatus() reports uploading, processing, ready and errored', async () => {
    const upload = { new_asset_settings: { passthrough: owner } };

    mux.retrieveDirectUpload.mockResolvedValueOnce({ ...upload, status: 'waiting' });
    expect(await getUploadStatus({ userId, uploadId: 'up1' })).toEqual({ status: 'uploading' });

    mux.retrieveDirectUpload.mockResolvedValueOnce({ ...upload, status: 'timed_out' });
    expect((await getUploadStatus({ userId, uploadId: 'up1' })).status).toEqual('errored');

    mux.retrieveDirectUpload.mockResolvedValue({
      ...upload,
      status: 'asset_created',
      asset_id: 'a1',
    });
    mux.retrieveAsset.mockResolvedValueOnce({ id: 'a1', status: 'preparing' });
    expect((await getUploadStatus({ userId, uploadId: 'up1' })).status).toEqual('processing');

    mux.retrieveAsset.mockResolvedValueOnce({
      id: 'a1',
      status: 'ready',
      aspect_ratio: '16:9',
      duration: 12.5,
      playback_ids: [{ id: 'p1', policy: 'public' }],
    });
    expect(await getUploadStatus({ userId, uploadId: 'up1' })).toEqual({
      status: 'ready',
      assetId: 'a1',
      playbackId: 'p1',
      aspectRatio: '16:9',
      duration: 12.5,
    });

    mux.retrieveAsset.mockResolvedValueOnce({
      id: 'a1',
      status: 'errored',
      errors: { type: 'invalid_input', messages: ['Bad file'] },
    });
    expect(await getUploadStatus({ userId, uploadId: 'up1' })).toEqual({
      status: 'errored',
      assetId: 'a1',
      message: 'Bad file',
    });
  });

  it('createUpload() needs a user and a listing', async () => {
    await expect(createUpload({ userId, corsOrigin: '*' })).rejects.toMatchObject({ status: 403 });
    await expect(createUpload({ listingId, corsOrigin: '*' })).rejects.toMatchObject({
      status: 403,
    });
    expect(mux.createDirectUpload).not.toHaveBeenCalled();
  });

  it('deleteVideo() deletes the video of the own listing', async () => {
    mux.retrieveAsset.mockResolvedValueOnce({ id: 'a1', passthrough: owner });
    mux.deleteAsset.mockResolvedValueOnce();
    expect(await deleteVideo({ userId, listingId, assetId: 'a1' })).toEqual({ deleted: true });
    expect(mux.deleteAsset).toHaveBeenCalledWith('a1');
  });

  it.each([
    ["another user's video", JSON.stringify({ userId: 'user-2', listingId })],
    ['a video of another listing', JSON.stringify({ userId, listingId: 'listing-2' })],
    ['a video without an owner', undefined],
    ['a video with an unknown owner format', userId],
  ])('deleteVideo() refuses %s', async (_, passthrough) => {
    mux.retrieveAsset.mockResolvedValueOnce({ id: 'a1', passthrough });
    await expect(deleteVideo({ userId, listingId, assetId: 'a1' })).rejects.toMatchObject({
      status: 403,
    });
    expect(mux.deleteAsset).not.toHaveBeenCalled();
  });

  it('deleteVideo() refuses callers without a user or a listing', async () => {
    mux.retrieveAsset.mockResolvedValue({ id: 'a1' });
    await expect(deleteVideo({ assetId: 'a1' })).rejects.toMatchObject({ status: 403 });
    await expect(deleteVideo({ userId, assetId: 'a1' })).rejects.toMatchObject({ status: 403 });
    expect(mux.deleteAsset).not.toHaveBeenCalled();
  });

  it('deleteVideo() treats a missing asset as deleted', async () => {
    mux.retrieveAsset.mockRejectedValueOnce(notFound());
    expect(await deleteVideo({ userId, listingId, assetId: 'gone' })).toEqual({ deleted: true });
    expect(mux.deleteAsset).not.toHaveBeenCalled();
  });
});
