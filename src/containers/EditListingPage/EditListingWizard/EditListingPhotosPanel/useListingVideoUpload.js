import { useEffect, useRef, useState } from 'react';

import {
  createListingVideoUpload,
  deleteListingVideo,
  getListingVideoUploadStatus,
} from '../../../../util/api';
import { MAX_LISTING_VIDEO_FILE_SIZE } from '../../../../util/listingVideo';

const POLL_INTERVAL_MS = 2000;
// Stop waiting for Mux to process the video after this
const MAX_PROCESSING_TIME_MS = 15 * 60 * 1000;

const PHASE_IDLE = 'idle';
export const PHASE_UPLOADING = 'uploading';
export const PHASE_PROCESSING = 'processing';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// Delete a video from Mux. Failures only leave an unused video to Mux.
export const deleteVideoQuietly = (assetId, listingId) => {
  if (assetId) {
    deleteListingVideo({ assetId, listingId }).catch(() => null);
  }
};

/**
 * Uploads a listing video straight to Mux and waits until Mux has processed it. One at a time.
 *
 * @param {Object} params
 * @param {string} params.listingId uuid of the listing (the user's own)
 * @param {Function} params.onUploaded called with { assetId, playbackId, aspectRatio, duration }
 * @param {Function} params.onBusyChange called with true while a video is uploading or processing
 * @returns {Object} { phase, isBusy, progress, errorId, clearError, uploadFile, cancelUpload }
 */
export const useListingVideoUpload = params => {
  const { listingId, onUploaded, onBusyChange } = params;
  const [phase, setPhase] = useState(PHASE_IDLE);
  const [progress, setProgress] = useState(0);
  const [errorId, setErrorId] = useState(null);

  // Each upload gets an id. Results of canceled uploads are ignored.
  const uploadIdRef = useRef(0);
  const upchunkRef = useRef(null);
  // Asset of the ongoing upload, so that it can be deleted if the upload is canceled.
  const pendingAssetIdRef = useRef(null);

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

  const startUpload = async file => {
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
      resetUpload();
      onUploaded({ assetId, playbackId, aspectRatio, duration });
    } catch (e) {
      if (uploadIdRef.current === mineId) {
        deleteVideoQuietly(pendingAssetIdRef.current, listingId);
        resetUpload();
        setErrorId('ListingVideoField.uploadFailed');
      }
    }
  };

  const uploadFile = file => {
    if (!file.type?.startsWith('video/')) {
      setErrorId('ListingVideoField.notAVideo');
    } else if (file.size > MAX_LISTING_VIDEO_FILE_SIZE) {
      setErrorId('ListingVideoField.fileTooBig');
    } else {
      startUpload(file);
    }
  };

  const cancelUpload = () => {
    uploadIdRef.current += 1;
    upchunkRef.current?.abort();
    deleteVideoQuietly(pendingAssetIdRef.current, listingId);
    resetUpload();
  };

  const clearError = () => setErrorId(null);

  return { phase, isBusy, progress, errorId, clearError, uploadFile, cancelUpload };
};
