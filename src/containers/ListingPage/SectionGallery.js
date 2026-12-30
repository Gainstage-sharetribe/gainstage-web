import React from 'react';
import ListingImageGallery from './ListingImageGallery/ListingImageGallery';
import { getListingVideos } from '../../util/listingVideo';

import css from './ListingPage.module.css';

const SectionGallery = props => {
  const {
    listing,
    variantPrefix,
    aspectWidth,
    aspectHeight,
    favoriteButton,
    trackVideoViews,
  } = props;
  const images = listing.images;
  const imageVariants = ['scaled-small', 'scaled-medium', 'scaled-large', 'scaled-xlarge'];
  // Thumb strip is currently <= 88px (css pixels).
  const thumbnailVariants = [variantPrefix];
  return (
    <section className={css.productGallery} data-testid="carousel">
      <ListingImageGallery
        images={images}
        imageVariants={imageVariants}
        thumbnailVariants={thumbnailVariants}
        aspectWidth={aspectWidth}
        aspectHeight={aspectHeight}
        videos={getListingVideos(listing)}
        trackVideoViews={trackVideoViews}
        title={listing.attributes?.title}
      />
      {favoriteButton ? <div className={css.galleryFavorite}>{favoriteButton}</div> : null}
    </section>
  );
};

export default SectionGallery;
