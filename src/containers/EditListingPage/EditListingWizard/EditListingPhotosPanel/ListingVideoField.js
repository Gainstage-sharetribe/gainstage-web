import React, { useEffect, useRef, useState } from 'react';
import { Field } from 'react-final-form';
import classNames from 'classnames';

import { FormattedMessage, useIntl } from '../../../../util/reactIntl';
import {
  createListingVideoUpload,
  deleteListingVideo,
  getListingVideoUploadStatus,
} from '../../../../util/api';
import {
  MAX_LISTING_VIDEO_FILE_SIZE,
  formatVideoDuration,
  getMuxAnimatedGifUrl,
} from '../../../../util/listingVideo';
import { AspectRatioWrapper, IconSpinner, Modal } from '../../../../components';
import ListingVideoPlayer from '../../../../components/ListingVideoPlayer/ListingVideoPlayer';

import css from './ListingVideoField.module.css';

const ACCEPT_VIDEOS = 'video/*';
const POLL_INTERVAL_MS = 2000;
// Stop waiting for Mux to process the video after this
const MAX_PROCESSING_TIME_MS = 15 * 60 * 1000;

const PHASE_IDLE = 'idle';
const PHASE_UPLOADING = 'uploading';
const PHASE_PROCESSING = 'processing';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// Delete a video from Mux. Failures only leave an unused video to Mux.
const deleteVideoQuietly = (assetId, listingId) => {
  if (assetId) {
    deleteListingVideo({ assetId, listingId }).catch(() => null);
  }
};

const PlayIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
  </svg>
);

const RemoveIcon = () => (
  <svg viewBox="0 0 10 10" aria-hidden="true" focusable="false">
    <path
      d="M1 1l8 8M9 1L1 9"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      fill="none"
    />
  </svg>
);

// Video tile: same size as the listing image tiles. Animated GIF of the video,
// with a spinner until the GIF has loaded. Pressing it opens the video in a modal.
const VideoPreview = props => {
  const { video, disabled, aspectWidth, aspectHeight, onPlay, onRemove } = props;
  const intl = useIntl();
  const [gifLoaded, setGifLoaded] = useState(false);
  const imgRef = useRef(null);
  const duration = formatVideoDuration(video.duration);

  // A cached GIF can finish loading before React attaches onLoad
  useEffect(() => {
    setGifLoaded(!!imgRef.current?.complete && imgRef.current.naturalWidth > 0);
  }, [video.playbackId]);

  return (
    <div className={css.tile}>
      <AspectRatioWrapper width={aspectWidth} height={aspectHeight}>
        <button
          type="button"
          className={css.previewButton}
          onClick={onPlay}
          aria-label={intl.formatMessage({ id: 'ListingVideoField.playVideo' })}
        >
          <img
            ref={imgRef}
            className={classNames(css.previewGif, { [css.previewGifLoaded]: gifLoaded })}
            src={getMuxAnimatedGifUrl(video.playbackId, { width: 640 })}
            alt={intl.formatMessage({ id: 'ListingVideoField.previewAlt' })}
            decoding="async"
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
        <button
          type="button"
          className={css.removeButton}
          onClick={onRemove}
          disabled={disabled}
          aria-label={intl.formatMessage({ id: 'ListingVideoField.remove' })}
        >
          <RemoveIcon />
        </button>
      </AspectRatioWrapper>
    </div>
  );
};

const VideoModal = props => {
  const { video, isOpen, onClose, onManageDisableScrolling } = props;
  const intl = useIntl();
  return (
    <Modal
      id="ListingVideoField.videoModal"
      isOpen={isOpen}
      onClose={onClose}
      onManageDisableScrolling={onManageDisableScrolling}
      containerClassName={css.modalContainer}
      usePortal
    >
      {isOpen && video ? (
        <div className={css.modalPlayerWrapper}>
          <ListingVideoPlayer
            video={video}
            posterAlt={intl.formatMessage({ id: 'ListingVideoField.previewAlt' })}
            sizes="(max-width: 767px) 100vw, 832px"
            autoStart
          />
        </div>
      ) : null}
    </Modal>
  );
};

const ListingVideoFieldComponent = props => {
  const {
    input,
    listingId,
    savedAssetId,
    disabled,
    onBusyChange,
    aspectWidth = 1,
    aspectHeight = 1,
    onManageDisableScrolling = () => {},
  } = props;
  const intl = useIntl();
  const [phase, setPhase] = useState(PHASE_IDLE);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorId, setErrorId] = useState(null);

  // Each upload gets an id. Results of canceled uploads are ignored.
  const uploadIdRef = useRef(0);
  const upchunkRef = useRef(null);
  // Asset of the ongoing upload, so that it can be deleted if the upload is canceled.
  const pendingAssetIdRef = useRef(null);
  // Latest field value for the upload callbacks (they finish after later renders)
  const valueRef = useRef(input.value);
  useEffect(() => {
    valueRef.current = input.value;
  }, [input.value]);

  const isBusy = phase === PHASE_UPLOADING || phase === PHASE_PROCESSING;

  useEffect(() => {
    onBusyChange(isBusy);
  }, [isBusy, onBusyChange]);

  // Stop the upload if the form is closed
  useEffect(
    () => () => {
      uploadIdRef.current += 1;
      upchunkRef.current?.abort();
      deleteVideoQuietly(pendingAssetIdRef.current, listingId);
      onBusyChange(false);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- unmount only
    []
  );

  // Change the field value. Videos uploaded in this form, that are not saved to the listing,
  // are deleted from Mux right away when they are removed or replaced.
  const setVideo = video => {
    const previous = valueRef.current;
    if (previous?.assetId && previous.assetId !== savedAssetId) {
      deleteVideoQuietly(previous.assetId, listingId);
    }
    input.onChange(video || null);
  };

  const resetUpload = () => {
    upchunkRef.current = null;
    pendingAssetIdRef.current = null;
    setPhase(PHASE_IDLE);
    setProgress(0);
  };

  const waitUntilReady = async (uploadId, mineId) => {
    const startedAt = Date.now();
    while (uploadIdRef.current === mineId) {
      const status = await getListingVideoUploadStatus(uploadId);
      if (uploadIdRef.current !== mineId) {
        // Canceled while waiting
        deleteVideoQuietly(status?.assetId, listingId);
        return null;
      }
      pendingAssetIdRef.current = status?.assetId || null;
      if (status?.status === 'ready') {
        return status;
      }
      if (status?.status === 'errored') {
        throw new Error(status.message || 'Video processing failed');
      }
      if (status?.status === 'processing') {
        setPhase(PHASE_PROCESSING);
      }
      if (Date.now() - startedAt > MAX_PROCESSING_TIME_MS) {
        throw new Error('Video processing timed out');
      }
      await wait(POLL_INTERVAL_MS);
    }
    return null;
  };

  const uploadFile = async file => {
    const mineId = uploadIdRef.current + 1;
    uploadIdRef.current = mineId;
    setErrorId(null);
    setProgress(0);
    setPhase(PHASE_UPLOADING);

    try {
      const [{ uploadId, uploadUrl }, { UpChunk }] = await Promise.all([
        createListingVideoUpload({ listingId }),
        import(/* webpackChunkName: "upchunk" */ '@mux/upchunk'),
      ]);
      if (uploadIdRef.current !== mineId) {
        return;
      }

      await new Promise((resolve, reject) => {
        const upchunk = UpChunk.createUpload({ endpoint: uploadUrl, file, dynamicChunkSize: true });
        upchunkRef.current = upchunk;
        upchunk.on('progress', e => {
          if (uploadIdRef.current === mineId) {
            setProgress(Math.floor(e.detail || 0));
          }
        });
        upchunk.on('success', () => resolve());
        upchunk.on('error', e => reject(new Error(e.detail?.message || 'Upload failed')));
      });
      if (uploadIdRef.current !== mineId) {
        return;
      }

      setPhase(PHASE_PROCESSING);
      const ready = await waitUntilReady(uploadId, mineId);
      if (!ready) {
        return;
      }
      const { assetId, playbackId, aspectRatio, duration } = ready;
      pendingAssetIdRef.current = null;
      setVideo({ assetId, playbackId, aspectRatio, duration });
      resetUpload();
    } catch (e) {
      if (uploadIdRef.current === mineId) {
        deleteVideoQuietly(pendingAssetIdRef.current, listingId);
        resetUpload();
        setErrorId('ListingVideoField.uploadFailed');
      }
    }
  };

  const onFileChange = e => {
    const file = e.target.files?.[0];
    // Allow choosing the same file again
    e.target.value = '';
    if (!file) {
      return;
    }
    if (!file.type?.startsWith('video/')) {
      setErrorId('ListingVideoField.notAVideo');
      return;
    }
    if (file.size > MAX_LISTING_VIDEO_FILE_SIZE) {
      setErrorId('ListingVideoField.fileTooBig');
      return;
    }
    uploadFile(file);
  };

  const onCancel = () => {
    uploadIdRef.current += 1;
    upchunkRef.current?.abort();
    deleteVideoQuietly(pendingAssetIdRef.current, listingId);
    resetUpload();
  };

  const onRemove = () => {
    setErrorId(null);
    setIsModalOpen(false);
    setVideo(null);
  };

  const inputId = `${input.name}-file`;
  const video = input.value?.playbackId ? input.value : null;
  const fileInputDisabled = disabled || isBusy;

  return (
    <div className={css.root}>
      <div className={css.header}>
        <span className={css.title}>
          <FormattedMessage id="ListingVideoField.title" />
        </span>
        <span className={css.optional}>
          <FormattedMessage id="ListingVideoField.optional" />
        </span>
      </div>

      <input
        id={inputId}
        type="file"
        accept={ACCEPT_VIDEOS}
        className={css.fileInput}
        onChange={onFileChange}
        disabled={fileInputDisabled}
      />

      <div className={css.tiles}>
        {isBusy ? (
          <div className={css.tile}>
            <AspectRatioWrapper width={aspectWidth} height={aspectHeight}>
              <div className={css.statusTile} role="status">
                <IconSpinner />
                <span className={css.statusText}>
                  {phase === PHASE_UPLOADING ? (
                    <FormattedMessage id="ListingVideoField.uploading" values={{ progress }} />
                  ) : (
                    <FormattedMessage id="ListingVideoField.processing" />
                  )}
                </span>
                <progress
                  className={css.progress}
                  max={100}
                  {...(phase === PHASE_UPLOADING ? { value: progress } : {})}
                  aria-label={intl.formatMessage({ id: 'ListingVideoField.progressLabel' })}
                />
                <button type="button" className={css.textButton} onClick={onCancel}>
                  <FormattedMessage id="ListingVideoField.cancel" />
                </button>
              </div>
            </AspectRatioWrapper>
          </div>
        ) : video ? (
          <VideoPreview
            video={video}
            disabled={disabled}
            aspectWidth={aspectWidth}
            aspectHeight={aspectHeight}
            onPlay={() => setIsModalOpen(true)}
            onRemove={onRemove}
          />
        ) : (
          <div className={css.tile}>
            <AspectRatioWrapper width={aspectWidth} height={aspectHeight}>
              <label
                htmlFor={inputId}
                className={classNames(css.addVideo, {
                  [css.addVideoDisabled]: disabled,
                })}
                aria-disabled={fileInputDisabled}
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
        )}
      </div>

      {video && !isBusy ? (
        <label
          htmlFor={inputId}
          className={classNames(css.textButton, css.replaceLink, {
            [css.textButtonDisabled]: disabled,
          })}
        >
          <FormattedMessage id="ListingVideoField.replace" />
        </label>
      ) : null}

      <VideoModal
        video={video}
        isOpen={isModalOpen && !!video}
        onClose={() => setIsModalOpen(false)}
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
 * One optional listing video. The file is uploaded straight to Mux and the field value
 * becomes { assetId, playbackId, aspectRatio, duration } once Mux has processed it.
 *
 * @component
 * @param {Object} props
 * @param {string} props.name field name
 * @param {string} props.listingId uuid of the listing (the user's own)
 * @param {string} [props.savedAssetId] Mux asset id of the video saved to the listing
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
    <Field name={name}>
      {fieldProps => <ListingVideoFieldComponent input={fieldProps.input} {...rest} />}
    </Field>
  );
};

export default ListingVideoField;
