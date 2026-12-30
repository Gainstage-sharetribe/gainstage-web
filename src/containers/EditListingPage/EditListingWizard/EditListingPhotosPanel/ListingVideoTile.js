import React, { useEffect, useRef, useState } from 'react';
import classNames from 'classnames';

import { useIntl } from '../../../../util/reactIntl';
import { formatVideoDuration, getMuxAnimatedGifUrl } from '../../../../util/listingVideo';
import { AspectRatioWrapper, IconSpinner } from '../../../../components';

import { TileControls } from './ListingImage';
import css from './ListingVideoField.module.css';

const VIDEO_MESSAGE_IDS = {
  remove: 'ListingVideoField.remove',
  drag: 'ListingVideoField.dragToReorder',
  moveUp: 'ListingVideoField.moveUp',
  moveUpDisabled: 'ListingVideoField.moveUpDisabled',
  moveDown: 'ListingVideoField.moveDown',
  moveDownDisabled: 'ListingVideoField.moveDownDisabled',
};

const PlayIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
  </svg>
);

/**
 * One listing video: same size and controls as the listing image tiles. Shows an animated GIF of
 * the video, with a spinner until the GIF has loaded. Pressing it plays the video.
 *
 * @component
 * @param {Object} props
 * @param {Object} props.video { assetId, playbackId, aspectRatio, duration }
 * @param {number} props.index position of the video, starting from 0
 * @param {number} props.count how many videos there are
 * @param {boolean} [props.disabled] true hides the controls
 * @param {boolean} props.isChoosing true while some tile is picked up for dragging
 * @param {number} props.aspectWidth
 * @param {number} props.aspectHeight
 * @param {string} [props.pendingFocusDirection] 'up' or 'down' after the video was moved with an
 * arrow button, so that the button gets the focus back
 * @param {Function} props.onFocusRequestHandled
 * @param {Function} props.onPlay
 * @param {Function} props.onRemove
 * @param {Function} props.onMove called with (fromIndex, toIndex) from the arrow buttons
 * @returns {JSX.Element}
 */
const ListingVideoTile = props => {
  const {
    video,
    index,
    count,
    disabled,
    isChoosing,
    aspectWidth,
    aspectHeight,
    pendingFocusDirection,
    onFocusRequestHandled,
    onPlay,
    onRemove,
    onMove,
  } = props;
  const intl = useIntl();
  const [gifLoaded, setGifLoaded] = useState(false);
  const imgRef = useRef(null);
  const duration = formatVideoDuration(video.duration);
  const number = index + 1;

  // A cached GIF can finish loading before React attaches onLoad
  useEffect(() => {
    setGifLoaded(!!imgRef.current?.complete && imgRef.current.naturalWidth > 0);
  }, [video.playbackId]);

  return (
    <div className={css.tile}>
      <div className={css.tileInner}>
        <AspectRatioWrapper width={aspectWidth} height={aspectHeight}>
          <button
            type="button"
            className={css.previewButton}
            onClick={onPlay}
            aria-label={intl.formatMessage({ id: 'ListingVideoField.playVideo' }, { number })}
          >
            <img
              ref={imgRef}
              className={classNames(css.previewGif, { [css.previewGifLoaded]: gifLoaded })}
              src={getMuxAnimatedGifUrl(video.playbackId, { width: 640 })}
              alt={intl.formatMessage({ id: 'ListingVideoField.previewAlt' }, { number })}
              decoding="async"
              draggable={false}
              onLoad={() => setGifLoaded(true)}
              onError={() => setGifLoaded(true)}
            />
            {gifLoaded ? null : (
              <span className={css.tileLoading}>
                <IconSpinner />
              </span>
            )}
            <span className={css.playBadge}>
              <PlayIcon />
            </span>
            {duration ? <span className={css.duration}>{duration}</span> : null}
          </button>
        </AspectRatioWrapper>
        {disabled ? null : (
          <TileControls
            onRemoveImage={onRemove}
            onMoveUp={() => onMove(index, index - 1)}
            onMoveDown={() => onMove(index, index + 1)}
            disableMoveUp={index === 0}
            disableMoveDown={index === count - 1}
            hideMoveControls={count === 1}
            pendingFocusDirection={pendingFocusDirection}
            onFocusRequestHandled={onFocusRequestHandled}
            currentPositionMessage={intl.formatMessage(
              { id: 'ListingImage.screenreader.currentPosition' },
              { index: number, count }
            )}
            isChoosing={isChoosing}
            messageIds={VIDEO_MESSAGE_IDS}
          />
        )}
      </div>
    </div>
  );
};

export default ListingVideoTile;
