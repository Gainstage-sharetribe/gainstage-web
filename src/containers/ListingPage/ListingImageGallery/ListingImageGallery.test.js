import React from 'react';
import '@testing-library/jest-dom';
import { fireEvent, screen, within } from '@testing-library/react';

import { renderWithProviders as render, testingLibrary } from '../../../util/testHelpers';
import { createImage } from '../../../util/testData';

import ListingImageGallery from './ListingImageGallery';

// Video.js is ESM only: Jest can't load it
jest.mock('../../../components/ListingVideoPlayer/MuxVideoPlayer', () => ({
  __esModule: true,
  default: () => null,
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

describe('ListingImageGallery', () => {
  it('shows the video as the first slide with an animated GIF thumbnail', async () => {
    render(
      <ListingImageGallery
        images={images}
        imageVariants={imageVariants}
        thumbnailVariants={imageVariants}
        video={video}
        title="Wool sweater"
      />
    );

    // First slide is the video: its animated GIF poster shows until the player has loaded.
    // (The gallery also renders a hidden clone of the first slide for its infinite loop.)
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
        video={{ assetId: 'asset-1' }}
      />
    );
    expect(screen.queryByAltText('ListingImageGallery.videoPosterAltText')).not.toBeInTheDocument();
    expect(
      screen.queryByAltText('ListingImageGallery.videoThumbnailAltText')
    ).not.toBeInTheDocument();
  });

  it('hides the large photos button only while the video slide is active', async () => {
    render(
      <ListingImageGallery
        images={images}
        imageVariants={imageVariants}
        thumbnailVariants={imageVariants}
        video={video}
      />
    );
    expect(screen.queryByText('ListingImageGallery.viewImagesButton')).not.toBeInTheDocument();

    const goToSlide = number => {
      const thumbnails = screen.getByRole('navigation', { name: 'Thumbnail Navigation' });
      fireEvent.click(within(thumbnails).getByRole('button', { name: `Go to Slide ${number}` }));
    };
    goToSlide(2);
    expect(await screen.findByText('ListingImageGallery.viewImagesButton')).toBeInTheDocument();
    goToSlide(1);
    await waitFor(() =>
      expect(screen.queryByText('ListingImageGallery.viewImagesButton')).not.toBeInTheDocument()
    );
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
