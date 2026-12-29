import React, { useEffect, useMemo, useRef } from 'react';
import { VideoPlayer, VideoSkin } from '@videojs/react/video';
import { MuxVideo } from '@videojs/react/media/mux-video';
import { MuxData } from '@videojs/react/extensions/mux-data';
import '@videojs/react/video/skin.css';

import css from './ListingVideoPlayer.module.css';

/**
 * Video.js player for a Mux video. This is the heavy part of ListingVideoPlayer, which loads it
 * in its own chunk: don't import this file directly.
 *
 * @component
 * @param {Object} props
 * @param {string} props.playbackId Mux playback id
 * @param {string} props.poster poster image url
 * @param {string} [props.posterAlt] alt text of the poster image
 * @param {string} [props.title] listing title (for screen readers and Mux Data)
 * @param {boolean} props.isActive false pauses the video
 * @param {boolean} props.autoStart true starts playing right away
 * @param {Function} [props.onPlayingChange] called with true when the video plays, false when not
 * @returns {JSX.Element}
 */
const MuxVideoPlayer = props => {
  const { playbackId, poster, posterAlt, title, isActive, autoStart, onPlayingChange } = props;
  const videoRef = useRef(null);
  // A new source object restarts the media, so it's kept until the video changes
  const source = useMemo(() => ({ playbackId }), [playbackId]);

  useEffect(() => {
    if (!isActive) {
      videoRef.current?.pause();
    }
  }, [isActive]);

  // Falls back to muted playback if the browser blocks sound. If that is blocked too, the play
  // button is still there.
  const startPlaying = e => {
    const media = e.currentTarget;
    media.play().catch(() => {
      media.muted = true;
      media.play().catch(() => {});
    });
  };

  return (
    // No title here: the player would print it over the video, next to the listing's own title
    <VideoPlayer poster={poster}>
      <VideoSkin className={css.player} renderPoster={<img alt={posterAlt || ''} />}>
        <MuxVideo
          ref={videoRef}
          source={source}
          aria-label={title}
          // Nothing is downloaded before the video is started
          preload={autoStart ? 'auto' : 'none'}
          playsInline
          crossOrigin="anonymous"
          onLoadStart={autoStart ? startPlaying : undefined}
          onPlay={() => onPlayingChange?.(true)}
          onPause={() => onPlayingChange?.(false)}
          onEnded={() => onPlayingChange?.(false)}
        />
        <MuxData disableCookies metadata={{ video_title: title || playbackId }} />
      </VideoSkin>
    </VideoPlayer>
  );
};

export default MuxVideoPlayer;
