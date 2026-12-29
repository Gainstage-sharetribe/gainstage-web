import React from 'react';
import '@testing-library/jest-dom';

import { fakeIntl } from '../../util/testData';
import { renderWithProviders as render, testingLibrary } from '../../util/testHelpers';

import CustomListingFields from './CustomListingFields';

const { screen, within } = testingLibrary;

const listingFieldConfigs = [
  {
    key: 'skills',
    scope: 'public',
    schemaType: 'text',
    showConfig: { label: 'Skills', isDetail: true },
  },
];

const renderFields = skills =>
  render(
    <CustomListingFields
      publicData={{ listingType: 'service', skills }}
      metadata={{}}
      listingFieldConfigs={listingFieldConfigs}
      categoryConfiguration={{ key: 'categoryLevel', categories: [] }}
      intl={fakeIntl}
    />
  );

describe('CustomListingFields', () => {
  it('shows the formatting of long text fields', () => {
    renderFields(
      '## Studio\n**Mixing** and [mastering](https://example.com)\n- Pro Tools\n- Logic'
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Skills' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Studio' })).toBeInTheDocument();
    expect(screen.getByText('Mixing').tagName).toBe('STRONG');
    expect(screen.getByRole('link', { name: 'mastering' })).toHaveAttribute(
      'href',
      'https://example.com'
    );
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(2);
  });

  it('shows texts written before the editor line by line', () => {
    renderFields('First line\nSecond line');
    expect(screen.getByText('First line').tagName).toBe('P');
    expect(screen.getByText('Second line').tagName).toBe('P');
  });
});
