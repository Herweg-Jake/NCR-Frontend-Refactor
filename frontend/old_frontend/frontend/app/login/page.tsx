import { LoginForm } from "@/components/login-form"
import { ThemeToggle } from "@/components/ui/theme-toggle"

export default function LoginPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-between py-12 px-4">
      <div className="w-full max-w-6xl flex justify-end">
        <ThemeToggle />
      </div>
      
      <div className="w-full max-w-6xl flex justify-center">
        <LoginForm />
      </div>
      
      <div className="w-full text-center mt-12">
        <div className="inline-flex items-center text-unr-blue dark:text-teal-400 gap-2">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path>
          </svg>
          <span className="text-lg">
            Contact <a href="mailto:ncr@cse.unr.edu" className="underline hover:font-semibold">ncr@cse.unr.edu</a> for support
          </span>
        </div>
      </div>
    </div>
  )
}