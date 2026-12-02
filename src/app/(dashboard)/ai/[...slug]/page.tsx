import AiRouter from '@/components/ai/ai-router'

export default async function AiPage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params
  return <AiRouter slug={slug} />
}
