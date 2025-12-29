import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@/test/test-utils'
import { Modal } from './Modal'

describe('Modal', () => {
  const defaultProps = {
    isOpen: true,
    onClose: vi.fn(),
    title: 'Test Modal',
    children: <div>Modal content</div>,
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders when isOpen is true', () => {
    render(<Modal {...defaultProps} />)
    expect(screen.getByText('Test Modal')).toBeInTheDocument()
    expect(screen.getByText('Modal content')).toBeInTheDocument()
  })

  it('does not render when isOpen is false', () => {
    render(<Modal {...defaultProps} isOpen={false} />)
    expect(screen.queryByText('Test Modal')).not.toBeInTheDocument()
    expect(screen.queryByText('Modal content')).not.toBeInTheDocument()
  })

  it('displays the title correctly', () => {
    render(<Modal {...defaultProps} title="Custom Title" />)
    expect(screen.getByText('Custom Title')).toBeInTheDocument()
  })

  it('renders children correctly', () => {
    render(
      <Modal {...defaultProps}>
        <p>First paragraph</p>
        <p>Second paragraph</p>
      </Modal>
    )
    expect(screen.getByText('First paragraph')).toBeInTheDocument()
    expect(screen.getByText('Second paragraph')).toBeInTheDocument()
  })

  it('calls onClose when close button is clicked', () => {
    const onClose = vi.fn()
    render(<Modal {...defaultProps} onClose={onClose} />)

    const closeButton = screen.getByRole('button')
    fireEvent.click(closeButton)

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('calls onClose when backdrop is clicked', () => {
    const onClose = vi.fn()
    render(<Modal {...defaultProps} onClose={onClose} />)

    // Find the backdrop (the fixed overlay)
    const backdrop = document.querySelector('.bg-black.bg-opacity-50')
    expect(backdrop).toBeInTheDocument()

    fireEvent.click(backdrop!)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  describe('size variants', () => {
    it('applies sm size class', () => {
      render(<Modal {...defaultProps} size="sm" />)
      const modal = document.querySelector('.max-w-md')
      expect(modal).toBeInTheDocument()
    })

    it('applies md size class (default)', () => {
      render(<Modal {...defaultProps} />)
      const modal = document.querySelector('.max-w-lg')
      expect(modal).toBeInTheDocument()
    })

    it('applies lg size class', () => {
      render(<Modal {...defaultProps} size="lg" />)
      const modal = document.querySelector('.max-w-2xl')
      expect(modal).toBeInTheDocument()
    })

    it('applies xl size class', () => {
      render(<Modal {...defaultProps} size="xl" />)
      const modal = document.querySelector('.max-w-4xl')
      expect(modal).toBeInTheDocument()
    })
  })

  it('has proper accessibility structure', () => {
    render(<Modal {...defaultProps} />)

    // Modal should have heading
    expect(screen.getByRole('heading', { name: 'Test Modal' })).toBeInTheDocument()

    // Close button should be accessible
    expect(screen.getByRole('button')).toBeInTheDocument()
  })

  it('applies fixed positioning for overlay', () => {
    render(<Modal {...defaultProps} />)
    const overlay = document.querySelector('.fixed.inset-0')
    expect(overlay).toBeInTheDocument()
  })
})
