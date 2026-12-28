import { Suspense, useCallback, useState, useEffect, useRef } from 'react'
import { useAgent } from 'agents/react'
import { useAgentChat } from '@cloudflare/ai-chat/react'
import { getToolName, isToolUIPart, type UIMessage } from 'ai'
import type { MCPServersState } from 'agents'
import type { DooAgent } from './server'
import {
  Badge,
  Button,
  InputArea,
  PoweredByCloudflare,
  Surface,
  Switch,
  Text,
} from '@cloudflare/kumo'
import { Toasty, useKumoToastManager } from '@cloudflare/kumo/components/toast'
import { Streamdown } from 'streamdown'
import { code } from '@streamdown/code'
import {
  PaperPlaneRightIcon,
  StopIcon,
  TrashIcon,
  ChatCircleDotsIcon,
  MoonIcon,
  SunIcon,
  CheckCircleIcon,
  XCircleIcon,
  BrainIcon,
  CaretDownIcon,
  BugIcon,
  PlugsConnectedIcon,
  PlusIcon,
  SignInIcon,
  XIcon,
  WrenchIcon,
  PaperclipIcon,
  ImageIcon,
  TerminalWindowIcon,
  CircleNotchIcon,
  ShieldWarningIcon,
  ShieldCheckIcon,
  ArrowUpRightIcon,
  SparkleIcon,
  BracketsSquareIcon,
  FlowArrowIcon,
  PlugsIcon,
} from '@phosphor-icons/react'

// ── Attachment helpers ────────────────────────────────────────────────

interface Attachment {
  id: string
  file: File
  preview: string
  mediaType: string
}

function createAttachment(file: File): Attachment {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    file,
    preview: URL.createObjectURL(file),
    mediaType: file.type || 'application/octet-stream',
  }
}

function fileToDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

// ── Brand marks ───────────────────────────────────────────────────────

function DooMark({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <div
      className={`logo-mark grid shrink-0 place-items-center ${className}`}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.3) }}
      aria-hidden="true"
    >
      <TerminalWindowIcon size={Math.round(size * 0.5)} weight="bold" />
    </div>
  )
}

// ── Small components ──────────────────────────────────────────────────

function ThemeToggle() {
  const [dark, setDark] = useState(
    () => document.documentElement.getAttribute('data-mode') === 'dark'
  )

  const toggle = useCallback(() => {
    const next = !dark
    setDark(next)
    const mode = next ? 'dark' : 'light'
    document.documentElement.setAttribute('data-mode', mode)
    document.documentElement.style.colorScheme = mode
    localStorage.setItem('theme', mode)
  }, [dark])

  return (
    <Button
      variant="secondary"
      shape="square"
      size="sm"
      icon={dark ? <SunIcon size={15} /> : <MoonIcon size={15} />}
      onClick={toggle}
      aria-label="Toggle theme"
      title="Toggle light / dark theme"
    />
  )
}

// ── Tool rendering ────────────────────────────────────────────────────

function ToolIO({
  label,
  value,
  defaultOpen = false,
}: {
  label: string
  value: unknown
  defaultOpen?: boolean
}) {
  if (value === undefined || value === null) return null
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
  if (!text) return null
  return (
    <details className="group/io border-kumo-line border-t" open={defaultOpen}>
      <summary className="text-kumo-inactive hover:text-kumo-subtle hover:bg-kumo-tint/60 flex cursor-pointer items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-semibold tracking-wide uppercase transition-colors select-none">
        <CaretDownIcon
          size={11}
          className="shrink-0 transition-transform duration-200 group-open/io:rotate-90"
        />
        {label}
      </summary>
      <pre className="bg-kumo-tint/50 text-kumo-subtle max-h-56 overflow-auto px-3.5 py-2.5 font-mono text-xs leading-relaxed whitespace-pre-wrap">
        {text}
      </pre>
    </details>
  )
}

function ToolPartView({
  part,
  addToolApprovalResponse,
}: {
  part: UIMessage['parts'][number]
  addToolApprovalResponse: (response: { id: string; approved: boolean }) => void
}) {
  if (!isToolUIPart(part)) return null
  const toolName = getToolName(part)

  // Needs approval
  if ('approval' in part && part.state === 'approval-requested') {
    const approvalId = (part.approval as { id?: string })?.id
    return (
      <div className="animate-rise border-kumo-warning/50 bg-kumo-elevated overflow-hidden rounded-xl border">
        <div className="flex items-center gap-2.5 px-3.5 py-3">
          <span className="bg-kumo-warning-tint text-kumo-warning grid size-7 shrink-0 place-items-center rounded-lg">
            <ShieldWarningIcon size={15} weight="bold" />
          </span>
          <div className="min-w-0">
            <Text size="sm" bold>
              Approval required
            </Text>
            <Text size="xs" variant="secondary">
              <span className="font-mono">{toolName}</span> wants to run — review it before
              approving
            </Text>
          </div>
        </div>
        {part.input != null && (
          <pre className="border-kumo-line bg-kumo-base text-kumo-subtle mx-3.5 mb-3 max-h-40 overflow-auto rounded-lg border px-3 py-2.5 font-mono text-xs">
            {JSON.stringify(part.input, null, 2)}
          </pre>
        )}
        <div className="border-kumo-line bg-kumo-tint/50 flex gap-2 border-t px-3.5 py-2.5">
          <Button
            variant="primary"
            size="sm"
            icon={<CheckCircleIcon size={14} weight="bold" />}
            onClick={() => {
              if (approvalId) {
                addToolApprovalResponse({ id: approvalId, approved: true })
              }
            }}
          >
            Approve
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={<XCircleIcon size={14} weight="bold" />}
            onClick={() => {
              if (approvalId) {
                addToolApprovalResponse({ id: approvalId, approved: false })
              }
            }}
          >
            Reject
          </Button>
        </div>
      </div>
    )
  }

  const isError = part.state === 'output-error'
  // Rejected / denied
  const isDenied =
    part.state === 'output-denied' ||
    ('approval' in part && (part.approval as { approved?: boolean })?.approved === false)
  // Executing
  const isRunning = part.state === 'input-available' || part.state === 'input-streaming'
  // Completed
  const isDone = part.state === 'output-available'

  const stateChip = isError
    ? 'bg-kumo-danger-tint text-kumo-danger'
    : isDenied
      ? 'bg-kumo-tint text-kumo-inactive'
      : isRunning
        ? 'bg-kumo-info-tint text-kumo-info'
        : 'bg-kumo-success-tint text-kumo-success'

  return (
    <div
      className={`animate-rise border-kumo-line bg-kumo-base overflow-hidden rounded-xl border transition-colors ${
        isError ? 'border-kumo-danger/40' : 'hover:border-kumo-accent/30'
      } ${isRunning ? 'tool-running' : ''}`}
    >
      <div className="flex items-center gap-2.5 px-3.5 py-2.5">
        <span className={`grid size-6 shrink-0 place-items-center rounded-md ${stateChip}`}>
          {isError || isDenied ? (
            <XCircleIcon size={13} weight="bold" />
          ) : isRunning ? (
            <CircleNotchIcon size={13} className="animate-spin" />
          ) : (
            <CheckCircleIcon size={13} weight="bold" />
          )}
        </span>
        <span className="text-kumo-default truncate font-mono text-xs font-semibold">
          {toolName}
        </span>
        {isRunning && <span className="text-kumo-inactive text-[11px]">running…</span>}
        {isDone && <Badge variant="secondary">completed</Badge>}
        {isError && <Badge variant="error">failed</Badge>}
        {isDenied && !isError && <Badge variant="secondary">rejected</Badge>}
      </div>

      {isRunning && <ToolIO label="Input" value={part.input} defaultOpen />}

      {isDone && (
        <>
          <ToolIO label="Input" value={part.input} />
          <ToolIO label="Output" value={part.output} />
        </>
      )}

      {isError && (
        <div className="border-kumo-line border-t px-3.5 py-2.5">
          <pre className="text-kumo-danger max-h-40 overflow-auto font-mono text-xs whitespace-pre-wrap">
            {part.errorText || 'Tool call failed'}
          </pre>
        </div>
      )}
    </div>
  )
}

// ── Reasoning ─────────────────────────────────────────────────────────

function ReasoningPartView({
  part,
  isActiveStream,
}: {
  part: UIMessage['parts'][number] & { type: 'reasoning'; text: string }
  isActiveStream: boolean
}) {
  if (!part.text.trim()) return null
  const isDone = part.state === 'done' || !isActiveStream
  return (
    <details
      className="group animate-rise border-kumo-line bg-kumo-elevated/70 overflow-hidden rounded-xl border"
      open={!isDone}
    >
      <summary className="hover:bg-kumo-tint/60 flex cursor-pointer items-center gap-2.5 px-3.5 py-2.5 transition-colors select-none">
        <span className="bg-kumo-info-tint text-kumo-info grid size-6 shrink-0 place-items-center rounded-md">
          <BrainIcon size={13} weight="bold" />
        </span>
        <Text size="xs" bold>
          Reasoning
        </Text>
        {isDone ? (
          <span className="text-kumo-inactive text-[11px]">completed</span>
        ) : (
          <span className="thinking-shimmer text-[11px] font-medium">thinking…</span>
        )}
        <CaretDownIcon
          size={13}
          className="text-kumo-inactive ml-auto shrink-0 transition-transform duration-200 group-open:rotate-180"
        />
      </summary>
      <pre className="border-kumo-line text-kumo-subtle max-h-56 overflow-auto border-t px-3.5 py-2.5 font-mono text-xs leading-relaxed whitespace-pre-wrap">
        {part.text}
      </pre>
    </details>
  )
}

// ── Hero / empty state ────────────────────────────────────────────────

const STARTER_PROMPTS = [
  {
    icon: ChatCircleDotsIcon,
    label: 'Overview',
    prompt: 'What is Doo?',
  },
  {
    icon: BracketsSquareIcon,
    label: 'Functions',
    prompt: 'How do I declare a function in Doo?',
  },
  {
    icon: FlowArrowIcon,
    label: 'Control flow',
    prompt: "Show me Doo's control flow syntax",
  },
  {
    icon: PlugsIcon,
    label: 'FFI & externs',
    prompt: 'How does FFI work in Doo?',
  },
] as const

const CAPABILITIES = [
  { icon: SparkleIcon, label: 'Docs-grounded answers' },
  { icon: WrenchIcon, label: 'Tool calling' },
  { icon: ShieldCheckIcon, label: 'Approval gates' },
] as const

// ── Main chat ─────────────────────────────────────────────────────────

function Chat() {
  const [connected, setConnected] = useState(false)
  const [input, setInput] = useState('')
  const [showDebug, setShowDebug] = useState(false)
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const toasts = useKumoToastManager()
  const [mcpState, setMcpState] = useState<MCPServersState>({
    prompts: [],
    resources: [],
    servers: {},
    tools: [],
  })
  const [showMcpPanel, setShowMcpPanel] = useState(false)
  const [mcpName, setMcpName] = useState('')
  const [mcpUrl, setMcpUrl] = useState('')
  const [isAddingServer, setIsAddingServer] = useState(false)
  const mcpPanelRef = useRef<HTMLDivElement>(null)

  const agent = useAgent<DooAgent>({
    agent: 'DooAgent',
    onOpen: useCallback(() => setConnected(true), []),
    onClose: useCallback(() => setConnected(false), []),
    onError: useCallback((error: Event) => console.error('WebSocket error:', error), []),
    onMcpUpdate: useCallback((state: MCPServersState) => {
      setMcpState(state)
    }, []),
    onMessage: useCallback(
      (message: MessageEvent) => {
        try {
          const data = JSON.parse(String(message.data))
          if (data.type === 'scheduled-task') {
            toasts.add({
              title: 'Scheduled task completed',
              description: data.description,
              timeout: 0,
            })
          }
        } catch {
          // Not JSON or not our event
        }
      },
      [toasts]
    ),
  })

  // Close MCP panel when clicking outside
  useEffect(() => {
    if (!showMcpPanel) return
    function handleClickOutside(e: MouseEvent) {
      if (mcpPanelRef.current && !mcpPanelRef.current.contains(e.target as Node)) {
        setShowMcpPanel(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showMcpPanel])

  const handleAddServer = async () => {
    if (!mcpName.trim() || !mcpUrl.trim()) return
    setIsAddingServer(true)
    try {
      await agent.stub.addServer(mcpName.trim(), mcpUrl.trim())
      setMcpName('')
      setMcpUrl('')
    } catch (e) {
      console.error('Failed to add MCP server:', e)
    } finally {
      setIsAddingServer(false)
    }
  }

  const handleRemoveServer = async (serverId: string) => {
    try {
      await agent.stub.removeServer(serverId)
    } catch (e) {
      console.error('Failed to remove MCP server:', e)
    }
  }

  const serverEntries = Object.entries(mcpState.servers)
  const mcpToolCount = mcpState.tools.length

  const { messages, sendMessage, clearHistory, addToolApprovalResponse, stop, status, error } =
    useAgentChat({
      agent,
      experimental_throttle: 100,
    })

  const isStreaming = status === 'streaming' || status === 'submitted'

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Re-focus the input after streaming ends
  useEffect(() => {
    if (!isStreaming && textareaRef.current) {
      textareaRef.current.focus()
    }
  }, [isStreaming])

  const addFiles = useCallback((files: FileList | File[]) => {
    const images = Array.from(files).filter((f) => f.type.startsWith('image/'))
    if (images.length === 0) return
    setAttachments((prev) => [...prev, ...images.map(createAttachment)])
  }, [])

  const removeAttachment = useCallback((id: string) => {
    setAttachments((prev) => {
      const att = prev.find((a) => a.id === id)
      if (att) URL.revokeObjectURL(att.preview)
      return prev.filter((a) => a.id !== id)
    })
  }, [])

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.dataTransfer.types.includes('Files')) setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.currentTarget === e.target) setIsDragging(false)
  }, [])

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      e.stopPropagation()
      setIsDragging(false)
      if (e.dataTransfer.files.length > 0) addFiles(e.dataTransfer.files)
    },
    [addFiles]
  )

  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      const items = e.clipboardData?.items
      if (!items) return
      const files: File[] = []
      for (const item of items) {
        if (item.kind === 'file') {
          const file = item.getAsFile()
          if (file) files.push(file)
        }
      }
      if (files.length > 0) {
        e.preventDefault()
        addFiles(files)
      }
    },
    [addFiles]
  )

  const send = useCallback(async () => {
    const text = input.trim()
    if ((!text && attachments.length === 0) || isStreaming) return
    setInput('')

    const parts: Array<
      { type: 'text'; text: string } | { type: 'file'; mediaType: string; url: string }
    > = []
    if (text) parts.push({ type: 'text', text })

    for (const att of attachments) {
      const dataUri = await fileToDataUri(att.file)
      parts.push({ type: 'file', mediaType: att.mediaType, url: dataUri })
    }

    for (const att of attachments) URL.revokeObjectURL(att.preview)
    setAttachments([])

    sendMessage({ role: 'user', parts })
    if (textareaRef.current) textareaRef.current.style.height = 'auto'
  }, [input, attachments, isStreaming, sendMessage])

  return (
    <div
      className="app-glow bg-kumo-canvas relative flex h-screen flex-col"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {isDragging && (
        <div className="bg-kumo-canvas/75 border-kumo-accent/60 pointer-events-none absolute inset-0 z-50 m-2 flex items-center justify-center rounded-2xl border-2 border-dashed backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3">
            <span className="bg-kumo-accent/10 text-kumo-accent grid size-14 place-items-center rounded-2xl">
              <ImageIcon size={26} weight="bold" />
            </span>
            <div className="text-center">
              <Text variant="heading3" as="span">
                Drop images to attach
              </Text>
              <Text size="xs" variant="secondary">
                Pasted screenshots work too
              </Text>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="border-kumo-line bg-kumo-canvas/80 sticky top-0 z-40 border-b backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <DooMark size={32} />
            <div className="min-w-0 leading-tight">
              <h1 className="text-kumo-default truncate text-[15px] font-semibold tracking-tight">
                Doo Agent
              </h1>
              <p className="text-kumo-subtle hidden text-[11px] sm:block">
                Doo programming language assistant
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 sm:gap-1.5">
            <div
              className={`flex items-center gap-2 rounded-full border px-2 py-1 text-xs font-medium sm:px-2.5 ${
                connected
                  ? 'border-kumo-success/25 bg-kumo-success-tint text-kumo-success'
                  : 'border-kumo-danger/25 bg-kumo-danger-tint text-kumo-danger'
              }`}
              title={connected ? 'Connected to the agent' : 'Disconnected from the agent'}
            >
              <span
                className={`status-dot size-1.5 rounded-full ${
                  connected
                    ? 'bg-kumo-success text-kumo-success'
                    : 'bg-kumo-danger text-kumo-danger'
                }`}
              />
              <span className="hidden sm:inline">{connected ? 'Connected' : 'Offline'}</span>
            </div>
            <div
              className="flex items-center gap-1.5 px-1"
              title="Debug mode — show raw message JSON"
            >
              <BugIcon size={14} className="text-kumo-subtle" />
              <Switch
                checked={showDebug}
                onCheckedChange={setShowDebug}
                size="sm"
                aria-label="Toggle debug mode"
              />
            </div>
            <ThemeToggle />
            <div className="relative" ref={mcpPanelRef}>
              <Button
                variant="secondary"
                size="sm"
                icon={<PlugsConnectedIcon size={15} />}
                onClick={() => setShowMcpPanel(!showMcpPanel)}
                aria-label="Manage MCP servers"
              >
                <span className="hidden sm:inline">MCP</span>
                {mcpToolCount > 0 && (
                  <Badge variant="primary" className="ml-1 gap-0.5 px-1.5">
                    <WrenchIcon size={10} weight="bold" />
                    {mcpToolCount}
                  </Badge>
                )}
              </Button>

              {/* MCP Dropdown Panel */}
              {showMcpPanel && (
                <div className="animate-pop absolute top-full right-0 z-50 mt-2 w-[calc(100vw-2rem)] sm:w-96">
                  <Surface className="ring-kumo-line space-y-4 rounded-xl p-4 shadow-xl ring">
                    {/* Panel Header */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="bg-kumo-accent/10 text-kumo-accent grid size-7 place-items-center rounded-lg">
                          <PlugsConnectedIcon size={15} weight="bold" />
                        </span>
                        <Text size="sm" bold>
                          MCP Servers
                        </Text>
                        {serverEntries.length > 0 && (
                          <Badge variant="secondary">{serverEntries.length}</Badge>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        shape="square"
                        aria-label="Close MCP panel"
                        icon={<XIcon size={14} />}
                        onClick={() => setShowMcpPanel(false)}
                      />
                    </div>

                    {/* Add Server Form */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        handleAddServer()
                      }}
                      className="space-y-2"
                    >
                      <input
                        type="text"
                        value={mcpName}
                        onChange={(e) => setMcpName(e.target.value)}
                        aria-label="MCP server name"
                        placeholder="Server name"
                        className="border-kumo-line bg-kumo-base text-kumo-default placeholder:text-kumo-inactive focus:border-kumo-accent/50 w-full rounded-lg border px-3 py-2 text-sm transition-colors focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={mcpUrl}
                          onChange={(e) => setMcpUrl(e.target.value)}
                          aria-label="MCP server URL"
                          placeholder="https://mcp.example.com"
                          className="border-kumo-line bg-kumo-base text-kumo-default placeholder:text-kumo-inactive focus:border-kumo-accent/50 min-w-0 flex-1 rounded-lg border px-3 py-2 font-mono text-xs transition-colors focus:outline-none"
                        />
                        <Button
                          type="submit"
                          variant="primary"
                          size="sm"
                          icon={<PlusIcon size={14} weight="bold" />}
                          disabled={isAddingServer || !mcpName.trim() || !mcpUrl.trim()}
                        >
                          {isAddingServer ? '…' : 'Add'}
                        </Button>
                      </div>
                    </form>

                    {/* Server List */}
                    {serverEntries.length > 0 && (
                      <div className="max-h-60 space-y-2 overflow-y-auto">
                        {serverEntries.map(([id, server]) => (
                          <div
                            key={id}
                            className="border-kumo-line bg-kumo-base hover:border-kumo-accent/30 flex items-start justify-between rounded-lg border p-2.5 transition-colors"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-kumo-default truncate text-sm font-medium">
                                  {server.name}
                                </span>
                                <ServerStateBadge state={server.state} />
                              </div>
                              <span className="text-kumo-inactive mt-0.5 block truncate font-mono text-xs">
                                {server.server_url}
                              </span>
                              {server.state === 'failed' && server.error && (
                                <span className="text-kumo-danger mt-0.5 block text-xs">
                                  {server.error}
                                </span>
                              )}
                            </div>
                            <div className="ml-2 flex shrink-0 items-center gap-1">
                              {server.state === 'authenticating' && server.auth_url && (
                                <Button
                                  variant="primary"
                                  size="xs"
                                  icon={<SignInIcon size={12} />}
                                  onClick={() =>
                                    window.open(
                                      server.auth_url as string,
                                      'oauth',
                                      'width=600,height=800'
                                    )
                                  }
                                >
                                  Auth
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="xs"
                                shape="square"
                                aria-label="Remove server"
                                icon={<TrashIcon size={12} />}
                                onClick={() => handleRemoveServer(id)}
                                className="text-kumo-inactive hover:text-kumo-danger"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Tool Summary */}
                    {mcpToolCount > 0 && (
                      <div className="border-kumo-line border-t pt-2.5">
                        <div className="flex items-center gap-2">
                          <WrenchIcon size={14} className="text-kumo-subtle shrink-0" />
                          <span className="text-kumo-subtle text-xs">
                            {mcpToolCount} tool
                            {mcpToolCount !== 1 ? 's' : ''} available from MCP servers
                          </span>
                        </div>
                      </div>
                    )}
                  </Surface>
                </div>
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              shape="square"
              aria-label="Clear conversation"
              title="Clear conversation"
              icon={<TrashIcon size={15} />}
              onClick={clearHistory}
              className="text-kumo-subtle hover:text-kumo-danger"
            />
          </div>
        </div>
      </header>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center px-4 pt-6 pb-16 sm:px-6">
            <DooMark size={56} className="shadow-lg" />
            <h2 className="text-kumo-default mt-6 text-center text-2xl font-semibold tracking-tight text-balance sm:text-[28px]">
              Ask anything about <span className="text-gradient-brand">Doo</span>
            </h2>
            <p className="text-kumo-subtle mt-2.5 max-w-md text-center text-sm leading-relaxed text-balance">
              A docs-grounded assistant for the Doo programming language — syntax, types, FFI, web
              framework, and tooling.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-1.5">
              {CAPABILITIES.map(({ icon: Icon, label }) => (
                <span
                  key={label}
                  className="border-kumo-line bg-kumo-elevated text-kumo-subtle inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium"
                >
                  <Icon size={11} weight="bold" className="text-kumo-accent" />
                  {label}
                </span>
              ))}
            </div>
            <div className="mt-9 grid w-full max-w-2xl grid-cols-1 gap-2.5 sm:grid-cols-2">
              {STARTER_PROMPTS.map(({ icon: Icon, label, prompt }) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={isStreaming}
                  onClick={() => {
                    sendMessage({
                      role: 'user',
                      parts: [{ type: 'text', text: prompt }],
                    })
                  }}
                  className="group border-kumo-line bg-kumo-base hover:border-kumo-accent/40 flex items-center gap-3.5 rounded-xl border px-4 py-3.5 text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="bg-kumo-tint group-hover:bg-kumo-accent/10 group-hover:text-kumo-accent text-kumo-subtle grid size-9 shrink-0 place-items-center rounded-lg transition-colors">
                    <Icon size={17} weight="bold" />
                  </span>
                  <span className="min-w-0">
                    <span className="text-kumo-default block text-sm font-medium">{label}</span>
                    <span className="text-kumo-subtle mt-0.5 block truncate text-xs">{prompt}</span>
                  </span>
                  <ArrowUpRightIcon
                    size={15}
                    className="text-kumo-accent ml-auto shrink-0 -translate-x-1 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100"
                  />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6">
            {messages.map((message: UIMessage, index: number) => {
              const isUser = message.role === 'user'
              const isLastAssistant = message.role === 'assistant' && index === messages.length - 1

              return (
                <div key={message.id} className="animate-rise space-y-2">
                  {showDebug && (
                    <pre className="bg-kumo-control border-kumo-line text-kumo-subtle max-h-64 overflow-auto rounded-lg border p-3 text-[11px] leading-relaxed break-all">
                      {JSON.stringify(message, null, 2)}
                    </pre>
                  )}

                  {isUser ? (
                    <div className="flex justify-end">
                      <div className="flex max-w-[85%] flex-col items-end gap-2">
                        {message.parts.map((part, i) => {
                          const key = `${message.id}-${i}`

                          if (part.type === 'file' && part.mediaType.startsWith('image/')) {
                            return (
                              <img
                                key={key}
                                src={part.url}
                                alt="Attachment"
                                className="border-kumo-line max-h-64 rounded-2xl border object-cover shadow-sm"
                              />
                            )
                          }

                          if (part.type === 'text' && part.text) {
                            return (
                              <div
                                key={key}
                                className="bg-kumo-contrast text-kumo-inverse max-w-full rounded-2xl rounded-br-md px-4 py-2.5 text-[15px] leading-relaxed shadow-sm"
                              >
                                {part.text}
                              </div>
                            )
                          }

                          return null
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-3">
                      <DooMark size={28} className="mt-0.5" />
                      <div className="min-w-0 flex-1 space-y-2.5">
                        {message.parts.map((part, i) => {
                          const key = `${message.id}-${i}`

                          if (isToolUIPart(part)) {
                            return (
                              <ToolPartView
                                key={key}
                                part={part}
                                addToolApprovalResponse={addToolApprovalResponse}
                              />
                            )
                          }

                          if (part.type === 'reasoning') {
                            return (
                              <ReasoningPartView
                                key={key}
                                part={
                                  part as UIMessage['parts'][number] & {
                                    type: 'reasoning'
                                    text: string
                                  }
                                }
                                isActiveStream={isLastAssistant && isStreaming}
                              />
                            )
                          }

                          if (part.type === 'file' && part.mediaType.startsWith('image/')) {
                            return (
                              <img
                                key={key}
                                src={part.url}
                                alt="Attachment"
                                className="border-kumo-line max-h-64 rounded-xl border object-contain"
                              />
                            )
                          }

                          if (part.type === 'text' && part.text) {
                            return (
                              <Streamdown
                                key={key}
                                className="sd-theme text-kumo-default"
                                plugins={{ code }}
                                controls={false}
                                isAnimating={isLastAssistant && isStreaming}
                              >
                                {part.text}
                              </Streamdown>
                            )
                          }

                          return null
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}

            <div ref={messagesEndRef} />
          </div>
        )}

        {/* Chat error message */}
        {error && (
          <div className="mx-auto max-w-3xl px-4 pb-4 sm:px-6">
            <div
              role="alert"
              className="border-kumo-danger/30 bg-kumo-danger-tint text-kumo-danger rounded-xl border px-4 py-3 text-sm"
            >
              <strong>Chat request failed:</strong> {error.message}
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="border-kumo-line border-t">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            send()
          }}
          className="group mx-auto max-w-3xl px-4 pt-4 sm:px-6"
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*"
            aria-label="Upload image attachments"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files)
              e.target.value = ''
            }}
          />

          {attachments.length > 0 && (
            <div className="mb-2.5 flex flex-wrap gap-2">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="group/att border-kumo-line bg-kumo-base relative overflow-hidden rounded-xl border shadow-sm transition-shadow hover:shadow-md"
                >
                  <img src={att.preview} alt={att.file.name} className="size-16 object-cover" />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-1.5 pt-4 pb-1 opacity-0 transition-opacity duration-200 group-hover/att:opacity-100">
                    <span className="block truncate text-[10px] font-medium text-white">
                      {att.file.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeAttachment(att.id)}
                    className="absolute top-1 right-1 grid size-5 place-items-center rounded-full bg-black/60 text-white opacity-0 backdrop-blur-sm transition-opacity group-hover/att:opacity-100 hover:bg-black/80 focus-visible:opacity-100"
                    aria-label={`Remove ${att.file.name}`}
                  >
                    <XIcon size={11} weight="bold" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="composer border-kumo-line bg-kumo-elevated flex items-end gap-2 rounded-2xl border p-2 shadow-sm">
            <Button
              type="button"
              variant="ghost"
              shape="square"
              aria-label="Attach images"
              title="Attach images"
              icon={<PaperclipIcon size={17} />}
              onClick={() => fileInputRef.current?.click()}
              disabled={!connected || isStreaming}
              className="text-kumo-subtle hover:text-kumo-default mb-0.5"
            />
            <InputArea
              ref={textareaRef}
              value={input}
              onValueChange={setInput}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  send()
                }
              }}
              onInput={(e) => {
                const el = e.currentTarget
                el.style.height = 'auto'
                el.style.height = `${el.scrollHeight}px`
              }}
              onPaste={handlePaste}
              placeholder={
                attachments.length > 0
                  ? 'Add a message or send images…'
                  : 'Ask about Doo syntax, types, FFI…'
              }
              disabled={!connected || isStreaming}
              rows={1}
              className="text-kumo-default mb-1 max-h-40 flex-1 resize-none bg-transparent! text-[15px] leading-relaxed shadow-none! ring-0! outline-none! focus:ring-0!"
            />
            {isStreaming ? (
              <button
                type="button"
                onClick={stop}
                aria-label="Stop generating"
                title="Stop generating"
                className="border-kumo-line bg-kumo-base text-kumo-danger hover:border-kumo-danger/40 hover:bg-kumo-danger-tint mb-0.5 grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl border transition-all active:scale-95"
              >
                <StopIcon size={15} weight="fill" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={(!input.trim() && attachments.length === 0) || !connected}
                aria-label="Send message"
                title="Send message"
                className="btn-emphasis mb-0.5 grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl disabled:cursor-not-allowed"
              >
                <PaperPlaneRightIcon size={16} weight="bold" />
              </button>
            )}
          </div>

          <div className="text-kumo-inactive pointer-events-none mt-2 hidden justify-center gap-1.5 text-[11px] opacity-0 transition-opacity duration-300 group-focus-within:opacity-100 sm:flex">
            <kbd>Enter</kbd>
            <span>to send</span>
            <span>·</span>
            <kbd>Shift</kbd>
            <span>+</span>
            <kbd>Enter</kbd>
            <span>for a new line</span>
          </div>
        </form>
        <div className="flex justify-center pt-1 pb-3.5">
          <PoweredByCloudflare href="https://developers.cloudflare.com/agents/" />
        </div>
      </div>
    </div>
  )
}

// ── MCP server state badge ────────────────────────────────────────────

function ServerStateBadge({ state }: { state: string }) {
  const styles: Record<string, string> = {
    ready: 'bg-kumo-success-tint text-kumo-success',
    failed: 'bg-kumo-danger-tint text-kumo-danger',
    authenticating: 'bg-kumo-warning-tint text-kumo-warning',
    connecting: 'bg-kumo-info-tint text-kumo-info',
  }
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${
        styles[state] ?? 'bg-kumo-tint text-kumo-subtle'
      }`}
    >
      {state}
    </span>
  )
}

export default function App() {
  return (
    <Toasty>
      <Suspense
        fallback={
          <div className="text-kumo-inactive app-glow bg-kumo-canvas flex h-screen flex-col items-center justify-center gap-3">
            <DooMark size={40} />
            <span className="flex items-center gap-2 text-sm">
              <CircleNotchIcon size={14} className="animate-spin" />
              Loading…
            </span>
          </div>
        }
      >
        <Chat />
      </Suspense>
    </Toasty>
  )
}
