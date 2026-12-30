import React, { useEffect } from 'react';
import loadable from '@loadable/component';

import css from './EditListingPhotosForm.module.css';

// Split out of the main bundle - only fetched once there is something to sort.
const Sortable = loadable.lib(() => import(/* webpackChunkName: "sortablejs" */ 'sortablejs'));

// Attaches SortableJS to the container and reorders the tiles
// via moveRef.current() on drag end
const SortableController = props => {
  const { sortableModule, containerRef, moveRef, onDragStateChange, onChooseStateChange } = props;
  const { default: SortableLib } = sortableModule;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return undefined;
    }
    const sortable = SortableLib.create(container, {
      animation: 150,
      delay: 150,
      forceFallback: true,
      handle: '[data-drag-handle]',
      ghostClass: css.sortableGhost,
      chosenClass: css.sortableChosen,
      dragClass: css.sortableDrag,
      delayOnTouchOnly: true,
      onChoose: () => onChooseStateChange(true),
      onUnchoose: () => onChooseStateChange(false),
      onStart: () => onDragStateChange(true),
      onEnd: event => {
        onDragStateChange(false);
        const { oldIndex, newIndex } = event;
        if (oldIndex !== newIndex) {
          moveRef.current(oldIndex, newIndex);
        }
      },
    });
    return () => {
      sortable.destroy();
    };
  }, [SortableLib, containerRef, moveRef, onDragStateChange, onChooseStateChange]);

  return null;
};

/**
 * Makes the tiles of a container (listing images, listing videos) sortable by dragging them from
 * their drag handle (see TileControls in ListingImage.js). Render it when there are many tiles.
 *
 * @component
 * @param {Object} props
 * @param {Object} props.containerRef ref of the element whose children are the tiles
 * @param {Object} props.moveRef ref of the latest function that moves a tile: (fromIndex, toIndex)
 * @param {Function} props.onDragStateChange called with true while a tile is dragged
 * @param {Function} props.onChooseStateChange called with true while a tile is picked up
 * @returns {JSX.Element}
 */
const SortableTiles = props => (
  <Sortable>
    {sortableModule => <SortableController sortableModule={sortableModule} {...props} />}
  </Sortable>
);

export default SortableTiles;
