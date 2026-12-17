import React, { useEffect, useRef, useState } from 'react';
import classNames from 'classnames';
import { Extension } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import { StarterKit } from '@tiptap/starter-kit';

import { useIntl } from '../../util/reactIntl';
import {
  HEADING_LEVELS,
  docToText,
  normalizeHref,
  safeHref,
  textToDoc,
} from '../../util/formattedText';

import css from './FieldRichTextEditor.module.css';

/**
 * Refuses edits that take the stored text (marks included) over the maximum length. Edits that
 * keep it as long or make it shorter always go through, so a full text is never stuck.
 */
const maxLengthExtension = maxLength =>
  Extension.create({
    name: 'maxTextLength',
    addProseMirrorPlugins() {
      return [
        new Plugin({
          filterTransaction: (transaction, state) => {
            if (!transaction.docChanged) {
              return true;
            }
            const next = docToText(transaction.doc.toJSON()).length;
            return next <= maxLength || next <= docToText(state.doc.toJSON()).length;
          },
        }),
      ];
    },
  });

// ⌘K opens the link field
const linkShortcutExtension = onOpenLink =>
  Extension.create({
    name: 'linkShortcut',
    addKeyboardShortcuts() {
      return {
        'Mod-k': () => {
          onOpenLink();
          return true;
        },
      };
    },
  });

// Toolbar icons (16px)
const Icon = ({ children }) => (
  <svg
    className={css.toolIcon}
    viewBox="0 0 16 16"
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </svg>
);

const ICONS = {
  heading2: (
    <Icon>
      <path d="M1.75 3.5v9M7.25 3.5v9M1.75 8h5.5M9.75 6.25a2 2 0 0 1 4 .25c0 1.75-4 3.25-4 6h4" />
    </Icon>
  ),
  heading3: (
    <Icon>
      <path d="M1.75 3.5v9M7.25 3.5v9M1.75 8h5.5M9.75 4.75h3.75l-2 2.75a2.35 2.35 0 1 1-1.9 3.9" />
    </Icon>
  ),
  bold: (
    <Icon>
      <path d="M4.5 2.75h4.25a2.6 2.6 0 0 1 0 5.2H4.5zM4.5 7.95h5a2.65 2.65 0 0 1 0 5.3h-5z" />
    </Icon>
  ),
  italic: (
    <Icon>
      <path d="M10 2.75 6 13.25M6.5 2.75h6M3.5 13.25h6" />
    </Icon>
  ),
  underline: (
    <Icon>
      <path d="M4.25 2.5v5a3.75 3.75 0 0 0 7.5 0v-5M3.25 14h9.5" />
    </Icon>
  ),
  link: (
    <Icon>
      <path d="M6.75 9.25a3 3 0 0 0 4.25 0l2-2a3 3 0 0 0-4.25-4.25l-.75.75" />
      <path d="M9.25 6.75a3 3 0 0 0-4.25 0l-2 2A3 3 0 0 0 7.25 13l.75-.75" />
    </Icon>
  ),
  bulletList: (
    <Icon>
      <path d="M6.5 4h7M6.5 8h7M6.5 12h7" />
      <circle cx="3" cy="4" r="1" className={css.toolIconDot} />
      <circle cx="3" cy="8" r="1" className={css.toolIconDot} />
      <circle cx="3" cy="12" r="1" className={css.toolIconDot} />
    </Icon>
  ),
  orderedList: (
    <Icon>
      <path d="M6.5 4h7M6.5 8h7M6.5 12h7M2.5 3l1-.5v3M2.5 9.5h1.75L2.5 11.5h1.75" />
    </Icon>
  ),
  divider: (
    <Icon>
      <path d="M2 8h12M4.5 4.5h7M4.5 11.5h7" opacity=".45" />
      <path d="M2 8h12" />
    </Icon>
  ),
  undo: (
    <Icon>
      <path d="M5.5 3 2.5 6l3 3M2.75 6h7a3.75 3.75 0 0 1 0 7.5H7" />
    </Icon>
  ),
  redo: (
    <Icon>
      <path d="m10.5 3 3 3-3 3M13.25 6h-7a3.75 3.75 0 0 0 0 7.5H9" />
    </Icon>
  ),
};

const ToolButton = props => {
  const { label, hint, active = false, disabled = false, onClick, icon } = props;
  return (
    <button
      type="button"
      className={classNames(css.toolButton, { [css.toolButtonActive]: active })}
      aria-label={label}
      aria-pressed={active}
      title={hint ? `${label} (${hint})` : label}
      disabled={disabled}
      // The toolbar must not take the focus, or the selection to format is lost
      onMouseDown={e => e.preventDefault()}
      onClick={onClick}
    >
      {ICONS[icon]}
    </button>
  );
};

// Attributes of the editable element
const editableAttributes = ({ id, invalid, labelledBy, describedBy }) => ({
  id,
  role: 'textbox',
  'aria-multiline': 'true',
  'aria-invalid': `${invalid}`,
  ...(labelledBy ? { 'aria-labelledby': labelledBy } : {}),
  ...(describedBy ? { 'aria-describedby': describedBy } : {}),
  class: css.editable,
});

/**
 * The field for the address of a link, under the toolbar. Enter applies, Escape cancels: the
 * keys must not reach the form around the editor (Enter would submit it).
 */
const LinkField = props => {
  const { id, initialHref, hasLink, onApply, onRemove, onCancel, label } = props;
  const [href, setHref] = useState(initialHref || '');
  const [invalid, setInvalid] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const apply = () => {
    if (!href.trim()) {
      onRemove();
      return;
    }
    const normalized = normalizeHref(href);
    if (!normalized) {
      setInvalid(true);
      return;
    }
    onApply(normalized);
  };

  return (
    <div className={css.linkField}>
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="url"
        autoComplete="off"
        className={classNames(css.linkInput, { [css.linkInputInvalid]: invalid })}
        value={href}
        placeholder={label('linkPlaceholder')}
        aria-label={label('linkAddress')}
        aria-invalid={invalid}
        aria-describedby={invalid ? `${id}-error` : undefined}
        onChange={e => {
          setHref(e.target.value);
          setInvalid(false);
        }}
        onKeyDown={e => {
          // Enter that ends an IME composition (e.g. Japanese input) is not a submit
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault();
            apply();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            onCancel();
          }
        }}
      />
      <button type="button" className={css.linkButtonPrimary} onClick={apply}>
        {label('linkApply')}
      </button>
      {hasLink ? (
        <button type="button" className={css.linkButton} onClick={onRemove}>
          {label('linkRemove')}
        </button>
      ) : null}
      <button type="button" className={css.linkButton} onClick={onCancel}>
        {label('linkCancel')}
      </button>
      {invalid ? (
        <p id={`${id}-error`} className={css.linkError} role="alert">
          {label('linkInvalid')}
        </p>
      ) : null}
    </div>
  );
};

/**
 * Rich text editor (Tiptap) for the listing description: headings, bold, italic, underline,
 * links, bullet and numbered lists, with the usual shortcuts (⌘B, ⌘I, ⌘U, ⌘K, ⌘⇧8, ⌘⇧7). The
 * text is stored as plain text with marks (see util/formattedText.js).
 *
 * The value seeds the document; afterwards the editor owns the text, so that the form echoing
 * onChange back doesn't move the cursor. A different value from outside (e.g. the form is
 * initialized again) replaces the document.
 *
 * @component
 * @param {Object} props
 * @param {string} props.id Id of the editable element
 * @param {string} props.value The stored text
 * @param {Function} props.onChange Called with the stored text
 * @param {Function} [props.onFocus]
 * @param {Function} [props.onBlur]
 * @param {string} [props.placeholder]
 * @param {number} props.maxLength Maximum length of the stored text
 * @param {boolean} [props.invalid] Whether to show the error style
 * @param {string} [props.labelledBy] Id of the label
 * @param {string} [props.describedBy] Id of the help text
 * @returns {JSX.Element}
 */
const RichTextEditor = props => {
  const {
    id,
    value,
    onChange,
    onFocus,
    onBlur,
    placeholder,
    maxLength,
    invalid = false,
    labelledBy,
    describedBy,
  } = props;
  const intl = useIntl();
  const seed = useRef(value || '');
  const [isEmpty, setIsEmpty] = useState(!(value || '').trim());
  // The link being edited: { href } while the link field is open
  const [linkEdit, setLinkEdit] = useState(null);
  // The latest callbacks, without recreating the editor (they only run on editor events, after
  // the effect below has stored them)
  const callbacks = useRef({ onChange, onFocus, onBlur, openLink: () => {} });

  const editor = useEditor({
    // The page may render on the server; the editor mounts in the browser
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: HEADING_LEVELS, HTMLAttributes: { class: css.heading } },
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: { HTMLAttributes: { class: css.divider } },
        strike: false,
        link: {
          openOnClick: false,
          autolink: true,
          linkOnPaste: true,
          defaultProtocol: 'https',
          protocols: ['mailto'],
          isAllowedUri: url => !!normalizeHref(url),
          HTMLAttributes: { class: css.link, rel: 'noopener noreferrer nofollow', target: null },
        },
        paragraph: { HTMLAttributes: { class: css.paragraph } },
        bulletList: { HTMLAttributes: { class: css.list } },
        orderedList: { HTMLAttributes: { class: css.orderedList } },
        listItem: { HTMLAttributes: { class: css.listItem } },
      }),
      maxLengthExtension(maxLength),
      linkShortcutExtension(() => callbacks.current.openLink()),
    ],
    content: textToDoc(seed.current),
    editorProps: { attributes: editableAttributes({ id, invalid, labelledBy, describedBy }) },
    onFocus: () => callbacks.current.onFocus?.(),
    onBlur: () => callbacks.current.onBlur?.(),
    onUpdate: ({ editor: instance }) => {
      setIsEmpty(instance.isEmpty);
      const text = docToText(instance.getJSON());
      seed.current = text;
      callbacks.current.onChange(text);
    },
  });

  // A value from outside (not typed here) replaces the document
  useEffect(() => {
    const next = value || '';
    if (!editor || seed.current === next) {
      return;
    }
    seed.current = next;
    if (docToText(editor.getJSON()) !== next) {
      editor.commands.setContent(textToDoc(next), { emitUpdate: false });
    }
    setIsEmpty(editor.isEmpty);
  }, [editor, value]);

  useEffect(() => {
    editor?.setOptions({
      editorProps: { attributes: editableAttributes({ id, invalid, labelledBy, describedBy }) },
    });
  }, [editor, id, invalid, labelledBy, describedBy]);

  // The toolbar lights up for the formatting at the cursor
  const state = useEditorState({
    editor,
    selector: ({ editor: instance }) =>
      instance
        ? {
            heading2: instance.isActive('heading', { level: 2 }),
            heading3: instance.isActive('heading', { level: 3 }),
            bold: instance.isActive('bold'),
            italic: instance.isActive('italic'),
            underline: instance.isActive('underline'),
            link: instance.isActive('link'),
            bulletList: instance.isActive('bulletList'),
            orderedList: instance.isActive('orderedList'),
            canUndo: instance.can().undo(),
            canRedo: instance.can().redo(),
          }
        : {},
  });

  const label = key => intl.formatMessage({ id: `FieldRichTextEditor.${key}` });
  const run = (command, ...args) => () =>
    editor
      ?.chain()
      .focus()
      [command](...args)
      .run();

  const openLink = () => {
    if (!editor) {
      return;
    }
    setLinkEdit({ href: safeHref(editor.getAttributes('link').href) || '' });
  };
  useEffect(() => {
    callbacks.current = { onChange, onFocus, onBlur, openLink };
  });

  const closeLink = () => {
    setLinkEdit(null);
    editor?.commands.focus();
  };

  const applyLink = href => {
    if (!editor) {
      return;
    }
    const chain = editor
      .chain()
      .focus()
      .extendMarkRange('link');
    if (editor.state.selection.empty && !editor.isActive('link')) {
      // No text chosen: the address is the text of the link
      chain
        .insertContent({
          type: 'text',
          text: href.replace(/^mailto:/, ''),
          marks: [{ type: 'link', attrs: { href } }],
        })
        .unsetMark('link')
        .run();
    } else {
      chain.setLink({ href }).run();
    }
    setLinkEdit(null);
  };

  const removeLink = () => {
    editor
      ?.chain()
      .focus()
      .extendMarkRange('link')
      .unsetLink()
      .run();
    setLinkEdit(null);
  };

  return (
    <div className={classNames(css.editor, { [css.editorInvalid]: invalid })}>
      <div className={css.toolbar} role="toolbar" aria-label={label('toolbar')} aria-controls={id}>
        <ToolButton
          icon="heading2"
          label={label('heading2')}
          hint="⌘⌥2"
          active={state?.heading2}
          onClick={run('toggleHeading', { level: 2 })}
        />
        <ToolButton
          icon="heading3"
          label={label('heading3')}
          hint="⌘⌥3"
          active={state?.heading3}
          onClick={run('toggleHeading', { level: 3 })}
        />
        <span className={css.toolDivider} aria-hidden="true" />
        <ToolButton
          icon="bold"
          label={label('bold')}
          hint="⌘B"
          active={state?.bold}
          onClick={run('toggleBold')}
        />
        <ToolButton
          icon="italic"
          label={label('italic')}
          hint="⌘I"
          active={state?.italic}
          onClick={run('toggleItalic')}
        />
        <ToolButton
          icon="underline"
          label={label('underline')}
          hint="⌘U"
          active={state?.underline}
          onClick={run('toggleUnderline')}
        />
        <ToolButton
          icon="link"
          label={label('link')}
          hint="⌘K"
          active={state?.link || !!linkEdit}
          onClick={openLink}
        />
        <span className={css.toolDivider} aria-hidden="true" />
        <ToolButton
          icon="bulletList"
          label={label('bulletList')}
          hint="⌘⇧8"
          active={state?.bulletList}
          onClick={run('toggleBulletList')}
        />
        <ToolButton
          icon="orderedList"
          label={label('orderedList')}
          hint="⌘⇧7"
          active={state?.orderedList}
          onClick={run('toggleOrderedList')}
        />
        <ToolButton
          icon="divider"
          label={label('divider')}
          hint="---"
          onClick={run('setHorizontalRule')}
        />
        <span className={css.toolDivider} aria-hidden="true" />
        <ToolButton
          icon="undo"
          label={label('undo')}
          hint="⌘Z"
          disabled={!state?.canUndo}
          onClick={run('undo')}
        />
        <ToolButton
          icon="redo"
          label={label('redo')}
          hint="⌘⇧Z"
          disabled={!state?.canRedo}
          onClick={run('redo')}
        />
      </div>
      {linkEdit ? (
        <LinkField
          id={`${id}-link`}
          initialHref={linkEdit.href}
          hasLink={!!state?.link}
          onApply={applyLink}
          onRemove={removeLink}
          onCancel={closeLink}
          label={label}
        />
      ) : null}
      <div className={css.content}>
        {isEmpty && placeholder ? (
          <p className={css.placeholder} aria-hidden="true">
            {placeholder}
          </p>
        ) : null}
        <EditorContent editor={editor} className={css.editorContent} />
      </div>
    </div>
  );
};

export default RichTextEditor;
