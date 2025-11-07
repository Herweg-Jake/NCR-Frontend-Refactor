export default function LoginLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-blue-50 dark:bg-blue-950 transition-colors duration-300">
      {children}
    </div>
  )
}