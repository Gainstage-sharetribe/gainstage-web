import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Field } from 'react-final-form';
import classNames from 'classnames';

import { FormattedMessage, useIntl } from '../../../../util/reactIntl';
import { MAX_LISTING_VIDEOS } from '../../../../util/listingVideo';
import { AspectRatioWrapper, IconSpinner, Modal } from '../../../../components';
import ListingVideoPlayer from '../../../../components/ListingVideoPlayer/ListingVideoPlayer';

import ListingVideoTile from './ListingVideoTile';
import SortableTiles from './SortableTiles';
import {
  PHASE_UPLOADING,
  deleteVideoQuietly,
  useListingVideoUpload,
} from './useListingVideoUpload';
import css from './ListingVideoField.module.css';

const ACCEPT_VIDEOS = 'video/*';
const NO_VIDEOS = [];

// The same videos in the same order
const haveSameVideos = (a, b) => {
  const [idsA, idsB] = [a, b].map(videos => (videos || NO_VIDEOS).map(v => v.assetId).join(','));
  return idsA === idsB;
};

const VideoModal = props => {
  const { video, onClose, onManageDisableScrolling } = props;
  const intl = useIntl();
  return (
    <Modal
      id="ListingVideoField.videoModal"
      isOpen={!!video}
      onClose={onClose}
      onManageDisableScrolling={onManageDisableScrolling}
      containerClassName={css.modalContainer}
      usePortal
    >
      {video ? (
        <div className={css.modalPlayerWrapper}>
          <ListingVideoPlayer
            video={video}
            posterAlt={intl.formatMessage({ id: 'ListingVideoField.playerAlt' })}
            sizes="(max-width: 767px) 100vw, 832px"
            autoStart
            // Users' previews of their own videos aren't views
            isTracked={false}
          />
        </div>
      ) : null}
    </Modal>
  );
};

const UploadStatusTile = props => {
  const { isUploading, progress, onCancel, aspectWidth, aspectHeight } = props;
  const intl = useIntl();
  return (
    <div className={css.tile}>
      <AspectRatioWrapper width={aspectWidth} height={aspectHeight}>
        <div className={css.statusTile} role="status">
          <IconSpinner />
          <span className={css.statusText}>
            {isUploading ? (
              <FormattedMessage id="ListingVideoField.uploading" values={{ progress }} />
            ) : (
              <FormattedMessage id="ListingVideoField.processing" />
            )}
          </span>
          <progress
            className={css.progress}
            max={100}
            {...(isUploading ? { value: progress } : {})}
            aria-label={intl.formatMessage({ id: 'ListingVideoField.progressLabel' })}
          />
          <button type="button" className={css.textButton} onClick={onCancel}>
            <FormattedMessage id="ListingVideoField.cancel" />
          </button>
        </div>
      </AspectRatioWrapper>
    </div>
  );
};

const AddVideoTile = props => {
  const { inputId, disabled, isDragging, aspectWidth, aspectHeight } = props;
  return (
    <div className={classNames(css.tile, { [css.addVideoDragging]: isDragging })}>
      <AspectRatioWrapper width={aspectWidth} height={aspectHeight}>
        <label
          htmlFor={inputId}
          className={classNames(css.addVideo, { [css.addVideoDisabled]: disabled })}
          aria-disabled={disabled}
        >
          <span className={css.addVideoText}>
            <FormattedMessage id="ListingVideoField.chooseVideo" />
          </span>
          <span className={css.videoTypes}>
            <FormattedMessage id="ListingVideoField.videoTypes" />
          </span>
        </label>
      </AspectRatioWrapper>
    </div>
  );
};

const ListingVideoFieldComponent = props => {
  const {
    input,
    listingId,
    savedAssetIds = NO_VIDEOS,
    disabled,
    onBusyChange,
    aspectWidth = 1,
    aspectHeight = 1,
    onManageDisableScrolling = () => {},
  } = props;
  const videos = input.value || NO_VIDEOS;
  const [playingAssetId, setPlayingAssetId] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isChoosing, setIsChoosing] = useState(false);
  // The video and direction that should get the focus back after an arrow button moved the video
  const [focusRequest, setFocusRequest] = useState(null);
  const clearFocusRequest = useCallback(() => setFocusRequest(null), []);

  // Latest videos for the upload (it finishes after later renders)
  const videosRef = useRef(videos);
  useEffect(() => {
    videosRef.current = videos;
  }, [videos]);

  const setVideos = newVideos => {
    videosRef.current = newVideos;
    input.onChange(newVideos);
  };

  const upload = useListingVideoUpload({
    listingId,
    onBusyChange,
    onUploaded: video => setVideos([...videosRef.current, video]),
  });
  const { isBusy, errorId } = upload;

  const onFileChange = e => {
    const file = e.target.files?.[0];
    // Allow choosing the same file again
    e.target.value = '';
    if (file) {
      upload.uploadFile(file);
    }
  };

  // Videos uploaded in this form, that are not saved to the listing, are deleted from Mux right
  // away. Saved ones are deleted once the listing is saved without them (EditListingPhotosPanel).
  const onRemove = ({ assetId }) => {
    upload.clearError();
    if (!savedAssetIds.includes(assetId)) {
      deleteVideoQuietly(assetId, listingId);
    }
    setVideos(videos.filter(v => v.assetId !== assetId));
  };

  const moveVideo = (fromIndex, toIndex) => {
    const isInRange = toIndex >= 0 && toIndex < videos.length;
    if (isInRange) {
      const reordered = [...videos];
      reordered.splice(toIndex, 0, ...reordered.splice(fromIndex, 1));
      setVideos(reordered);
    }
    return isInRange;
  };

  const onMoveWithArrow = (fromIndex, toIndex) => {
    const { assetId } = videos[fromIndex];
    if (moveVideo(fromIndex, toIndex)) {
      setFocusRequest({ assetId, direction: toIndex < fromIndex ? 'up' : 'down' });
    }
  };

  const sortableContainerRef = useRef(null);
  // Sortable is created once: it calls the latest move function through this
  const moveVideoRef = useRef(moveVideo);
  useEffect(() => {
    moveVideoRef.current = moveVideo;
  });

  const inputId = `${input.name}-file`;
  const canAddVideo = !isBusy && videos.length < MAX_LISTING_VIDEOS;
  const tileSize = { aspectWidth, aspectHeight };

  return (
    <div className={css.root}>
      <div className={css.header}>
        <span className={css.title}>
          <FormattedMessage id="ListingVideoField.title" />
        </span>
        <span className={css.optional}>
          <FormattedMessage
            id="ListingVideoField.optional"
            values={{ maxVideos: MAX_LISTING_VIDEOS }}
          />
        </span>
      </div>

      <input
        id={inputId}
        type="file"
        accept={ACCEPT_VIDEOS}
        className={css.fileInput}
        onChange={onFileChange}
        disabled={disabled || !canAddVideo}
      />

      <div className={classNames(css.tiles, { [css.grabbingCursor]: isChoosing })}>
        <div className={css.sortableVideos} ref={sortableContainerRef}>
          {videos.map((video, index) => (
            <ListingVideoTile
              key={video.assetId}
              video={video}
              index={index}
              count={videos.length}
              disabled={disabled}
              isChoosing={isChoosing}
              pendingFocusDirection={
                focusRequest?.assetId === video.assetId ? focusRequest.direction : null
              }
              onFocusRequestHandled={clearFocusRequest}
              onPlay={() => setPlayingAssetId(video.assetId)}
              onRemove={() => onRemove(video)}
              onMove={onMoveWithArrow}
              {...tileSize}
            />
          ))}
        </div>

        {isBusy ? (
          <UploadStatusTile
            isUploading={upload.phase === PHASE_UPLOADING}
            progress={upload.progress}
            onCancel={upload.cancelUpload}
            {...tileSize}
          />
        ) : canAddVideo ? (
          <AddVideoTile
            inputId={inputId}
            disabled={disabled}
            isDragging={isDragging}
            {...tileSize}
          />
        ) : null}
      </div>

      {videos.length > 1 ? (
        <SortableTiles
          containerRef={sortableContainerRef}
          moveRef={moveVideoRef}
          onDragStateChange={setIsDragging}
          onChooseStateChange={setIsChoosing}
        />
      ) : null}

      <VideoModal
        video={videos.find(v => v.assetId === playingAssetId)}
        onClose={() => setPlayingAssetId(null)}
        onManageDisableScrolling={onManageDisableScrolling}
      />

      {errorId ? (
        <p className={css.error} role="alert">
          <FormattedMessage id={errorId} />
        </p>
      ) : null}
    </div>
  );
};

/**
 * Optional listing videos, in the order they are shown on the listing page. The files are uploaded
 * straight to Mux, one at a time. The field value is a list of
 * { assetId, playbackId, aspectRatio, duration }.
 *
 * @component
 * @param {Object} props
 * @param {string} props.name field name
 * @param {string} props.listingId uuid of the listing (the user's own)
 * @param {Array<string>} [props.savedAssetIds] Mux asset ids of the videos saved to the listing
 * @param {boolean} [props.disabled]
 * @param {Function} props.onBusyChange called with true while a video is uploading or processing
 * @param {number} [props.aspectWidth] listing image aspect width (tile size)
 * @param {number} [props.aspectHeight] listing image aspect height (tile size)
 * @param {Function} [props.onManageDisableScrolling] for the video modal
 * @returns {JSX.Element}
 */
const ListingVideoField = props => {
  const { name, ...rest } = props;
  return (
    <Field name={name} isEqual={haveSameVideos}>
      {fieldProps => <ListingVideoFieldComponent input={fieldProps.input} {...rest} />}
    </Field>
  );
};

export default ListingVideoField;
