import React, { useEffect, useRef } from 'react';
import classNames from 'classnames';

// Import configs and util modules
import { FormattedMessage } from '../../../../util/reactIntl';
import { LISTING_STATE_DRAFT } from '../../../../util/types';
import { getListingImageMaxCount } from '../../../../util/configHelpers';
import { deleteListingVideo } from '../../../../util/api';

// Import shared components
import { H3, ListingLink } from '../../../../components';

// Import modules from this directory
import EditListingPhotosForm from './EditListingPhotosForm';
import css from './EditListingPhotosPanel.module.css';

const getInitialValues = params => {
  const { images = [], listing } = params;
  const video = listing?.attributes?.publicData?.video || null;
  return { images, video };
};

// Listing video (Mux): { assetId, playbackId, aspectRatio, duration } or null
const getVideoValue = video =>
  video?.assetId && video?.playbackId
    ? {
        assetId: video.assetId,
        playbackId: video.playbackId,
        aspectRatio: video.aspectRatio || null,
        duration: typeof video.duration === 'number' ? video.duration : null,
      }
    : null;

// Delete videos that the listing no longer uses from Mux, once the listing is saved without them.
const useDeleteUnusedVideos = listing => {
  const pendingRef = useRef(null);
  const listingId = listing?.id?.uuid;
  const publicData = listing?.attributes?.publicData;
  const savedAssetId = publicData?.video?.assetId || null;

  useEffect(() => {
    const pending = pendingRef.current;
    if (!pending || !publicData || pending.listingId !== listingId) {
      return;
    }
    if (savedAssetId === pending.newAssetId) {
      pendingRef.current = null;
      pending.unusedAssetIds.forEach(id =>
        deleteListingVideo({ assetId: id, listingId }).catch(() => null)
      );
    }
  }, [listingId, publicData, savedAssetId]);

  return (assetIds, newAssetId) => {
    const unusedAssetIds = [...new Set(assetIds.filter(id => id && id !== newAssetId))];
    pendingRef.current = unusedAssetIds.length ? { listingId, unusedAssetIds, newAssetId } : null;
  };
};

/**
 * The EditListingPhotosPanel component.
 *
 * @component
 * @param {Object} props
 * @param {string} [props.className] - Custom class that extends the default class for the root element
 * @param {string} [props.rootClassName] - Custom class that overrides the default class for the root element
 * @param {Object} props.errors - The errors object
 * @param {boolean} props.disabled - Whether the form is disabled
 * @param {boolean} props.ready - Whether the form is ready
 * @param {Array} props.images - The images array
 * @param {propTypes.ownListing} props.listing - The listing object
 * @param {Function} props.onImageUpload - The image upload function
 * @param {string} props.submitButtonText - The submit button text
 * @param {boolean} props.panelUpdated - Whether the panel is updated
 * @param {boolean} props.updateInProgress - Whether the update is in progress
 * @param {Function} props.onSubmit - The submit function
 * @param {Function} props.onRemoveImage - The remove image function
 * @param {Object} props.listingImageConfig - The listing image config
 * @returns {JSX.Element}
 */
const EditListingPhotosPanel = props => {
  const {
    className,
    rootClassName,
    errors,
    disabled,
    ready,
    listing,
    onImageUpload,
    submitButtonText,
    panelUpdated,
    updateInProgress,
    onSubmit,
    onRemoveImage,
    listingImageConfig,
    listingTypes = [],
    updatePageTitle: UpdatePageTitle,
    intl,
    allFilesUploadedAndVerified,
    filesTabParams,
    filesRequired,
    onManageDisableScrolling,
  } = props;

  const savedVideoAssetId = listing?.attributes?.publicData?.video?.assetId || null;
  const setVideosToDeleteAfterSave = useDeleteUnusedVideos(listing);

  const rootClass = rootClassName || css.root;
  const classes = classNames(rootClass, className);
  const isPublished = listing?.id && listing?.attributes?.state !== LISTING_STATE_DRAFT;
  const listingType = listing?.attributes?.publicData?.listingType;
  const listingTypeConfig = listingTypes.find(conf => conf.listingType === listingType);
  const maxImages = getListingImageMaxCount(listingTypeConfig);

  const panelHeadingProps = isPublished
    ? {
        id: 'EditListingPhotosPanel.title',
        values: { listingTitle: <ListingLink listing={listing} />, lineBreak: <br /> },
        messageProps: { listingTitle: listing.attributes.title },
      }
    : {
        id: 'EditListingPhotosPanel.createListingTitle',
        values: { lineBreak: <br /> },
        messageProps: {},
      };

  return (
    <main className={classes}>
      <UpdatePageTitle
        panelHeading={intl.formatMessage(
          { id: panelHeadingProps.id },
          { ...panelHeadingProps.messageProps }
        )}
      />
      <H3 as="h1">
        <FormattedMessage id={panelHeadingProps.id} values={{ ...panelHeadingProps.values }} />
      </H3>

      <EditListingPhotosForm
        className={css.form}
        disabled={disabled}
        ready={ready}
        fetchErrors={errors}
        initialValues={getInitialValues(props)}
        onImageUpload={onImageUpload}
        onSubmit={values => {
          const { addImage, video, ...updateValues } = values;
          const videoValue = getVideoValue(video);
          setVideosToDeleteAfterSave([savedVideoAssetId], videoValue?.assetId || null);
          onSubmit({
            ...updateValues,
            publicData: { video: videoValue },
          });
        }}
        onRemoveImage={onRemoveImage}
        saveActionMsg={submitButtonText}
        updated={panelUpdated}
        updateInProgress={updateInProgress}
        listingImageConfig={listingImageConfig}
        maxImages={maxImages}
        allFilesUploadedAndVerified={allFilesUploadedAndVerified}
        filesTabParams={filesTabParams}
        filesRequired={filesRequired}
        listingId={listing?.id?.uuid}
        savedVideoAssetId={savedVideoAssetId}
        onManageDisableScrolling={onManageDisableScrolling}
      />
    </main>
  );
};

export default EditListingPhotosPanel;
