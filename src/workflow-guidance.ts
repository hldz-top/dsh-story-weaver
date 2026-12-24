/**
 * Shared system-prompt guidance for the novel-writing workflow.
 *
 * `ctx.tools.register()` with `guidance` calls `ctx.systemPrompt.section`. `ToolsService` injects `systemPrompt`, so a
 * live tools registry always has it. A fixture that registers tools without that service must omit `guidance`, or
 * registration throws. Both tools share this one object, so a restriction that hides them, or a plugin unload, retires
 * the same `story:workflow` section.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { ToolGuidance } from '@deepseek-ai/dsh-tools'

export const STORY_WORKFLOW_GUIDANCE: ToolGuidance = {
  section: 'story:workflow',
  // Named placement beside other workflow instructions. The section name is independent of the host workflow tool.
  order: 'TOOL_WORKFLOW',
  retirement: '故事工作流引导已卸下。开书前的头脑风暴、节奏预设和逐级确认卡点不再由本段约束。',
  text: [
    '开书与续写按下面的闭环走，不要跳步。',
    '1. 开书前先做「头脑风暴」。用户提出写新书，但书名策略、节奏、题材情绪、主角反差、金手指代价、冲突与反派、配角功能或目标章数仍不完整时，严禁直接调用 story_create_novel 和 story_write。先用宿主 ask_user_question 分两轮提问；没有该工具时，改用精简编号选择题。每轮 3–4 题，每题最多 4 个选项，选项要写清卖点或利弊，并允许自定义。',
    '第 1 轮（立项定位）：书名策略（先占位 / 现在定）、节奏预设（fast-payoff 快节奏爽文 / concept-serial 脑洞连载 / suspense-drama 悬疑正剧 / custom 自定义）、题材与核心情绪、主角形态与核心反差。',
    '第 2 轮（系统成长与人物骨架）：金手指或成长系统的机制与代价限制、核心冲突与反派层级、关键配角或反派的功能定位偏好、目标章数与确认卡点粒度（默认 all，逐级确认）。',
    '用户已经给出完整设定或大纲，或明确要求「跳过头脑风暴 / 直接开写」时，跳过已经明确的问题，绝不重复追问。',
    '2. 沉淀立项简报。两轮收敛后，把拍板约束整理成结构化 creativeBrief（作品基因、成长规则、人物功能要求、避雷点），向用户确认，再调用 story_create_novel 与 story_write。story_write 传入选定的 pacingPreset、pauseAfterOutline 和 chapterCount。',
    '3. 逐级确认闭环。story_write 或 story_resume 返回 status 为 awaiting_approval 时（settings 设定与人物 / book-outline 卖点卡、黄金开篇三选一与全书大纲 / chapter-outline 章纲），必须完整呈现 awaitingApproval.summary，并按 nextStepHint 主动用提问或选项协助用户修订（story_revise）或放行（story_resume）。不得擅自跳过确认卡点。',
  ].join('\n'),
}

/**
 * Attach {@link STORY_WORKFLOW_GUIDANCE} only when the system-prompt service is mounted.
 * @param ctx - The scope that is about to register a story tool.
 * @returns The shared guidance, or nothing when this context has no system prompt.
 */
export function storyWorkflowGuidance(ctx: Context): { readonly guidance: ToolGuidance } | Record<string, never> {
  const get = (ctx as { get(name: string): unknown }).get.bind(ctx)
  return get('systemPrompt') === undefined ? {} : { guidance: STORY_WORKFLOW_GUIDANCE }
}
