import React, { useState } from 'react';
import { Form as FinalForm } from 'react-final-form';

import { hasFormattedContent } from '../../util/formattedText';
import { Button, FormattedText } from '../../components';
import FieldRichTextEditor from './FieldRichTextEditor';

const initialText = [
  '## About this service',
  'A **full mix** with _two_ rounds of revisions. See [my work](https://example.com).',
  '- Vocal tuning',
  '- Stem delivery',
].join('\n');

const FormComponent = () => {
  const [saved, setSaved] = useState(null);
  return (
    <FinalForm
      initialValues={{ description: initialText }}
      onSubmit={values => setSaved(values.description)}
      render={({ handleSubmit, invalid, values }) => (
        <form
          onSubmit={e => {
            e.preventDefault();
            handleSubmit(e);
          }}
        >
          <FieldRichTextEditor
            id="FieldRichTextEditorExample.description"
            name="description"
            label="Listing description"
            placeholder="Describe your listing in more detail."
            validate={value =>
              hasFormattedContent(value) ? undefined : 'You need to add a description.'
            }
          />
          <Button type="submit" disabled={invalid} style={{ marginTop: 24 }}>
            Save
          </Button>
          <h4>Stored text</h4>
          <pre data-testid="stored" style={{ whiteSpace: 'pre-wrap' }}>
            {values.description}
          </pre>
          {saved != null ? (
            <>
              <h4>Rendered</h4>
              <FormattedText text={saved} />
            </>
          ) : null}
        </form>
      )}
    />
  );
};

export const Default = {
  component: FormComponent,
  group: 'inputs',
};
