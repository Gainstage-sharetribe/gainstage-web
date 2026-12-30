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

// Reordering by dragging needs a real browser
jest.mock('./SortableTiles', () => ({ __esModule: true, default: () => null }));

const createVideo = n => ({
  assetId: `asset-${n}`,
  playbackId: `playback${n}`,
  aspectRatio: '16:9',
  duration: 10,
});
const [video1, video2, video3] = [1, 2, 3].map(createVideo);
const videoFile = () => new File(['video'], 'clip.mp4', { type: 'video/mp4' });

const renderField = (initialVideos = [], savedAssetIds = []) => {
  const values = {};
  const onBusyChange = jest.fn();
  const { container } = render(
    <FinalForm
      onSubmit={() => null}
      initialValues={{ videos: initialVideos }}
      render={formProps => {
        values.current = formProps.values;
        return (
          <ListingVideoField
            name="videos"
            listingId="listing-1"
            savedAssetIds={savedAssetIds}
            onBusyChange={onBusyChange}
          />
        );
      }}
    />
  );
  const choose = file =>
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file] } });
  return { values, choose, onBusyChange };
};
const removeButtons = () => screen.getAllByLabelText('ListingVideoField.remove');

describe('ListingVideoField', () => {
  beforeEach(() => {
    createListingVideoUpload.mockResolvedValue({ uploadId: 'up1', uploadUrl: 'https://upload' });
    getListingVideoUploadStatus.mockResolvedValue({ status: 'ready', ...video1 });
    deleteListingVideo.mockResolvedValue({ deleted: true });
    // Upload that finishes right away
    UpChunk.createUpload.mockImplementation(() => ({
      on: (event, callback) => (event === 'success' ? callback() : null),
      abort: () => null,
    }));
  });

  it('uploads the chosen file to Mux and adds the video to the field value', async () => {
    const { values, choose } = renderField();
    const file = videoFile();
    choose(file);

    await waitFor(() => expect(values.current.videos).toEqual([video1]));
    expect(createListingVideoUpload).toHaveBeenCalledWith({ listingId: 'listing-1' });
    expect(UpChunk.createUpload).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: 'https://upload', file })
    );
    expect(screen.getByLabelText('ListingVideoField.playVideo')).toBeInTheDocument();
  });

  it('adds new videos last, up to three', async () => {
    getListingVideoUploadStatus.mockResolvedValue({ status: 'ready', ...video3 });
    const { values, choose } = renderField([video2, video1]);
    expect(screen.getByText('ListingVideoField.chooseVideo')).toBeInTheDocument();
    choose(videoFile());

    await waitFor(() => expect(values.current.videos).toEqual([video2, video1, video3]));
    expect(screen.queryByText('ListingVideoField.chooseVideo')).not.toBeInTheDocument();

    // There is room again after removing one
    await userEvent.click(removeButtons()[1]);
    expect(values.current.videos).toEqual([video2, video3]);
    expect(screen.getByText('ListingVideoField.chooseVideo')).toBeInTheDocument();
  });

  it('keeps changes made while a video is uploading', async () => {
    let finishUpload;
    UpChunk.createUpload.mockImplementation(() => ({
      on: (event, callback) => {
        if (event === 'success') {
          finishUpload = callback;
        }
      },
      abort: () => null,
    }));
    getListingVideoUploadStatus.mockResolvedValue({ status: 'ready', ...video3 });
    const { values, choose, onBusyChange } = renderField([video1, video2]);
    choose(videoFile());
    await waitFor(() => expect(finishUpload).toBeDefined());
    // One upload at a time
    expect(screen.queryByText('ListingVideoField.chooseVideo')).not.toBeInTheDocument();
    expect(onBusyChange).toHaveBeenLastCalledWith(true);

    await userEvent.click(removeButtons()[0]);
    finishUpload();
    await waitFor(() => expect(values.current.videos).toEqual([video2, video3]));
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
  });

  it('changes the order with the arrow buttons', async () => {
    const { values } = renderField([video1, video2, video3]);
    // Arrows replace the drag handle when the controls have keyboard focus
    const matches = Element.prototype.matches;
    jest.spyOn(Element.prototype, 'matches').mockImplementation(function(selector) {
      return selector === ':focus-visible' ? true : matches.call(this, selector);
    });
    fireEvent.focus(screen.getAllByLabelText('ListingVideoField.dragToReorder')[2]);
    fireEvent.click(await screen.findByLabelText('ListingVideoField.moveUp'));
    expect(values.current.videos).toEqual([video1, video3, video2]);
    Element.prototype.matches.mockRestore();
  });

  it('has no order controls for a single video', () => {
    renderField([video1]);
    expect(removeButtons()).toHaveLength(1);
    expect(screen.queryByLabelText('ListingVideoField.dragToReorder')).not.toBeInTheDocument();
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
    const { values, choose } = renderField([video1]);
    choose(videoFile());
    expect(await screen.findByText('ListingVideoField.uploadFailed')).toBeInTheDocument();
    expect(values.current.videos).toEqual([video1]);
  });

  it('keeps a saved video on Mux until the listing is saved without it', async () => {
    const { values } = renderField([video1, video2], [video1.assetId, video2.assetId]);
    await userEvent.click(removeButtons()[0]);
    expect(values.current.videos).toEqual([video2]);
    expect(deleteListingVideo).not.toHaveBeenCalled();
  });

  it('deletes a removed video right away if it was never saved', async () => {
    renderField([video1, video2], [video1.assetId]);
    await userEvent.click(removeButtons()[1]);
    expect(deleteListingVideo).toHaveBeenCalledTimes(1);
    expect(deleteListingVideo).toHaveBeenCalledWith({
      assetId: video2.assetId,
      listingId: 'listing-1',
    });
  });
});
