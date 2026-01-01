import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// Mock the auth context
const mockLogin = vi.fn()
const mockShowNotification = vi.fn()

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    login: mockLogin,
    isAuthenticated: false,
    isLoading: false,
    user: null,
  }),
}))

vi.mock('@/context/NotificationContext', () => ({
  useNotification: () => ({
    showNotification: mockShowNotification,
  }),
}))

import { LoginPage } from './Login'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false },
  },
})

const renderLoginPage = (initialEntries = ['/login']) => {
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <LoginPage />
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('rendering', () => {
    it('renders login form with all elements', () => {
      renderLoginPage()

      expect(screen.getByText('Nevada Cyber Range')).toBeInTheDocument()
      expect(screen.getByText('Login to your NCR account')).toBeInTheDocument()
      expect(screen.getByLabelText(/username/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/password/i)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /login/i })).toBeInTheDocument()
    })

    it('renders support link', () => {
      renderLoginPage()

      expect(screen.getByText(/having trouble signing in/i)).toBeInTheDocument()
      expect(screen.getByText(/contact it support/i)).toBeInTheDocument()
    })

    it('has correct input attributes', () => {
      renderLoginPage()

      const usernameInput = screen.getByLabelText(/username/i)
      const passwordInput = screen.getByLabelText(/password/i)

      expect(usernameInput).toHaveAttribute('type', 'text')
      expect(usernameInput).toHaveAttribute('autocomplete', 'username')
      expect(passwordInput).toHaveAttribute('type', 'password')
      expect(passwordInput).toHaveAttribute('autocomplete', 'current-password')
    })

    it('has required attribute on inputs', () => {
      renderLoginPage()

      const usernameInput = screen.getByLabelText(/username/i)
      const passwordInput = screen.getByLabelText(/password/i)

      expect(usernameInput).toHaveAttribute('required')
      expect(passwordInput).toHaveAttribute('required')
    })
  })

  describe('form interaction', () => {
    it('allows typing in username field', async () => {
      renderLoginPage()
      const user = userEvent.setup()

      const usernameInput = screen.getByLabelText(/username/i)
      await user.type(usernameInput, 'testuser')

      expect(usernameInput).toHaveValue('testuser')
    })

    it('allows typing in password field', async () => {
      renderLoginPage()
      const user = userEvent.setup()

      const passwordInput = screen.getByLabelText(/password/i)
      await user.type(passwordInput, 'password123')

      expect(passwordInput).toHaveValue('password123')
    })
  })

  describe('form submission', () => {
    it('calls login with credentials when form is valid', async () => {
      mockLogin.mockResolvedValueOnce(undefined)
      renderLoginPage()
      const user = userEvent.setup()

      await user.type(screen.getByLabelText(/username/i), 'testuser')
      await user.type(screen.getByLabelText(/password/i), 'password123')
      await user.click(screen.getByRole('button', { name: /login/i }))

      await waitFor(() => {
        expect(mockLogin).toHaveBeenCalledWith({
          username: 'testuser',
          password: 'password123',
        })
      })
    })

    it('shows success notification on successful login', async () => {
      mockLogin.mockResolvedValueOnce(undefined)
      renderLoginPage()
      const user = userEvent.setup()

      await user.type(screen.getByLabelText(/username/i), 'testuser')
      await user.type(screen.getByLabelText(/password/i), 'password123')
      await user.click(screen.getByRole('button', { name: /login/i }))

      await waitFor(() => {
        expect(mockShowNotification).toHaveBeenCalledWith(
          expect.objectContaining({
            type: 'success',
            message: 'Login successful',
          })
        )
      })
    })

    it('shows error message on login failure', async () => {
      const errorMessage = 'Invalid credentials'
      mockLogin.mockRejectedValueOnce(new Error(errorMessage))
      renderLoginPage()
      const user = userEvent.setup()

      await user.type(screen.getByLabelText(/username/i), 'wronguser')
      await user.type(screen.getByLabelText(/password/i), 'wrongpassword')
      await user.click(screen.getByRole('button', { name: /login/i }))

      await waitFor(() => {
        expect(screen.getByText(errorMessage)).toBeInTheDocument()
      })
    })

    it('shows error notification on login failure', async () => {
      const errorMessage = 'Invalid credentials'
      mockLogin.mockRejectedValueOnce(new Error(errorMessage))
      renderLoginPage()
      const user = userEvent.setup()

      await user.type(screen.getByLabelText(/username/i), 'wronguser')
      await user.type(screen.getByLabelText(/password/i), 'wrongpassword')
      await user.click(screen.getByRole('button', { name: /login/i }))

      await waitFor(() => {
        expect(mockShowNotification).toHaveBeenCalledWith(
          expect.objectContaining({
            type: 'error',
            message: 'Login failed',
          })
        )
      })
    })
  })
})
