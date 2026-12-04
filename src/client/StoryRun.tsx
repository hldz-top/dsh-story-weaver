/** Stage files remain accessible in the owning writing Tool card while native work continues. */
import type { CSSProperties, ReactElement } from 'react'
import type { UseProjection } from '@deepseek-ai/dsh-api-session-controller/client'
import type { ToolCallOwnerProps } from '@deepseek-ai/dsh-client-ui-tool/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { parseStoryStageDeliveries, type StoryStageDelivery } from '../stage-delivery.ts'
import { readStoryRunResult } from './run-result.ts'
import type { NS } from './locales.ts'

/** Native Tool identity, Session projection subscription, file opener and localized controls. */
export type StoryRunProps = ToolCallOwnerProps & PropsLocale<typeof NS> & {
  readonly useProjection: UseProjection
}

const cardStyle: CSSProperties = {
  display: 'grid', gap: 8, padding: 12, borderRadius: 8,
  background: 'var(--dsw-alias-bg-layer-1)', fontSize: 13, minWidth: 0,
}
const secondaryStyle: CSSProperties = { color: 'var(--dsw-alias-label-secondary)', fontSize: 12 }
const actionStyle: CSSProperties = {
  border: 'none', padding: '4px 0', background: 'transparent', color: 'var(--dsw-alias-link)',
  font: 'inherit', cursor: 'pointer', textAlign: 'left', justifySelf: 'start',
}
const heroStyle: CSSProperties = {
  display: 'grid', gap: 4, padding: '10px 12px', borderRadius: 8, minWidth: 0,
  border: '1px solid var(--dsw-alias-link)',
}
const heroButtonStyle: CSSProperties = {
  ...actionStyle, justifySelf: 'start', padding: '6px 12px', borderRadius: 999, fontWeight: 600,
  border: '1px solid var(--dsw-alias-link)',
}
const groupStyle: CSSProperties = { display: 'grid', gap: 8, margin: 0, padding: 0, listStyle: 'none' }

type DeliveryCategory = 'settings' | 'book-outline' | 'chapter-outline' | 'body' | 'other'
const categoryOrder: readonly DeliveryCategory[] = ['settings', 'book-outline', 'chapter-outline', 'body', 'other']

function sourceKey(delivery: StoryStageDelivery): string {
  if (delivery.source.kind === 'artifact') return delivery.source.artifactId
  if (delivery.source.kind === 'rejected-output') return delivery.source.attemptId
  return delivery.source.novelId
}

function categoryOf(description: string): DeliveryCategory {
  if (description.startsWith('【设定】') || description.startsWith('Settings collection')) return 'settings'
  if (description.startsWith('【全书大纲】') || description.startsWith('Book outline')) return 'book-outline'
  if (description.startsWith('【章纲】') || /^Chapter \d+ outline/u.test(description)) return 'chapter-outline'
  if (description.startsWith('【正文】') || /^Chapter \d+ body/u.test(description)) return 'body'
  return 'other'
}

function archiveTitle(description: string): string | undefined {
  return /《([^》]+)》/u.exec(description)?.[1]
}

function chapterNumberOf(description: string): number | undefined {
  const chinese = /第\s*(\d+)\s*章/u.exec(description)
  const english = /Chapter\s+(\d+)/iu.exec(description)
  const raw = chinese?.[1] ?? english?.[1]
  if (raw === undefined) return undefined
  const chapter = Number(raw)
  return Number.isSafeInteger(chapter) && chapter > 0 ? chapter : undefined
}

/** One adopted document. Chapter prose and outlines stay distinct per chapter, not per broad category. */
function slotOf(delivery: StoryStageDelivery): string {
  const category = categoryOf(delivery.description)
  if (category === 'settings' || category === 'book-outline') return category
  if (category === 'chapter-outline' || category === 'body') {
    const chapter = chapterNumberOf(delivery.description)
    return chapter === undefined ? `${category}:${sourceKey(delivery)}` : `${category}:${chapter}`
  }
  return `other:${sourceKey(delivery)}`
}

function slotRank(delivery: StoryStageDelivery): number {
  const chapter = /:(\d+)$/u.exec(slotOf(delivery))?.[1]
  return chapter === undefined ? Number.MAX_SAFE_INTEGER : Number(chapter)
}

function shortPath(path: string): string {
  const parts = path.split(/[/\\]/u).filter(part => part.length > 0)
  return parts.slice(-2).join('/')
}

function latestOf(deliveries: readonly StoryStageDelivery[]): StoryStageDelivery | undefined {
  return deliveries.reduce<StoryStageDelivery | undefined>((best, item) => best === undefined || item.eventSeq >= best.eventSeq ? item : best, undefined)
}

/**
 * Subscribe to accumulated host deliveries before the owning Tool settles.
 * @param props - Actual call identity and native Session services; only a click opens a recorded path.
 * @returns Live stage-version actions, preserved on run failure, interruption and stop.
 */
export function StoryRun({ callId, toolName, block, useProjection, openFile, inspect, t }: StoryRunProps): ReactElement {
  const value = useProjection('story-stage-deliveries')
  const projection = value === undefined ? undefined : parseStoryStageDeliveries(value)
  const deliveries = projection?.calls.find(call => call.callId === callId)?.deliveries
  const settled = 'kind' in block
  const result = settled && !block.isError ? readStoryRunResult(block.content) : undefined
  const state = !settled ? 'running' : block.isError ? 'failed' : result === undefined ? 'invalid-result' : result.status
  const deliveryState = value === undefined ? 'waiting' : projection === undefined ? 'invalid'
    : deliveries === undefined || deliveries.length === 0 ? 'empty' : 'ready'
  const rows = deliveries ?? []
  const archives = rows.filter(item => item.source.kind === 'archive')
  const archive = latestOf(archives)
  const current = new Map<DeliveryCategory, StoryStageDelivery[]>()
  const history: StoryStageDelivery[] = archives.filter(item => item !== archive)
  for (const category of categoryOrder) {
    const matched = rows.filter(item => item.source.kind === 'artifact' && categoryOf(item.description) === category)
    const bySlot = new Map<string, StoryStageDelivery[]>()
    for (const item of matched) {
      const slot = slotOf(item)
      bySlot.set(slot, [...bySlot.get(slot) ?? [], item])
    }
    const heads: StoryStageDelivery[] = []
    for (const versions of bySlot.values()) {
      const ordered = [...versions].sort((left, right) => left.eventSeq - right.eventSeq)
      const head = ordered.at(-1)
      if (head !== undefined) heads.push(head)
      history.push(...ordered.slice(0, -1))
    }
    heads.sort((left, right) => slotRank(left) - slotRank(right) || left.eventSeq - right.eventSeq)
    if (heads.length > 0) current.set(category, heads)
  }
  history.push(...rows.filter(item => item.source.kind === 'rejected-output'))
  const title = archive === undefined ? undefined : archiveTitle(archive.description)
  const fileRow = (delivery: StoryStageDelivery, rejected: boolean): ReactElement => <li key={`${delivery.eventSeq}:${delivery.source.kind}:${sourceKey(delivery)}`}
    data-event-seq={delivery.eventSeq} data-source={delivery.source.kind}>
    <div style={{ display: 'grid', gap: 4, minWidth: 0 }}>
      <div style={{ overflowWrap: 'anywhere' }}>{delivery.description}</div>
      {rejected && <div style={secondaryStyle}>{t('run.rejected-output')}</div>}
      <details>
        <summary style={secondaryStyle}>{shortPath(delivery.path)}</summary>
        <code style={{ ...secondaryStyle, overflowWrap: 'anywhere' }}>{delivery.path}</code>
      </details>
      <button type="button" data-open-stage={true} style={actionStyle} onClick={() => openFile(delivery.path)}>{t('card.open')}</button>
    </div>
  </li>

  return <div data-tool={toolName} data-state={state} style={cardStyle}>
    <strong>{t('run.title')}</strong>
    <div role="status" aria-live="polite" style={secondaryStyle}>{t(`run.state.${state}`)}</div>
    <div role="status" aria-live="polite" style={secondaryStyle}>
      {t(`run.deliveries.${deliveryState}`, { count: deliveries?.length ?? 0 })}
    </div>
    {archive !== undefined && <section data-archive="true" style={heroStyle}>
      <div style={secondaryStyle}>{t('run.archive.kicker')}</div>
      <strong>{title === undefined ? t('run.archive.untitled') : t('run.archive.title', { title })}</strong>
      <div style={secondaryStyle}>{t('run.archive.hint')}</div>
      <button type="button" data-open-archive={true} style={heroButtonStyle} onClick={() => openFile(archive.path)}>{t('run.archive.open')}</button>
    </section>}
    {current.size > 0 && <div aria-label={t('run.documents')} style={{ display: 'grid', gap: 12 }}>
      {categoryOrder.flatMap(category => {
        const deliveriesForCategory = current.get(category)
        if (deliveriesForCategory === undefined || deliveriesForCategory.length === 0) return []
        return [<section key={category} data-category={category} style={{ display: 'grid', gap: 6 }}>
          <div style={secondaryStyle}>{t(`run.group.${category}`)}</div>
          <ol style={groupStyle}>{deliveriesForCategory.map(delivery => fileRow(delivery, false))}</ol>
        </section>]
      })}
    </div>}
    {history.length > 0 && <details>
      <summary style={{ cursor: 'pointer' }}>{t('run.history', { count: history.length })}</summary>
      <ol aria-label={t('run.history', { count: history.length })} style={{ ...groupStyle, marginTop: 8 }}>
        {history.map(delivery => fileRow(delivery, delivery.source.kind === 'rejected-output'))}
      </ol>
    </details>}
    {inspect !== undefined && <button type="button" style={actionStyle} onClick={inspect}>{t('card.inspect')}</button>}
  </div>
}
