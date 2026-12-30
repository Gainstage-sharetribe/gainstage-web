import React from 'react';
import '@testing-library/jest-dom';
import { fireEvent, screen, within } from '@testing-library/react';

import { renderWithProviders as render, testingLibrary } from '../../../util/testHelpers';
import { createImage } from '../../../util/testData';

import ListingImageGallery from './ListingImageGallery';

// Video.js is ESM only: Jest can't load it
jest.mock('../../../components/ListingVideoPlayer/MuxVideoPlayer', () => ({
  __esModule: true,
  default: props => (
    <div
      data-testid={`player-${props.playbackId}`}
      data-active={props.isActive}
      data-tracked={props.isTracked}
      data-title={props.title}
    />
  ),
}));

const { waitFor } = testingLibrary;

const images = [createImage('image-1'), createImage('image-2')];
const imageVariants = ['square', 'square2x'];
// react-image-gallery observes the slide size. jsdom doesn't have ResizeObserver.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
const originalResizeObserver = window.ResizeObserver;
beforeAll(() => {
  window.ResizeObserver = ResizeObserverStub;
});
afterAll(() => {
  window.ResizeObserver = originalResizeObserver;
});

const video = { assetId: 'asset-1', playbackId: 'playback1', aspectRatio: '16:9', duration: 10 };
const video2 = { ...video, assetId: 'asset-2', playbackId: 'playback2' };

const goToSlide = number => {
  const thumbnails = screen.getByRole('navigation', { name: 'Thumbnail Navigation' });
  fireEvent.click(within(thumbnails).getByRole('button', { name: `Go to Slide ${number}` }));
};
// The gallery also renders hidden clones of the first and the last slide for its infinite loop
const getPlayer = playbackId => screen.getAllByTestId(`player-${playbackId}`)[0];

describe('ListingImageGallery', () => {
  it('shows the video as the first slide with an animated GIF thumbnail', async () => {
    render(
      <ListingImageGallery
        images={images}
        imageVariants={imageVariants}
        thumbnailVariants={imageVariants}
        videos={[video]}
        title="Wool sweater"
      />
    );

    // First slide is the video: its animated GIF poster shows until the player has loaded.
    const poster = screen.getAllByAltText('ListingImageGallery.videoPosterAltText')[0];
    expect(poster.getAttribute('src')).toContain('https://image.mux.com/playback1/animated.gif');

    // First thumbnail is the animated GIF
    await waitFor(() => {
      const thumb = screen.getByAltText('ListingImageGallery.videoThumbnailAltText');
      expect(thumb.getAttribute('src')).toContain('https://image.mux.com/playback1/animated.gif');
    });
  });

  it('does not show a video slide without a playback id', () => {
    render(
      <ListingImageGallery
        images={images}
        imageVariants={imageVariants}
        thumbnailVariants={imageVariants}
        videos={[{ assetId: 'asset-1' }]}
      />
    );
    expect(screen.queryByAltText('ListingImageGallery.videoPosterAltText')).not.toBeInTheDocument();
    expect(
      screen.queryByAltText('ListingImageGallery.videoThumbnailAltText')
    ).not.toBeInTheDocument();
  });

  it('hides the large photos button only while a video slide is active', async () => {
    render(
      <ListingImageGallery
        images={images}
        imageVariants={imageVariants}
        thumbnailVariants={imageVariants}
        videos={[video, video2]}
      />
    );
    expect(screen.queryByText('ListingImageGallery.viewImagesButton')).not.toBeInTheDocument();

    goToSlide(3);
    expect(await screen.findByText('ListingImageGallery.viewImagesButton')).toBeInTheDocument();
    goToSlide(2);
    await waitFor(() =>
      expect(screen.queryByText('ListingImageGallery.viewImagesButton')).not.toBeInTheDocument()
    );
  });

  it('shows videos in their order before the photos, and only one is active', async () => {
    render(
      <ListingImageGallery
        images={images}
        imageVariants={imageVariants}
        thumbnailVariants={imageVariants}
        videos={[video2, video]}
        title="Wool sweater"
      />
    );
    const thumbnails = screen.getAllByAltText('ListingImageGallery.videoThumbnailAltText');
    expect(thumbnails.map(thumb => thumb.getAttribute('src').split('/')[3])).toEqual([
      'playback2',
      'playback1',
    ]);
    expect(within(thumbnails[0].closest('nav')).getAllByRole('button')).toHaveLength(4);

    await waitFor(() => expect(getPlayer('playback2')).toHaveAttribute('data-active', 'true'));
    expect(getPlayer('playback2')).toHaveAttribute('data-title', 'ListingImageGallery.videoTitle');
    // The player of the other video is not loaded before it's needed
    expect(screen.queryByTestId('player-playback1')).not.toBeInTheDocument();

    goToSlide(2);
    await waitFor(() => expect(getPlayer('playback1')).toHaveAttribute('data-active', 'true'));
    expect(getPlayer('playback2')).toHaveAttribute('data-active', 'false');
  });

  it('tracks views unless told otherwise', async () => {
    const gallery = props => (
      <ListingImageGallery
        images={images}
        imageVariants={imageVariants}
        thumbnailVariants={imageVariants}
        videos={[video]}
        title="Wool sweater"
        {...props}
      />
    );
    const { rerender } = render(gallery());
    await waitFor(() => expect(getPlayer('playback1')).toHaveAttribute('data-tracked', 'true'));
    // A single video has no number in its title
    expect(getPlayer('playback1')).toHaveAttribute('data-title', 'Wool sweater');

    rerender(gallery({ trackVideoViews: false }));
    expect(getPlayer('playback1')).toHaveAttribute('data-tracked', 'false');
  });

  it('shows the large photos button right away without a video', () => {
    render(
      <ListingImageGallery
        images={images}
        imageVariants={imageVariants}
        thumbnailVariants={imageVariants}
      />
    );
    expect(screen.getByText('ListingImageGallery.viewImagesButton')).toBeInTheDocument();
  });
});
