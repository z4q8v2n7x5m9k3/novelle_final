import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import SafeImage from '@/components/SafeImage';

describe('harness smoke test', () => {
  it('renders a component through the @/ alias', () => {
    render(<SafeImage src="/logos/gold-logomark.png" alt="Al Novelle logomark" />);
    expect(screen.getByAltText('Al Novelle logomark')).toHaveAttribute('src', '/logos/gold-logomark.png');
  });

  it('falls back to the placeholder when the image fails to load', () => {
    render(<SafeImage src="/missing.png" alt="broken" />);
    const img = screen.getByAltText('broken');
    fireEvent.error(img);
    expect(img).toHaveAttribute('src', '/uploads/blog-placeholder.svg');
  });
});
