import { describe, it, expect } from 'vitest'
import { render, screen } from '@/test/test-utils'
import { LoadingSpinner } from './LoadingSpinner'

describe('LoadingSpinner', () => {
  it('renders with default text', () => {
    render(<LoadingSpinner />)
    expect(screen.getByText('Loading...')).toBeInTheDocument()
  })

  it('renders with custom text', () => {
    render(<LoadingSpinner text="Please wait..." />)
    expect(screen.getByText('Please wait...')).toBeInTheDocument()
  })

  it('renders without text when empty string provided', () => {
    render(<LoadingSpinner text="" />)
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument()
  })

  it('applies small size classes', () => {
    const { container } = render(<LoadingSpinner size="sm" />)
    const spinner = container.querySelector('svg')
    expect(spinner).toHaveClass('h-4')
    expect(spinner).toHaveClass('w-4')
  })

  it('applies medium size classes by default', () => {
    const { container } = render(<LoadingSpinner />)
    const spinner = container.querySelector('svg')
    expect(spinner).toHaveClass('h-8')
    expect(spinner).toHaveClass('w-8')
  })

  it('applies large size classes', () => {
    const { container } = render(<LoadingSpinner size="lg" />)
    const spinner = container.querySelector('svg')
    expect(spinner).toHaveClass('h-12')
    expect(spinner).toHaveClass('w-12')
  })

  it('has animate-spin class for animation', () => {
    const { container } = render(<LoadingSpinner />)
    const spinner = container.querySelector('svg')
    expect(spinner).toHaveClass('animate-spin')
  })

  it('renders fullscreen when fullScreen is true', () => {
    const { container } = render(<LoadingSpinner fullScreen />)
    const overlay = container.querySelector('.fixed')
    expect(overlay).toBeInTheDocument()
    expect(overlay).toHaveClass('inset-0')
    expect(overlay).toHaveClass('z-50')
  })

  it('does not render fullscreen by default', () => {
    const { container } = render(<LoadingSpinner />)
    const overlay = container.querySelector('.fixed')
    expect(overlay).not.toBeInTheDocument()
  })

  it('has backdrop blur in fullscreen mode', () => {
    const { container } = render(<LoadingSpinner fullScreen />)
    const overlay = container.querySelector('.fixed')
    expect(overlay).toHaveClass('backdrop-blur-sm')
  })
})
