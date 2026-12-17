import React from 'react';
import classNames from 'classnames';

import { parseFormattedText } from '../../util/formattedText';

import css from './FormattedText.module.css';

const LINK_REL = 'noopener noreferrer nofollow';
// Bare addresses in the text (e.g. in descriptions written before the editor) become links too
const BARE_URL = /(https?:\/\/[^\s<]+[^\s<.,:;"')\]!?])/gi;

const WRAPPERS = {
  bold: children => <strong>{children}</strong>,
  italic: children => <em>{children}</em>,
  underline: children => <u>{children}</u>,
};

const linkify = text =>
  text.split(BARE_URL).map((piece, i) =>
    i % 2 === 1 ? (
      <a key={i} href={piece} className={css.link} target="_blank" rel={LINK_REL}>
        {piece}
      </a>
    ) : (
      piece
    )
  );

const renderParts = parts =>
  parts.map((part, i) => {
    const content = part.href ? part.text : linkify(part.text);
    const marked = part.marks.reduce((children, mark) => WRAPPERS[mark](children), content);
    return (
      <React.Fragment key={i}>
        {part.href ? (
          <a href={part.href} className={css.link} target="_blank" rel={LINK_REL}>
            {marked}
          </a>
        ) : (
          marked
        )}
      </React.Fragment>
    );
  });

/**
 * A formatted text of a listing (see util/formattedText.js): headings, lines, bullet and numbered
 * lists, with bold, italic, underlined and linked parts. An empty line in the text is a gap
 * between paragraphs. The text is rendered as React elements, never as HTML, and links only keep
 * http, https and mailto addresses.
 *
 * @component
 * @param {Object} props
 * @param {string} props.text The stored text
 * @param {number} [props.headingLevel] HTML level of the text's main headings (default 3, under
 * the section's h2); subheadings are one level lower
 * @param {string} [props.className] Add more style rules in addition to the root class
 * @param {string} [props.rootClassName] Overwrite the root class
 * @returns {JSX.Element|null}
 */
const FormattedText = props => {
  const { text, headingLevel = 3, className, rootClassName } = props;
  const blocks = parseFormattedText(text);
  if (blocks.length === 0) {
    return null;
  }

  return (
    <div className={classNames(rootClassName || css.root, className)}>
      {blocks.map((block, i) => {
        if (block.type === 'divider') {
          return <hr key={i} className={css.divider} />;
        }
        if (block.type === 'gap') {
          return <div key={i} className={css.gap} aria-hidden="true" />;
        }
        if (block.type === 'heading') {
          const isSub = block.level === 3;
          const Heading = `h${Math.min(headingLevel + (isSub ? 1 : 0), 6)}`;
          return (
            <Heading key={i} className={isSub ? css.subheading : css.heading}>
              {renderParts(block.parts)}
            </Heading>
          );
        }
        if (block.type === 'paragraph') {
          return (
            <p key={i} className={css.paragraph}>
              {renderParts(block.parts)}
            </p>
          );
        }
        const List = block.type === 'orderedList' ? 'ol' : 'ul';
        return (
          <List key={i} className={block.type === 'orderedList' ? css.orderedList : css.list}>
            {block.items.map((item, j) => (
              <li key={j} className={css.item}>
                {renderParts(item)}
              </li>
            ))}
          </List>
        );
      })}
    </div>
  );
};

export default FormattedText;
