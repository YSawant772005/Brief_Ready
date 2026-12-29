import { Link } from 'react-router'

export function NotFound({ message = "This page doesn't exist." }: { message?: string }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <h1>{message}</h1>
      <p className="mt-6">
        <Link to="/" className="btn-primary">
          Paste a new request
        </Link>
      </p>
    </div>
  )
}
