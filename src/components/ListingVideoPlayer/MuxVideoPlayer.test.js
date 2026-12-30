import React from 'react';
import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';

import MuxVideoPlayer from './MuxVideoPlayer';

// Video.js is ESM only: Jest can't load it
jest.mock(
  '@videojs/react/video',
  () => ({
    VideoPlayer: ({ children }) => <div>{children}</div>,
    VideoSkin: ({ children }) => <div>{children}</div>,
  }),
  { virtual: true }
);
jest.mock(
  '@videojs/react/media/mux-video',
  () => ({
    MuxVideo: require('react').forwardRef(({ source, ...rest }, ref) => (
      <video data-testid="video" ref={ref} {...rest} />
    )),
  }),
  { virtual: true }
);
jest.mock(
  '@videojs/react/extensions/mux-data',
  () => ({ MuxData: ({ metadata }) => <div data-testid="mux-data">{metadata.video_title}</div> }),
  { virtual: true }
);
jest.mock('@videojs/react/video/skin.css', () => ({}), { virtual: true });

describe('MuxVideoPlayer', () => {
  const player = props => (
    <MuxVideoPlayer playbackId="p1" poster="" isActive autoStart={false} {...props} />
  );

  it('sends views to Mux Data only when they are tracked', () => {
    const { rerender } = render(player({ isTracked: true, title: 'Wool sweater' }));
    expect(screen.getByTestId('mux-data')).toHaveTextContent('Wool sweater');

    rerender(player({ isTracked: false, title: 'Wool sweater' }));
    expect(screen.queryByTestId('mux-data')).not.toBeInTheDocument();
  });

  it('plays only when it is active', () => {
    const pause = jest.spyOn(window.HTMLMediaElement.prototype, 'pause').mockReturnValue();
    const onPlayingChange = jest.fn();
    const { rerender } = render(player({ isTracked: false, onPlayingChange }));
    fireEvent.play(screen.getByTestId('video'));
    expect(onPlayingChange).toHaveBeenCalledWith(true);
    expect(pause).not.toHaveBeenCalled();

    // Pauses when it's not active anymore, and doesn't start again
    rerender(player({ isTracked: false, onPlayingChange, isActive: false }));
    expect(pause).toHaveBeenCalledTimes(1);
    fireEvent.play(screen.getByTestId('video'));
    expect(pause).toHaveBeenCalledTimes(2);
    expect(onPlayingChange).toHaveBeenCalledTimes(1);
    pause.mockRestore();
  });
});
