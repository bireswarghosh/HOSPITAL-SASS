import CaseEntryForm from '@/components/case-entry-form'

type Props = {
  searchParams: Promise<{ caseId?: string }>
}

export default async function CaseEntryPage({ searchParams }: Props) {
  const { caseId } = await searchParams
  const editId = caseId ? decodeURIComponent(caseId) || null : null
  return <CaseEntryForm editId={editId} />
}