import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@/test/test-utils'
import { VMControls } from './VMControls'
import { VM } from '@/types/vm'

// Mock the useVM hook
const mockStartVM = vi.fn()
const mockStopVM = vi.fn()
const mockRestartVM = vi.fn()

vi.mock('@/hooks/useVM', () => ({
  useVM: () => ({
    startVM: mockStartVM,
    stopVM: mockStopVM,
    restartVM: mockRestartVM,
    isLoading: false,
  }),
}))

describe('VMControls', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  const runningVM: VM = {
    vmid: 100,
    name: 'Running VM',
    status: 'running',
    node: 'node1',
    type: 'qemu',
  }

  const stoppedVM: VM = {
    vmid: 101,
    name: 'Stopped VM',
    status: 'stopped',
    node: 'node1',
    type: 'qemu',
  }

  const errorVM: VM = {
    vmid: 102,
    name: 'Error VM',
    status: 'error',
    node: 'node1',
    type: 'qemu',
  }

  describe('when VM is stopped', () => {
    it('shows Start button', () => {
      render(<VMControls vm={stoppedVM} />)
      expect(screen.getByRole('button', { name: /start/i })).toBeInTheDocument()
    })

    it('does not show Stop or Restart buttons', () => {
      render(<VMControls vm={stoppedVM} />)
      expect(screen.queryByRole('button', { name: /stop/i })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /restart/i })).not.toBeInTheDocument()
    })

    it('calls startVM when Start is clicked', () => {
      render(<VMControls vm={stoppedVM} />)
      fireEvent.click(screen.getByRole('button', { name: /start/i }))
      expect(mockStartVM).toHaveBeenCalledTimes(1)
    })

    it('does not show Console button', () => {
      const onConsoleOpen = vi.fn()
      render(<VMControls vm={stoppedVM} onConsoleOpen={onConsoleOpen} />)
      expect(screen.queryByRole('button', { name: /console/i })).not.toBeInTheDocument()
    })
  })

  describe('when VM is running', () => {
    it('shows Stop and Restart buttons', () => {
      render(<VMControls vm={runningVM} />)
      expect(screen.getByRole('button', { name: /stop/i })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /restart/i })).toBeInTheDocument()
    })

    it('does not show Start button', () => {
      render(<VMControls vm={runningVM} />)
      // Use exact match to avoid matching "Restart"
      expect(screen.queryByRole('button', { name: /^start$/i })).not.toBeInTheDocument()
    })

    it('calls stopVM when Stop is clicked', () => {
      render(<VMControls vm={runningVM} />)
      fireEvent.click(screen.getByRole('button', { name: /stop/i }))
      expect(mockStopVM).toHaveBeenCalledTimes(1)
    })

    it('calls restartVM when Restart is clicked', () => {
      render(<VMControls vm={runningVM} />)
      fireEvent.click(screen.getByRole('button', { name: /restart/i }))
      expect(mockRestartVM).toHaveBeenCalledTimes(1)
    })

    it('shows Console button when onConsoleOpen is provided', () => {
      const onConsoleOpen = vi.fn()
      render(<VMControls vm={runningVM} onConsoleOpen={onConsoleOpen} />)
      expect(screen.getByRole('button', { name: /console/i })).toBeInTheDocument()
    })

    it('calls onConsoleOpen when Console is clicked', () => {
      const onConsoleOpen = vi.fn()
      render(<VMControls vm={runningVM} onConsoleOpen={onConsoleOpen} />)
      fireEvent.click(screen.getByRole('button', { name: /console/i }))
      expect(onConsoleOpen).toHaveBeenCalledTimes(1)
    })

    it('does not show Console button when onConsoleOpen is not provided', () => {
      render(<VMControls vm={runningVM} />)
      expect(screen.queryByRole('button', { name: /console/i })).not.toBeInTheDocument()
    })
  })

  describe('when VM is in error state', () => {
    it('shows error message', () => {
      render(<VMControls vm={errorVM} />)
      expect(screen.getByText('Error State')).toBeInTheDocument()
    })

    it('does not show control buttons', () => {
      render(<VMControls vm={errorVM} />)
      expect(screen.queryByRole('button', { name: /start/i })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /stop/i })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /restart/i })).not.toBeInTheDocument()
    })
  })

  describe('loading state', () => {
    it('disables buttons when isLoading is true', () => {
      render(<VMControls vm={stoppedVM} isLoading={true} />)
      // When loading, the Start button should not be visible (canStart is false)
      expect(screen.queryByRole('button', { name: /start/i })).not.toBeInTheDocument()
    })
  })
})
