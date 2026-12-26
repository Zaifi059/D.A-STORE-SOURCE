import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ProductForm from './ProductForm';

const { updateProduct, insertProduct, from } = vi.hoisted(() => ({
  updateProduct: vi.fn(), insertProduct: vi.fn(), from: vi.fn(),
}));

// Mock writes so testing cannot touch the real store inventory.
vi.mock('../../lib/supabase', () => ({ supabase: { from } }));
vi.mock('../../lib/storage', () => ({
  deleteProductImages: vi.fn(),
  productImagePathFromUrl: vi.fn(),
  uploadProductImage: vi.fn(),
}));

const ok = { data: [], error: null };
const hoodie = {
  id: 'test-product', name: 'Designer Hoodie', price: 2000,
  stock_count: 1, is_active: true, is_new: true, is_featured: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  updateProduct.mockReturnValue({ eq: vi.fn().mockResolvedValue(ok) });
  insertProduct.mockResolvedValue(ok);
  from.mockImplementation((table) => {
    if (table === 'products') return { update: updateProduct, insert: insertProduct };
    const chain = {
      select: () => chain, eq: () => chain, order: () => Promise.resolve(ok),
      delete: () => chain, gte: () => Promise.resolve(ok),
    };
    return chain;
  });
});

const checkbox = () => screen.getByRole('checkbox', { name: 'Show in New Arrivals' });

async function submit(name, onClose) {
  const save = screen.getByRole('button', { name });
  await waitFor(() => expect(save).toBeEnabled());
  fireEvent.click(save);
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
}

describe('Admin New Arrivals checkbox', () => {
  it('defaults to checked for new products and saves the flag', async () => {
    const onClose = vi.fn();
    render(<ProductForm onClose={onClose} />);
    expect(checkbox()).toBeChecked();
    fireEvent.change(screen.getByPlaceholderText('Product name'), { target: { value: 'New hoodie' } });
    fireEvent.change(screen.getByPlaceholderText('Price (Rs.)'), { target: { value: '2500' } });
    await submit('Create product', onClose);
    expect(insertProduct).toHaveBeenCalledWith(expect.objectContaining({ is_active: true, is_new: true, name: 'New hoodie' }));
  });

  it('can create a regular listing with New Arrivals disabled', async () => {
    const onClose = vi.fn();
    render(<ProductForm onClose={onClose} />);
    fireEvent.click(checkbox());
    fireEvent.change(screen.getByPlaceholderText('Product name'), { target: { value: 'Regular hoodie' } });
    fireEvent.change(screen.getByPlaceholderText('Price (Rs.)'), { target: { value: '2500' } });
    await submit('Create product', onClose);
    expect(insertProduct).toHaveBeenCalledWith(expect.objectContaining({ is_active: true, is_new: false }));
  });

  it('loads existing flags and removes a product from New Arrivals only', async () => {
    const onClose = vi.fn();
    render(<ProductForm product={hoodie} onClose={onClose} />);
    expect(checkbox()).toBeChecked();
    fireEvent.click(checkbox());
    await submit('Save changes', onClose);
    expect(updateProduct).toHaveBeenCalledWith(expect.objectContaining({ is_active: true, is_new: false }));
    expect(updateProduct.mock.calls[0][0]).not.toHaveProperty('is_featured');
  });

  it('can enable New Arrivals for an existing unflagged product', async () => {
    const onClose = vi.fn();
    render(<ProductForm product={{ ...hoodie, is_new: false }} onClose={onClose} />);
    expect(checkbox()).not.toBeChecked();
    fireEvent.click(checkbox());
    await submit('Save changes', onClose);
    expect(updateProduct).toHaveBeenCalledWith(expect.objectContaining({ is_active: true, is_new: true }));
  });
});
