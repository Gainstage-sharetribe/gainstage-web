import React, { useEffect, useRef } from 'react';
import classNames from 'classnames';

// Import configs and util modules
import { FormattedMessage } from '../../../../util/reactIntl';
import { LISTING_STATE_DRAFT } from '../../../../util/types';
import { getListingImageMaxCount } from '../../../../util/configHelpers';
import { deleteListingVideo } from '../../../../util/api';
import { getListingVideos } from '../../../../util/listingVideo';

// Import shared components
import { H3, ListingLink } from '../../../../components';

// Import modules from this directory
import EditListingPhotosForm from './EditListingPhotosForm';
import css from './EditListingPhotosPanel.module.css';

const getInitialValues = params => {
  const { images = [], listing } = params;
  return { images, videos: getListingVideos(listing) };
};

// Listing videos (Mux): [{ assetId, playbackId, aspectRatio, duration }]
const getVideosValue = videos =>
  (videos || [])
    .filter(video => video?.assetId && video?.playbackId)
    .map(({ assetId, playbackId, aspectRatio, duration }) => ({
      assetId,
      playbackId,
      aspectRatio: aspectRatio || null,
      duration: typeof duration === 'number' ? duration : null,
    }));

const getAssetIds = videos => videos.map(video => video.assetId).filter(Boolean);

// Delete videos that the listing no longer uses from Mux, once the listing is saved without them.
const useDeleteUnusedVideos = listing => {
  const pendingRef = useRef(null);
  const listingId = listing?.id?.uuid;
  const publicData = listing?.attributes?.publicData;
  const savedAssetIds = getAssetIds(getListingVideos(listing)).join(',');

  useEffect(() => {
    const pending = pendingRef.current;
    if (!pending || !publicData || pending.listingId !== listingId) {
      return;
    }
    if (savedAssetIds === pending.newAssetIds) {
      pendingRef.current = null;
      pending.unusedAssetIds.forEach(id =>
        deleteListingVideo({ assetId: id, listingId }).catch(() => null)
      );
    }
  }, [listingId, publicData, savedAssetIds]);

  return newAssetIds => {
    const unusedAssetIds = getAssetIds(getListingVideos(listing)).filter(
      id => !newAssetIds.includes(id)
    );
    pendingRef.current = unusedAssetIds.length
      ? { listingId, unusedAssetIds, newAssetIds: newAssetIds.join(',') }
      : null;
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

  const savedVideoAssetIds = getAssetIds(getListingVideos(listing));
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
          const { addImage, videos, ...updateValues } = values;
          const listingVideos = getVideosValue(videos);
          setVideosToDeleteAfterSave(getAssetIds(listingVideos));
          onSubmit({
            ...updateValues,
            // video: the single video of older listings (see util/listingVideo.js)
            publicData: { listingVideos: listingVideos.length ? listingVideos : null, video: null },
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
        savedVideoAssetIds={savedVideoAssetIds}
        onManageDisableScrolling={onManageDisableScrolling}
      />
    </main>
  );
};

export default EditListingPhotosPanel;
