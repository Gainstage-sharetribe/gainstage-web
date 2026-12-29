import React from 'react';
import '@testing-library/jest-dom';
import { Form as FinalForm } from 'react-final-form';
import { fireEvent } from '@testing-library/react';
import { UpChunk } from '@mux/upchunk';

import { renderWithProviders as render, testingLibrary } from '../../../../util/testHelpers';
import {
  createListingVideoUpload,
  deleteListingVideo,
  getListingVideoUploadStatus,
} from '../../../../util/api';
import { MAX_LISTING_VIDEO_FILE_SIZE } from '../../../../util/listingVideo';

import ListingVideoField from './ListingVideoField';

jest.mock('@mux/upchunk', () => ({ UpChunk: { createUpload: jest.fn() } }));
jest.mock('../../../../util/api', () => ({
  ...jest.requireActual('../../../../util/api'),
  createListingVideoUpload: jest.fn(),
  deleteListingVideo: jest.fn(),
  getListingVideoUploadStatus: jest.fn(),
}));
const { screen, userEvent, waitFor } = testingLibrary;

const video = { assetId: 'asset-1', playbackId: 'playback1', aspectRatio: '16:9', duration: 10 };
const videoFile = () => new File(['video'], 'clip.mp4', { type: 'video/mp4' });

const renderField = (initialVideo = null, savedAssetId = null) => {
  const values = {};
  const { container } = render(
    <FinalForm
      onSubmit={() => null}
      initialValues={{ video: initialVideo }}
      render={formProps => {
        values.current = formProps.values;
        return (
          <ListingVideoField
            name="video"
            listingId="listing-1"
            savedAssetId={savedAssetId}
            onBusyChange={() => null}
          />
        );
      }}
    />
  );
  const choose = file =>
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file] } });
  return { values, choose };
};

describe('ListingVideoField', () => {
  beforeEach(() => {
    createListingVideoUpload.mockResolvedValue({ uploadId: 'up1', uploadUrl: 'https://upload' });
    getListingVideoUploadStatus.mockResolvedValue({ status: 'ready', ...video });
    deleteListingVideo.mockResolvedValue({ deleted: true });
    // Upload that finishes right away
    UpChunk.createUpload.mockImplementation(() => ({
      on: (event, callback) => (event === 'success' ? callback() : null),
      abort: () => null,
    }));
  });

  it('uploads the chosen file to Mux and sets the video as the field value', async () => {
    const { values, choose } = renderField();
    const file = videoFile();
    choose(file);

    await waitFor(() => expect(values.current.video).toEqual(video));
    expect(createListingVideoUpload).toHaveBeenCalledWith({ listingId: 'listing-1' });
    expect(UpChunk.createUpload).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: 'https://upload', file })
    );
    expect(screen.getByLabelText('ListingVideoField.playVideo')).toBeInTheDocument();
  });

  it('refuses files that are not videos, and too big files', async () => {
    const { choose } = renderField();
    choose(new File(['text'], 'notes.txt', { type: 'text/plain' }));
    expect(await screen.findByText('ListingVideoField.notAVideo')).toBeInTheDocument();

    const bigFile = videoFile();
    Object.defineProperty(bigFile, 'size', { value: MAX_LISTING_VIDEO_FILE_SIZE + 1 });
    choose(bigFile);
    expect(await screen.findByText('ListingVideoField.fileTooBig')).toBeInTheDocument();
    expect(createListingVideoUpload).not.toHaveBeenCalled();
  });

  it('shows an error when the upload is not available', async () => {
    createListingVideoUpload.mockRejectedValue({ status: 503 });
    const { values, choose } = renderField();
    choose(videoFile());
    expect(await screen.findByText('ListingVideoField.uploadFailed')).toBeInTheDocument();
    expect(values.current.video).toBeFalsy();
  });

  it('keeps a saved video on Mux until the listing is saved without it', async () => {
    const { values } = renderField(video, video.assetId);
    await userEvent.click(screen.getByLabelText('ListingVideoField.remove'));
    expect(values.current.video).toBeFalsy();
    expect(deleteListingVideo).not.toHaveBeenCalled();
  });

  it('deletes a removed video right away if it was never saved', async () => {
    renderField(video);
    await userEvent.click(screen.getByLabelText('ListingVideoField.remove'));
    expect(deleteListingVideo).toHaveBeenCalledWith({
      assetId: video.assetId,
      listingId: 'listing-1',
    });
  });
});
