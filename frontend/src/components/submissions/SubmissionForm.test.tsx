import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

// Mock the assignment service
const mockSubmitAssignment = vi.fn()
vi.mock('@/services/api/assignments', () => ({
  assignmentService: {
    submitAssignment: (id: number, data: unknown) => mockSubmitAssignment(id, data),
  },
}))

import { SubmissionForm } from './SubmissionForm'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
})

const renderSubmissionForm = (props = {}) => {
  const defaultProps = {
    assignmentId: 1,
    allowLateSubmission: true,
    latePenaltyPercent: 10,
    isOverdue: false,
    onSuccess: vi.fn(),
    onCancel: vi.fn(),
  }

  return render(
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <SubmissionForm {...defaultProps} {...props} />
      </BrowserRouter>
    </QueryClientProvider>
  )
}

describe('SubmissionForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockSubmitAssignment.mockResolvedValue({ id: 1 })
  })

  describe('rendering', () => {
    it('renders submission type toggle buttons', () => {
      renderSubmissionForm()

      expect(screen.getByText('Text Submission')).toBeInTheDocument()
      expect(screen.getByText('File Upload')).toBeInTheDocument()
    })

    it('renders text submission by default', () => {
      renderSubmissionForm()

      expect(screen.getByPlaceholderText(/enter your submission response/i)).toBeInTheDocument()
    })

    it('renders submit and cancel buttons', () => {
      renderSubmissionForm()

      expect(screen.getByRole('button', { name: /submit/i })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /cancel/i })).toBeInTheDocument()
    })
  })

  describe('late submission warning', () => {
    it('shows late submission warning when overdue', () => {
      renderSubmissionForm({ isOverdue: true, allowLateSubmission: true })

      expect(screen.getByText(/this submission will be marked as late/i)).toBeInTheDocument()
      expect(screen.getByText(/10% penalty/i)).toBeInTheDocument()
    })

    it('does not show warning when not overdue', () => {
      renderSubmissionForm({ isOverdue: false })

      expect(screen.queryByText(/this submission will be marked as late/i)).not.toBeInTheDocument()
    })
  })

  describe('text submission', () => {
    it('allows typing in text area', async () => {
      renderSubmissionForm()
      const user = userEvent.setup()

      const textarea = screen.getByPlaceholderText(/enter your submission response/i)
      await user.type(textarea, 'My submission text')

      expect(textarea).toHaveValue('My submission text')
    })

    it('shows character count', async () => {
      renderSubmissionForm()
      const user = userEvent.setup()

      const textarea = screen.getByPlaceholderText(/enter your submission response/i)
      await user.type(textarea, 'Hello')

      expect(screen.getByText('5 characters')).toBeInTheDocument()
    })

    it('disables submit button when text is empty', () => {
      renderSubmissionForm()

      const submitButton = screen.getByRole('button', { name: /submit/i })
      expect(submitButton).toBeDisabled()
    })

    it('enables submit button when text is entered', async () => {
      renderSubmissionForm()
      const user = userEvent.setup()

      const textarea = screen.getByPlaceholderText(/enter your submission response/i)
      await user.type(textarea, 'Some content')

      const submitButton = screen.getByRole('button', { name: /submit/i })
      expect(submitButton).not.toBeDisabled()
    })
  })

  describe('file upload', () => {
    it('switches to file upload mode', async () => {
      renderSubmissionForm()
      const user = userEvent.setup()

      await user.click(screen.getByText('File Upload'))

      expect(screen.getByText(/drag & drop files here/i)).toBeInTheDocument()
    })

    it('shows drop zone when in file mode', async () => {
      renderSubmissionForm()
      const user = userEvent.setup()

      await user.click(screen.getByText('File Upload'))

      expect(screen.getByText(/drag & drop files here/i)).toBeInTheDocument()
      expect(screen.getByText(/or click to browse/i)).toBeInTheDocument()
    })

    it('disables submit when no files uploaded', async () => {
      renderSubmissionForm()
      const user = userEvent.setup()

      await user.click(screen.getByText('File Upload'))

      const submitButton = screen.getByRole('button', { name: /submit/i })
      expect(submitButton).toBeDisabled()
    })
  })

  describe('submit button validation', () => {
    it('submit button is only enabled when form has valid content', async () => {
      renderSubmissionForm()
      const user = userEvent.setup()

      // Initially disabled with no content
      const submitButton = screen.getByRole('button', { name: /submit/i })
      expect(submitButton).toBeDisabled()

      // Enter some content
      const textarea = screen.getByPlaceholderText(/enter your submission response/i)
      await user.type(textarea, 'Valid content')

      // Now should be enabled
      expect(submitButton).not.toBeDisabled()

      // Clear the content
      await user.clear(textarea)

      // Should be disabled again
      expect(submitButton).toBeDisabled()
    })
  })

  describe('cancel button', () => {
    it('calls onCancel when cancel is clicked', async () => {
      const onCancel = vi.fn()
      renderSubmissionForm({ onCancel })
      const user = userEvent.setup()

      await user.click(screen.getByRole('button', { name: /cancel/i }))

      expect(onCancel).toHaveBeenCalledTimes(1)
    })
  })

  describe('form validation', () => {
    it('validates text content is not empty', async () => {
      renderSubmissionForm()
      const user = userEvent.setup()

      const submitButton = screen.getByRole('button', { name: /submit/i })

      // Submit should be disabled with empty content
      expect(submitButton).toBeDisabled()

      // Add whitespace only - should still be disabled after trimming
      const textarea = screen.getByPlaceholderText(/enter your submission response/i)
      await user.type(textarea, '   ')

      // Still disabled because trimmed text is empty
      expect(submitButton).toBeDisabled()

      // Add actual content
      await user.clear(textarea)
      await user.type(textarea, 'Actual content')

      expect(submitButton).not.toBeDisabled()
    })
  })
})
