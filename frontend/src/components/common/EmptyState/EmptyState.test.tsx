import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@/test/test-utils'
import { EmptyState } from './EmptyState'

describe('EmptyState', () => {
  it('renders title correctly', () => {
    render(<EmptyState title="No items found" />)
    expect(screen.getByText('No items found')).toBeInTheDocument()
  })

  it('renders title as heading', () => {
    render(<EmptyState title="Empty Title" />)
    expect(screen.getByRole('heading', { name: 'Empty Title' })).toBeInTheDocument()
  })

  it('renders description when provided', () => {
    render(
      <EmptyState
        title="No items"
        description="There are no items to display at this time."
      />
    )
    expect(screen.getByText('There are no items to display at this time.')).toBeInTheDocument()
  })

  it('does not render description when not provided', () => {
    render(<EmptyState title="No items" />)
    const paragraph = document.querySelector('p')
    expect(paragraph).not.toBeInTheDocument()
  })

  it('renders icon when provided', () => {
    const TestIcon = () => <span data-testid="test-icon">Icon</span>
    render(<EmptyState title="No items" icon={<TestIcon />} />)
    expect(screen.getByTestId('test-icon')).toBeInTheDocument()
  })

  it('does not render icon container when icon not provided', () => {
    const { container } = render(<EmptyState title="No items" />)
    // Check that there's no icon container (div with mb-4 class before the title)
    const iconContainer = container.querySelector('.mb-4.flex.justify-center')
    expect(iconContainer).not.toBeInTheDocument()
  })

  it('renders action button when action is provided', () => {
    const handleClick = vi.fn()
    render(
      <EmptyState
        title="No items"
        action={{
          label: 'Add Item',
          onClick: handleClick,
        }}
      />
    )
    expect(screen.getByRole('button', { name: 'Add Item' })).toBeInTheDocument()
  })

  it('calls action onClick when button is clicked', () => {
    const handleClick = vi.fn()
    render(
      <EmptyState
        title="No items"
        action={{
          label: 'Create New',
          onClick: handleClick,
        }}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Create New' }))
    expect(handleClick).toHaveBeenCalledTimes(1)
  })

  it('does not render action button when action not provided', () => {
    render(<EmptyState title="No items" />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('renders all elements together correctly', () => {
    const TestIcon = () => <span data-testid="custom-icon">Icon</span>
    const handleClick = vi.fn()

    render(
      <EmptyState
        title="No Results"
        description="Try adjusting your search criteria."
        icon={<TestIcon />}
        action={{
          label: 'Clear Filters',
          onClick: handleClick,
        }}
      />
    )

    expect(screen.getByTestId('custom-icon')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'No Results' })).toBeInTheDocument()
    expect(screen.getByText('Try adjusting your search criteria.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear Filters' })).toBeInTheDocument()
  })

  it('has centered text layout', () => {
    const { container } = render(<EmptyState title="Centered" />)
    expect(container.firstChild).toHaveClass('text-center')
  })

  it('has proper vertical padding', () => {
    const { container } = render(<EmptyState title="Padded" />)
    expect(container.firstChild).toHaveClass('py-12')
  })
})
