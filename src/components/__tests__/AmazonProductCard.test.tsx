/**
 * @jest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { AmazonProductCard, AmazonProductDisplayInfo } from '../AmazonProductCard';

// Mock next/image
jest.mock('next/image', () => ({
  __esModule: true,
  default: function MockImage(props: { src: string; alt: string }) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={props.src} alt={props.alt} />;
  },
}));

describe('AmazonProductCard', () => {
  const mockProduct: AmazonProductDisplayInfo = {
    asin: 'B0ABCDEFGH',
    title: 'Test Product',
    brand: 'Test Brand',
    imageUrl: 'https://example.com/image.jpg',
    affiliateUrl: 'https://amazon.com/dp/B0ABCDEFGH?tag=test-20',
    currentPrice: 29.99,
    listPrice: 39.99,
    currency: 'USD',
    isPrime: true,
    rating: 4.5,
    reviewCount: 1234,
    availability: 'In Stock',
  };

  it('renders product title', () => {
    render(<AmazonProductCard product={mockProduct} />);

    expect(screen.getByText('Test Product')).toBeInTheDocument();
  });

  it('renders product brand', () => {
    render(<AmazonProductCard product={mockProduct} />);

    expect(screen.getByText('Test Brand')).toBeInTheDocument();
  });

  it('renders current price', () => {
    render(<AmazonProductCard product={mockProduct} />);

    expect(screen.getByText('$29.99')).toBeInTheDocument();
  });

  it('renders list price with strikethrough', () => {
    render(<AmazonProductCard product={mockProduct} />);

    expect(screen.getByText('$39.99')).toBeInTheDocument();
  });

  it('calculates and displays savings percentage', () => {
    render(<AmazonProductCard product={mockProduct} />);

    // (39.99 - 29.99) / 39.99 = 25%
    expect(screen.getByText('25% off')).toBeInTheDocument();
  });

  it('renders Prime badge when isPrime is true', () => {
    render(<AmazonProductCard product={mockProduct} />);

    expect(screen.getByText('Prime')).toBeInTheDocument();
  });

  it('renders rating and review count', () => {
    render(<AmazonProductCard product={mockProduct} />);

    expect(screen.getByText('4.5')).toBeInTheDocument();
    expect(screen.getByText('(1,234)')).toBeInTheDocument();
  });

  it('renders availability', () => {
    render(<AmazonProductCard product={mockProduct} />);

    expect(screen.getByText('In Stock')).toBeInTheDocument();
  });

  it('renders affiliate link', () => {
    render(<AmazonProductCard product={mockProduct} />);

    const link = screen.getByRole('link', { name: /view on amazon/i });
    expect(link).toHaveAttribute('href', 'https://amazon.com/dp/B0ABCDEFGH?tag=test-20');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('renders product image', () => {
    render(<AmazonProductCard product={mockProduct} />);

    const image = screen.getByAltText('Test Product');
    expect(image).toHaveAttribute('src', 'https://example.com/image.jpg');
  });

  it('shows price increase from last purchase', () => {
    render(<AmazonProductCard product={mockProduct} lastPurchasePrice={24.99} />);

    expect(screen.getByText('$5.00 more than your purchase')).toBeInTheDocument();
  });

  it('shows price decrease from last purchase', () => {
    render(<AmazonProductCard product={mockProduct} lastPurchasePrice={34.99} />);

    expect(screen.getByText('$5.00 less than your purchase')).toBeInTheDocument();
  });

  it('shows same price as purchase', () => {
    render(<AmazonProductCard product={mockProduct} lastPurchasePrice={29.99} />);

    expect(screen.getByText('Same as your purchase price')).toBeInTheDocument();
  });

  describe('compact mode', () => {
    it('renders truncated title in compact mode', () => {
      render(<AmazonProductCard product={mockProduct} compact />);

      expect(screen.getByText('Test Product')).toBeInTheDocument();
    });

    it('renders price in compact mode', () => {
      render(<AmazonProductCard product={mockProduct} compact />);

      expect(screen.getByText('$29.99')).toBeInTheDocument();
    });

    it('renders Prime badge in compact mode', () => {
      render(<AmazonProductCard product={mockProduct} compact />);

      expect(screen.getByText('Prime')).toBeInTheDocument();
    });

    it('renders external link button in compact mode', () => {
      render(<AmazonProductCard product={mockProduct} compact />);

      const link = screen.getByRole('link', { name: /view test product on amazon/i });
      expect(link).toBeInTheDocument();
    });
  });

  describe('without optional fields', () => {
    const minimalProduct: AmazonProductDisplayInfo = {
      asin: 'B0ABCDEFGH',
      title: 'Minimal Product',
      affiliateUrl: 'https://amazon.com/dp/B0ABCDEFGH',
      currency: 'USD',
      isPrime: false,
    };

    it('renders without brand', () => {
      render(<AmazonProductCard product={minimalProduct} />);

      expect(screen.getByText('Minimal Product')).toBeInTheDocument();
      expect(screen.queryByText('Test Brand')).not.toBeInTheDocument();
    });

    it('renders without price', () => {
      render(<AmazonProductCard product={minimalProduct} />);

      expect(screen.queryByText('$')).not.toBeInTheDocument();
    });

    it('renders without image', () => {
      render(<AmazonProductCard product={minimalProduct} />);

      expect(screen.queryByRole('img')).not.toBeInTheDocument();
    });

    it('does not show Prime badge when isPrime is false', () => {
      render(<AmazonProductCard product={minimalProduct} />);

      expect(screen.queryByText('Prime')).not.toBeInTheDocument();
    });
  });

  describe('link button', () => {
    it('shows link button when showLinkButton is true', () => {
      const onLink = jest.fn();
      render(<AmazonProductCard product={mockProduct} showLinkButton onLink={onLink} />);

      expect(screen.getByRole('button', { name: 'Link' })).toBeInTheDocument();
    });

    it('does not show link button by default', () => {
      render(<AmazonProductCard product={mockProduct} />);

      expect(screen.queryByRole('button', { name: 'Link' })).not.toBeInTheDocument();
    });
  });

  describe('buy again button', () => {
    it('shows buy again button when onBuyAgain is provided', () => {
      const onBuyAgain = jest.fn();
      render(<AmazonProductCard product={mockProduct} onBuyAgain={onBuyAgain} />);

      expect(screen.getByRole('link', { name: /buy again/i })).toBeInTheDocument();
    });

    it('shows view on amazon when onBuyAgain is not provided', () => {
      render(<AmazonProductCard product={mockProduct} />);

      expect(screen.getByRole('link', { name: /view on amazon/i })).toBeInTheDocument();
    });
  });
});
