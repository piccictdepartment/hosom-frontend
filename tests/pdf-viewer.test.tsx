import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PdfViewer } from '@/components/learning/pdf-viewer';
import { MaterialPreview } from '@/components/learning/material-thumb';

const fetchProtectedBlob = vi.fn();
const getPage = vi.fn();
const destroy = vi.fn();

vi.mock('@/lib/learning-api', async () => {
  const actual = await vi.importActual<typeof import('@/lib/learning-api')>('@/lib/learning-api');
  return {
    ...actual,
    fetchProtectedBlob: (...args: unknown[]) => fetchProtectedBlob(...args),
  };
});

vi.mock('@/lib/pdf', () => ({
  loadPdfjs: async () => ({
    getDocument: () => ({
      promise: Promise.resolve({
        numPages: 3,
        getPage,
        destroy,
      }),
    }),
  }),
}));

beforeEach(() => {
  fetchProtectedBlob.mockResolvedValue(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));
  getPage.mockResolvedValue({
    getViewport: ({ scale }: { scale: number }) => ({ width: 400 * scale, height: 560 * scale }),
    render: () => ({ promise: Promise.resolve() }),
  });
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
    fillRect: vi.fn(),
    drawImage: vi.fn(),
  })) as never;
  Element.prototype.scrollIntoView = vi.fn();
});

describe('academic PDF viewer', () => {
  it('loads the PDF pages inside the app', async () => {
    render(<PdfViewer url="/api/uploads/materials/notes.pdf" title="Theology notes" />);

    expect(await screen.findByLabelText('Theology notes PDF viewer')).toBeInTheDocument();
    expect(await screen.findByLabelText('Page 1')).toBeInTheDocument();
    expect(screen.getByLabelText('Page number')).toHaveAttribute('max', '3');
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled();
    expect(fetchProtectedBlob).toHaveBeenCalledWith('/api/uploads/materials/notes.pdf');
  });

  it('moves to the next page from the viewer controls', async () => {
    const user = userEvent.setup();
    render(<PdfViewer url="/api/uploads/materials/notes.pdf" title="Theology notes" />);
    await screen.findByLabelText('Page 1');

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByLabelText('Page number')).toHaveValue(2);
  });

  it('expands the viewer for a larger reading area', async () => {
    const user = userEvent.setup();
    render(<PdfViewer url="/api/uploads/materials/notes.pdf" title="Theology notes" />);
    await screen.findByLabelText('Page 1');

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByLabelText('Page number')).toHaveValue(2);

    await user.click(screen.getByRole('button', { name: 'Expand' }));
    expect(screen.getByLabelText('Theology notes PDF viewer')).toHaveClass('is-expanded');
    expect(screen.getByRole('button', { name: 'Exit expand' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Page number')).toHaveValue(2);

    await user.click(screen.getByRole('button', { name: 'Exit expand' }));
    expect(screen.getByLabelText('Theology notes PDF viewer')).not.toHaveClass('is-expanded');
    expect(screen.getByLabelText('Page number')).toHaveValue(2);
  });

  it('opens a PDF material in the in-app viewer', async () => {
    render(
      <MaterialPreview
        material={{
          id: 'mat-pdf',
          type: 'LECTURE_NOTES',
          title: 'Theology notes',
          url: '/api/uploads/materials/notes.pdf',
          fileName: 'notes.pdf',
          mimeType: 'application/pdf',
        }}
      />,
    );

    expect(await screen.findByLabelText('Theology notes PDF viewer')).toBeInTheDocument();
    expect(screen.queryByText('Click the page to open the PDF')).not.toBeInTheDocument();
  });
});
