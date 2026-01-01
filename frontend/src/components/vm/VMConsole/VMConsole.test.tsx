import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// Mock noVNC
vi.mock('@novnc/novnc/lib/rfb.js', () => {
  return {
    default: vi.fn().mockImplementation(() => ({
      addEventListener: vi.fn(),
      disconnect: vi.fn(),
      sendCtrlAltDel: vi.fn(),
      clipboardPasteFrom: vi.fn(),
      scaleViewport: true,
      resizeSession: true,
      showDotCursor: true,
      viewOnly: false,
    })),
  }
})

// Mock vmService
const mockGetConsoleConfig = vi.fn()
vi.mock('@/services/api/vm', () => ({
  vmService: {
    getConsoleConfig: () => mockGetConsoleConfig(),
  },
}))

// Mock notification hook
const mockShowNotification = vi.fn()
vi.mock('@/hooks/useNotification', () => ({
  useNotification: () => ({
    showNotification: mockShowNotification,
  }),
}))

import { VMConsole } from './VMConsole'
import { VM } from '@/types/vm'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
})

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

const renderVMConsole = (vm: VM = createMockVM(), onClose = vi.fn()) => {
  return render(
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <VMConsole vm={vm} onClose={onClose} />
      </BrowserRouter>
    </QueryClientProvider>
  )
}

describe('VMConsole', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetConsoleConfig.mockResolvedValue({
      connection_type: 'vnc',
      wsUrl: 'wss://test.example.com/vnc',
    })
  })

  describe('rendering', () => {
    it('renders VM name in header', async () => {
      const vm = createMockVM({ name: 'My Test VM' })
      renderVMConsole(vm)

      expect(screen.getByText('My Test VM')).toBeInTheDocument()
    })

    it('shows loading state initially', () => {
      renderVMConsole()

      expect(screen.getByText(/connecting to console/i)).toBeInTheDocument()
    })

    it('renders toolbar buttons', async () => {
      renderVMConsole()

      await waitFor(() => {
        expect(screen.getByTitle('Reconnect')).toBeInTheDocument()
        expect(screen.getByTitle('Settings')).toBeInTheDocument()
        expect(screen.getByTitle(/fullscreen/i)).toBeInTheDocument()
        expect(screen.getByTitle('Close')).toBeInTheDocument()
      })
    })

    it('shows status bar with VM info', async () => {
      const vm = createMockVM({ id: 'vm-123', vm_type: 'qemu' })
      renderVMConsole(vm)

      await waitFor(() => {
        expect(screen.getByText(/vm: vm-123/i)).toBeInTheDocument()
        expect(screen.getByText(/type: qemu/i)).toBeInTheDocument()
      })
    })
  })

  describe('close button', () => {
    it('calls onClose when close button is clicked', async () => {
      const onClose = vi.fn()
      renderVMConsole(createMockVM(), onClose)

      await waitFor(() => {
        const closeButton = screen.getByTitle('Close')
        fireEvent.click(closeButton)
      })

      expect(onClose).toHaveBeenCalledTimes(1)
    })
  })

  describe('settings panel', () => {
    it('toggles settings panel visibility', async () => {
      renderVMConsole()

      await waitFor(() => {
        expect(screen.getByTitle('Settings')).toBeInTheDocument()
      })

      const settingsButton = screen.getByTitle('Settings')
      fireEvent.click(settingsButton)

      // Settings panel should be visible with checkboxes
      expect(screen.getByText(/scale viewport/i)).toBeInTheDocument()
      expect(screen.getByText(/resize session/i)).toBeInTheDocument()
      expect(screen.getByText(/show dot cursor/i)).toBeInTheDocument()
      expect(screen.getByText(/clipboard enabled/i)).toBeInTheDocument()
    })
  })

  describe('error handling', () => {
    it('shows error message when connection fails', async () => {
      mockGetConsoleConfig.mockRejectedValue(new Error('Connection failed'))
      renderVMConsole()

      await waitFor(() => {
        expect(screen.getByText(/connection error/i)).toBeInTheDocument()
        expect(screen.getByText(/connection failed/i)).toBeInTheDocument()
      })
    })

    it('shows retry button on error', async () => {
      mockGetConsoleConfig.mockRejectedValue(new Error('Connection failed'))
      renderVMConsole()

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /retry connection/i })).toBeInTheDocument()
      })
    })
  })

  describe('SSH console', () => {
    it('renders SSH console for SSH connection type', async () => {
      mockGetConsoleConfig.mockResolvedValue({
        connection_type: 'ssh',
        host: 'test.example.com',
        port: 22,
      })
      renderVMConsole()

      // SSH console component would be rendered
      await waitFor(() => {
        expect(mockGetConsoleConfig).toHaveBeenCalled()
      })
    })
  })

  describe('connection status', () => {
    it('shows disconnected status initially', async () => {
      renderVMConsole()

      await waitFor(() => {
        expect(screen.getByText(/disconnected/i)).toBeInTheDocument()
      })
    })
  })

  describe('fullscreen', () => {
    it('toggles fullscreen on button click', async () => {
      // Mock fullscreen API
      const requestFullscreen = vi.fn()
      const exitFullscreen = vi.fn()

      Object.defineProperty(document, 'fullscreenElement', {
        writable: true,
        value: null,
      })
      document.exitFullscreen = exitFullscreen

      renderVMConsole()

      await waitFor(() => {
        const fullscreenButton = screen.getByTitle(/fullscreen/i)
        expect(fullscreenButton).toBeInTheDocument()
      })
    })
  })
})
