import { Construction } from 'lucide-react'

export default async function ModulePlaceholderPage({
  params,
}: {
  params: Promise<{ slug: string[] }>
}) {
  const { slug } = await params
  const path = '/' + slug.join('/')

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-500">
        <Construction className="h-8 w-8" />
      </div>
      <h2 className="mt-4 text-lg font-semibold text-slate-900">
        Module coming soon
      </h2>
      <p className="mt-1 text-sm text-slate-500">
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
          {path}
        </code>
      </p>
      <p className="mt-3 max-w-sm text-sm text-slate-400">
        This screen is part of the legacy Lords Health Care system and has not
        been ported to the new SaaS app yet.
      </p>
    </div>
  )
}