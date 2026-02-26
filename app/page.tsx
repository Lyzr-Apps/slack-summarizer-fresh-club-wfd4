'use client'

import React, { useState, useCallback, useMemo } from 'react'
import { callAIAgent, AIAgentResponse } from '@/lib/aiAgent'
import { cn } from '@/lib/utils'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

import {
  FaSlack,
  FaHashtag,
  FaLock,
  FaUsers,
  FaSearch,
  FaSync,
  FaBars,
  FaCheckCircle,
  FaExclamationCircle,
  FaChevronRight,
  FaHistory,
  FaListUl,
  FaTasks,
  FaStar,
  FaCalendarAlt,
  FaUserCircle,
  FaFlag,
  FaComments,
  FaClock,
  FaRedo,
  FaInbox,
  FaTimes,
  FaCircle,
  FaArrowRight,
  FaInfoCircle
} from 'react-icons/fa'

// ---- Constants ----

const SLACK_CHANNEL_AGENT_ID = '69a0975d488a186a311cc2db'
const SUMMARY_COORDINATOR_ID = '69a09772488a186a311cc2df'

// ---- TypeScript Interfaces ----

interface SlackChannel {
  id: string
  name: string
  is_private: boolean
  num_members: number
  purpose: string
  topic: string
}

interface KeyDecision {
  decision: string
  context: string
  decided_by: string
}

interface ActionItem {
  task: string
  assignee: string
  priority: string
  status: string
}

interface ChannelSummary {
  channel_name: string
  summary_date: string
  key_decisions: KeyDecision[]
  action_items: ActionItem[]
  highlights: string[]
  message_count: number
  time_range: string
}

interface SummaryHistoryEntry {
  channelId: string
  channelName: string
  summary: ChannelSummary
  timestamp: number
}

// ---- Sample Data ----

const SAMPLE_CHANNELS: SlackChannel[] = [
  { id: 'C001', name: 'general', is_private: false, num_members: 142, purpose: 'Company-wide announcements and work-based matters', topic: 'Welcome to the team!' },
  { id: 'C002', name: 'engineering', is_private: false, num_members: 38, purpose: 'Engineering team discussions and updates', topic: 'Sprint 24 in progress' },
  { id: 'C003', name: 'design-reviews', is_private: true, num_members: 12, purpose: 'Design review discussions and feedback', topic: 'Q1 redesign feedback' },
  { id: 'C004', name: 'product-launches', is_private: false, num_members: 65, purpose: 'Product launch coordination and planning', topic: 'v3.0 launch prep' },
  { id: 'C005', name: 'leadership', is_private: true, num_members: 8, purpose: 'Leadership team strategy and planning', topic: 'Quarterly planning' },
]

const SAMPLE_SUMMARY: ChannelSummary = {
  channel_name: 'engineering',
  summary_date: '2025-02-26',
  key_decisions: [
    { decision: 'Migrate from REST to GraphQL for the new dashboard API', context: 'Performance improvements needed for complex data fetching patterns', decided_by: 'Sarah Chen' },
    { decision: 'Adopt Turborepo for monorepo management', context: 'Current build times are 12+ minutes, need significant reduction', decided_by: 'Alex Kim' },
    { decision: 'Move CI/CD to GitHub Actions from Jenkins', context: 'Jenkins maintenance overhead is too high for the team size', decided_by: 'Marcus Johnson' },
  ],
  action_items: [
    { task: 'Create GraphQL schema draft for dashboard endpoints', assignee: 'Sarah Chen', priority: 'High', status: 'In Progress' },
    { task: 'Set up Turborepo configuration and migrate build scripts', assignee: 'Alex Kim', priority: 'High', status: 'Not Started' },
    { task: 'Write GitHub Actions workflows for staging and production', assignee: 'Marcus Johnson', priority: 'Medium', status: 'In Progress' },
    { task: 'Update API documentation with new GraphQL endpoints', assignee: 'Priya Patel', priority: 'Low', status: 'Not Started' },
  ],
  highlights: [
    'Team velocity increased 18% compared to last sprint',
    'Zero critical bugs reported in production this week',
    'New intern onboarding completed successfully',
    'Successful load testing of payment service at 3x expected traffic',
    'Design system v2 components merged into main branch',
  ],
  message_count: 247,
  time_range: 'Feb 19 - Feb 26, 2025',
}

// ---- Helper: Parse Agent Response ----

function parseAgentResponse(result: AIAgentResponse): Record<string, any> {
  try {
    let data = result?.response?.result
    if (!data) {
      const msg = result?.response?.message
      if (typeof msg === 'string') {
        try { data = JSON.parse(msg) } catch { data = {} }
      } else {
        data = {}
      }
    }
    if (typeof data === 'string') {
      try { data = JSON.parse(data) } catch { return {} }
    }
    if (data && typeof data === 'object' && 'result' in data) {
      const nested = (data as Record<string, any>).result
      if (nested && typeof nested === 'object') {
        data = nested
      } else if (typeof nested === 'string') {
        try { data = JSON.parse(nested) } catch { /* keep data */ }
      }
    }
    if (data && typeof data === 'object' && 'response' in data) {
      const nested = (data as Record<string, any>).response
      if (nested && typeof nested === 'object') {
        data = nested
      }
    }
    return (data && typeof data === 'object') ? data as Record<string, any> : {}
  } catch {
    return {}
  }
}

// ---- Helper: Markdown Renderer ----

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">{part}</strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

// ---- Helper: Priority Badge ----

function PriorityBadge({ priority }: { priority: string }) {
  const p = (priority ?? '').toLowerCase()
  if (p === 'high') return <Badge className="bg-red-100 text-red-700 border-red-200 hover:bg-red-100 text-xs"><FaFlag className="mr-1 h-2.5 w-2.5" />High</Badge>
  if (p === 'medium') return <Badge className="bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-100 text-xs"><FaFlag className="mr-1 h-2.5 w-2.5" />Medium</Badge>
  if (p === 'low') return <Badge className="bg-green-100 text-green-700 border-green-200 hover:bg-green-100 text-xs"><FaFlag className="mr-1 h-2.5 w-2.5" />Low</Badge>
  return <Badge variant="outline" className="text-xs">{priority ?? 'N/A'}</Badge>
}

// ---- Helper: Status Badge ----

function StatusBadge({ status }: { status: string }) {
  const s = (status ?? '').toLowerCase()
  if (s === 'in progress') return <Badge className="bg-blue-100 text-blue-700 border-blue-200 hover:bg-blue-100 text-xs"><FaClock className="mr-1 h-2.5 w-2.5" />In Progress</Badge>
  if (s === 'completed' || s === 'done') return <Badge className="bg-green-100 text-green-700 border-green-200 hover:bg-green-100 text-xs"><FaCheckCircle className="mr-1 h-2.5 w-2.5" />Completed</Badge>
  if (s === 'not started') return <Badge className="bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-100 text-xs"><FaCircle className="mr-1 h-2.5 w-2.5" />Not Started</Badge>
  return <Badge variant="outline" className="text-xs">{status ?? 'Unknown'}</Badge>
}

// ---- Channel List Item ----

function ChannelListItem({
  channel,
  isActive,
  isSummarized,
  onClick,
}: {
  channel: SlackChannel
  isActive: boolean
  isSummarized: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'w-full text-left p-3.5 rounded-[0.875rem] transition-all duration-200 group border',
        isActive
          ? 'bg-white/75 backdrop-blur-[16px] border-border shadow-md'
          : 'bg-transparent border-transparent hover:bg-white/50 hover:border-border/50'
      )}
    >
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-2 min-w-0">
          {channel?.is_private ? (
            <FaLock className="h-3 w-3 text-muted-foreground flex-shrink-0" />
          ) : (
            <FaHashtag className="h-3 w-3 text-muted-foreground flex-shrink-0" />
          )}
          <span className="font-medium text-sm text-foreground truncate">{channel?.name ?? 'Unknown'}</span>
          {isSummarized && (
            <FaCheckCircle className="h-3 w-3 text-green-500 flex-shrink-0" />
          )}
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {channel?.is_private ? (
            <Badge className="bg-amber-50 text-amber-600 border-amber-200 hover:bg-amber-50 text-[10px] px-1.5 py-0">Private</Badge>
          ) : (
            <Badge className="bg-green-50 text-green-600 border-green-200 hover:bg-green-50 text-[10px] px-1.5 py-0">Public</Badge>
          )}
          <FaChevronRight className={cn('h-2.5 w-2.5 text-muted-foreground transition-opacity', isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100')} />
        </div>
      </div>
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <FaUsers className="h-2.5 w-2.5" />
          {channel?.num_members ?? 0}
        </span>
        {channel?.purpose && (
          <span className="truncate">{channel.purpose}</span>
        )}
      </div>
    </button>
  )
}

// ---- Channel List Skeleton ----

function ChannelListSkeleton() {
  return (
    <div className="space-y-3 p-4">
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="p-3.5 rounded-[0.875rem] border border-border/50">
          <div className="flex items-center gap-2 mb-2">
            <Skeleton className="h-3 w-3 rounded" />
            <Skeleton className="h-4 w-24" />
            <div className="ml-auto"><Skeleton className="h-4 w-12" /></div>
          </div>
          <div className="flex items-center gap-3">
            <Skeleton className="h-3 w-8" />
            <Skeleton className="h-3 w-40" />
          </div>
        </div>
      ))}
    </div>
  )
}

// ---- Summary Skeleton ----

function SummarySkeleton() {
  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center gap-3">
        <Skeleton className="h-8 w-8 rounded-full" />
        <div>
          <Skeleton className="h-6 w-48 mb-2" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
      <div className="flex gap-4">
        <Skeleton className="h-20 w-40 rounded-[0.875rem]" />
        <Skeleton className="h-20 w-40 rounded-[0.875rem]" />
      </div>
      <Skeleton className="h-4 w-32" />
      {[1, 2, 3].map((i) => (
        <div key={i} className="p-4 rounded-[0.875rem] border border-border/50">
          <Skeleton className="h-4 w-full mb-2" />
          <Skeleton className="h-3 w-3/4 mb-1" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  )
}

// ---- Summary Display Component ----

function SummaryDisplay({ summary }: { summary: ChannelSummary | null }) {
  if (!summary) return null

  const decisions = Array.isArray(summary?.key_decisions) ? summary.key_decisions : []
  const actions = Array.isArray(summary?.action_items) ? summary.action_items : []
  const highlights = Array.isArray(summary?.highlights) ? summary.highlights : []

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-[0.875rem] bg-primary/10 flex items-center justify-center">
            <FaHashtag className="h-4 w-4 text-primary" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-foreground">#{summary?.channel_name ?? 'Channel'}</h2>
            <p className="text-sm text-muted-foreground flex items-center gap-1.5">
              <FaCalendarAlt className="h-3 w-3" />
              {summary?.summary_date ?? 'N/A'}
            </p>
          </div>
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-2 gap-4">
        <Card className="bg-white/75 backdrop-blur-[16px] border-border shadow-sm rounded-[0.875rem]">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-9 w-9 rounded-full bg-blue-50 flex items-center justify-center">
              <FaComments className="h-4 w-4 text-blue-600" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{summary?.message_count ?? 0}</p>
              <p className="text-xs text-muted-foreground">Messages</p>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-white/75 backdrop-blur-[16px] border-border shadow-sm rounded-[0.875rem]">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-9 w-9 rounded-full bg-purple-50 flex items-center justify-center">
              <FaClock className="h-4 w-4 text-purple-600" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">{summary?.time_range ?? 'N/A'}</p>
              <p className="text-xs text-muted-foreground">Time Range</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="decisions" className="w-full">
        <TabsList className="w-full grid grid-cols-3 bg-muted/50 rounded-[0.875rem] p-1">
          <TabsTrigger value="decisions" className="rounded-[0.625rem] text-xs data-[state=active]:shadow-sm">
            <FaListUl className="mr-1.5 h-3 w-3" />Decisions ({decisions.length})
          </TabsTrigger>
          <TabsTrigger value="actions" className="rounded-[0.625rem] text-xs data-[state=active]:shadow-sm">
            <FaTasks className="mr-1.5 h-3 w-3" />Actions ({actions.length})
          </TabsTrigger>
          <TabsTrigger value="highlights" className="rounded-[0.625rem] text-xs data-[state=active]:shadow-sm">
            <FaStar className="mr-1.5 h-3 w-3" />Highlights ({highlights.length})
          </TabsTrigger>
        </TabsList>

        {/* Key Decisions */}
        <TabsContent value="decisions" className="mt-4 space-y-3">
          {decisions.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <FaListUl className="h-8 w-8 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No key decisions found</p>
            </div>
          ) : (
            decisions.map((d, i) => (
              <Card key={i} className="bg-white/75 backdrop-blur-[16px] border-border shadow-sm rounded-[0.875rem] overflow-hidden">
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <span className="text-xs font-bold text-primary">{i + 1}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-sm text-foreground mb-1">{d?.decision ?? 'Untitled decision'}</p>
                      {d?.context && (
                        <p className="text-xs text-muted-foreground mb-2">{d.context}</p>
                      )}
                      {d?.decided_by && (
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <FaUserCircle className="h-3 w-3" />
                          <span>{d.decided_by}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* Action Items */}
        <TabsContent value="actions" className="mt-4 space-y-3">
          {actions.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <FaTasks className="h-8 w-8 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No action items found</p>
            </div>
          ) : (
            actions.map((a, i) => (
              <Card key={i} className="bg-white/75 backdrop-blur-[16px] border-border shadow-sm rounded-[0.875rem] overflow-hidden">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <p className="font-medium text-sm text-foreground flex-1">{a?.task ?? 'Untitled task'}</p>
                    <PriorityBadge priority={a?.priority ?? ''} />
                  </div>
                  <div className="flex items-center gap-3 flex-wrap">
                    {a?.assignee && (
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <FaUserCircle className="h-3 w-3" />
                        {a.assignee}
                      </span>
                    )}
                    <StatusBadge status={a?.status ?? ''} />
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* Highlights */}
        <TabsContent value="highlights" className="mt-4 space-y-3">
          {highlights.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <FaStar className="h-8 w-8 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No highlights found</p>
            </div>
          ) : (
            highlights.map((h, i) => (
              <div key={i} className="flex items-start gap-3 p-3.5 rounded-[0.875rem] bg-white/75 backdrop-blur-[16px] border border-border shadow-sm">
                <div className="h-6 w-6 rounded-full bg-amber-50 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <FaStar className="h-3 w-3 text-amber-500" />
                </div>
                <p className="text-sm text-foreground">{typeof h === 'string' ? h : JSON.stringify(h)}</p>
              </div>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ---- Agent Status Panel ----

function AgentStatusPanel({ activeAgentId }: { activeAgentId: string | null }) {
  const agents = [
    { id: SLACK_CHANNEL_AGENT_ID, name: 'Slack Channel Agent', purpose: 'Fetches channel list from workspace' },
    { id: SUMMARY_COORDINATOR_ID, name: 'Summary Coordinator', purpose: 'Analyzes and summarizes channel conversations' },
  ]

  return (
    <Card className="bg-white/75 backdrop-blur-[16px] border-border shadow-sm rounded-[0.875rem]">
      <CardHeader className="pb-3 pt-4 px-4">
        <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Agent Status</CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-4 space-y-2">
        {agents.map((agent) => (
          <div key={agent.id} className="flex items-center gap-2.5 p-2 rounded-lg">
            <div className={cn('h-2 w-2 rounded-full flex-shrink-0', activeAgentId === agent.id ? 'bg-green-500 animate-pulse' : 'bg-slate-300')} />
            <div className="min-w-0">
              <p className="text-xs font-medium text-foreground truncate">{agent.name}</p>
              <p className="text-[10px] text-muted-foreground truncate">{agent.purpose}</p>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

// ---- ErrorBoundary ----

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ---- Main Page ----

export default function Page() {
  // State
  const [channels, setChannels] = useState<SlackChannel[]>([])
  const [selectedChannel, setSelectedChannel] = useState<SlackChannel | null>(null)
  const [channelsLoading, setChannelsLoading] = useState(false)
  const [channelsError, setChannelsError] = useState<string | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [summaryError, setSummaryError] = useState<string | null>(null)
  const [currentSummary, setCurrentSummary] = useState<ChannelSummary | null>(null)
  const [summaryHistory, setSummaryHistory] = useState<SummaryHistoryEntry[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [filterType, setFilterType] = useState<'all' | 'public' | 'private'>('all')
  const [sampleDataOn, setSampleDataOn] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)

  // Derived state
  const displayChannels = sampleDataOn && channels.length === 0 ? SAMPLE_CHANNELS : channels
  const displaySummary = sampleDataOn && !currentSummary ? SAMPLE_SUMMARY : currentSummary

  const filteredChannels = useMemo(() => {
    let filtered = displayChannels
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      filtered = filtered.filter((ch) => (ch?.name ?? '').toLowerCase().includes(q) || (ch?.purpose ?? '').toLowerCase().includes(q))
    }
    if (filterType === 'public') filtered = filtered.filter((ch) => !ch?.is_private)
    if (filterType === 'private') filtered = filtered.filter((ch) => ch?.is_private)
    return filtered
  }, [displayChannels, searchQuery, filterType])

  const summarizedChannelIds = useMemo(() => {
    return new Set(summaryHistory.map((e) => e.channelId))
  }, [summaryHistory])

  // ---- Fetch Channels ----
  const fetchChannels = useCallback(async () => {
    setChannelsLoading(true)
    setChannelsError(null)
    setActiveAgentId(SLACK_CHANNEL_AGENT_ID)
    try {
      const result = await callAIAgent('List all Slack channels in the workspace', SLACK_CHANNEL_AGENT_ID)
      setActiveAgentId(null)
      if (result?.success) {
        const parsed = parseAgentResponse(result)
        const channelList = Array.isArray(parsed?.channels) ? parsed.channels : []
        const mapped: SlackChannel[] = channelList.map((ch: any) => ({
          id: ch?.id ?? '',
          name: ch?.name ?? 'unknown',
          is_private: ch?.is_private ?? false,
          num_members: ch?.num_members ?? 0,
          purpose: ch?.purpose ?? '',
          topic: ch?.topic ?? '',
        }))
        setChannels(mapped)
        if (mapped.length === 0) {
          setChannelsError('No channels found. The agent returned an empty list.')
        }
      } else {
        setChannelsError(result?.error ?? 'Failed to fetch channels')
      }
    } catch (err) {
      setChannelsError(err instanceof Error ? err.message : 'Network error')
      setActiveAgentId(null)
    }
    setChannelsLoading(false)
  }, [])

  // ---- Summarize Channel ----
  const summarizeChannel = useCallback(async (channel: SlackChannel, forceRefresh?: boolean) => {
    if (!channel) return

    // Check cache
    if (!forceRefresh) {
      const cached = summaryHistory.find((e) => e.channelId === channel.id)
      if (cached) {
        setCurrentSummary(cached.summary)
        return
      }
    }

    setSummaryLoading(true)
    setSummaryError(null)
    setActiveAgentId(SUMMARY_COORDINATOR_ID)
    try {
      const message = `Summarize the conversation history for Slack channel #${channel.name} (channel ID: ${channel.id}). Fetch the recent messages and extract key decisions, action items, and highlights.`
      const result = await callAIAgent(message, SUMMARY_COORDINATOR_ID)
      setActiveAgentId(null)
      if (result?.success) {
        const parsed = parseAgentResponse(result)
        const summary: ChannelSummary = {
          channel_name: parsed?.channel_name ?? channel.name,
          summary_date: parsed?.summary_date ?? new Date().toISOString().slice(0, 10),
          key_decisions: Array.isArray(parsed?.key_decisions) ? parsed.key_decisions : [],
          action_items: Array.isArray(parsed?.action_items) ? parsed.action_items : [],
          highlights: Array.isArray(parsed?.highlights) ? parsed.highlights : [],
          message_count: parsed?.message_count ?? 0,
          time_range: parsed?.time_range ?? 'N/A',
        }
        setCurrentSummary(summary)
        setSummaryHistory((prev) => {
          const filtered = prev.filter((e) => e.channelId !== channel.id)
          return [...filtered, { channelId: channel.id, channelName: channel.name, summary, timestamp: Date.now() }]
        })
      } else {
        setSummaryError(result?.error ?? 'Failed to summarize channel')
      }
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : 'Network error')
      setActiveAgentId(null)
    }
    setSummaryLoading(false)
  }, [summaryHistory])

  // ---- Select Channel ----
  const handleSelectChannel = useCallback((channel: SlackChannel) => {
    setSelectedChannel(channel)
    setCurrentSummary(null)
    setSummaryError(null)
    setMobileOpen(false)
    // Auto-load cached summary if available
    const cached = summaryHistory.find((e) => e.channelId === channel.id)
    if (cached) {
      setCurrentSummary(cached.summary)
    }
  }, [summaryHistory])

  // ---- Sidebar Content (shared between desktop and mobile) ----
  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Search and Filter */}
      <div className="p-4 space-y-3">
        <div className="relative">
          <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Search channels..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9 text-sm bg-white/50 border-border rounded-[0.625rem]"
          />
        </div>
        <Select value={filterType} onValueChange={(v) => setFilterType(v as 'all' | 'public' | 'private')}>
          <SelectTrigger className="h-9 text-sm bg-white/50 border-border rounded-[0.625rem]">
            <SelectValue placeholder="Filter channels" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Channels</SelectItem>
            <SelectItem value="public">Public Only</SelectItem>
            <SelectItem value="private">Private Only</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Separator className="bg-border/50" />

      {/* Channel List */}
      <ScrollArea className="flex-1">
        {channelsLoading ? (
          <ChannelListSkeleton />
        ) : channelsError && displayChannels.length === 0 ? (
          <div className="p-6 text-center">
            <FaExclamationCircle className="h-8 w-8 text-destructive/40 mx-auto mb-3" />
            <p className="text-sm font-medium text-foreground mb-1">Error Loading Channels</p>
            <p className="text-xs text-muted-foreground mb-3">{channelsError}</p>
            <Button variant="outline" size="sm" onClick={fetchChannels} className="rounded-[0.625rem]">
              <FaSync className="mr-1.5 h-3 w-3" />Retry
            </Button>
          </div>
        ) : filteredChannels.length === 0 ? (
          <div className="p-6 text-center">
            <FaInbox className="h-8 w-8 text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-sm font-medium text-foreground mb-1">
              {displayChannels.length === 0 ? 'No Channels Loaded' : 'No Matching Channels'}
            </p>
            <p className="text-xs text-muted-foreground">
              {displayChannels.length === 0
                ? 'Click "Fetch Channels" to load your Slack workspace channels.'
                : 'Try adjusting your search or filter.'}
            </p>
          </div>
        ) : (
          <div className="p-3 space-y-1">
            {filteredChannels.map((ch) => (
              <ChannelListItem
                key={ch?.id ?? Math.random().toString()}
                channel={ch}
                isActive={selectedChannel?.id === ch?.id}
                isSummarized={summarizedChannelIds.has(ch?.id)}
                onClick={() => handleSelectChannel(ch)}
              />
            ))}
          </div>
        )}
      </ScrollArea>

      {/* Channel Count */}
      {displayChannels.length > 0 && (
        <div className="p-3 border-t border-border/50">
          <p className="text-[10px] text-muted-foreground text-center">
            {filteredChannels.length} of {displayChannels.length} channels
            {summarizedChannelIds.size > 0 && ` | ${summarizedChannelIds.size} summarized`}
          </p>
        </div>
      )}

      {/* Agent Status */}
      <div className="p-3 border-t border-border/50">
        <AgentStatusPanel activeAgentId={activeAgentId} />
      </div>
    </div>
  )

  return (
    <ErrorBoundary>
      <TooltipProvider>
        <div className="min-h-screen bg-gradient-to-br from-[hsl(210,20%,97%)] via-[hsl(220,25%,95%)] to-[hsl(200,20%,96%)] text-foreground">
          {/* Header */}
          <header className="sticky top-0 z-40 bg-white/75 backdrop-blur-[16px] border-b border-border shadow-sm">
            <div className="flex items-center justify-between px-4 md:px-6 h-14">
              <div className="flex items-center gap-3">
                {/* Mobile hamburger */}
                <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                  <SheetTrigger asChild>
                    <Button variant="ghost" size="sm" className="md:hidden h-8 w-8 p-0">
                      <FaBars className="h-4 w-4" />
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="left" className="p-0 w-80 bg-[hsl(210,40%,97%)]">
                    <div className="h-full pt-10">
                      {sidebarContent}
                    </div>
                  </SheetContent>
                </Sheet>
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-[0.625rem] bg-primary flex items-center justify-center">
                    <FaSlack className="h-4 w-4 text-primary-foreground" />
                  </div>
                  <div>
                    <h1 className="text-sm font-semibold text-foreground leading-tight">Slack Channel Summarizer</h1>
                    <p className="text-[10px] text-muted-foreground leading-tight">AI-powered conversation insights</p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {/* Sample Data Toggle */}
                <div className="flex items-center gap-2">
                  <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground hidden sm:inline">Sample Data</Label>
                  <Switch
                    id="sample-toggle"
                    checked={sampleDataOn}
                    onCheckedChange={setSampleDataOn}
                  />
                </div>

                <Separator orientation="vertical" className="h-6 bg-border" />

                {/* Fetch Channels Button */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      onClick={fetchChannels}
                      disabled={channelsLoading}
                      size="sm"
                      className="rounded-[0.625rem] h-8 text-xs gap-1.5"
                    >
                      {channelsLoading ? (
                        <FaSync className="h-3 w-3 animate-spin" />
                      ) : (
                        <FaSync className="h-3 w-3" />
                      )}
                      <span className="hidden sm:inline">Fetch Channels</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>Load channels from your Slack workspace</p>
                  </TooltipContent>
                </Tooltip>
              </div>
            </div>
          </header>

          {/* Main Content */}
          <div className="flex h-[calc(100vh-3.5rem)]">
            {/* Left Sidebar - Desktop */}
            <aside className="hidden md:flex w-[340px] flex-shrink-0 border-r border-border/50 bg-[hsl(210,40%,97%)]/80 backdrop-blur-[8px] flex-col">
              {sidebarContent}
            </aside>

            {/* Right Panel */}
            <main className="flex-1 overflow-y-auto">
              <ScrollArea className="h-full">
                <div className="max-w-3xl mx-auto p-6">
                  {summaryLoading ? (
                    <div>
                      <div className="flex items-center gap-3 mb-6">
                        <div className="h-10 w-10 rounded-[0.875rem] bg-primary/10 flex items-center justify-center">
                          <FaSync className="h-4 w-4 text-primary animate-spin" />
                        </div>
                        <div>
                          <h2 className="text-lg font-semibold text-foreground">Analyzing Conversations...</h2>
                          <p className="text-sm text-muted-foreground">Fetching and summarizing #{selectedChannel?.name ?? 'channel'}</p>
                        </div>
                      </div>
                      <SummarySkeleton />
                    </div>
                  ) : summaryError ? (
                    <Card className="bg-white/75 backdrop-blur-[16px] border-border shadow-md rounded-[0.875rem]">
                      <CardContent className="p-8 text-center">
                        <div className="h-14 w-14 rounded-full bg-destructive/10 flex items-center justify-center mx-auto mb-4">
                          <FaExclamationCircle className="h-6 w-6 text-destructive" />
                        </div>
                        <h3 className="text-base font-semibold text-foreground mb-2">Summarization Failed</h3>
                        <p className="text-sm text-muted-foreground mb-4 max-w-sm mx-auto">{summaryError}</p>
                        <Button
                          onClick={() => selectedChannel && summarizeChannel(selectedChannel, true)}
                          className="rounded-[0.625rem] gap-1.5"
                        >
                          <FaRedo className="h-3 w-3" />Retry
                        </Button>
                      </CardContent>
                    </Card>
                  ) : displaySummary ? (
                    <div>
                      {/* Re-summarize button when viewing cached or sample data */}
                      {selectedChannel && (
                        <div className="flex justify-end mb-4">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => summarizeChannel(selectedChannel, true)}
                            disabled={summaryLoading}
                            className="rounded-[0.625rem] text-xs gap-1.5"
                          >
                            <FaRedo className="h-3 w-3" />Re-summarize
                          </Button>
                        </div>
                      )}
                      <SummaryDisplay summary={displaySummary} />
                    </div>
                  ) : selectedChannel ? (
                    <Card className="bg-white/75 backdrop-blur-[16px] border-border shadow-md rounded-[0.875rem]">
                      <CardContent className="p-8">
                        <div className="text-center mb-6">
                          <div className="h-14 w-14 rounded-[0.875rem] bg-primary/10 flex items-center justify-center mx-auto mb-4">
                            <FaHashtag className="h-6 w-6 text-primary" />
                          </div>
                          <h3 className="text-lg font-semibold text-foreground">#{selectedChannel?.name ?? 'Channel'}</h3>
                          {selectedChannel?.purpose && (
                            <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">{selectedChannel.purpose}</p>
                          )}
                        </div>

                        <div className="flex items-center justify-center gap-4 mb-6 text-sm text-muted-foreground">
                          <span className="flex items-center gap-1.5">
                            <FaUsers className="h-3.5 w-3.5" />
                            {selectedChannel?.num_members ?? 0} members
                          </span>
                          <span className="flex items-center gap-1.5">
                            {selectedChannel?.is_private ? <FaLock className="h-3.5 w-3.5" /> : <FaHashtag className="h-3.5 w-3.5" />}
                            {selectedChannel?.is_private ? 'Private' : 'Public'}
                          </span>
                          {selectedChannel?.topic && (
                            <span className="flex items-center gap-1.5">
                              <FaInfoCircle className="h-3.5 w-3.5" />
                              {selectedChannel.topic}
                            </span>
                          )}
                        </div>

                        <div className="flex justify-center">
                          <Button
                            onClick={() => summarizeChannel(selectedChannel)}
                            className="rounded-[0.625rem] gap-2 px-6"
                          >
                            <FaComments className="h-4 w-4" />
                            Summarize Channel
                            <FaArrowRight className="h-3 w-3" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ) : (
                    /* Empty state - no channel selected */
                    <div className="flex items-center justify-center h-[calc(100vh-8rem)]">
                      <div className="text-center max-w-sm">
                        <div className="h-20 w-20 rounded-[1.25rem] bg-muted/50 flex items-center justify-center mx-auto mb-6">
                          <FaSlack className="h-8 w-8 text-muted-foreground/40" />
                        </div>
                        <h3 className="text-lg font-semibold text-foreground mb-2">Select a Channel to Summarize</h3>
                        <p className="text-sm text-muted-foreground mb-6">
                          Choose a channel from the sidebar to get an AI-powered summary of key decisions, action items, and highlights from recent conversations.
                        </p>
                        {displayChannels.length === 0 && (
                          <Button onClick={fetchChannels} disabled={channelsLoading} className="rounded-[0.625rem] gap-2">
                            {channelsLoading ? <FaSync className="h-3 w-3 animate-spin" /> : <FaSync className="h-3 w-3" />}
                            Fetch Channels to Get Started
                          </Button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Summary History */}
                  {summaryHistory.length > 0 && !summaryLoading && (
                    <div className="mt-8">
                      <Separator className="mb-6 bg-border/50" />
                      <div className="flex items-center gap-2 mb-4">
                        <FaHistory className="h-3.5 w-3.5 text-muted-foreground" />
                        <h3 className="text-sm font-medium text-muted-foreground">Summary History</h3>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {summaryHistory.map((entry) => (
                          <button
                            key={entry.channelId}
                            onClick={() => {
                              const ch = displayChannels.find((c) => c.id === entry.channelId)
                              if (ch) handleSelectChannel(ch)
                            }}
                            className={cn(
                              'text-left p-4 rounded-[0.875rem] border transition-all duration-200',
                              selectedChannel?.id === entry.channelId
                                ? 'bg-white/75 border-primary/20 shadow-md'
                                : 'bg-white/50 border-border hover:bg-white/75 hover:shadow-sm'
                            )}
                          >
                            <div className="flex items-center gap-2 mb-1">
                              <FaCheckCircle className="h-3 w-3 text-green-500" />
                              <span className="text-sm font-medium text-foreground">#{entry.channelName}</span>
                            </div>
                            <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
                              <span>{entry.summary?.message_count ?? 0} messages</span>
                              <span>{entry.summary?.time_range ?? ''}</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </ScrollArea>
            </main>
          </div>
        </div>
      </TooltipProvider>
    </ErrorBoundary>
  )
}
