import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useBoard } from './useBoard'
import {
  formatDue,
  PRIORITIES,
  PRIORITY_LABEL,
  type Member,
  type Priority,
  type Task,
} from './types'

/* ---------- small pieces ---------- */

function CheckMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="check">
      <path d="M4 12.5 L9.5 18 L20 6" fill="none" stroke="currentColor" strokeWidth="2.6" />
    </svg>
  )
}

function EditableText({
  value,
  onCommit,
  placeholder,
  ariaLabel,
  className = '',
}: {
  value: string
  onCommit: (v: string) => void
  placeholder?: string
  ariaLabel: string
  className?: string
}) {
  const [draft, setDraft] = useState(value)
  const focused = useRef(false)
  const timer = useRef<number>()
  const latest = useRef(value)

  useEffect(() => {
    latest.current = value
    if (!focused.current) setDraft(value)
  }, [value])

  const commit = (raw: string) => {
    const next = raw.trim()
    if (next === latest.current) return
    if (!next) {
      setDraft(latest.current)
      return
    }
    onCommit(next)
  }

  return (
    <input
      className={`cell-input ${className}`}
      aria-label={ariaLabel}
      value={draft}
      placeholder={placeholder}
      spellCheck={false}
      onFocus={() => (focused.current = true)}
      onChange={(e) => {
        const v = e.target.value
        setDraft(v)
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => commit(v), 500)
      }}
      onBlur={() => {
        focused.current = false
        window.clearTimeout(timer.current)
        commit(draft)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        if (e.key === 'Escape') {
          setDraft(latest.current)
          ;(e.target as HTMLInputElement).blur()
        }
      }}
    />
  )
}

const PRIORITY_DOT: Record<Priority, string> = {
  high: '#e5341f',
  medium: '#d3a06a',
  low: '#1fa35c',
}

function TaskRow({
  task,
  onUpdate,
  onDelete,
}: {
  task: Task
  onUpdate: (patch: Partial<Task>) => void
  onDelete: () => void
}) {
  const dateRef = useRef<HTMLInputElement>(null)

  return (
    <div className={`row ${task.done ? 'is-done' : ''}`}>
      <button
        type="button"
        className="cell date-cell"
        title="Change due date"
        onClick={() => {
          const el = dateRef.current as (HTMLInputElement & { showPicker?: () => void }) | null
          if (!el) return
          if (typeof el.showPicker === 'function') el.showPicker()
          else el.focus()
        }}
      >
        {formatDue(task.due)}
        <span className="date-edit">EDIT</span>
      </button>
      <input
        ref={dateRef}
        type="date"
        className="date-native"
        aria-label={`Due date for ${task.what}`}
        value={task.due}
        onChange={(e) => onUpdate({ due: e.target.value })}
      />

      <div className="cell priority-cell">
        <span className="dot" style={{ background: PRIORITY_DOT[task.priority] }} />
        <span>{PRIORITY_LABEL[task.priority]}</span>
        <select
          className="overlay-select"
          aria-label={`Priority for ${task.what}`}
          value={task.priority}
          onChange={(e) => onUpdate({ priority: e.target.value as Priority })}
        >
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </option>
          ))}
        </select>
      </div>

      <div className="cell what-cell">
        <EditableText
          value={task.what}
          ariaLabel={`Task for ${formatDue(task.due)}`}
          onCommit={(what) => onUpdate({ what })}
        />
      </div>

      <div className="cell who-cell">
        <EditableText
          value={task.who}
          placeholder="who"
          ariaLabel={`Who for ${task.what}`}
          onCommit={(who) => onUpdate({ who })}
        />
      </div>

      <button
        type="button"
        className={`box ${task.inProgress ? 'on' : ''}`}
        aria-pressed={task.inProgress}
        aria-label={`${task.what}: in progress`}
        onClick={() => onUpdate({ inProgress: !task.inProgress })}
      >
        {task.inProgress ? <CheckMark /> : null}
      </button>

      <button
        type="button"
        className={`box done-box ${task.done ? 'on' : ''}`}
        aria-pressed={task.done}
        aria-label={`${task.what}: done`}
        onClick={() => onUpdate({ done: !task.done })}
      >
        {task.done ? <CheckMark /> : null}
      </button>

      <button type="button" className="cell kill" aria-label={`Delete ${task.what}`} onClick={onDelete}>
        ×
      </button>
    </div>
  )
}

function BoardTitle({ name, onRename }: { name: string; onRename: (v: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(name)

  useEffect(() => {
    if (!editing) setDraft(name)
  }, [name, editing])

  const save = () => {
    const next = draft.trim().slice(0, 60)
    setEditing(false)
    if (!next || next === name) return
    onRename(next)
  }

  if (editing) {
    return (
      <input
        className="title-input"
        autoFocus
        value={draft}
        maxLength={60}
        aria-label="Board name"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          if (e.key === 'Escape') {
            setDraft(name)
            setEditing(false)
          }
        }}
      />
    )
  }

  return (
    <h1
      className="board-title"
      title="Click to rename the board"
      tabIndex={0}
      role="button"
      onClick={() => {
        setDraft(name)
        setEditing(true)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          setDraft(name)
          setEditing(true)
        }
      }}
    >
      {name}
    </h1>
  )
}

function Avatars({ members }: { members: Member[] }) {
  if (!members.length) return null
  return (
    <div className="avatars" aria-label="Team online">
      {members.slice(0, 6).map((m) => (
        <span
          key={m.id + m.name}
          className={`avatar ${m.self ? 'self' : ''}`}
          style={{ background: m.color }}
          title={`${m.name}${m.self ? ' (you)' : ''}`}
        >
          {m.name.slice(0, 1).toUpperCase()}
        </span>
      ))}
      {members.length > 6 ? <span className="avatar more">+{members.length - 6}</span> : null}
    </div>
  )
}

/* ---------- app ---------- */

export default function App() {
  const [name, setName] = useState(() => localStorage.getItem('todo-name') || '')
  const [askName, setAskName] = useState(() => !localStorage.getItem('todo-name'))
  const [nameDraft, setNameDraft] = useState('')
  const [copied, setCopied] = useState(false)

  const { boardId, board, members, status, addTask, updateTask, deleteTask, saveNotes, renameBoard } =
    useBoard(name)

  useEffect(() => {
    if (!new URLSearchParams(location.search).get('b')) {
      const url = new URL(location.href)
      url.searchParams.set('b', boardId)
      history.replaceState(null, '', url)
    }
  }, [boardId])

  const tasks = useMemo(() => {
    const list = [...(board?.tasks ?? [])]
    return list.sort((a, b) => {
      if (a.due && b.due) return a.due.localeCompare(b.due)
      if (a.due) return -1
      if (b.due) return 1
      return a.createdAt - b.createdAt
    })
  }, [board?.tasks])

  const doneCount = tasks.filter((t) => t.done).length

  const commitName = (value: string) => {
    const clean = value.trim().slice(0, 40)
    if (!clean) return
    localStorage.setItem('todo-name', clean)
    setName(clean)
    setAskName(false)
  }

  const share = async () => {
    try {
      await navigator.clipboard.writeText(location.href)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      window.prompt('Copy this link for your team:', location.href)
    }
  }

  return (
    <div className="page">
      <main className="sheet">
        <header className="masthead">
          <div className="title-block">
            <BoardTitle name={board?.name || 'TO-DO LIST'} onRename={renameBoard} />
            <p className="count">
              {doneCount} / {tasks.length} DONE
            </p>
          </div>

          <div className="top-panel">
            <div className="panel-row">
              <span className={`live ${status}`}>
                <i className="pip" />
                {status === 'live' ? 'LIVE' : status === 'connecting' ? 'CONNECTING' : 'RECONNECTING'}
              </span>
              <button type="button" className="share" onClick={share}>
                {copied ? 'COPIED!' : 'SHARE LINK'}
              </button>
            </div>

            <div className="panel-row meta">
              <button
                type="button"
                className="me"
                onClick={() => {
                  setNameDraft(name)
                  setAskName(true)
                }}
                title="Change your name"
              >
                {name || 'SET NAME'}
              </button>
              <Avatars members={members} />
            </div>
          </div>
        </header>

        <section className="table" aria-label="Team tasks">
          <div className="head-row" aria-hidden="true">
            <span>
              DUE
              <br />
              DATE
            </span>
            <span>PRIORITY</span>
            <span>WHAT</span>
            <span>WHO</span>
            <span>
              IN
              <br />
              PROGRESS
            </span>
            <span>DONE</span>
            <span />
          </div>

          {!board ? (
            <p className="loading">LOADING THE BOARD…</p>
          ) : tasks.length === 0 ? (
            <p className="empty">NO TASKS YET. ADD THE FIRST ONE BELOW — YOUR TEAM WILL SEE IT INSTANTLY.</p>
          ) : (
            <div className="rows">
              {tasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  onUpdate={(patch) => updateTask(task.id, patch)}
                  onDelete={() => deleteTask(task.id)}
                />
              ))}
            </div>
          )}

          <AddTaskBar onAdd={addTask} />

          {doneCount > 0 ? (
            <button
              type="button"
              className="clear-done"
              onClick={() => tasks.filter((t) => t.done).forEach((t) => deleteTask(t.id))}
            >
              CLEAR {doneCount} DONE
            </button>
          ) : null}
        </section>

        <section className="notes">
          <h2>NOTES</h2>
          <NotesBox boardId={boardId} notes={board?.notes ?? ''} onSave={saveNotes} disabled={!board} />
        </section>

        <footer className="foot">
          <span>SHARED WITH YOUR TEAM</span>
          <span className="foot-code">BOARD {boardId.toUpperCase()}</span>
        </footer>
      </main>

      {askName ? (
        <div className="gate" role="dialog" aria-modal="true" aria-label="Your name">
          <form
            className="gate-card"
            onSubmit={(e) => {
              e.preventDefault()
              commitName(nameDraft)
            }}
          >
            <h2>WHO ARE YOU?</h2>
            <p>Your name shows on every task you add or change.</p>
            <input
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder="YOUR NAME"
              maxLength={40}
              aria-label="Your name"
            />
            <button type="submit" disabled={!nameDraft.trim()}>
              JOIN THE BOARD
            </button>
            {name ? (
              <button type="button" className="ghost" onClick={() => setAskName(false)}>
                CANCEL
              </button>
            ) : null}
          </form>
        </div>
      ) : null}
    </div>
  )
}

/* ---------- add bar ---------- */

function AddTaskBar({
  onAdd,
}: {
  onAdd: (t: { due: string; priority: Priority; what: string; who: string }) => void
}) {
  const [due, setDue] = useState('')
  const [priority, setPriority] = useState<Priority>('medium')
  const [what, setWhat] = useState('')
  const [who, setWho] = useState('')
  const whatRef = useRef<HTMLInputElement>(null)

  const submit = () => {
    if (!what.trim()) {
      whatRef.current?.focus()
      return
    }
    onAdd({ due, priority, what: what.trim(), who: who.trim() })
    setWhat('')
    setDue('')
    setWho('')
    setPriority('medium')
    whatRef.current?.focus()
  }

  return (
    <form
      className="add-bar"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <label className="add-date" title="Due date">
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="New task due date" />
        <span>{due ? formatDue(due) : 'DATE'}</span>
      </label>

      <label className="add-priority" title="Priority">
        <span className="dot" style={{ background: PRIORITY_DOT[priority] }} />
        <span>{PRIORITY_LABEL[priority]}</span>
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value as Priority)}
          aria-label="New task priority"
        >
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </option>
          ))}
        </select>
      </label>

      <input
        ref={whatRef}
        className="add-what"
        value={what}
        onChange={(e) => setWhat(e.target.value)}
        placeholder="ADD A TASK…"
        maxLength={240}
        aria-label="New task"
      />

      <input
        className="add-who"
        value={who}
        onChange={(e) => setWho(e.target.value)}
        placeholder="WHO"
        maxLength={60}
        aria-label="New task owner"
      />

      <button type="submit" className="add-btn" disabled={!what.trim()}>
        + ADD
      </button>
    </form>
  )
}

/* ---------- notes ---------- */

function NotesBox({
  boardId,
  notes,
  onSave,
  disabled,
}: {
  boardId: string
  notes: string
  onSave: (v: string) => void
  disabled: boolean
}) {
  const [draft, setDraft] = useState(notes)
  const focused = useRef(false)
  const timer = useRef<number>()

  useEffect(() => {
    if (!focused.current) setDraft(notes)
  }, [notes, boardId])

  const flush = useCallback(
    (value: string) => {
      window.clearTimeout(timer.current)
      onSave(value)
    },
    [onSave],
  )

  return (
    <textarea
      className="notes-box"
      value={draft}
      disabled={disabled}
      aria-label="Team notes"
      placeholder="To get started right away, just tap any placeholder text and start typing."
      onFocus={() => (focused.current = true)}
      onChange={(e) => {
        const v = e.target.value
        setDraft(v)
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => flush(v), 450)
      }}
      onBlur={() => {
        focused.current = false
        window.clearTimeout(timer.current)
        flush(draft)
      }}
    />
  )
}
