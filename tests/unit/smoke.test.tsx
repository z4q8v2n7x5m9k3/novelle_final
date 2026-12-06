import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FieldError } from '@/components/enquiry/EnquiryParts';

describe('harness smoke test', () => {
  it('renders a component through the @/ alias', () => {
    render(<FieldError formId="f" name="email" errors={{ email: 'Please enter a valid email address.' }} />);
    const el = screen.getByTestId('field-error-email');
    expect(el).toHaveTextContent('Please enter a valid email address.');
    expect(el).toHaveAttribute('id', 'f-email-error');
  });

  it('renders nothing when the field has no error', () => {
    const { container } = render(<FieldError formId="f" name="email" errors={{}} />);
    expect(container).toBeEmptyDOMElement();
  });
});
