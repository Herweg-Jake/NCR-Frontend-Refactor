import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'
import { VMCard } from './VMCard'
import { VM } from '@/types/vm'

// Mock VMControls to simplify testing
vi.mock('../VMControls/VMControls', () => ({
  VMControls: ({ vm, onConsoleOpen, isLoading }: { vm: VM; onConsoleOpen?: () => void; isLoading?: boolean }) => (
    <div data-testid="vm-controls" data-loading={isLoading}>
      <button onClick={onConsoleOpen}>Console</button>
      VM Controls for {vm.name}
    </div>
  ),
}))

describe('VMCard', () => {
  const mockVM: VM = {
    vmid: 100,
    name: 'Test VM',
    status: 'running',
    node: 'node1',
    type: 'qemu',
    cpu_cores: 4,
    memory_gb: 8,
    cpu: 0.25,
    memory: 4294967296, // 4GB in bytes
    maxmem: 8589934592, // 8GB in bytes
    uptime: 3661, // 1h 1m 1s
  }

  it('renders VM name and VMID', () => {
    render(<VMCard vm={mockVM} />)
    expect(screen.getByText('Test VM')).toBeInTheDocument()
    expect(screen.getByText('VMID: 100')).toBeInTheDocument()
  })

  it('displays status badge', () => {
    render(<VMCard vm={mockVM} />)
    // StatusBadge capitalizes the first letter
    expect(screen.getByText('Running')).toBeInTheDocument()
  })

  it('shows CPU cores and RAM', () => {
    render(<VMCard vm={mockVM} />)
    expect(screen.getByText(/Cores:/)).toBeInTheDocument()
    expect(screen.getByText('4')).toBeInTheDocument()
    expect(screen.getByText(/RAM:/)).toBeInTheDocument()
    expect(screen.getByText('8GB')).toBeInTheDocument()
  })

  it('shows N/A when cpu_cores or memory_gb is not provided', () => {
    const vmWithoutSpecs: VM = {
      vmid: 101,
      name: 'No Specs VM',
      status: 'stopped',
      node: 'node1',
      type: 'qemu',
    }
    render(<VMCard vm={vmWithoutSpecs} />)
    // Both RAM and Cores should show N/A
    const naElements = screen.getAllByText(/N\/A/)
    expect(naElements.length).toBeGreaterThanOrEqual(1)
  })

  describe('resource usage display', () => {
    it('shows CPU usage when running', () => {
      render(<VMCard vm={mockVM} />)
      expect(screen.getByText('CPU')).toBeInTheDocument()
      expect(screen.getByText('25%')).toBeInTheDocument()
    })

    it('shows memory usage when running', () => {
      render(<VMCard vm={mockVM} />)
      expect(screen.getByText('Memory')).toBeInTheDocument()
      expect(screen.getByText(/4 GB \/ 8 GB/)).toBeInTheDocument()
    })

    it('shows uptime when running', () => {
      render(<VMCard vm={mockVM} />)
      expect(screen.getByText(/Uptime:/)).toBeInTheDocument()
      expect(screen.getByText('1h 1m')).toBeInTheDocument()
    })

    it('does not show resource usage when stopped', () => {
      const stoppedVM: VM = { ...mockVM, status: 'stopped' }
      render(<VMCard vm={stoppedVM} />)
      expect(screen.queryByText('CPU')).not.toBeInTheDocument()
      expect(screen.queryByText('Uptime:')).not.toBeInTheDocument()
    })
  })

  describe('uptime formatting', () => {
    it('formats uptime in days and hours', () => {
      const vmWithDays: VM = { ...mockVM, uptime: 90061 } // 1d 1h
      render(<VMCard vm={vmWithDays} />)
      expect(screen.getByText('1d 1h')).toBeInTheDocument()
    })

    it('formats uptime in hours and minutes', () => {
      const vmWithHours: VM = { ...mockVM, uptime: 3660 } // 1h 1m
      render(<VMCard vm={vmWithHours} />)
      expect(screen.getByText('1h 1m')).toBeInTheDocument()
    })

    it('formats uptime in minutes only', () => {
      const vmWithMinutes: VM = { ...mockVM, uptime: 120 } // 2m
      render(<VMCard vm={vmWithMinutes} />)
      expect(screen.getByText('2m')).toBeInTheDocument()
    })
  })

  describe('controls', () => {
    it('shows controls by default', () => {
      render(<VMCard vm={mockVM} />)
      expect(screen.getByTestId('vm-controls')).toBeInTheDocument()
    })

    it('hides controls when showControls is false', () => {
      render(<VMCard vm={mockVM} showControls={false} />)
      expect(screen.queryByTestId('vm-controls')).not.toBeInTheDocument()
    })

    it('passes onConsoleOpen callback to controls', () => {
      const onConsoleOpen = vi.fn()
      render(<VMCard vm={mockVM} onConsoleOpen={onConsoleOpen} />)

      const consoleButton = screen.getByText('Console')
      consoleButton.click()

      expect(onConsoleOpen).toHaveBeenCalledTimes(1)
    })

    it('passes isLoading state to controls', () => {
      render(<VMCard vm={mockVM} isLoading={true} />)
      const controls = screen.getByTestId('vm-controls')
      expect(controls).toHaveAttribute('data-loading', 'true')
    })
  })

  it('applies hover styles', () => {
    render(<VMCard vm={mockVM} />)
    // The Card component should have hover:shadow-lg class
    const card = document.querySelector('.hover\\:shadow-lg')
    expect(card).toBeInTheDocument()
  })
})
