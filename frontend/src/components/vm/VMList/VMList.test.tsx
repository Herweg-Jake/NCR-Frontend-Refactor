import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { VMList } from './VMList'
import { VM } from '@/types/vm'

// Mock the notification context
vi.mock('@/context/NotificationContext', () => ({
  useNotification: () => ({
    showNotification: vi.fn(),
    notifications: [],
    removeNotification: vi.fn(),
    clearNotifications: vi.fn(),
  }),
}))

// Mock the useVM hook
vi.mock('@/hooks/useVM', () => ({
  useVM: () => ({
    handleVMAction: vi.fn(),
    isActionPending: false,
    pendingAction: null,
  }),
}))

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
})

const renderVMList = (props: React.ComponentProps<typeof VMList>) => {
  return render(
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <VMList {...props} />
      </BrowserRouter>
    </QueryClientProvider>
  )
}

const createMockVM = (overrides: Partial<VM> = {}): VM => ({
  id: 'vm-1',
  env_id: 1,
  name: 'Test VM',
  status: 'running',
  vmid: 100,
  node: 'pve1',
  vm_type: 'qemu',
  cpu_cores: 2,
  memory_gb: 4,
  disk_gb: 50,
  ...overrides,
})

describe('VMList', () => {
  describe('loading state', () => {
    it('renders loading spinner when isLoading is true', () => {
      renderVMList({ vms: [], isLoading: true })

      expect(screen.getByText(/loading virtual machines/i)).toBeInTheDocument()
    })

    it('does not render VMs when loading', () => {
      const vms = [createMockVM()]
      renderVMList({ vms, isLoading: true })

      expect(screen.queryByText('Test VM')).not.toBeInTheDocument()
    })
  })

  describe('empty state', () => {
    it('renders empty state when no VMs', () => {
      renderVMList({ vms: [] })

      expect(screen.getByText(/no virtual machines available/i)).toBeInTheDocument()
    })

    it('renders custom empty message', () => {
      renderVMList({ vms: [], emptyMessage: 'Custom empty message' })

      expect(screen.getByText(/custom empty message/i)).toBeInTheDocument()
    })

    it('renders description in empty state', () => {
      renderVMList({ vms: [] })

      expect(screen.getByText(/virtual machines will appear here once they are assigned/i)).toBeInTheDocument()
    })

    it('handles undefined vms prop gracefully', () => {
      // @ts-ignore - Testing defensive coding
      renderVMList({ vms: undefined })

      expect(screen.getByText(/no virtual machines available/i)).toBeInTheDocument()
    })

    it('handles null vms prop gracefully', () => {
      // @ts-ignore - Testing defensive coding
      renderVMList({ vms: null })

      expect(screen.getByText(/no virtual machines available/i)).toBeInTheDocument()
    })
  })

  describe('with VMs', () => {
    it('renders single VM', () => {
      const vms = [createMockVM({ name: 'Single VM' })]
      renderVMList({ vms })

      expect(screen.getByText('Single VM')).toBeInTheDocument()
    })

    it('renders multiple VMs', () => {
      const vms = [
        createMockVM({ id: 'vm-1', name: 'VM One' }),
        createMockVM({ id: 'vm-2', name: 'VM Two' }),
        createMockVM({ id: 'vm-3', name: 'VM Three' }),
      ]
      renderVMList({ vms })

      expect(screen.getByText('VM One')).toBeInTheDocument()
      expect(screen.getByText('VM Two')).toBeInTheDocument()
      expect(screen.getByText('VM Three')).toBeInTheDocument()
    })

    it('renders VMs with different statuses', () => {
      const vms = [
        createMockVM({ id: 'vm-1', name: 'Running VM', status: 'running' }),
        createMockVM({ id: 'vm-2', name: 'Stopped VM', status: 'stopped' }),
      ]
      renderVMList({ vms })

      expect(screen.getByText('Running VM')).toBeInTheDocument()
      expect(screen.getByText('Stopped VM')).toBeInTheDocument()
    })

    it('applies grid layout', () => {
      const vms = [createMockVM()]
      const { container } = renderVMList({ vms })

      const gridContainer = container.querySelector('.grid')
      expect(gridContainer).toHaveClass('grid-cols-1')
      expect(gridContainer).toHaveClass('md:grid-cols-2')
      expect(gridContainer).toHaveClass('lg:grid-cols-3')
    })
  })

  describe('console callback', () => {
    it('passes onConsoleOpen callback to VMCard', () => {
      const onVMConsoleOpen = vi.fn()
      const vms = [createMockVM()]
      renderVMList({ vms, onVMConsoleOpen })

      // The callback is passed down to VMCard
      // We can verify the VMCard is rendered, callback testing is in VMCard.test.tsx
      expect(screen.getByText('Test VM')).toBeInTheDocument()
    })

    it('works without onVMConsoleOpen callback', () => {
      const vms = [createMockVM()]
      // Should not throw
      expect(() => renderVMList({ vms })).not.toThrow()
    })
  })
})
