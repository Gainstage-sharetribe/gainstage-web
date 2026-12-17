import React, { useEffect, useRef, useState } from 'react';
import classNames from 'classnames';

import { FormattedMessage, useIntl } from '../../util/reactIntl';
import {
  COLLECTION_NAME_MAX_LENGTH,
  favoritesErrorValues,
  normalizeCollectionName,
  validateCollectionName,
} from '../../util/favorites';

import css from './CollectionNameForm.module.css';

/**
 * Name field for creating or renaming a favorite collection. The name is checked here first
 * (empty, too long, reserved, taken), then onSubmit saves it; an error from saving (e.g. the
 * name was taken in another tab) shows under the field.
 *
 * @component
 * @param {Object} props
 * @param {string} props.id unique id for the field
 * @param {string?} props.className
 * @param {string?} props.initialName name to start with (renaming)
 * @param {Array<Object>} props.collections the user's collections, to check the name
 * @param {string?} props.exceptId the collection being renamed
 * @param {string} props.submitMessageId translation key of the submit button
 * @param {Function} props.onSubmit (name) => Promise<{ error?: string }>
 * @param {Function} props.onCancel
 * @param {boolean?} props.disabled
 * @returns {JSX.Element}
 */
const CollectionNameForm = props => {
  const {
    id,
    className,
    initialName = '',
    collections,
    exceptId = null,
    submitMessageId,
    onSubmit,
    onCancel,
    disabled = false,
  } = props;
  const intl = useIntl();
  const inputRef = useRef(null);
  const [name, setName] = useState(initialName);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // The form opens after a click on "New collection" or "Rename": typing can start at once
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const inputId = `${id}.name`;
  const errorId = `${id}.error`;

  const handleSubmit = e => {
    e.preventDefault();
    e.stopPropagation();
    if (submitting) {
      return;
    }
    const code = validateCollectionName(name, collections, exceptId);
    if (code) {
      setError(code);
      return;
    }
    setError(null);
    setSubmitting(true);
    onSubmit(normalizeCollectionName(name)).then(result => {
      setSubmitting(false);
      if (result?.error) {
        setError(result.error);
      }
    });
  };

  return (
    <form className={classNames(css.root, className)} onSubmit={handleSubmit} noValidate>
      <label className={css.label} htmlFor={inputId}>
        <FormattedMessage id="CollectionNameForm.label" />
      </label>
      <div className={css.row}>
        <input
          ref={inputRef}
          id={inputId}
          className={css.input}
          type="text"
          value={name}
          maxLength={COLLECTION_NAME_MAX_LENGTH}
          placeholder={intl.formatMessage({ id: 'CollectionNameForm.placeholder' })}
          onChange={e => {
            setName(e.target.value);
            setError(null);
          }}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          autoComplete="off"
        />
        <button type="submit" className={css.submit} disabled={disabled || submitting}>
          <FormattedMessage id={submitMessageId} />
        </button>
        <button type="button" className={css.cancel} onClick={onCancel}>
          <FormattedMessage id="CollectionNameForm.cancel" />
        </button>
      </div>
      {error ? (
        <p id={errorId} className={css.error} role="alert">
          <FormattedMessage id={`Favorites.error.${error}`} values={favoritesErrorValues} />
        </p>
      ) : null}
    </form>
  );
};

export default CollectionNameForm;
