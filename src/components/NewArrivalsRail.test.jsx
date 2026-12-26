import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import NewArrivalsRail from './NewArrivalsRail';

const shirt = { id: 'shirt', name: 'Oxford Shirt', price: 4500, stock_count: 5, is_active: true, is_new: true, is_featured: true };
const suit = { id: 'suit', name: 'Charcoal Suit', price: 25000, stock_count: 10, is_active: true, is_new: true, is_featured: true };
const unfeatured = { id: 'other', name: 'Other', price: 1000, is_active: true, is_new: true, is_featured: false };
const inactive = { id: 'inactive', name: 'Inactive', price: 1000, is_active: false, is_new: true, is_featured: true };
const notNew = { ...shirt, id: 'old', name: 'Old stock', is_new: false };
const rail = (products) => <MemoryRouter><NewArrivalsRail products={products} /></MemoryRouter>;

describe('NewArrivalsRail', () => {
  it('renders nothing without enabled New Arrivals', () => {
    const { container, rerender } = render(rail([]));
    expect(container).toBeEmptyDOMElement();
    rerender(rail([inactive, notNew]));
    expect(container).toBeEmptyDOMElement();
  });
  it('shows only active, enabled New Arrivals regardless of Featured status', () => {
    render(rail([shirt, suit, unfeatured, inactive, notNew]));
    expect(screen.getByRole('heading', { name: 'New Arrivals' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View Oxford Shirt, Rs. 4,500' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View Charcoal Suit, Rs. 25,000' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /View Other/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /View Inactive|View Old stock/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View all' })).toHaveAttribute('href', '/new-arrivals');
  });
  it('shows the latest eight listings and updates the order when a new item arrives', () => {
    const listings = Array.from({ length: 9 }, (_, i) => ({
      ...unfeatured, id: String(i), name: 'Item ' + i, is_featured: i === 0,
      created_at: new Date(Date.UTC(2026, 10, i + 1)).toISOString(),
    }));
    const { rerender } = render(rail(listings));
    const names = () => screen.getAllByRole('button', { name: /^View Item/ }).map((node) => node.getAttribute('aria-label'));
    expect(names()).toHaveLength(8);
    expect(names()[0]).toMatch(/Item 8,/);
    expect(screen.queryByRole('button', { name: /Item 0,/ })).toBeNull();
    rerender(rail([...listings, { ...shirt, is_featured: false, created_at: '2026-12-01' }]));
    expect(screen.getAllByRole('button')[0]).toHaveAccessibleName(/Oxford/);
    expect(screen.queryByRole('button', { name: /Item 1,/ })).toBeNull();
  });
  it('opens a real product, steps in both directions, wraps, and returns to rail', async () => {
    render(rail([shirt, suit]));
    fireEvent.click(screen.getByRole('button', { name: /View Oxford Shirt/ }));
    expect(screen.getByRole('dialog', { name: 'New arrival: Oxford Shirt' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View product' })).toHaveAttribute('href', '/product/shirt');
    fireEvent.click(screen.getByRole('button', { name: 'Next new arrival' }));
    expect(screen.getByRole('dialog', { name: 'New arrival: Charcoal Suit' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next new arrival' }));
    expect(screen.getByRole('dialog', { name: 'New arrival: Oxford Shirt' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowLeft' });
    expect(screen.getByRole('dialog', { name: 'New arrival: Charcoal Suit' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
  it('does not show next or previous controls for a single product', () => {
    render(rail([shirt]));
    fireEvent.click(screen.getByRole('button', { name: /View Oxford Shirt/ }));
    expect(screen.queryByRole('button', { name: /Next new arrival|Previous new arrival/ })).not.toBeInTheDocument();
  });
});

describe('NewArrivalsRail interaction checks', () => {
  it('handles swipes, ignores vertical movements and wraps back to the first item', () => {
    render(rail([shirt, suit]));
    fireEvent.click(screen.getByRole('button', { name: /View Oxford/ }));
    const dialog = screen.getByRole('dialog');
    function swipe(x, y) {
      fireEvent.touchStart(dialog, { touches: [{ clientX: 140, clientY: 80 }] });
      fireEvent.touchEnd(dialog, { changedTouches: [{ clientX: x, clientY: y }] });
    }
    swipe(65, 250);
    expect(dialog).toHaveAccessibleName(/Oxford/);
    swipe(55, 80);
    expect(dialog).toHaveAccessibleName(/Charcoal/);
    swipe(45, 80);
    expect(dialog).toHaveAccessibleName(/Oxford/);
    swipe(230, 80);
    expect(dialog).toHaveAccessibleName(/Charcoal/);
  });

  it('faces the pointer target, supports arrow keys and closes on backdrop click', async () => {
    render(rail([shirt, suit]));
    const first = screen.getByRole('button', { name: /View Oxford/ });
    const second = screen.getByRole('button', { name: /View Charcoal/ });
    fireEvent.pointerEnter(first);
    expect(first).toHaveClass('arrivals-rail-faced');
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(second).toHaveFocus();
    fireEvent.click(second);
    fireEvent.click(screen.getByRole('dialog'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(second).toHaveFocus();
  });

  it('removes the entire section when the last New Arrivals checkbox is unticked', () => {
    const { rerender, container } = render(rail([shirt]));
    fireEvent.click(screen.getByRole('button', { name: /View Oxford/ }));
    rerender(rail([{ ...shirt, is_new: false }]));
    expect(container).toBeEmptyDOMElement();
  });
});
