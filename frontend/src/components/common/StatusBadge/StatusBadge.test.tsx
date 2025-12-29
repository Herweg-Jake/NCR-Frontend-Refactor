import { describe, it, expect } from 'vitest'
import { render, screen } from '@/test/test-utils'
import { StatusBadge } from './StatusBadge'

describe('StatusBadge', () => {
  it('renders running status correctly', () => {
    render(<StatusBadge status="running" />)
    expect(screen.getByText('Running')).toBeInTheDocument()
  })

  it('renders stopped status correctly', () => {
    render(<StatusBadge status="stopped" />)
    expect(screen.getByText('Stopped')).toBeInTheDocument()
  })

  it('renders starting status correctly', () => {
    render(<StatusBadge status="starting" />)
    expect(screen.getByText('Starting')).toBeInTheDocument()
  })

  it('renders stopping status correctly', () => {
    render(<StatusBadge status="stopping" />)
    expect(screen.getByText('Stopping')).toBeInTheDocument()
  })

  it('renders error status correctly', () => {
    render(<StatusBadge status="error" />)
    expect(screen.getByText('Error')).toBeInTheDocument()
  })

  it('applies running status classes', () => {
    const { container } = render(<StatusBadge status="running" />)
    const badge = container.querySelector('span')
    expect(badge).toHaveClass('bg-green-100')
    expect(badge).toHaveClass('text-green-800')
  })

  it('applies stopped status classes', () => {
    const { container } = render(<StatusBadge status="stopped" />)
    const badge = container.querySelector('span')
    expect(badge).toHaveClass('bg-gray-100')
    expect(badge).toHaveClass('text-gray-800')
  })

  it('applies error status classes', () => {
    const { container } = render(<StatusBadge status="error" />)
    const badge = container.querySelector('span')
    expect(badge).toHaveClass('bg-red-100')
    expect(badge).toHaveClass('text-red-800')
  })

  it('applies small size classes', () => {
    const { container } = render(<StatusBadge status="running" size="sm" />)
    const badge = container.querySelector('span')
    expect(badge).toHaveClass('px-2')
    expect(badge).toHaveClass('text-xs')
  })

  it('applies medium size classes by default', () => {
    const { container } = render(<StatusBadge status="running" />)
    const badge = container.querySelector('span')
    expect(badge).toHaveClass('px-3')
    expect(badge).toHaveClass('text-sm')
  })

  it('applies large size classes', () => {
    const { container } = render(<StatusBadge status="running" size="lg" />)
    const badge = container.querySelector('span')
    expect(badge).toHaveClass('px-4')
    expect(badge).toHaveClass('text-base')
  })

  it('shows animation for running status', () => {
    const { container } = render(<StatusBadge status="running" />)
    const animatedSpan = container.querySelector('.animate-ping')
    expect(animatedSpan).toBeInTheDocument()
  })

  it('shows animation for starting status', () => {
    const { container } = render(<StatusBadge status="starting" />)
    const animatedSpan = container.querySelector('.animate-ping')
    expect(animatedSpan).toBeInTheDocument()
  })

  it('does not show animation for stopped status', () => {
    const { container } = render(<StatusBadge status="stopped" />)
    const animatedSpan = container.querySelector('.animate-ping')
    expect(animatedSpan).not.toBeInTheDocument()
  })

  it('does not show animation for error status', () => {
    const { container } = render(<StatusBadge status="error" />)
    const animatedSpan = container.querySelector('.animate-ping')
    expect(animatedSpan).not.toBeInTheDocument()
  })

  it('capitalizes status text', () => {
    render(<StatusBadge status="running" />)
    // Should be "Running" not "running"
    expect(screen.getByText('Running')).toBeInTheDocument()
    expect(screen.queryByText('running')).not.toBeInTheDocument()
  })
})
