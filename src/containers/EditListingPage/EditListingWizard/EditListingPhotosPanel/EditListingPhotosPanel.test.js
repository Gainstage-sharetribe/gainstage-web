import React from 'react';
import '@testing-library/jest-dom';
import { act } from '@testing-library/react';

import { renderWithProviders as render } from '../../../../util/testHelpers';
import { fakeIntl, createOwnListing } from '../../../../util/testData';
import { deleteListingVideo } from '../../../../util/api';

import EditListingPhotosPanel from './EditListingPhotosPanel';

const mockForm = {};
jest.mock('./EditListingPhotosForm', () => ({
  __esModule: true,
  default: props => {
    mockForm.props = props;
    return null;
  },
}));
jest.mock('../../../../util/api', () => ({
  ...jest.requireActual('../../../../util/api'),
  deleteListingVideo: jest.fn(),
}));

const createVideo = n => ({
  assetId: `asset-${n}`,
  playbackId: `playback${n}`,
  aspectRatio: '16:9',
  duration: 10,
});
const [video1, video2, video3] = [1, 2, 3].map(createVideo);

const renderPanel = publicData => {
  const onSubmit = jest.fn();
  const panel = data => (
    <EditListingPhotosPanel
      listing={createOwnListing('listing-1', { publicData: data })}
      images={[]}
      errors={{}}
      intl={fakeIntl}
      config={{}}
      listingImageConfig={{ aspectWidth: 1, aspectHeight: 1, variantPrefix: 'listing-card' }}
      onSubmit={onSubmit}
      onImageUpload={() => null}
      onRemoveImage={() => null}
      onManageDisableScrolling={() => null}
      submitButtonText="Save"
      disabled={false}
      ready={false}
      panelUpdated={false}
      updateInProgress={false}
      updatePageTitle={() => null}
    />
  );
  const { rerender } = render(panel(publicData));
  return {
    onSubmit,
    submit: videos => act(() => mockForm.props.onSubmit({ images: [], videos })),
    // The listing comes back from the API with new public data
    save: data => rerender(panel(data)),
  };
};

describe('EditListingPhotosPanel videos', () => {
  beforeEach(() => {
    deleteListingVideo.mockResolvedValue({ deleted: true });
  });

  it('saves the videos in the chosen order', () => {
    const { onSubmit, submit } = renderPanel({ listingVideos: [video1, video2] });
    expect(mockForm.props.initialValues.videos).toEqual([video1, video2]);
    expect(mockForm.props.savedVideoAssetIds).toEqual(['asset-1', 'asset-2']);

    submit([video2, video3, video1]);
    expect(onSubmit).toHaveBeenCalledWith({
      images: [],
      publicData: { listingVideos: [video2, video3, video1], video: null },
    });
  });

  it('moves the single video of an older listing to the list', () => {
    const { onSubmit, submit, save } = renderPanel({ video: video1 });
    expect(mockForm.props.initialValues.videos).toEqual([video1]);

    submit([video1, video2]);
    expect(onSubmit.mock.calls[0][0].publicData).toEqual({
      listingVideos: [video1, video2],
      video: null,
    });
    save({ listingVideos: [video1, video2] });
    expect(deleteListingVideo).not.toHaveBeenCalled();
  });

  it('deletes removed videos from Mux only after the listing is saved without them', () => {
    const { submit, save } = renderPanel({ listingVideos: [video1, video2, video3] });
    submit([video2]);
    expect(deleteListingVideo).not.toHaveBeenCalled();

    save({ listingVideos: [video2] });
    expect(deleteListingVideo.mock.calls.map(([params]) => params)).toEqual([
      { assetId: 'asset-1', listingId: 'listing-1' },
      { assetId: 'asset-3', listingId: 'listing-1' },
    ]);
  });

  it('deletes the last video of an older listing after saving', () => {
    const { onSubmit, submit, save } = renderPanel({ video: video1 });
    submit([]);
    expect(onSubmit.mock.calls[0][0].publicData).toEqual({ listingVideos: null, video: null });
    save({});
    expect(deleteListingVideo).toHaveBeenCalledWith({
      assetId: 'asset-1',
      listingId: 'listing-1',
    });
  });
});
