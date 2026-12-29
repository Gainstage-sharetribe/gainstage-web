import React from 'react';
import '@testing-library/jest-dom';
// Tiptap doesn't run in jsdom: the editor is a textarea in tests (see __mocks__)
jest.mock('../FieldRichTextEditor/RichTextEditor', () => ({
  __esModule: true,
  default: props => (
    <textarea
      data-testid="rich-text-editor"
      aria-labelledby={props.labelledBy}
      value={props.value}
      onChange={e => props.onChange(e.target.value)}
    />
  ),
}));

import { Form as FinalForm } from 'react-final-form';

import { renderWithProviders as render, testingLibrary } from '../../util/testHelpers';

import CustomExtendedDataField from './CustomExtendedDataField';

const { screen, fireEvent, waitFor } = testingLibrary;

const fieldConfig = {
  key: 'skills',
  scope: 'public',
  schemaType: 'text',
  saveConfig: { label: 'Skills', isRequired: true, requiredMessage: 'Skills are required' },
};

const renderField = props =>
  render(
    <FinalForm
      onSubmit={() => null}
      render={({ invalid }) => (
        <form>
          <CustomExtendedDataField
            name="pub_skills"
            fieldConfig={fieldConfig}
            formId="test"
            {...props}
          />
          <button type="submit" disabled={invalid}>
            Save
          </button>
        </form>
      )}
    />
  );

describe('CustomExtendedDataField: long text', () => {
  it('is a plain textarea by default (e.g. in profile and checkout forms)', async () => {
    renderField();
    expect(await screen.findByRole('textbox', { name: 'Skills' })).toBeInTheDocument();
    expect(screen.queryByTestId('rich-text-editor')).not.toBeInTheDocument();
  });

  it('has the rich text editor with richText, and marks alone are not content', async () => {
    renderField({ richText: true });
    const editor = await screen.findByTestId('rich-text-editor');
    expect(screen.getByRole('textbox', { name: 'Skills' })).toBe(editor);
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();

    fireEvent.change(editor, { target: { value: '---' } });
    expect(save).toBeDisabled();

    fireEvent.change(editor, { target: { value: '- **Mixing**' } });
    await waitFor(() => expect(save).toBeEnabled());
  });

  it('keeps short texts as they are with richText', async () => {
    renderField({ richText: true, fieldConfig: { ...fieldConfig, schemaType: 'shortText' } });
    expect(await screen.findByRole('textbox', { name: 'Skills' })).toHaveAttribute('type', 'text');
    expect(screen.queryByTestId('rich-text-editor')).not.toBeInTheDocument();
  });
});
