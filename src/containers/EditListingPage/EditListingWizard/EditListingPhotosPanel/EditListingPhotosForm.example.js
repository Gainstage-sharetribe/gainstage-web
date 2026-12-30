/* eslint-disable no-console */
import EditListingPhotosForm from './EditListingPhotosForm';

const listingImageConfig = { aspectWidth: 1, aspectHeight: 1, variantPrefix: 'listing-card' };
export const Empty = {
  component: EditListingPhotosForm,
  props: {
    initialValues: { country: 'US', images: [] },
    stripeConnected: false,
    onImageUpload: values => {
      console.log(`onImageUpload with id (${values.id}) and file name (${values.file.name})`);
    },
    onSubmit: values => {
      console.log('Submit EditListingPhotosForm with (unformatted) values:', values);
    },
    saveActionMsg: 'Save photos',
    updated: false,
    ready: false,
    updateInProgress: false,
    disabled: false,
    onRemoveImage: imageId => {
      console.log('remove image:', imageId);
    },
    listingImageConfig,
    onManageDisableScrolling: (componentId, disableScrolling) => {
      console.log('Toggle scrolling of', componentId, disableScrolling);
    },
  },
  group: 'page:EditListingPage',
};

// Listing video uses Mux's public demo video here (used in Mux docs)
const demoVideo = {
  assetId: 'demo-asset',
  playbackId: 'EcHgOK9coz5K4rjSwOkoE7Y7O01201YMIC200RI6lNxnhs',
  aspectRatio: '16:9',
  duration: 249.9,
};

export const WithVideo = {
  component: EditListingPhotosForm,
  props: {
    ...Empty.props,
    initialValues: { country: 'US', images: [], videos: [demoVideo] },
    savedVideoAssetIds: [demoVideo.assetId],
  },
  group: 'page:EditListingPage',
};
