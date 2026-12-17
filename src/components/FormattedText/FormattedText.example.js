import FormattedText from './FormattedText';

const text = [
  '## What you get',
  'A **full mix** of up to 24 stems, with _two_ rounds of ++revisions++.',
  '- Vocal tuning and timing',
  '- Stems delivered as [WAV files](https://example.com/specs)',
  '',
  '### How it works',
  '1. Send your stems',
  '2. Get a first mix in 5 days',
  '---',
  'Questions? Write to [the studio](mailto:studio@example.com) or see https://example.com',
  'Unsafe links keep only their text: [click](javascript:alert(1)).',
].join('\n');

export const WithFormatting = {
  component: FormattedText,
  props: { text },
  group: 'typography',
};

export const PlainText = {
  component: FormattedText,
  props: { text: 'A description written before the editor.\nSecond line.\n\nNew paragraph.' },
  group: 'typography',
};
