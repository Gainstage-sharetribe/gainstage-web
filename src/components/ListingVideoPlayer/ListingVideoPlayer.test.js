import React from 'react';
import '@testing-library/jest-dom';
import { fireEvent, screen } from '@testing-library/react';

import { renderWithProviders as render } from '../../util/testHelpers';

import ListingVideoPlayer from './ListingVideoPlayer';

// Video.js is ESM only: Jest can't load it
jest.mock('./MuxVideoPlayer', () => ({
  __esModule: true,
  default: () => (
    <div>
      <div data-testid="picture" />
      <div className="media-slider">
        <div role="slider" aria-label="Seek" aria-valuenow={0} tabIndex={0} />
      </div>
    </div>
  ),
}));

describe('ListingVideoPlayer', () => {
  it('keeps touches on the seek bar from the gallery around it', async () => {
    const onGalleryTouch = jest.fn();
    const { container } = render(<ListingVideoPlayer video={{ playbackId: 'p1' }} posterAlt="" />);
    const types = ['touchstart', 'touchmove', 'touchend'];
    types.forEach(type => container.addEventListener(type, onGalleryTouch));

    const slider = await screen.findByRole('slider', { name: 'Seek' });
    fireEvent.touchStart(slider);
    fireEvent.touchMove(slider);
    fireEvent.touchEnd(slider);
    expect(onGalleryTouch).not.toHaveBeenCalled();

    // Swiping on the picture still moves the gallery
    fireEvent.touchStart(screen.getByTestId('picture'));
    expect(onGalleryTouch).toHaveBeenCalledTimes(1);
  });
});
