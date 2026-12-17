import {
  docToText,
  hasFormattedContent,
  normalizeHref,
  parseFormattedText,
  parseInline,
  safeHref,
  stripFormatting,
  textToDoc,
} from './formattedText';

describe('formattedText', () => {
  const text = [
    '## About this gear',
    'Each item is **individually** checked and _may_ include:',
    '- a **_padded_** case',
    '- ++spare++ strings, see [the manual](https://example.com/manual)',
    '---',
    '### Pick-up',
    '1. first',
    '2. second',
    'Note: snake_case_words stay as written.',
  ].join('\n');

  it('parses marks, nested marks and plain words with underscores', () => {
    expect(parseInline('a **b _c_** ++d++ e_f_g')).toEqual([
      { text: 'a ', marks: [] },
      { text: 'b ', marks: ['bold'] },
      { text: 'c', marks: ['bold', 'italic'] },
      { text: ' ', marks: [] },
      { text: 'd', marks: ['underline'] },
      { text: ' e_f_g', marks: [] },
    ]);
  });

  it('parses links, with marks inside them', () => {
    expect(parseInline('see [the **best** one](https://example.com/a_b_c) now')).toEqual([
      { text: 'see ', marks: [] },
      { text: 'the ', marks: [], href: 'https://example.com/a_b_c' },
      { text: 'best', marks: ['bold'], href: 'https://example.com/a_b_c' },
      { text: ' one', marks: [], href: 'https://example.com/a_b_c' },
      { text: ' now', marks: [] },
    ]);
  });

  it('keeps only the text of links with unsafe addresses', () => {
    expect(parseInline('[click](javascript:alert(1))')).toEqual([
      { text: 'click', marks: [] },
      { text: ')', marks: [] },
    ]);
    expect(parseInline('[x](data:text/html,hi)')).toEqual([{ text: 'x', marks: [] }]);
    expect(parseInline('[mail me](mailto:a@b.co)')).toEqual([
      { text: 'mail me', marks: [], href: 'mailto:a@b.co' },
    ]);
  });

  it('parses headings, paragraphs, lists and dividers', () => {
    const blocks = parseFormattedText(text);
    expect(blocks.map(b => b.type)).toEqual([
      'heading',
      'paragraph',
      'bulletList',
      'divider',
      'heading',
      'orderedList',
      'paragraph',
    ]);
    expect(blocks[0].level).toEqual(2);
    expect(blocks[4].level).toEqual(3);
    // "# " is a heading too; "#tag" isn't
    expect(parseFormattedText('# Big')[0]).toMatchObject({ type: 'heading', level: 2 });
    expect(parseFormattedText('#tag')[0].type).toEqual('paragraph');
  });

  it('keeps the text through the editor document', () => {
    expect(docToText(textToDoc(text))).toEqual(text);
  });

  it('gives the editor heading and link nodes', () => {
    const doc = textToDoc('### Hi\n[a](https://x.io)');
    expect(doc.content[0]).toEqual({
      type: 'heading',
      attrs: { level: 3 },
      content: [{ type: 'text', text: 'Hi' }],
    });
    expect(doc.content[1].content[0].marks).toEqual([
      { type: 'link', attrs: { href: 'https://x.io' } },
    ]);
  });

  it('writes links from the editor safely', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'wiki [page]',
              marks: [
                { type: 'bold' },
                { type: 'link', attrs: { href: 'https://en.wikipedia.org/wiki/A_(b)' } },
              ],
            },
            {
              type: 'text',
              text: ' bad',
              marks: [{ type: 'link', attrs: { href: 'javascript:x' } }],
            },
          ],
        },
      ],
    };
    const stored = docToText(doc);
    expect(stored).toEqual('[**wiki (page)**](https://en.wikipedia.org/wiki/A_%28b%29) bad');
    expect(parseInline(stored)[0]).toEqual({
      text: 'wiki (page)',
      marks: ['bold'],
      href: 'https://en.wikipedia.org/wiki/A_%28b%29',
    });
  });

  it('keeps empty lines between paragraphs, also through the editor', () => {
    const text = 'Quote\nby someone\n\n\nFirst paragraph\n\n- one\n- two';
    expect(parseFormattedText(text).map(b => b.type)).toEqual([
      'paragraph',
      'paragraph',
      'gap',
      'paragraph',
      'gap',
      'bulletList',
    ]);
    // Several empty lines are one gap; none at the start or the end
    expect(parseFormattedText('\n\nA\n\n').map(b => b.type)).toEqual(['paragraph']);
    expect(docToText(textToDoc(text))).toEqual(
      'Quote\nby someone\n\nFirst paragraph\n\n- one\n- two'
    );
  });

  it('reads plain descriptions written before the editor', () => {
    const plain = 'Great amp.\r\nBarely used.\n\nPrice * 2 is not a list';
    expect(parseFormattedText(plain).map(b => b.type)).toEqual([
      'paragraph',
      'paragraph',
      'gap',
      'paragraph',
    ]);
    expect(stripFormatting(plain)).toEqual('Great amp.\nBarely used.\nPrice * 2 is not a list');
  });

  it('strips marks and links and tells whether there is content', () => {
    expect(stripFormatting('## Title\n**Bold** and _it_ [link](https://a.io)\n- one')).toEqual(
      'Title\nBold and it link\none'
    );
    expect(hasFormattedContent('**  **\n\n')).toBe(false);
    expect(hasFormattedContent('Hello')).toBe(true);
  });

  it('normalizes typed link addresses', () => {
    expect(normalizeHref('example.com/x')).toEqual('https://example.com/x');
    expect(normalizeHref(' http://a.io ')).toEqual('http://a.io');
    expect(normalizeHref('me@example.com')).toEqual('mailto:me@example.com');
    expect(normalizeHref('javascript:alert(1)')).toBeNull();
    expect(normalizeHref('')).toBeNull();
    expect(safeHref('ftp://a.io')).toBeNull();
  });
});
