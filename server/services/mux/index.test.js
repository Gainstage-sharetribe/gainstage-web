const mockVideo = {
  uploads: { create: jest.fn(), retrieve: jest.fn() },
  assets: { retrieve: jest.fn(), delete: jest.fn() },
};
// Plain function: Jest resets mock implementations between tests
jest.mock(
  '@mux/ts',
  () =>
    function Mux() {
      return { video: mockVideo };
    }
);

const mux = require('./index');

describe('mux wrapper', () => {
  const env = { ...process.env };
  beforeEach(() => {
    process.env.MUX_TOKEN_ID = 'id';
    process.env.MUX_TOKEN_SECRET = 'secret';
  });
  afterAll(() => {
    process.env = env;
  });

  it('responds with 503 without keys', async () => {
    delete process.env.MUX_TOKEN_SECRET;
    await expect(mux.createDirectUpload({})).rejects.toMatchObject({
      status: 503,
      statusText: 'Video upload is not available',
    });
  });

  it.each([[400, 400], [404, 404], [401, 502], [429, 502], [undefined, 502]])(
    'maps Mux error %s to %s',
    async (muxStatus, status) => {
      mockVideo.assets.retrieve.mockRejectedValueOnce(
        Object.assign(new Error('nope'), { status: muxStatus })
      );
      await expect(mux.retrieveAsset('a1')).rejects.toMatchObject({
        status,
        statusText: expect.any(String),
        data: {},
      });
    }
  );
});
