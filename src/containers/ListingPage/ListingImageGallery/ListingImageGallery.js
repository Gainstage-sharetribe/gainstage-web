import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import classNames from 'classnames';
import ReactImageGallery from 'react-image-gallery';

import { propTypes } from '../../../util/types';
import { FormattedMessage, useIntl } from '../../../util/reactIntl';
import { getMuxAnimatedGifUrl, parseVideoAspectRatio } from '../../../util/listingVideo';
import {
  AspectRatioWrapper,
  Button,
  IconClose,
  IconArrowHead,
  ResponsiveImage,
} from '../../../components';
import ListingVideoPlayer from '../../../components/ListingVideoPlayer/ListingVideoPlayer';

// Copied directly from
// `node_modules/react-image-gallery/styles/image-gallery.css`. The
// copied file is left unedited, and all the overrides are defined in
// the component CSS file below.
import './image-gallery.css';

import css from './ListingImageGallery.module.css';

const IMAGE_GALLERY_OPTIONS = {
  showPlayButton: false,
  disableThumbnailScroll: true,
  lazyLoad: true,
};
const MAX_LANDSCAPE_ASPECT_RATIO = 2; // 2:1
const MAX_PORTRAIT_ASPECT_RATIO = 4 / 3;
/** Longer side of a thumbnail inside the gallery strip (matches .thumb max-*). */
const THUMBNAIL_MAX_SIDE = 88;

/**
 * Prefetch one thumb-width past the strip edges. Native loading="lazy" is too
 * generous for this short horizontal overflow strip (Chrome often fetches all).
 */
const THUMBNAIL_LAZY_ROOT_MARGIN = `0px ${THUMBNAIL_MAX_SIDE}px`;
const THUMBNAILS_SCROLL_ROOT_SELECTOR = '.image-gallery-thumbnails';

/**
 * Defer mounting a strip thumbnail until it nears the horizontal scrollport.
 * Uses IntersectionObserver with the gallery thumbnails overflow container as root.
 *
 * @param {Object} props
 * @param {Object} props.image
 * @param {string} props.alt
 * @param {Array<string>} props.variants
 * @param {string} props.sizes
 * @param {number} props.width
 * @param {number} props.height
 * @returns {JSX.Element}
 */
const LazyThumbnail = props => {
  const { image, alt, variants, sizes, width, height } = props;
  const wrapperRef = useRef(null);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    if (shouldLoad) {
      return;
    }

    const element = wrapperRef.current;
    if (!element) {
      return;
    }

    if (typeof IntersectionObserver !== 'function') {
      setShouldLoad(true);
      return;
    }

    const root = element.closest(THUMBNAILS_SCROLL_ROOT_SELECTOR);
    const observer = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) {
            return;
          }
          setShouldLoad(true);
          observer.unobserve(entry.target);
        });
      },
      {
        // Fall back to viewport if the gallery DOM is unexpected.
        root: root || null,
        rootMargin: THUMBNAIL_LAZY_ROOT_MARGIN,
        threshold: 0,
      }
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [shouldLoad]);

  return (
    <span ref={wrapperRef} className={css.thumbWrapper} style={{ width, height }}>
      {shouldLoad ? (
        <ResponsiveImage
          rootClassName={css.thumb}
          image={image}
          alt={alt}
          variants={variants}
          sizes={sizes}
          width={width}
          height={height}
        />
      ) : null}
    </span>
  );
};

/**
 * Display size for a thumbnail that fits inside an 88px box
 * while keeping the hosted listing-image crop aspect ratio.
 *
 * @param {number} aspectWidth
 * @param {number} aspectHeight
 * @returns {{ width: number, height: number }}
 */
const getThumbnailDisplaySize = (aspectWidth, aspectHeight) => {
  const w = aspectWidth || 1;
  const h = aspectHeight || 1;
  if (w >= h) {
    return { width: THUMBNAIL_MAX_SIDE, height: Math.round((THUMBNAIL_MAX_SIDE * h) / w) };
  }
  return { width: Math.round((THUMBNAIL_MAX_SIDE * w) / h), height: THUMBNAIL_MAX_SIDE };
};

/**
 * Strip thumbnail of a listing video: animated GIF from the start of the video.
 */
const VideoThumbnail = props => {
  const { playbackId, alt, width, height } = props;
  return (
    <span className={css.thumbWrapper} style={{ width, height }}>
      <img
        className={css.thumb}
        src={getMuxAnimatedGifUrl(playbackId, { width: width * 2 })}
        alt={alt}
        width={width}
        height={height}
        decoding="async"
      />
      <span className={css.thumbPlayBadge} aria-hidden="true">
        <svg viewBox="0 0 24 24" focusable="false">
          <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
        </svg>
      </span>
    </span>
  );
};

// Same limits as for images: the slide frame is between 2:1 and 4:3.
const clampAspectRatio = (w, h) => {
  const aspectRatio = w / h;
  return aspectRatio >= MAX_LANDSCAPE_ASPECT_RATIO
    ? { aspectWidth: 2, aspectHeight: 1 }
    : aspectRatio <= MAX_PORTRAIT_ASPECT_RATIO
    ? { aspectWidth: 4, aspectHeight: 3 }
    : { aspectWidth: w, aspectHeight: h };
};

const getVideoAspectRatio = video => {
  const parsed = parseVideoAspectRatio(video?.aspectRatio);
  return parsed
    ? clampAspectRatio(parsed.width, parsed.height)
    : { aspectWidth: 16, aspectHeight: 9 };
};

const getFirstImageAspectRatio = (firstImage, scaledVariant) => {
  if (!firstImage) {
    return { aspectWidth: 1, aspectHeight: 1 };
  }

  const v = firstImage?.attributes?.variants?.[scaledVariant];
  const w = v?.width;
  const h = v?.height;
  const hasDimensions = !!w && !!h;
  const aspectRatio = w / h;

  // We keep the fractions separated as these are given to AspectRatioWrapper
  // which expects separate width and height
  return hasDimensions && aspectRatio >= MAX_LANDSCAPE_ASPECT_RATIO
    ? { aspectWidth: 2, aspectHeight: 1 }
    : hasDimensions && aspectRatio <= MAX_PORTRAIT_ASPECT_RATIO
    ? { aspectWidth: 4, aspectHeight: 3 }
    : hasDimensions
    ? { aspectWidth: w, aspectHeight: h }
    : { aspectWidth: 1, aspectHeight: 1 };
};

/**
 * The ListingImageGallery component.
 *
 * @component
 * @param {Object} props
 * @param {string} [props.className] - Custom class that extends the default class for the root element
 * @param {string} [props.rootClassName] - Custom class that overrides the default class for the root element
 * @param {Array<propTypes.image>} props.images - The images
 * @param {Array<string>} props.imageVariants - The image variants
 * @param {Array<string>} props.thumbnailVariants - The thumbnail variants
 * @param {number} [props.aspectWidth] - Hosted listing-image crop aspect width (for thumbnails)
 * @param {number} [props.aspectHeight] - Hosted listing-image crop aspect height (for thumbnails)
 * @param {Array<Object>} [props.videos] - Listing videos (Mux): [{ playbackId, aspectRatio, duration }]. Shown before the images.
 * @param {boolean} [props.trackVideoViews] - False when plays shouldn't count as views in Mux (own listing)
 * @param {string} [props.title] - Listing title
 * @returns {JSX.Element} listing image gallery component
 */
const ListingImageGallery = props => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const onVideoPlayingChange = useCallback(playing => setVideoPlaying(playing), []);
  const intl = useIntl();
  const {
    rootClassName,
    className,
    images,
    imageVariants,
    thumbnailVariants,
    aspectWidth: listingImageAspectWidth = 1,
    aspectHeight: listingImageAspectHeight = 1,
    videos: videosMaybe,
    trackVideoViews = true,
    title,
  } = props;
  const videos = (videosMaybe || []).filter(video => !!video?.playbackId);
  // Videos are the first slides
  const isVideoSlideActive = currentIndex < videos.length;
  const thumbVariants = thumbnailVariants || imageVariants;
  // imageVariants are scaled variants (main slide uses natural image aspect, capped).
  const { aspectWidth, aspectHeight } =
    images?.length > 0
      ? getFirstImageAspectRatio(images[0], imageVariants[0])
      : videos.length > 0
      ? getVideoAspectRatio(videos[0])
      : getFirstImageAspectRatio(null);
  const thumbDisplaySize = getThumbnailDisplaySize(
    listingImageAspectWidth,
    listingImageAspectHeight
  );
  // Stabilize items by image id + variant set so react-image-gallery's items-sync
  // effect does not reset the slide index on every parent re-render (new .map() array),
  // while still rebuilding when CSR expands/enriches the gallery.
  const imagesKey = images
    .map(img => {
      const id = img.id?.uuid || '';
      const variantNames = Object.keys(img.attributes?.variants || {})
        .sort()
        .join(',');
      return `${id}:${variantNames}`;
    })
    .join('|');
  const thumbVariantsKey = thumbVariants.join(',');
  const videosKey = videos.map(video => video.playbackId).join(',');
  const items = useMemo(
    () => [
      ...videos.map((video, i) => ({
        original: '',
        alt: intl.formatMessage(
          { id: 'ListingImageGallery.videoPosterAltText' },
          { index: i + 1, count: videos.length }
        ),
        thumbAlt: intl.formatMessage(
          { id: 'ListingImageGallery.videoThumbnailAltText' },
          { index: i + 1, count: videos.length }
        ),
        thumbnail: getMuxAnimatedGifUrl(video.playbackId),
        video,
        videoIndex: i,
      })),
      ...images.map((img, i) => {
        const variants = img.attributes?.variants || {};
        // Library only mounts the thumb strip when `thumbnail` is truthy. Prefer the
        // configured thumb variants; fall back so a lean SSR payload still reserves strip height.
        const thumbnail =
          thumbVariants.map(name => variants[name]).find(Boolean) || (img.id ? { url: '' } : null);
        return {
          // We will only use the image resource, but react-image-gallery
          // requires the `original` key from each item.
          original: '',
          alt: intl.formatMessage(
            { id: 'ListingImageGallery.imageAltText' },
            { index: i + 1, count: images.length }
          ),
          thumbAlt: intl.formatMessage(
            { id: 'ListingImageGallery.imageThumbnailAltText' },
            { index: i + 1, count: images.length }
          ),
          thumbnail,
          image: img,
        };
      }),
    ],
    // images / thumbVariants / videos are read from the render that changed these keys.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by gallery composition
    [imagesKey, thumbVariantsKey, videosKey, intl]
  );
  // Match ListingPage product layout: full bleed <768; 24px side padding until
  // two-column at 1024; then subtract 36px*2 padding + (312 order column + 48 gap).
  // Caps at 696px once the wrapper hits contentMaxWidth+72 (1128).
  const imageSizesMaybe = isFullscreen
    ? {}
    : {
        sizes:
          '(max-width: 767px) 100vw, (max-width: 1023px) calc(100vw - 48px), (max-width: 1127px) calc(100vw - 432px), 696px',
      };
  // The first slide is the LCP element: the poster of the first video, or the first image.
  const firstImageId = videos.length > 0 ? null : images[0]?.id?.uuid;
  // Several videos of a listing are told apart by their number (screen readers, Mux Data)
  const getVideoTitle = videoIndex =>
    title && videos.length > 1
      ? intl.formatMessage(
          { id: 'ListingImageGallery.videoTitle' },
          { title, index: videoIndex + 1 }
        )
      : title;
  const renderItem = item => {
    if (item.video) {
      return (
        <AspectRatioWrapper
          width={aspectWidth || 1}
          height={aspectHeight || 1}
          className={isFullscreen ? css.itemWrapperFullscreen : css.itemWrapper}
        >
          <ListingVideoPlayer
            video={item.video}
            posterAlt={item.alt}
            title={getVideoTitle(item.videoIndex)}
            isActive={currentIndex === item.videoIndex}
            isLcp={item.videoIndex === 0}
            isTracked={trackVideoViews}
            sizes={imageSizesMaybe.sizes}
            onPlayingChange={onVideoPlayingChange}
          />
        </AspectRatioWrapper>
      );
    }
    const isLcpImage = !!firstImageId && item.image?.id?.uuid === firstImageId;
    return (
      <AspectRatioWrapper
        width={aspectWidth || 1}
        height={aspectHeight || 1}
        className={isFullscreen ? css.itemWrapperFullscreen : css.itemWrapper}
      >
        <div className={css.itemCentering}>
          <ResponsiveImage
            rootClassName={css.item}
            image={item.image}
            alt={item.alt}
            variants={imageVariants}
            {...imageSizesMaybe}
            {...(isLcpImage ? { fetchpriority: 'high' } : {})}
          />
        </div>
      </AspectRatioWrapper>
    );
  };
  const renderThumbInner = item => {
    if (item.video) {
      return (
        <VideoThumbnail
          playbackId={item.video.playbackId}
          alt={item.thumbAlt}
          width={thumbDisplaySize.width}
          height={thumbDisplaySize.height}
        />
      );
    }
    return (
      <LazyThumbnail
        image={item.image}
        alt={item.thumbAlt}
        variants={thumbVariants}
        sizes={`${THUMBNAIL_MAX_SIDE}px`}
        width={thumbDisplaySize.width}
        height={thumbDisplaySize.height}
      />
    );
  };

  const onScreenChange = isFull => {
    setIsFullscreen(isFull);
  };

  const renderLeftNav = (onClick, disabled) => {
    return (
      <button
        className={css.navLeft}
        disabled={disabled}
        onClick={onClick}
        aria-label={intl.formatMessage({ id: 'ListingImageGallery.screenreader.previousImage' })}
      >
        <div className={css.navArrowWrapper}>
          <IconArrowHead direction="left" size="big" />
        </div>
      </button>
    );
  };
  const renderRightNav = (onClick, disabled) => {
    return (
      <button
        className={css.navRight}
        disabled={disabled}
        onClick={onClick}
        aria-label={intl.formatMessage({ id: 'ListingImageGallery.screenreader.nextImage' })}
      >
        <div className={css.navArrowWrapper}>
          <IconArrowHead direction="right" size="big" />
        </div>
      </button>
    );
  };
  const renderFullscreenButton = (onClick, isFullscreen) => {
    return isFullscreen ? (
      <Button
        onClick={onClick}
        rootClassName={css.close}
        title={intl.formatMessage({ id: 'ListingImageGallery.closeModalTitle' })}
      >
        <span className={css.closeText}>
          <FormattedMessage id="ListingImageGallery.closeModal" />
        </span>
        <IconClose rootClassName={css.closeIcon} />
      </Button>
    ) : isVideoSlideActive ? null : (
      <button className={css.openFullscreen} onClick={onClick}>
        <FormattedMessage
          id="ListingImageGallery.viewImagesButton"
          values={{ count: images.length }}
        />
      </button>
    );
  };

  if (items.length === 0) {
    return <ResponsiveImage className={css.noImage} image={null} variants={[]} alt="" />;
  }

  const classes = classNames(rootClassName || css.root, className, {
    [css.videoSlideActive]: isVideoSlideActive,
  });
  // Explicit rendered thumb size (longer side ≤ 88px) for CSS layout reservation.
  const rootStyle = {
    '--listing-thumb-display-width': `${thumbDisplaySize.width}px`,
    '--listing-thumb-display-height': `${thumbDisplaySize.height}px`,
  };

  return (
    <div className={classes} style={rootStyle}>
      <ReactImageGallery
        items={items}
        renderItem={renderItem}
        renderThumbInner={renderThumbInner}
        onScreenChange={onScreenChange}
        onSlide={setCurrentIndex}
        // Swiping would fight with the video player's seek bar
        disableSwipe={videoPlaying}
        renderLeftNav={renderLeftNav}
        renderRightNav={renderRightNav}
        renderFullscreenButton={renderFullscreenButton}
        {...IMAGE_GALLERY_OPTIONS}
      />
    </div>
  );
};

export default ListingImageGallery;
