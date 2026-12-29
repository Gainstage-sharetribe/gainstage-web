/**
 * Formatted texts of listings (the description, and listing fields with schema type 'text'): the
 * editor of the listing form is rich (headings, bold, italic, underline, links, lists), but the
 * text is stored as plain text with Markdown-like marks, so that keyword search, emails and
 * Console show readable text:
 *
 *   ## Heading, ### Subheading
 *   **bold**, _italic_, ++underline++, [link text](https://example.com)
 *   - a bullet point
 *   1. a numbered point
 *   ---  (a divider line)
 *
 * Every other line is a paragraph. An empty line between paragraphs is kept as a gap: one line
 * break is a new line, an empty line a new paragraph. Texts written before the editor (plain
 * lines) read the same.
 *
 * textToDoc and docToText convert between this text and the editor's document (Tiptap JSON);
 * parseFormattedText gives the blocks to render (see components/FormattedText). Nothing here is
 * ever rendered as HTML, and links only keep http, https and mailto addresses.
 */

// "- item", "• item", and "* item" or "*item" (one star: two are bold)
const BULLET = /^\s*(?:[-•]\s+|\*(?!\*)\s*)(\S.*)$/;
const DIVIDER = /^\s*-{3,}\s*$/;
const NUMBERED = /^\s*\d+\.\s+(.*)$/;
// "# ", "## " (a heading) and "### " (a subheading)
const HEADING = /^\s*(#{1,3})\s+(\S.*)$/;
// Links, bold, underline, and italic only between non-word characters (snake_case stays as
// written)
const MARKS = /\[([^\]\n]+)\]\(([^)\s]+)\)|\*\*(.+?)\*\*|\+\+(.+?)\+\+|(?<![\p{L}\p{N}_])_(.+?)_(?![\p{L}\p{N}_])/gu;

const MARK_BOLD = 'bold';
const MARK_ITALIC = 'italic';
const MARK_UNDERLINE = 'underline';
const KNOWN_MARKS = [MARK_BOLD, MARK_ITALIC, MARK_UNDERLINE];

export const HEADING_LEVELS = [2, 3];

const SAFE_HREF = /^(?:https?:\/\/[^\s]+|mailto:[^\s]+)$/i;
const HAS_PROTOCOL = /^[a-z][a-z0-9+.-]*:/i;
const LOOKS_LIKE_EMAIL = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;

/**
 * The address of a link if it's safe to show (http, https or mailto), otherwise null.
 *
 * @param {string} href
 * @returns {string|null}
 */
export const safeHref = href => {
  const value = `${href || ''}`.trim();
  return SAFE_HREF.test(value) ? value : null;
};

/**
 * An address typed by a person, as a link: "example.com" becomes "https://example.com" and
 * "name@example.com" a mailto link. Addresses with another protocol (javascript:, data:, ...)
 * give null.
 *
 * @param {string} input
 * @returns {string|null}
 */
export const normalizeHref = input => {
  const value = `${input || ''}`.trim();
  if (!value) {
    return null;
  }
  if (HAS_PROTOCOL.test(value)) {
    return safeHref(value);
  }
  if (LOOKS_LIKE_EMAIL.test(value)) {
    return `mailto:${value}`;
  }
  return safeHref(`https://${value.replace(/^\/+/, '')}`);
};

/**
 * The inline parts of a line, with their marks and link.
 *
 * @param {string} text One line
 * @param {Array<string>} marks Marks of the enclosing part
 * @param {string} [href] Link of the enclosing part
 * @returns {Array<{ text: string, marks: Array<string>, href?: string }>}
 */
export const parseInline = (text, marks = [], href) => {
  const parts = [];
  const pattern = new RegExp(MARKS.source, MARKS.flags);
  const plain = value => (href ? { text: value, marks, href } : { text: value, marks });
  let last = 0;
  let match;
  while ((match = pattern.exec(text))) {
    if (match.index > last) {
      parts.push(plain(text.slice(last, match.index)));
    }
    const [whole, linkText, linkHref, bold, underline, italic] = match;
    if (linkText != null) {
      const safe = safeHref(linkHref);
      if (href || !safe) {
        // A link in a link, or an address that isn't allowed: the text only
        parts.push(...parseInline(linkText, marks, href));
      } else {
        parts.push(...parseInline(linkText, marks, safe));
      }
    } else if (whole) {
      const mark = bold != null ? MARK_BOLD : underline != null ? MARK_UNDERLINE : MARK_ITALIC;
      const inner = bold ?? underline ?? italic;
      parts.push(...parseInline(inner, marks.includes(mark) ? marks : [...marks, mark], href));
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) {
    parts.push(plain(text.slice(last)));
  }
  return parts;
};

/**
 * The blocks of a formatted text: headings, paragraphs and lists, each line as inline parts.
 *
 * @param {string} text
 * @returns {Array<{ type: 'heading', level: number, parts: Array }|{ type: 'paragraph', parts: Array }|{ type: 'bulletList'|'orderedList', items: Array<Array> }|{ type: 'divider' }|{ type: 'gap' }>}
 */
export const parseFormattedText = text => {
  const blocks = [];
  // The list that the next list line continues, if any
  let list = null;
  // An empty line since the last block: a gap before the next one (none at the start or the end)
  let hasGap = false;
  const push = block => {
    if (hasGap && blocks.length > 0) {
      blocks.push({ type: 'gap' });
    }
    hasGap = false;
    blocks.push(block);
  };

  `${text || ''}`
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .forEach(line => {
      const isDivider = DIVIDER.test(line);
      const bullet = !isDivider && BULLET.exec(line);
      const numbered = !isDivider && NUMBERED.exec(line);
      if (bullet || numbered) {
        const type = numbered ? 'orderedList' : 'bulletList';
        if (!list || list.type !== type || hasGap) {
          list = { type, items: [] };
          push(list);
        }
        list.items.push(parseInline((bullet || numbered)[1]));
        return;
      }
      list = null;
      const heading = HEADING.exec(line);
      if (isDivider) {
        push({ type: 'divider' });
      } else if (heading) {
        const level = heading[1].length === 3 ? 3 : 2;
        push({ type: 'heading', level, parts: parseInline(heading[2]) });
      } else if (line.trim()) {
        push({ type: 'paragraph', parts: parseInline(line) });
      } else {
        hasGap = true;
      }
    });
  return blocks;
};

const partsToPlain = parts => parts.map(p => p.text).join('');

/**
 * The text without marks, link addresses and list signs, e.g. for meta descriptions.
 *
 * @param {string} text
 * @returns {string}
 */
export const stripFormatting = text =>
  parseFormattedText(text)
    .filter(block => block.type !== 'divider' && block.type !== 'gap')
    .map(block =>
      block.type === 'paragraph' || block.type === 'heading'
        ? partsToPlain(block.parts)
        : block.items.map(partsToPlain).join('\n')
    )
    .join('\n');

/**
 * Whether the text has any content (marks and empty lines are not content).
 *
 * @param {string} text
 * @returns {boolean}
 */
export const hasFormattedContent = text => stripFormatting(text).trim() !== '';

// Editor document (Tiptap JSON)

const inlineNodes = parts =>
  parts
    .filter(part => part.text)
    .map(part => {
      const marks = [
        ...part.marks.map(type => ({ type })),
        ...(part.href ? [{ type: 'link', attrs: { href: part.href } }] : []),
      ];
      return { type: 'text', text: part.text, ...(marks.length > 0 ? { marks } : {}) };
    });

const paragraphNode = parts => {
  const content = inlineNodes(parts);
  return content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' };
};

const headingNode = (level, parts) => {
  const content = inlineNodes(parts);
  return { type: 'heading', attrs: { level }, ...(content.length > 0 ? { content } : {}) };
};

/**
 * The stored text to the editor's document.
 *
 * @param {string} text
 * @returns {Object} Tiptap JSON document
 */
export const textToDoc = text => {
  const content = parseFormattedText(text).map(block =>
    block.type === 'gap'
      ? { type: 'paragraph' }
      : block.type === 'divider'
      ? { type: 'horizontalRule' }
      : block.type === 'heading'
      ? headingNode(block.level, block.parts)
      : block.type === 'paragraph'
      ? paragraphNode(block.parts)
      : {
          type: block.type,
          content: block.items.map(item => ({
            type: 'listItem',
            content: [paragraphNode(item)],
          })),
        }
  );
  return { type: 'doc', content: content.length > 0 ? content : [{ type: 'paragraph' }] };
};

// Characters that would end the link text or address early
const escapeLinkText = text => text.replace(/\[/g, '(').replace(/\]/g, ')');
const escapeHref = href => href.replace(/\(/g, '%28').replace(/\)/g, '%29');

// One inline part back to text with its marks and link
const partToText = part => {
  const [, lead, body, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(part.text);
  if (!body) {
    return part.text;
  }
  // Marks wrap the text, not its surrounding spaces, or "**bold ** next" would not parse
  let text = part.href ? escapeLinkText(body) : body;
  if (part.marks.includes(MARK_ITALIC)) {
    text = `_${text}_`;
  }
  if (part.marks.includes(MARK_UNDERLINE)) {
    text = `++${text}++`;
  }
  if (part.marks.includes(MARK_BOLD)) {
    text = `**${text}**`;
  }
  if (part.href) {
    text = `[${text}](${escapeHref(part.href)})`;
  }
  return `${lead}${text}${trail}`;
};

// The text of an inline node (and its children), with marks
const inlineToText = node => {
  if (node.type === 'hardBreak') {
    return ' ';
  }
  if (node.type === 'text') {
    const nodeMarks = node.marks || [];
    const marks = nodeMarks.map(m => m.type).filter(m => KNOWN_MARKS.includes(m));
    const link = nodeMarks.find(m => m.type === 'link');
    const href = link ? safeHref(link.attrs?.href) : null;
    return partToText({ text: node.text || '', marks, ...(href ? { href } : {}) });
  }
  return (node.content || []).map(inlineToText).join('');
};

/**
 * The editor's document back to the stored text.
 *
 * @param {Object} doc Tiptap JSON document
 * @returns {string}
 */
export const docToText = doc => {
  const lines = [];
  (doc?.content || []).forEach(node => {
    if (node.type === 'horizontalRule') {
      lines.push('---');
      return;
    }
    if (node.type === 'heading') {
      const body = inlineToText(node).trim();
      const level = node.attrs?.level === 3 ? 3 : 2;
      // An empty heading is an empty line
      lines.push(body ? `${'#'.repeat(level)} ${body}` : '');
      return;
    }
    if (node.type === 'bulletList' || node.type === 'orderedList') {
      (node.content || []).forEach((item, i) => {
        const body = (item.content || [])
          .map(inlineToText)
          .join(' ')
          .trim();
        lines.push(`${node.type === 'orderedList' ? `${i + 1}.` : '-'} ${body}`);
      });
      return;
    }
    lines.push(inlineToText(node));
  });
  // Empty paragraphs at the end are not content
  while (lines.length > 0 && !lines[lines.length - 1].trim()) {
    lines.pop();
  }
  return lines.join('\n');
};
