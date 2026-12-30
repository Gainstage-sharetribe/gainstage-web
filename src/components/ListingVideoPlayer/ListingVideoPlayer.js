import React, { useEffect, useRef, useState } from 'react';
import loadable from '@loadable/component';
import classNames from 'classnames';

import { getMuxAnimatedGifUrl } from '../../util/listingVideo';

import css from './ListingVideoPlayer.module.css';

// Video.js is big: loaded in its own chunk, in the browser only. The poster GIF is shown until
// it has loaded (and on the server).
const MuxVideoPlayer = loadable(
  () => import(/* webpackChunkName: "MuxVideoPlayer" */ './MuxVideoPlayer'),
  { ssr: false }
);

// Seek and volume bars of the Video.js skin
const SLIDER_SELECTOR = '.media-slider';
const TOUCH_EVENTS = ['touchstart', 'touchmove', 'touchend'];

// Poster is an animated GIF of the video. Mux GIFs are at most 640px wide.
const POSTER_WIDTHS = [320, 480, 640];

const Poster = props => {
  const { playbackId, alt, sizes, isLcp } = props;
  const srcSet = POSTER_WIDTHS.map(
    w => `${getMuxAnimatedGifUrl(playbackId, { width: w })} ${w}w`
  ).join(', ');
  return (
    <img
      className={css.poster}
      src={getMuxAnimatedGifUrl(playbackId, { width: 640 })}
      srcSet={srcSet}
      sizes={sizes}
      alt={alt}
      decoding="async"
      {...(isLcp ? { fetchpriority: 'high' } : { loading: 'lazy' })}
    />
  );
};

/**
 * Listing video player (Video.js, with its own play button and controls). Used on the listing
 * page gallery and in the video modal of the edit listing page. The poster is an animated GIF.
 * Nothing plays before the play button is pressed, unless autoStart is set (the video modal,
 * which the user opened to watch the video). Playback pauses when isActive is false, and the player
 * itself is loaded when isActive is true for the first time.
 *
 * @component
 * @param {Object} props
 * @param {string} [props.className] add more style rules in addition to components own css.root
 * @param {Object} props.video { playbackId, aspectRatio, duration }
 * @param {string} props.posterAlt alt text of the poster image
 * @param {string} [props.title] listing title (for screen readers and Mux Data)
 * @param {boolean} [props.isActive] false pauses the video (e.g. gallery slide is not shown)
 * @param {boolean} [props.isLcp] true if this is the first thing in the viewport
 * @param {string} [props.sizes] sizes for the poster image
 * @param {boolean} [props.autoStart] true starts playing right away
 * @param {boolean} [props.isTracked] false doesn't count plays as views in Mux Data
 * @param {Function} [props.onPlayingChange] called with true when the video plays, false when not
 * @returns {JSX.Element}
 */
const ListingVideoPlayer = props => {
  const {
    className,
    video,
    posterAlt,
    title,
    isActive = true,
    isLcp = false,
    sizes,
    autoStart = false,
    isTracked = true,
    onPlayingChange,
  } = props;
  const rootRef = useRef(null);
  const { playbackId } = video;

  // Once loaded, the player stays: the video continues from where it was left
  const [isPlayerNeeded, setIsPlayerNeeded] = useState(isActive);
  if (isActive && !isPlayerNeeded) {
    setIsPlayerNeeded(true);
  }

  // Dragging a slider of the player must not swipe the gallery around it. The gallery listens to
  // native touch events, so React's stopPropagation would be too late.
  useEffect(() => {
    const root = rootRef.current;
    const keepSliderTouches = e => {
      if (e.target.closest?.(SLIDER_SELECTOR)) {
        e.stopPropagation();
      }
    };
    TOUCH_EVENTS.forEach(type => root.addEventListener(type, keepSliderTouches, { passive: true }));
    return () => TOUCH_EVENTS.forEach(type => root.removeEventListener(type, keepSliderTouches));
  }, []);

  const poster = <Poster playbackId={playbackId} alt={posterAlt} sizes={sizes} isLcp={isLcp} />;

  return (
    <div className={classNames(css.root, className)} ref={rootRef}>
      {isPlayerNeeded ? (
        <MuxVideoPlayer
          playbackId={playbackId}
          poster={getMuxAnimatedGifUrl(playbackId, { width: 640 })}
          posterAlt={posterAlt}
          title={title}
          isActive={isActive}
          autoStart={autoStart}
          isTracked={isTracked}
          onPlayingChange={onPlayingChange}
          fallback={poster}
        />
      ) : (
        poster
      )}
    </div>
  );
};

export default ListingVideoPlayer;
